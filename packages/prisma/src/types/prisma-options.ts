import type {
    PostgreSqlIsolationLevel,
    PostgreSqlMutationLimits,
    PostgreSqlSourceDefinition,
} from "@nexus-query/postgresql";

export interface PrismaRawClient {
    $queryRawUnsafe<T = unknown>(
        query: string,
        ...values: unknown[]
    ): Promise<T>;

    /** Needed for mutations without `returning` and for savepoints. */
    $executeRawUnsafe?(
        query: string,
        ...values: unknown[]
    ): Promise<number>;

    /** Interactive transactions; needed only for `mutationIsolationLevel`. */
    $transaction?<R>(
        fn: (tx: PrismaTransactionClient) => Promise<R>,
        options?: PrismaTransactionOptions,
    ): Promise<R>;
}

/** The client Prisma passes into an interactive transaction callback. */
export interface PrismaTransactionClient {
    $queryRawUnsafe<T = unknown>(
        query: string,
        ...values: unknown[]
    ): Promise<T>;
    $executeRawUnsafe?(
        query: string,
        ...values: unknown[]
    ): Promise<number>;
}

export type PrismaIsolationLevel =
    | "ReadCommitted"
    | "RepeatableRead"
    | "Serializable";

export interface PrismaTransactionOptions {
    isolationLevel?: PrismaIsolationLevel;
    /** Milliseconds the transaction may run. */
    timeout?: number;
    maxWait?: number;
}

export interface PrismaNqpOptions extends PostgreSqlMutationLimits {
    client: PrismaRawClient;
    defaultSchema?: string;
    maxPageSize?: number;
    maxSortFields?: number;
    allowedSources?: Iterable<string>;
    sources?: Record<string, string | PostgreSqlSourceDefinition>;
    metadataCacheTtlMs?: number;
    restrictToDefaultSchema?: boolean;
    allowUnfilteredUpdate?: boolean;
    allowUnfilteredDelete?: boolean;
    /**
     * Run each mutation in its own Prisma interactive transaction at this
     * isolation level. Requires `client.$transaction`.
     */
    mutationIsolationLevel?: PostgreSqlIsolationLevel;
    /** Prisma transaction `timeout` (ms) used with `mutationIsolationLevel`. */
    transactionTimeoutMs?: number;
}
