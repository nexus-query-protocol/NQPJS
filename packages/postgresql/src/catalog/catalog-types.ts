import type {
    NqpResourceMetadata,
} from "@nexus-query/core";

export interface PostgreSqlCatalogClient {
    query<Row extends Record<string, unknown> = Record<string, unknown>>(
        text: string,
        params: readonly unknown[],
    ): Promise<{ rows: Row[] }>;
}

export type PostgreSqlMutationAction = "insert" | "update" | "delete";

export interface PostgreSqlSourceDefinition {
    schema?: string;
    object: string;
    /** Mutations allowed on this source. Omitted means read-only. */
    mutations?: PostgreSqlMutationAction[];
}

export interface PostgreSqlSourceCatalogOptions {
    client: PostgreSqlCatalogClient;
    sources: Record<string, string | PostgreSqlSourceDefinition>;
    defaultSchema?: string;
    metadataCacheTtlMs?: number;
}

export interface PostgreSqlResourceMetadata extends NqpResourceMetadata {
    schema: string;
    object: string;
    objectType: "table" | "view";
}

export interface PostgreSqlCatalogRow extends Record<string, unknown> {
    table_type: "BASE TABLE" | "VIEW";
    column_name: string;
    data_type: string;
    is_nullable: "YES" | "NO";
}

export interface CachedMetadata {
    expiresAt: number;
    value: Promise<PostgreSqlResourceMetadata>;
}

export interface FieldReference {
    field: string;
    path: string;
    allowAggregateAlias?: boolean;
}
