import type {
    NqpCapabilities,
    NqpFieldMetadata,
    NqpQuery,
    NqpResourceMetadata,
    NqpResponse,
    NqpProviderCapabilities,
} from "@nexus-query/core";

import {
    NqpProtocolError,
    type NqpExecutionContext,
    type NqpNamedQuerySource,
    type NqpQuerySource,
} from "@nexus-query/node";

import {
    NqpPostgreSqlTranslator,
    PostgreSqlSourceCatalog,
} from "@nexus-query/postgresql";

import type { PrismaNqpOptions } from "./types/prisma-options.js";

export class PrismaNqpSource<
    T = Record<string, unknown>,
> implements NqpQuerySource<T>, NqpNamedQuerySource<T> {
    private readonly schema: string;
    private readonly catalog: PostgreSqlSourceCatalog;

    constructor(private readonly options: PrismaNqpOptions) {
        this.schema = options.defaultSchema ?? "public";

        const sources =
            options.sources ??
            Object.fromEntries(
                Array.from(
                    options.allowedSources ?? [],
                    (source) => [source, source],
                ),
            );

        this.catalog = new PostgreSqlSourceCatalog({
            client: {
                query: async <Row extends Record<string, unknown>>(
                    text: string,
                    params: readonly unknown[],
                ) => ({
                    rows: await options.client.$queryRawUnsafe<Row[]>(
                        text,
                        ...params,
                    ),
                }),
            },
            sources,
            defaultSchema: this.schema,
            metadataCacheTtlMs: options.metadataCacheTtlMs,
        });
    }

    async execute(
        q: NqpQuery,
        ctx?: NqpExecutionContext,
    ): Promise<NqpResponse<T>> {
        const source = (q as NqpQuery & { __source?: string }).__source;

        if (!source) {
            throw new NqpProtocolError(
                "source.required",
                "A PostgreSQL source name is required",
                400,
            );
        }

        return this.executeFor(source, q, ctx);
    }

    async executeFor(
        source: string,
        q: NqpQuery,
        _ctx?: NqpExecutionContext,
    ): Promise<NqpResponse<T>> {
        if (
            q.page?.limit &&
            q.page.limit > (this.options.maxPageSize ?? 100)
        ) {
            throw new NqpProtocolError(
                "page.limitExceeded",
                "Page size exceeds maximum",
                400,
            );
        }

        const metadata = await this.catalog.validateQuery(source, q);
        const tr = new NqpPostgreSqlTranslator();

        const f = tr.translate(
            q,
            `${metadata.schema}.${metadata.object}`,
            this.schema,
        );

        const rows = await this.options.client.$queryRawUnsafe<T[]>(
            f.text,
            ...f.params,
        );

        let page: any;

        if (q.page) {
            page = {
                limit: q.page.limit,
                offset: q.page.offset ?? 0,
                totalCount: rows.length,
            };
        }

        return {
            version: q.version ?? "1.0",
            data: rows,
            page,
        };
    }

    async metadata(
        _ctx?: NqpExecutionContext,
    ): Promise<NqpResourceMetadata> {
        throw new NqpProtocolError(
            "metadata.sourceRequired",
            "Use metadataFor(sourceName) for PostgreSQL sources",
            400,
        );
    }

    async capabilities(): Promise<NqpProviderCapabilities> {
        return {
            comparisonOperators: [
                "eq",
                "neq",
                "gt",
                "gte",
                "lt",
                "lte",
            ],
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
            supportsBatch: true,
            supportsSubscriptions: false,
            supportsFederation: true,
        };
    }

    async metadataFor(source: string): Promise<NqpResourceMetadata> {
        return this.catalog.metadataFor(source);
    }
}
