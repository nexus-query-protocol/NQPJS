export interface PgQueryConfig {
    text: string;
    values?: readonly unknown[];
    query_timeout?: number;
}

export interface PgQueryResult<Row extends Record<string, unknown>> {
    rows: Row[];
    rowCount?: number | null;
}

export interface PgQueryable {
    query<Row extends Record<string, unknown> = Record<string, unknown>>(
        config: PgQueryConfig,
    ): Promise<PgQueryResult<Row>>;
}

/** A checked-out pool connection (pg `PoolClient`). */
export interface PgPoolClient extends PgQueryable {
    release(error?: unknown): void;
}

/** A connection pool (pg `Pool`), needed only for `mutationIsolationLevel`. */
export interface PgPoolLike {
    connect(): Promise<PgPoolClient>;
}

import type {
    PostgreSqlIsolationLevel,
    PostgreSqlSourceDefinition,
} from "@nexus-query/postgresql";

export interface PgNqpSourceOptions {
    client: PgQueryable;
    sources: Record<string, string | PostgreSqlSourceDefinition>;
    defaultSchema?: string;
    maxPageSize?: number;
    maxSortFields?: number;
    metadataCacheTtlMs?: number;
    queryTimeoutMs?: number;
    /** Maximum rows per INSERT. Default 1000. */
    maxMutationBatchSize?: number;
    /** Maximum fields per mutation row. Default 100. */
    maxMutationFields?: number;
    allowUnfilteredUpdate?: boolean;
    allowUnfilteredDelete?: boolean;
    /**
     * Run each mutation in its own transaction at this isolation level.
     * Requires `pool`. Without it a mutation is a single atomic statement.
     */
    mutationIsolationLevel?: PostgreSqlIsolationLevel;
    pool?: PgPoolLike;
}
