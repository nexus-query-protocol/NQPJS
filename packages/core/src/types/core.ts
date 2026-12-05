/** Primitive values supported by NQP filters. */
export type NqpPrimitive = string | number | boolean | null;

export type NqpFieldValue = NqpPrimitive | NqpPrimitive[];

export type NqpVersion = "1.0" | (string & {});

export type NqpExpression =
    | { eq: [string, NqpFieldValue] }
    | { neq: [string, NqpFieldValue] }
    | { gt: [string, NqpFieldValue] }
    | { gte: [string, NqpFieldValue] }
    | { lt: [string, NqpFieldValue] }
    | { lte: [string, NqpFieldValue] }
    | { isNull: [string] }
    | { isNotNull: [string] }
    | { contains: [string, NqpFieldValue] }
    | { startsWith: [string, NqpFieldValue] }
    | { endsWith: [string, NqpFieldValue] }
    | { lower: [string] }
    | { upper: [string] }
    | { in: [string, NqpFieldValue[]] }
    | { notIn: [string, NqpFieldValue[]] }
    | { and: NqpExpression[] }
    | { or: NqpExpression[] }
    | { not: NqpExpression };

export interface NqpSort {
    field: string;
    direction?: "asc" | "desc";
}

export interface NqpPage {
    limit: number;
    offset?: number;
    after?: string;
    before?: string;
}

export type NqpAggregateFunction =
    | "count"
    | "countDistinct"
    | "sum"
    | "min"
    | "max"
    | "avg";

export interface NqpAggregate {
    field: string;
    function: NqpAggregateFunction;
    alias?: string;
}

export interface NqpGroupBy {
    fields: string[];
}

export interface NqpQuery {
    version?: NqpVersion;
    select?: string[];
    filter?: NqpExpression;
    sort?: NqpSort[];
    page?: NqpPage;
    count?: boolean;
    distinct?: string[];
    aggregate?: NqpAggregate[];
    groupBy?: NqpGroupBy[];
}

export interface NqpPageInfo {
    limit: number;
    offset: number;
    totalCount: number;
    nextCursor?: string;
    previousCursor?: string;
}

export interface NqpResponse<T = unknown> {
    version: NqpVersion;
    data: T[];
    page?: NqpPageInfo;
    meta?: Record<string, unknown>;
}

export interface NqpError {
    version: NqpVersion;
    error: {
        code: string;
        message: string;
        details?: unknown;
    };
}

export interface NqpFieldMetadata {
    name: string;
    type: string;
    nullable: boolean;
    selectable?: boolean;
    filterable?: boolean;
    sortable?: boolean;
}

export interface NqpResourceMetadata {
    name: string;
    fields: NqpFieldMetadata[];
}

export interface NqpCapabilities {
    version: NqpVersion;
    operators: {
        comparison: string[];
        logical: string[];
        nullChecks: string[];
        functions: string[];
    };
    limits: {
        maxPageSize: number;
        maxSortFields: number;
    };
    features?: Record<string, boolean>;
}

export interface NqpProviderCapabilities {
    comparisonOperators: string[];
    logicalOperators: string[];
    functions: string[];
    aggregateFunctions: string[];
    supportsCount: boolean;
    supportsDistinct: boolean;
    supportsGroupBy: boolean;
    supportsCursorPagination?: boolean;
    supportsBatch?: boolean;
    supportsSubscriptions?: boolean;
    supportsFederation?: boolean;

    // Mutation support flags
    supportsInsert?: boolean;
    supportsUpdate?: boolean;
    supportsDelete?: boolean;

    // Conflict resolution strategies supported
    supportedConflictStrategies?: Array<"error" | "ignore" | "update">;

    // Transaction support
    supportsTransactions?: boolean;

    // Batch mutations
    supportsBatchMutations?: boolean;

    // Change tracking / RETURNING clause
    supportsReturningClause?: boolean;

    // Maximum constraints
    maxMutationBatchSize?: number;
    maxMutationFields?: number;
}

export interface NqpQueryPlan {
    steps: {
        operation: string;
        description: string;
        estimatedCost: number;
    }[];
    estimatedCost: number;
}
