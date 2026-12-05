import type {
    NqpCapabilities,
    NqpDelete,
    NqpInsert,
    NqpMutation,
    NqpMutationResponse,
    NqpProviderCapabilities,
    NqpQuery,
    NqpResourceMetadata,
    NqpResponse,
    NqpUpdate,
} from "@nexus-query/core";

import {
    NqpProtocolError,
    type NqpExecutionContext,
    type NqpNamedQuerySource,
    type NqpQuerySource,
} from "@nexus-query/node";

import {
    DEFAULT_MAX_MUTATION_BATCH_SIZE,
    DEFAULT_MAX_MUTATION_FIELDS,
    NqpPostgreSqlTranslator,
    PostgreSqlSourceCatalog,
    assertMutationWithinLimits,
    beginTransactionSql,
    commitTransactionSql,
    releaseSavepointSql,
    rollbackToSavepointSql,
    rollbackTransactionSql,
    savepointSql,
    type PostgreSqlSourceDefinition,
    type SqlFragment,
} from "@nexus-query/postgresql";

import {
    mapPostgreSqlError,
    mapPostgreSqlMutationError,
} from "./errors/postgres-error.js";
import { executeWithSignal } from "./execution/execute-with-signal.js";
import type {
    PgNqpSourceOptions,
    PgQueryable,
    PgQueryConfig,
    PgQueryResult,
} from "./types/pg-client.js";

interface CountRow extends Record<string, unknown> {
    total_count: string | number;
}

function isQueryable(value: unknown): value is PgQueryable {
    return (
        typeof value === "object" &&
        value !== null &&
        typeof (value as PgQueryable).query === "function"
    );
}

export class PgNqpSource<
    T extends Record<string, unknown> = Record<string, unknown>,
> implements NqpQuerySource<T>, NqpNamedQuerySource<T> {
    private readonly schema: string;
    private readonly catalog: PostgreSqlSourceCatalog;
    private savepointCounter = 0;

    constructor(private readonly options: PgNqpSourceOptions) {
        this.schema = options.defaultSchema ?? "public";

        if (options.mutationIsolationLevel && !options.pool) {
            throw new Error(
                "PgNqpSource: mutationIsolationLevel requires a `pool` option",
            );
        }

        this.catalog = new PostgreSqlSourceCatalog({
            client: {
                query: async <Row extends Record<string, unknown>>(
                    text: string,
                    params: readonly unknown[],
                ) =>
                    options.client.query<Row>(
                        this.queryConfig(text, params),
                    ),
            },
            sources: options.sources,
            defaultSchema: this.schema,
            metadataCacheTtlMs: options.metadataCacheTtlMs,
        });
    }

    async execute(
        query: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse<T>> {
        const sourceName = (
            query as NqpQuery & { __source?: string }
        ).__source;

        if (!sourceName) {
            throw new NqpProtocolError(
                "source.required",
                "A PostgreSQL source name is required",
                400,
            );
        }

        return this.executeFor(sourceName, query, context);
    }

    async executeFor(
        sourceName: string,
        query: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse<T>> {
        this.validateLimits(query);

        const metadata = await this.catalog.validateQuery(
            sourceName,
            query,
        );

        const physicalSource = `${metadata.schema}.${metadata.object}`;

        try {
            const translator = new NqpPostgreSqlTranslator();
            const fragment = translator.translate(
                query,
                physicalSource,
                this.schema,
            );

            const result = await executeWithSignal(
                this.options.client.query<T>(
                    this.queryConfig(fragment.text, fragment.params),
                ),
                context?.signal,
            );

            const totalCount = query.count
                ? await this.count(
                      query,
                      physicalSource,
                      context?.signal,
                  )
                : result.rows.length;

            const page = query.page
                ? {
                      limit: query.page.limit,
                      offset: query.page.offset ?? 0,
                      totalCount,
                  }
                : undefined;

            return {
                version: query.version ?? "1.0",
                data: result.rows,
                page,
            };
        } catch (error) {
            throw mapPostgreSqlError(error);
        }
    }

    async insert(
        mutation: NqpInsert,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.insertFor(mutation.resource, mutation, context);
    }

    async update(
        mutation: NqpUpdate,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.updateFor(mutation.resource, mutation, context);
    }

    async delete(
        mutation: NqpDelete,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.deleteFor(mutation.resource, mutation, context);
    }

    async insertFor(
        sourceName: string,
        mutation: NqpInsert,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(sourceName, mutation, context, (translator, source) =>
            translator.translateInsert(mutation, source, this.schema),
        );
    }

    async updateFor(
        sourceName: string,
        mutation: NqpUpdate,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(sourceName, mutation, context, (translator, source) =>
            translator.translateUpdate(mutation, source, this.schema),
        );
    }

    async deleteFor(
        sourceName: string,
        mutation: NqpDelete,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(sourceName, mutation, context, (translator, source) =>
            translator.translateDelete(mutation, source, this.schema),
        );
    }

    async metadata(
        _context?: NqpExecutionContext,
    ): Promise<NqpResourceMetadata> {
        throw new NqpProtocolError(
            "metadata.sourceRequired",
            "Use metadataFor(sourceName) for PostgreSQL sources",
            400,
        );
    }

    async metadataFor(
        sourceName: string,
        _context?: NqpExecutionContext,
    ): Promise<NqpResourceMetadata> {
        try {
            return await this.catalog.metadataFor(sourceName);
        } catch (error) {
            throw mapPostgreSqlError(error);
        }
    }

    async capabilities(): Promise<
        NqpCapabilities | NqpProviderCapabilities
    > {
        return {
            comparisonOperators: ["eq", "neq", "gt", "gte", "lt", "lte"],
            logicalOperators: ["and", "or", "not"],
            functions: [
                "contains",
                "startsWith",
                "endsWith",
                "lower",
                "upper",
            ],
            aggregateFunctions: [
                "count",
                "countDistinct",
                "sum",
                "min",
                "max",
                "avg",
            ],
            supportsCount: true,
            supportsDistinct: true,
            supportsGroupBy: true,
            supportsCursorPagination: false,
            supportsBatch: false,
            supportsSubscriptions: false,
            supportsFederation: false,
            supportsInsert: this.catalog.supportsMutation("insert"),
            supportsUpdate: this.catalog.supportsMutation("update"),
            supportsDelete: this.catalog.supportsMutation("delete"),
            supportedConflictStrategies: ["error", "ignore", "update"],
            supportsTransactions: true,
            supportsBatchMutations: true,
            supportsReturningClause: true,
            maxMutationBatchSize: this.maxMutationBatchSize,
            maxMutationFields: this.maxMutationFields,
        };
    }

    invalidateMetadata(sourceName?: string): void {
        this.catalog.invalidate(sourceName);
    }

    private get maxMutationBatchSize(): number {
        return this.options.maxMutationBatchSize ?? DEFAULT_MAX_MUTATION_BATCH_SIZE;
    }

    private get maxMutationFields(): number {
        return this.options.maxMutationFields ?? DEFAULT_MAX_MUTATION_FIELDS;
    }

    private async mutate(
        sourceName: string,
        mutation: NqpMutation,
        context: NqpExecutionContext | undefined,
        translate: (
            translator: NqpPostgreSqlTranslator,
            physicalSource: string,
        ) => SqlFragment,
    ): Promise<NqpMutationResponse<T>> {
        this.validateMutationLimits(mutation);

        // A write cannot be abandoned once sent, so the signal is only honoured
        // before execution (unlike SELECT, which stops waiting).
        if (context?.signal?.aborted) {
            throw new NqpProtocolError(
                "query.cancelled",
                "PostgreSQL mutation was cancelled",
                408,
            );
        }

        try {
            const metadata = await this.catalog.validateMutation(
                sourceName,
                mutation,
            );

            const fragment = translate(
                new NqpPostgreSqlTranslator({
                    allowUnfilteredUpdate: this.options.allowUnfilteredUpdate,
                    allowUnfilteredDelete: this.options.allowUnfilteredDelete,
                }),
                `${metadata.schema}.${metadata.object}`,
            );

            const result = await this.runMutation(fragment, context);

            return {
                version: mutation.version ?? "1.0",
                action: mutation.action,
                rowsAffected: result.rowCount ?? result.rows.length,
                data: result.rows as unknown as T[],
            };
        } catch (error) {
            throw mapPostgreSqlMutationError(error);
        }
    }

    private validateMutationLimits(mutation: NqpMutation): void {
        assertMutationWithinLimits(mutation, this.options);
    }

    private async runMutation(
        fragment: SqlFragment,
        context?: NqpExecutionContext,
    ): Promise<PgQueryResult<Record<string, unknown>>> {
        const config = this.queryConfig(fragment.text, fragment.params);

        if (context?.transaction !== undefined) {
            if (!isQueryable(context.transaction)) {
                throw new NqpProtocolError(
                    "transaction.invalid",
                    "context.transaction must be a PostgreSQL connection",
                    400,
                );
            }

            return this.inSavepoint(context.transaction, config);
        }

        if (this.options.mutationIsolationLevel) {
            return this.inTransaction(config);
        }

        // A single INSERT/UPDATE/DELETE is already atomic.
        return this.options.client.query(config);
    }

    // The caller owns the transaction; a savepoint keeps a failed mutation
    // from aborting it.
    private async inSavepoint(
        connection: PgQueryable,
        config: PgQueryConfig,
    ): Promise<PgQueryResult<Record<string, unknown>>> {
        const name = `nqp_sp_${++this.savepointCounter}`;
        const run = (fragment: SqlFragment) =>
            connection.query(this.queryConfig(fragment.text, fragment.params));

        await run(savepointSql(name));

        try {
            const result = await connection.query(config);
            await run(releaseSavepointSql(name));
            return result;
        } catch (error) {
            await run(rollbackToSavepointSql(name)).catch(() => undefined);
            await run(releaseSavepointSql(name)).catch(() => undefined);
            throw error;
        }
    }

    private async inTransaction(
        config: PgQueryConfig,
    ): Promise<PgQueryResult<Record<string, unknown>>> {
        const connection = await this.options.pool!.connect();
        const run = (fragment: SqlFragment) =>
            connection.query(this.queryConfig(fragment.text, fragment.params));
        let discard = false;

        try {
            await run(
                beginTransactionSql({
                    isolationLevel: this.options.mutationIsolationLevel,
                }),
            );
            const result = await connection.query(config);
            await run(commitTransactionSql());
            return result;
        } catch (error) {
            await run(rollbackTransactionSql()).catch(() => {
                // The connection state is unknown; destroy it instead of reusing it.
                discard = true;
            });
            throw error;
        } finally {
            connection.release(discard ? new Error("rollback failed") : undefined);
        }
    }

    private validateLimits(query: NqpQuery): void {
        if (
            query.page?.limit !== undefined &&
            query.page.limit > (this.options.maxPageSize ?? 100)
        ) {
            throw new NqpProtocolError(
                "page.limitExceeded",
                "Page size exceeds maximum",
                400,
            );
        }

        if (
            (query.sort?.length ?? 0) >
            (this.options.maxSortFields ?? 10)
        ) {
            throw new NqpProtocolError(
                "sort.limitExceeded",
                "Sort field count exceeds maximum",
                400,
            );
        }

        if (
            query.page?.after !== undefined ||
            query.page?.before !== undefined
        ) {
            throw new NqpProtocolError(
                "page.cursorUnsupported",
                "Cursor pagination is not supported by this provider",
                400,
            );
        }
    }

    private async count(
        query: NqpQuery,
        physicalSource: string,
        signal?: AbortSignal,
    ): Promise<number> {
        const countQuery: NqpQuery = {
            ...query,
            page: undefined,
            sort: undefined,
            count: false,
        };

        const fragment = new NqpPostgreSqlTranslator().translate(
            countQuery,
            physicalSource,
            this.schema,
        );

        const text = `SELECT COUNT(*) AS total_count FROM (${fragment.text}) AS "__nqp_count"`;

        const result = await executeWithSignal(
            this.options.client.query<CountRow>(
                this.queryConfig(text, fragment.params),
            ),
            signal,
        );

        const count = Number(result.rows[0]?.total_count ?? 0);

        if (!Number.isSafeInteger(count) || count < 0) {
            throw new NqpProtocolError(
                "query.invalidCount",
                "PostgreSQL returned an invalid count",
                500,
            );
        }

        return count;
    }

    private queryConfig(
        text: string,
        values: readonly unknown[],
    ): PgQueryConfig {
        return {
            text,
            values,
            ...(this.options.queryTimeoutMs === undefined
                ? {}
                : { query_timeout: this.options.queryTimeoutMs }),
        };
    }
}
