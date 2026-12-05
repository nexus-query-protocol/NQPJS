import type {
    NqpExpression,
    NqpProviderCapabilities,
    NqpQuery
} from "../types/core.js";
import type { NqpMutation } from "../types/mutations.js";

export const nqpCoreProviderCapabilities: NqpProviderCapabilities = {
    comparisonOperators: [
        "eq", "neq", "gt", "gte", "lt", "lte"
    ],
    logicalOperators: ["and", "or", "not"],
    functions: [
        "contains", "startsWith", "endsWith", "lower", "upper"
    ],
    aggregateFunctions: [
        "count", "countDistinct", "sum", "min", "max", "avg"
    ],
    supportsCount: true,
    supportsDistinct: true,
    supportsGroupBy: true,
    supportsCursorPagination: false,
    supportsBatch: false,
    supportsSubscriptions: false,
    supportsFederation: false,

    // Mutations are opt-in: providers must explicitly declare support.
    supportsInsert: false,
    supportsUpdate: false,
    supportsDelete: false
};

export function unsupportedQueryCapabilities(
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
        if (!capabilities.aggregateFunctions.includes(aggregate.function)) {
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

function collectUnsupportedOperators(
    expression: NqpExpression,
    capabilities: NqpProviderCapabilities,
    unsupported: string[]
): void {
    const operator = Object.keys(expression)[0];
    const operands = (expression as any)[operator];

    if (operator === "and" || operator === "or") {
        if (!capabilities.logicalOperators.includes(operator)) {
            unsupported.push(`provider does not support operator ${operator}`);
        }

        for (const item of operands) {
            collectUnsupportedOperators(item, capabilities, unsupported);
        }

        return;
    }

    if (operator === "not") {
        if (!capabilities.logicalOperators.includes(operator)) {
            unsupported.push(`provider does not support operator ${operator}`);
        }

        collectUnsupportedOperators(operands, capabilities, unsupported);
        return;
    }

    if (
        ["contains", "startsWith", "endsWith", "lower", "upper"]
            .includes(operator)
    ) {
        if (!capabilities.functions.includes(operator)) {
            unsupported.push(`provider does not support function ${operator}`);
        }

        return;
    }

    if (
        !["isNull", "isNotNull", "in", "notIn"].includes(operator) &&
        !capabilities.comparisonOperators.includes(operator)
    ) {
        unsupported.push(`provider does not support operator ${operator}`);
    }
}

/**
 * Check if a mutation is supported by the provider.
 * Returns array of unsupported features, empty if fully supported.
 */
export function unsupportedMutationCapabilities(
    mutation: NqpMutation,
    capabilities: NqpProviderCapabilities
): string[] {
    const unsupported: string[] = [];
    const action = mutation.action;

    switch (action) {
        case "insert":
            if (!capabilities.supportsInsert) {
                unsupported.push("provider does not support INSERT mutations");
            }
            if ((mutation as any).returning && !capabilities.supportsReturningClause) {
                unsupported.push("provider does not support RETURNING clause");
            }
            if ((mutation as any).conflictStrategy) {
                const strategy = (mutation as any).conflictStrategy;
                const supported = capabilities.supportedConflictStrategies ?? ["error"];
                if (!supported.includes(strategy)) {
                    unsupported.push(
                        `provider does not support conflict strategy "${strategy}". ` +
                        `Supported: ${supported.join(", ")}`
                    );
                }
            }
            break;

        case "update":
            if (!capabilities.supportsUpdate) {
                unsupported.push("provider does not support UPDATE mutations");
            }
            if ((mutation as any).filter) {
                collectUnsupportedOperators(
                    (mutation as any).filter,
                    capabilities,
                    unsupported
                );
            }
            if ((mutation as any).returning && !capabilities.supportsReturningClause) {
                unsupported.push("provider does not support RETURNING clause");
            }
            break;

        case "delete":
            if (!capabilities.supportsDelete) {
                unsupported.push("provider does not support DELETE mutations");
            }
            if ((mutation as any).filter) {
                collectUnsupportedOperators(
                    (mutation as any).filter,
                    capabilities,
                    unsupported
                );
            }
            if ((mutation as any).returning && !capabilities.supportsReturningClause) {
                unsupported.push("provider does not support RETURNING clause");
            }
            break;
    }

    return [...new Set(unsupported)];
}
