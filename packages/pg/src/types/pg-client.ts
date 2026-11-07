export interface PgQueryConfig {
    text: string;
    values?: readonly unknown[];
    query_timeout?: number;
}

export interface PgQueryResult<Row extends Record<string, unknown>> {
    rows: Row[];
}

export interface PgQueryable {
    query<Row extends Record<string, unknown> = Record<string, unknown>>(
        config: PgQueryConfig,
    ): Promise<PgQueryResult<Row>>;
}

import type { PostgreSqlSourceDefinition } from "@nexus-query/postgresql";

export interface PgNqpSourceOptions {
    client: PgQueryable;
    sources: Record<string, string | PostgreSqlSourceDefinition>;
    defaultSchema?: string;
    maxPageSize?: number;
    maxSortFields?: number;
    metadataCacheTtlMs?: number;
    queryTimeoutMs?: number;
}
