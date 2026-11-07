import type { PostgreSqlSourceDefinition } from "@nexus-query/postgresql";

export interface PrismaRawClient {
    $queryRawUnsafe<T = unknown>(
        query: string,
        ...values: unknown[]
    ): Promise<T>;
}

export interface PrismaNqpOptions {
    client: PrismaRawClient;
    defaultSchema?: string;
    maxPageSize?: number;
    maxSortFields?: number;
    allowedSources?: Iterable<string>;
    sources?: Record<string, string | PostgreSqlSourceDefinition>;
    metadataCacheTtlMs?: number;
    restrictToDefaultSchema?: boolean;
}
