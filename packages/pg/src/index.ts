import type { NqpCapabilities, NqpProviderCapabilities, NqpQuery, NqpResourceMetadata, NqpResponse } from "@nexus-query/core";
import { NqpProtocolError, type NqpExecutionContext, type NqpNamedQuerySource, type NqpQuerySource } from "@nexus-query/node";
import { NqpPostgreSqlTranslator, PostgreSqlSourceCatalog, type PostgreSqlSourceDefinition } from "@nexus-query/postgresql";

export interface PgQueryConfig {
  text: string;
  values?: readonly unknown[];
  query_timeout?: number;
}

export interface PgQueryResult<Row extends Record<string, unknown>> {
  rows: Row[];
}

export interface PgQueryable {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(config: PgQueryConfig): Promise<PgQueryResult<Row>>;
}

export interface PgNqpSourceOptions {
  client: PgQueryable;
  sources: Record<string, string | PostgreSqlSourceDefinition>;
  defaultSchema?: string;
  maxPageSize?: number;
  maxSortFields?: number;
  metadataCacheTtlMs?: number;
  queryTimeoutMs?: number;
}

interface CountRow extends Record<string, unknown> {
  total_count: string | number;
}

export class PgNqpSource<T extends Record<string, unknown> = Record<string, unknown>> implements NqpQuerySource<T>, NqpNamedQuerySource<T> {
  private readonly schema: string;
  private readonly catalog: PostgreSqlSourceCatalog;

  constructor(private readonly options: PgNqpSourceOptions) {
    this.schema = options.defaultSchema ?? "public";
    this.catalog = new PostgreSqlSourceCatalog({
      client: {
        query: async <Row extends Record<string, unknown>>(text: string, params: readonly unknown[]) =>
          options.client.query<Row>(this.queryConfig(text, params)),
      },
      sources: options.sources,
      defaultSchema: this.schema,
      metadataCacheTtlMs: options.metadataCacheTtlMs,
    });
  }

  async execute(query: NqpQuery, context?: NqpExecutionContext): Promise<NqpResponse<T>> {
    const sourceName = (query as NqpQuery & { __source?: string }).__source;
    if (!sourceName) throw new NqpProtocolError("source.required", "A PostgreSQL source name is required", 400);
    return this.executeFor(sourceName, query, context);
  }

  async executeFor(sourceName: string, query: NqpQuery, context?: NqpExecutionContext): Promise<NqpResponse<T>> {
    this.validateLimits(query);
    const metadata = await this.catalog.validateQuery(sourceName, query);
    const physicalSource = `${metadata.schema}.${metadata.object}`;

    try {
      const translator = new NqpPostgreSqlTranslator();
      const fragment = translator.translate(query, physicalSource, this.schema);
      const result = await executeWithSignal(
        this.options.client.query<T>(this.queryConfig(fragment.text, fragment.params)),
        context?.signal,
      );
      const totalCount = query.count
        ? await this.count(query, physicalSource, context?.signal)
        : result.rows.length;
      const page = query.page
        ? { limit: query.page.limit, offset: query.page.offset ?? 0, totalCount }
        : undefined;
      return { version: query.version ?? "1.0", data: result.rows, page };
    } catch (error) {
      throw mapPostgreSqlError(error);
    }
  }

  async metadata(_context?: NqpExecutionContext): Promise<NqpResourceMetadata> {
    throw new NqpProtocolError("metadata.sourceRequired", "Use metadataFor(sourceName) for PostgreSQL sources", 400);
  }

  async metadataFor(sourceName: string, _context?: NqpExecutionContext): Promise<NqpResourceMetadata> {
    try {
      return await this.catalog.metadataFor(sourceName);
    } catch (error) {
      throw mapPostgreSqlError(error);
    }
  }

  async capabilities(): Promise<NqpCapabilities | NqpProviderCapabilities> {
    return {
      comparisonOperators: ["eq", "neq", "gt", "gte", "lt", "lte"],
      logicalOperators: ["and", "or", "not"],
      functions: ["contains", "startsWith", "endsWith", "lower", "upper"],
      aggregateFunctions: ["count", "countDistinct", "sum", "min", "max", "avg"],
      supportsCount: true,
      supportsDistinct: true,
      supportsGroupBy: true,
      supportsCursorPagination: false,
      supportsBatch: false,
      supportsSubscriptions: false,
      supportsFederation: false,
    };
  }

  invalidateMetadata(sourceName?: string): void {
    this.catalog.invalidate(sourceName);
  }

  private validateLimits(query: NqpQuery): void {
    if (query.page?.limit !== undefined && query.page.limit > (this.options.maxPageSize ?? 100)) {
      throw new NqpProtocolError("page.limitExceeded", "Page size exceeds maximum", 400);
    }
    if ((query.sort?.length ?? 0) > (this.options.maxSortFields ?? 10)) {
      throw new NqpProtocolError("sort.limitExceeded", "Sort field count exceeds maximum", 400);
    }
    if (query.page?.after !== undefined || query.page?.before !== undefined) {
      throw new NqpProtocolError("page.cursorUnsupported", "Cursor pagination is not supported by this provider", 400);
    }
  }

  private async count(query: NqpQuery, physicalSource: string, signal?: AbortSignal): Promise<number> {
    const countQuery: NqpQuery = { ...query, page: undefined, sort: undefined, count: false };
    const fragment = new NqpPostgreSqlTranslator().translate(countQuery, physicalSource, this.schema);
    const text = `SELECT COUNT(*) AS total_count FROM (${fragment.text}) AS "__nqp_count"`;
    const result = await executeWithSignal(
      this.options.client.query<CountRow>(this.queryConfig(text, fragment.params)),
      signal,
    );
    const count = Number(result.rows[0]?.total_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new NqpProtocolError("query.invalidCount", "PostgreSQL returned an invalid count", 500);
    }
    return count;
  }

  private queryConfig(text: string, values: readonly unknown[]): PgQueryConfig {
    return {
      text,
      values,
      ...(this.options.queryTimeoutMs === undefined ? {} : { query_timeout: this.options.queryTimeoutMs }),
    };
  }
}

async function executeWithSignal<Result>(operation: Promise<Result>, signal?: AbortSignal): Promise<Result> {
  if (!signal) return operation;
  if (signal.aborted) throw new NqpProtocolError("query.cancelled", "PostgreSQL query was cancelled", 408);
  return new Promise<Result>((resolve, reject) => {
    const abort = () => reject(new NqpProtocolError("query.cancelled", "PostgreSQL query was cancelled", 408));
    signal.addEventListener("abort", abort, { once: true });
    operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

interface PostgreSqlErrorLike {
  code?: string;
  message?: string;
  name?: string;
}

export function mapPostgreSqlError(error: unknown): NqpProtocolError {
  if (error instanceof NqpProtocolError) return error;
  const databaseError = error as PostgreSqlErrorLike;
  if (databaseError.name === "AbortError" || databaseError.code === "57014") {
    return new NqpProtocolError("query.cancelled", "PostgreSQL query was cancelled", 408);
  }
  if (databaseError.code === "42501") {
    return new NqpProtocolError("source.forbidden", "PostgreSQL denied access to the requested source", 403);
  }
  if (databaseError.code === "42P01") {
    return new NqpProtocolError("source.notFound", "The PostgreSQL source was not found", 404);
  }
  return new NqpProtocolError("provider.queryFailed", "PostgreSQL query execution failed", 500);
}