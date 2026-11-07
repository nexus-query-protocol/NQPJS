
/* ============================================================
 * Core Types
 * ============================================================ */

export type NqpPrimitive = string | number | boolean | null;

export type NqpFieldValue =
    | NqpPrimitive
    | NqpPrimitive[];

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
}

export interface NqpQueryPlan {
    steps: {
        operation: string;
        description: string;
        estimatedCost: number;
    }[];

    estimatedCost: number;
}


/* ============================================================
 * Field Expression Builder
 * ============================================================ */

export const field = (name: string) => new NqpField(name);

export class NqpField {

    constructor(
        public readonly name: string
    ) {}

    eq(value: NqpFieldValue): NqpExpression {
        return { eq: [this.name, value] };
    }

    neq(value: NqpFieldValue): NqpExpression {
        return { neq: [this.name, value] };
    }

    gt(value: NqpFieldValue): NqpExpression {
        return { gt: [this.name, value] };
    }

    gte(value: NqpFieldValue): NqpExpression {
        return { gte: [this.name, value] };
    }

    lt(value: NqpFieldValue): NqpExpression {
        return { lt: [this.name, value] };
    }

    lte(value: NqpFieldValue): NqpExpression {
        return { lte: [this.name, value] };
    }

    isNull(): NqpExpression {
        return { isNull: [this.name] };
    }

    isNotNull(): NqpExpression {
        return { isNotNull: [this.name] };
    }

    contains(value: NqpFieldValue): NqpExpression {
        return { contains: [this.name, value] };
    }

    startsWith(value: NqpFieldValue): NqpExpression {
        return { startsWith: [this.name, value] };
    }

    endsWith(value: NqpFieldValue): NqpExpression {
        return { endsWith: [this.name, value] };
    }

    lower(): NqpExpression {
        return { lower: [this.name] };
    }

    upper(): NqpExpression {
        return { upper: [this.name] };
    }

    in(values: NqpFieldValue[]): NqpExpression {
        return { in: [this.name, values] };
    }

    notIn(values: NqpFieldValue[]): NqpExpression {
        return { notIn: [this.name, values] };
    }
}


/* ============================================================
 * Logical Expression Helpers
 * ============================================================ */

export const and = (...expressions: NqpExpression[]): NqpExpression => ({
    and: expressions
});

export const or = (...expressions: NqpExpression[]): NqpExpression => ({
    or: expressions
});

export const not = (expression: NqpExpression): NqpExpression => ({
    not: expression
});


/* ============================================================
 * Query Builder
 * ============================================================ */

export class NqpQueryBuilder<T extends object = Record<string, unknown>> {

    private document: NqpQuery = {
        version: "1.0"
    };

    select(...fields: (keyof T & string)[]): this {
        this.document.select = [...fields];

        return this;
    }

    where(expression: NqpExpression): this {
        this.document.filter = expression;

        return this;
    }

    orderBy(
        field: keyof T & string,
        direction: "asc" | "desc" = "asc"
    ): this {
        (this.document.sort ??= []).push({
            field,
            direction
        });

        return this;
    }

    page(limit: number, offset = 0): this {
        this.document.page = {
            limit,
            offset
        };

        return this;
    }

    after(cursor: string, limit = 20): this {
        this.document.page = {
            limit,
            after: cursor
        };

        return this;
    }

    before(cursor: string, limit = 20): this {
        this.document.page = {
            limit,
            before: cursor
        };

        return this;
    }

    take(limit: number): this {
        return this.page(
            limit,
            this.document.page?.offset ?? 0
        );
    }

    skip(offset: number): this {
        return this.page(
            this.document.page?.limit ?? 20,
            offset
        );
    }

    count(value = true): this {
        this.document.count = value;

        return this;
    }

    distinct(...fields: (keyof T & string)[]): this {
        this.document.distinct = [...fields];

        return this;
    }

    aggregate(
        field: keyof T & string,
        fn: NqpAggregateFunction,
        alias?: string
    ): this {
        (this.document.aggregate ??= []).push({
            field,
            function: fn,
            ...(alias ? { alias } : {})
        });

        return this;
    }

    groupBy(...fields: (keyof T & string)[]): this {
        (this.document.groupBy ??= []).push({
            fields: [...fields]
        });

        return this;
    }

    build(): NqpQuery {
        return structuredClone(this.document);
    }
}

export const query = <
    T extends object = Record<string, unknown>
>(): NqpQueryBuilder<T> => new NqpQueryBuilder<T>();


/* ============================================================
 * Query Validation
 * ============================================================ */

export interface ValidationResult {
    valid: boolean;
    errors: string[];
}

export function validateQuery(
    query: NqpQuery,
    opts: {
        maxPageSize?: number;
        maxSortFields?: number;
        maxDepth?: number;
        supportedVersions?: readonly string[];
    } = {}
): ValidationResult {

    const errors: string[] = [];

    const maxPage = opts.maxPageSize ?? 100;
    const maxSort = opts.maxSortFields ?? 10;

    // Validate protocol version.
    if (
        query.version !== undefined &&
        !(opts.supportedVersions ?? ["0.1", "1.0"]).includes(query.version)
    ) {
        errors.push(`unsupported protocol version: ${query.version}`);
    }

    // Validate pagination.
    if (
        query.page &&
        (
            !Number.isInteger(query.page.limit) ||
            query.page.limit < 1 ||
            query.page.limit > maxPage
        )
    ) {
        errors.push("page.limit is outside the allowed range");
    }

    if (
        query.page &&
        query.page.offset !== undefined &&
        (
            !Number.isInteger(query.page.offset) ||
            query.page.offset < 0
        )
    ) {
        errors.push("page.offset must be a non-negative integer");
    }

    // Validate sorting.
    if (query.sort && query.sort.length > maxSort) {
        errors.push("sort exceeds the configured maximum");
    }

    // Validate selected fields.
    if (query.select?.some(field => !field || typeof field !== "string")) {
        errors.push("select contains an invalid field");
    }

    // Validate grouping.
    if (query.groupBy?.some(group => !group.fields.length)) {
        errors.push("groupBy requires fields");
    }

    // Supported operators.
    const comparisonOperators = new Set([
        "eq",
        "neq",
        "gt",
        "gte",
        "lt",
        "lte",
        "contains",
        "startsWith",
        "endsWith"
    ]);

    const membershipOperators = new Set([
        "in",
        "notIn"
    ]);

    const unaryOperators = new Set([
        "isNull",
        "isNotNull",
        "lower",
        "upper"
    ]);

    // Recursive expression validator.
    const expression = (
        value: unknown,
        depth = 0
    ): void => {

        if (depth > (opts.maxDepth ?? 20)) {
            errors.push("expression depth exceeded");
            return;
        }

        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            errors.push("filter expression must be an object");
            return;
        }

        const keys = Object.keys(value);

        if (keys.length !== 1) {
            errors.push("filter expression must contain exactly one operator");
            return;
        }

        const operator = keys[0];
        const operands = (value as any)[operator];

        // Logical operators.
        if (operator === "and" || operator === "or") {

            if (!Array.isArray(operands) || operands.length === 0) {
                errors.push(`${operator} requires at least one expression`);
                return;
            }

            for (const item of operands) {
                expression(item, depth + 1);
            }

            return;
        }

        // NOT operator.
        if (operator === "not") {
            expression(operands, depth + 1);
            return;
        }

        // Comparison operators.
        if (comparisonOperators.has(operator)) {

            if (
                !Array.isArray(operands) ||
                operands.length !== 2 ||
                typeof operands[0] !== "string" ||
                !operands[0]
            ) {
                errors.push(`${operator} requires a field and value`);
            }

            return;
        }

        // Membership operators.
        if (membershipOperators.has(operator)) {

            if (
                !Array.isArray(operands) ||
                operands.length !== 2 ||
                typeof operands[0] !== "string" ||
                !operands[0] ||
                !Array.isArray(operands[1])
            ) {
                errors.push(`${operator} requires a field and value array`);
            }

            return;
        }

        // Unary operators.
        if (unaryOperators.has(operator)) {

            if (
                !Array.isArray(operands) ||
                operands.length !== 1 ||
                typeof operands[0] !== "string" ||
                !operands[0]
            ) {
                errors.push(`${operator} requires one field`);
            }

            return;
        }

        // Unknown operator.
        errors.push(`unknown filter operator: ${operator}`);
    };

    if (query.filter) {
        expression(query.filter);
    }

    return {
        valid: errors.length === 0,
        errors
    };
}


/* ============================================================
 * Canonical JSON
 * ============================================================ */

export function canonicalJson(value: unknown): string {

    const normalize = (value: any): any => {

        if (Array.isArray(value)) {
            return value.map(normalize);
        }

        if (
            value &&
            typeof value === "object" &&
            !(value instanceof Date)
        ) {
            return Object.fromEntries(
                Object.keys(value)
                    .sort()
                    .map(key => [
                        key,
                        normalize(value[key])
                    ])
            );
        }

        return value;
    };

    return JSON.stringify(normalize(value));
}


/* ============================================================
 * Query Cost Estimation
 * ============================================================ */

export function estimateQueryCost(
    query: NqpQuery,
    estimatedRows: number
): {
    score: number;
    estimatedRows: number;
    reasons: string[];
    requiresDistributedExecution: boolean;
} {

    let score = Math.max(1, estimatedRows / 10000);

    const reasons: string[] = [];

    if (query.filter) {
        score += 2;
        reasons.push("filter");
    }

    if (query.sort?.length) {
        score += query.sort.length * 5;
        reasons.push("sort");
    }

    if (query.groupBy?.length) {
        score += query.groupBy.length * 15;
        reasons.push("groupBy");
    }

    if (query.aggregate?.length) {
        score += query.aggregate.length * 8;
        reasons.push("aggregate");
    }

    const distributed =
        estimatedRows >= 1_000_000 ||
        (query.groupBy?.length ?? 0) > 1;

    if (distributed) {
        reasons.push("distributed execution may be beneficial");
    }

    return {
        score,
        estimatedRows: Math.min(
            estimatedRows,
            query.page?.limit ?? estimatedRows
        ),
        reasons,
        requiresDistributedExecution: distributed
    };
}


/* ============================================================
 * AI Query Constraints
 * ============================================================ */

export interface NqpAiQueryConstraints {
    maxComplexityScore?: number;
    maxResultItems?: number;
    allowedFields?: string[];
    allowedOperators?: string[];
    requireFilter?: boolean;
    allowAggregation?: boolean;
    allowFederation?: boolean;
}

export function validateAiConstraints(
    query: NqpQuery,
    constraints: NqpAiQueryConstraints
): string[] {

    const errors: string[] = [];

    if (constraints.requireFilter && !query.filter) {
        errors.push("security.ai.filterRequired");
    }

    if (
        constraints.allowAggregation === false &&
        (query.aggregate?.length ?? 0) > 0
    ) {
        errors.push("security.ai.aggregationDenied");
    }

    if (
        constraints.maxResultItems !== undefined &&
        (query.page?.limit ?? 0) > constraints.maxResultItems
    ) {
        errors.push("security.ai.resultLimit");
    }

    if (constraints.allowedFields) {

        const fields = [
            ...(query.select ?? []),
            ...(query.sort?.map(item => item.field) ?? []),
            ...(query.distinct ?? []),
            ...(query.aggregate?.map(item => item.field) ?? []),
            ...(query.groupBy?.flatMap(group => group.fields) ?? [])
        ];

        for (const field of fields) {

            if (!constraints.allowedFields.includes(field)) {
                errors.push(`security.ai.fieldDenied:${field}`);
            }
        }
    }

    return errors;
}


/* ============================================================
 * Batch Operations
 * ============================================================ */

export interface NqpBatchRequest {
    queries: NqpQuery[];
    atomic?: boolean;
}

export interface NqpBatchResponse {
    results: Array<{
        index: number;
        success: boolean;
        data?: unknown;
        error?: {
            code: string;
            message: string;
        };
    }>;
}


/* ============================================================
 * Federation
 * ============================================================ */

export interface NqpFederatedSource {
    name: string;
    resource: string;
    endpoint: string;
    priority?: number;
}

export type NqpFederationMerge =
    | "concatenate"
    | "union"
    | "sortAndMerge"
    | "aggregate";

export interface NqpFederatedQuery {
    sources: NqpFederatedSource[];
    query: NqpQuery;
    merge: NqpFederationMerge;
}


/* ============================================================
 * Subscriptions
 * ============================================================ */

export interface NqpSubscriptionOptions {
    pollIntervalMs?: number;
    sendInitialResult?: boolean;
    includeDeletes?: boolean;
}

export interface NqpSubscriptionRequest {
    query: NqpQuery;
    options?: NqpSubscriptionOptions;
}


/* ============================================================
 * Distributed Execution
 * ============================================================ */

export interface NqpExecutionFragment {
    id: string;
    target: string;
    query: NqpQuery;
    dependencies?: string[];
}

export interface NqpDistributedPlan {
    fragments: NqpExecutionFragment[];
    estimate: ReturnType<typeof estimateQueryCost>;
}


/* ============================================================
 * Conformance Testing
 * ============================================================ */

export type NqpConformanceCategory =
    | "valid"
    | "invalid"
    | "planning-valid"
    | "planning-invalid";

export interface NqpConformanceCase {
    category: NqpConformanceCategory;
    description?: string;
    query: NqpQuery;
    capabilities?: Partial<NqpProviderCapabilities>;
}

export interface NqpConformanceResult {
    category: NqpConformanceCategory;
    passed: boolean;
    errors: string[];
}


/* ============================================================
 * Default Provider Capabilities
 * ============================================================ */

export const nqpCoreProviderCapabilities: NqpProviderCapabilities = {

    comparisonOperators: [
        "eq",
        "neq",
        "gt",
        "gte",
        "lt",
        "lte"
    ],

    logicalOperators: [
        "and",
        "or",
        "not"
    ],

    functions: [
        "contains",
        "startsWith",
        "endsWith",
        "lower",
        "upper"
    ],

    aggregateFunctions: [
        "count",
        "countDistinct",
        "sum",
        "min",
        "max",
        "avg"
    ],

    supportsCount: true,
    supportsDistinct: true,
    supportsGroupBy: true,

    supportsCursorPagination: false,
    supportsBatch: false,
    supportsSubscriptions: false,
    supportsFederation: false
};


/* ============================================================
 * Conformance Evaluation
 * ============================================================ */

export function evaluateConformanceCase(
    testCase: NqpConformanceCase,
    providerCapabilities: NqpProviderCapabilities =
        nqpCoreProviderCapabilities
): NqpConformanceResult {

    const validation = validateQuery(testCase.query);

    if (testCase.category === "invalid") {

        return {
            category: testCase.category,
            passed: !validation.valid,
            errors: validation.valid
                ? ["query was expected to fail protocol validation"]
                : []
        };
    }

    if (!validation.valid) {

        return {
            category: testCase.category,
            passed: false,
            errors: validation.errors
        };
    }

    if (testCase.category === "valid") {

        return {
            category: testCase.category,
            passed: true,
            errors: []
        };
    }

    const capabilities = {
        ...providerCapabilities,
        ...testCase.capabilities
    };

    const unsupported = unsupportedQueryCapabilities(
        testCase.query,
        capabilities
    );

    const expectsSupport =
        testCase.category === "planning-valid";

    return {
        category: testCase.category,

        passed: expectsSupport
            ? unsupported.length === 0
            : unsupported.length > 0,

        errors: expectsSupport
            ? unsupported
            : unsupported.length
                ? []
                : ["query was expected to be rejected by provider capabilities"]
    };
}


/* ============================================================
 * Unsupported Capability Detection
 * ============================================================ */

function unsupportedQueryCapabilities(
    query: NqpQuery,
    capabilities: NqpProviderCapabilities
): string[] {

    const unsupported: string[] = [];

    if (query.count && !capabilities.supportsCount) {
        unsupported.push("provider does not support count");
    }

    if (query.distinct?.length && !capabilities.supportsDistinct) {
        unsupported.push("provider does not support distinct");
    }

    if (query.groupBy?.length && !capabilities.supportsGroupBy) {
        unsupported.push("provider does not support groupBy");
    }

    if (
        (
            query.page?.after !== undefined ||
            query.page?.before !== undefined
        ) &&
        !capabilities.supportsCursorPagination
    ) {
        unsupported.push("provider does not support cursor pagination");
    }

    for (const aggregate of query.aggregate ?? []) {

        if (
            !capabilities.aggregateFunctions.includes(
                aggregate.function
            )
        ) {
            unsupported.push(
                `provider does not support aggregate ${aggregate.function}`
            );
        }
    }

    if (query.filter) {
        collectUnsupportedOperators(
            query.filter,
            capabilities,
            unsupported
        );
    }

    return [...new Set(unsupported)];
}


/* ============================================================
 * Unsupported Operator Collection
 * ============================================================ */

function collectUnsupportedOperators(
    expression: NqpExpression,
    capabilities: NqpProviderCapabilities,
    unsupported: string[]
): void {

    const operator = Object.keys(expression)[0];
    const operands = (expression as any)[operator];

    // Logical operators.
    if (operator === "and" || operator === "or") {

        if (!capabilities.logicalOperators.includes(operator)) {
            unsupported.push(
                `provider does not support operator ${operator}`
            );
        }

        for (const item of operands) {
            collectUnsupportedOperators(
                item,
                capabilities,
                unsupported
            );
        }

        return;
    }

    // NOT operator.
    if (operator === "not") {

        if (!capabilities.logicalOperators.includes(operator)) {
            unsupported.push(
                `provider does not support operator ${operator}`
            );
        }

        collectUnsupportedOperators(
            operands,
            capabilities,
            unsupported
        );

        return;
    }

    // Function operators.
    if (
        [
            "contains",
            "startsWith",
            "endsWith",
            "lower",
            "upper"
        ].includes(operator)
    ) {

        if (!capabilities.functions.includes(operator)) {
            unsupported.push(
                `provider does not support function ${operator}`
            );
        }

        return;
    }

    // Comparison operators.
    if (
        !["isNull", "isNotNull", "in", "notIn"].includes(operator) &&
        !capabilities.comparisonOperators.includes(operator)
    ) {
        unsupported.push(
            `provider does not support operator ${operator}`
        );
    }
}
