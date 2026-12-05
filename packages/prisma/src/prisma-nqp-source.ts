import type {
    NqpCapabilities,
    NqpDelete,
    NqpFieldMetadata,
    NqpInsert,
    NqpMutation,
    NqpMutationResponse,
    NqpQuery,
    NqpResourceMetadata,
    NqpResponse,
    NqpProviderCapabilities,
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
    releaseSavepointSql,
    rollbackToSavepointSql,
    savepointSql,
    type PostgreSqlIsolationLevel,
    type SqlFragment,
} from "@nexus-query/postgresql";

import { mapPrismaMutationError } from "./errors/prisma-error.js";
import type {
    PrismaIsolationLevel,
    PrismaNqpOptions,
    PrismaTransactionClient,
} from "./types/prisma-options.js";

const PRISMA_ISOLATION_LEVELS: Record<PostgreSqlIsolationLevel, PrismaIsolationLevel> = {
    "read committed": "ReadCommitted",
    "repeatable read": "RepeatableRead",
    serializable: "Serializable",
};

interface RawOutcome {
    rows: unknown[];
    rowsAffected: number;
}

function isTransactionClient(value: unknown): value is Required<PrismaTransactionClient> {
    return (
        typeof value === "object" &&
        value !== null &&
        typeof (value as PrismaTransactionClient).$queryRawUnsafe === "function" &&
        typeof (value as PrismaTransactionClient).$executeRawUnsafe === "function"
    );
}

export class PrismaNqpSource<
    T = Record<string, unknown>,
> implements NqpQuerySource<T>, NqpNamedQuerySource<T> {
    private readonly schema: string;
    private readonly catalog: PostgreSqlSourceCatalog;
    private savepointCounter = 0;

    constructor(private readonly options: PrismaNqpOptions) {
        this.schema = options.defaultSchema ?? "public";

        if (
            options.mutationIsolationLevel &&
            typeof options.client.$transaction !== "function"
        ) {
            throw new Error(
                "PrismaNqpSource: mutationIsolationLevel requires client.$transaction",
            );
        }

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

    async insert(
        mutation: NqpInsert,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.insertFor(mutation.resource, mutation, ctx);
    }

    async update(
        mutation: NqpUpdate,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.updateFor(mutation.resource, mutation, ctx);
    }

    async delete(
        mutation: NqpDelete,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.deleteFor(mutation.resource, mutation, ctx);
    }

    async insertFor(
        source: string,
        mutation: NqpInsert,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(source, mutation, ctx, (translator, physical) =>
            translator.translateInsert(mutation, physical, this.schema),
        );
    }

    async updateFor(
        source: string,
        mutation: NqpUpdate,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(source, mutation, ctx, (translator, physical) =>
            translator.translateUpdate(mutation, physical, this.schema),
        );
    }

    async deleteFor(
        source: string,
        mutation: NqpDelete,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        return this.mutate(source, mutation, ctx, (translator, physical) =>
            translator.translateDelete(mutation, physical, this.schema),
        );
    }

    private async mutate(
        source: string,
        mutation: NqpMutation,
        ctx: NqpExecutionContext | undefined,
        translate: (
            translator: NqpPostgreSqlTranslator,
            physicalSource: string,
        ) => SqlFragment,
    ): Promise<NqpMutationResponse<T>> {
        assertMutationWithinLimits(mutation, this.options);

        // A write cannot be abandoned once sent, so the signal is only honoured
        // before execution.
        if (ctx?.signal?.aborted) {
            throw new NqpProtocolError(
                "query.cancelled",
                "PostgreSQL mutation was cancelled",
                408,
            );
        }

        try {
            const metadata = await this.catalog.validateMutation(source, mutation);

            const fragment = translate(
                new NqpPostgreSqlTranslator({
                    allowUnfilteredUpdate: this.options.allowUnfilteredUpdate,
                    allowUnfilteredDelete: this.options.allowUnfilteredDelete,
                }),
                `${metadata.schema}.${metadata.object}`,
            );

            const outcome = await this.run(
                fragment,
                (mutation.returning?.length ?? 0) > 0,
                ctx,
            );

            return {
                version: mutation.version ?? "1.0",
                action: mutation.action,
                rowsAffected: outcome.rowsAffected,
                data: outcome.rows as T[],
            };
        } catch (error) {
            throw mapPrismaMutationError(error);
        }
    }

    private async run(
        fragment: SqlFragment,
        wantRows: boolean,
        ctx?: NqpExecutionContext,
    ): Promise<RawOutcome> {
        if (ctx?.transaction !== undefined) {
            if (!isTransactionClient(ctx.transaction)) {
                throw new NqpProtocolError(
                    "transaction.invalid",
                    "context.transaction must be a Prisma transaction client",
                    400,
                );
            }

            return this.inSavepoint(ctx.transaction, fragment, wantRows);
        }

        const level = this.options.mutationIsolationLevel;

        if (level) {
            return this.options.client.$transaction!(
                (tx) => this.statement(tx, fragment, wantRows),
                {
                    isolationLevel: PRISMA_ISOLATION_LEVELS[level],
                    ...(this.options.transactionTimeoutMs === undefined
                        ? {}
                        : { timeout: this.options.transactionTimeoutMs }),
                },
            );
        }

        // A single INSERT/UPDATE/DELETE is already atomic.
        return this.statement(this.options.client, fragment, wantRows);
    }

    // `RETURNING` yields one row per affected row, so its length is the count;
    // without it `$executeRawUnsafe` reports the affected count.
    private async statement(
        runner: PrismaTransactionClient,
        fragment: SqlFragment,
        wantRows: boolean,
    ): Promise<RawOutcome> {
        if (wantRows) {
            const rows = await runner.$queryRawUnsafe<unknown[]>(
                fragment.text,
                ...fragment.params,
            );
            return { rows, rowsAffected: rows.length };
        }

        if (typeof runner.$executeRawUnsafe !== "function") {
            throw new NqpProtocolError(
                "mutation.unsupported",
                "The Prisma client does not provide $executeRawUnsafe; use `returning` or a full Prisma client",
                501,
            );
        }

        const rowsAffected = await runner.$executeRawUnsafe(
            fragment.text,
            ...fragment.params,
        );
        return { rows: [], rowsAffected };
    }

    // The caller owns the transaction; a savepoint keeps a failed mutation
    // from aborting it.
    private async inSavepoint(
        tx: Required<PrismaTransactionClient>,
        fragment: SqlFragment,
        wantRows: boolean,
    ): Promise<RawOutcome> {
        const name = `nqp_sp_${++this.savepointCounter}`;
        const exec = (sql: SqlFragment) => tx.$executeRawUnsafe(sql.text);

        await exec(savepointSql(name));

        try {
            const outcome = await this.statement(tx, fragment, wantRows);
            await exec(releaseSavepointSql(name));
            return outcome;
        } catch (error) {
            await exec(rollbackToSavepointSql(name)).catch(() => undefined);
            await exec(releaseSavepointSql(name)).catch(() => undefined);
            throw error;
        }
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
            supportsInsert: this.catalog.supportsMutation("insert"),
            supportsUpdate: this.catalog.supportsMutation("update"),
            supportsDelete: this.catalog.supportsMutation("delete"),
            supportedConflictStrategies: ["error", "ignore", "update"],
            supportsTransactions: true,
            supportsBatchMutations: true,
            supportsReturningClause: true,
            maxMutationBatchSize:
                this.options.maxMutationBatchSize ?? DEFAULT_MAX_MUTATION_BATCH_SIZE,
            maxMutationFields:
                this.options.maxMutationFields ?? DEFAULT_MAX_MUTATION_FIELDS,
        };
    }

    async metadataFor(source: string): Promise<NqpResourceMetadata> {
        return this.catalog.metadataFor(source);
    }
}
