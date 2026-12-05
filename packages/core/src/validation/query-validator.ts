import type { NqpExpression, NqpQuery } from "../types/core.js";

export interface ValidationResult {
    valid: boolean;
    errors: string[];
}

export interface NqpQueryValidationOptions {
    maxPageSize?: number;
    maxSortFields?: number;
    maxDepth?: number;
    supportedVersions?: readonly string[];
}

const comparisonOperators = new Set([
    "eq", "neq", "gt", "gte", "lt", "lte",
    "contains", "startsWith", "endsWith"
]);

const membershipOperators = new Set(["in", "notIn"]);

const unaryOperators = new Set([
    "isNull", "isNotNull", "lower", "upper"
]);

export function validateQuery(
    query: NqpQuery,
    options: NqpQueryValidationOptions = {}
): ValidationResult {
    const errors: string[] = [];
    const maxPageSize = options.maxPageSize ?? 100;
    const maxSortFields = options.maxSortFields ?? 10;

    if (
        query.version !== undefined &&
        !(options.supportedVersions ?? ["0.1", "1.0"]).includes(query.version)
    ) {
        errors.push(`unsupported protocol version: ${query.version}`);
    }

    if (
        query.page &&
        (
            !Number.isInteger(query.page.limit) ||
            query.page.limit < 1 ||
            query.page.limit > maxPageSize
        )
    ) {
        errors.push("page.limit is outside the allowed range");
    }

    if (
        query.page?.offset !== undefined &&
        (
            !Number.isInteger(query.page.offset) ||
            query.page.offset < 0
        )
    ) {
        errors.push("page.offset must be a non-negative integer");
    }

    if (query.sort && query.sort.length > maxSortFields) {
        errors.push("sort exceeds the configured maximum");
    }

    if (query.select?.some(field => !field || typeof field !== "string")) {
        errors.push("select contains an invalid field");
    }

    if (query.groupBy?.some(group => !group.fields.length)) {
        errors.push("groupBy requires fields");
    }

    const validateExpression = (value: unknown, depth = 0): void => {
        if (depth > (options.maxDepth ?? 20)) {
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
        const operands = (value as Record<string, unknown>)[operator];

        if (operator === "and" || operator === "or") {
            if (!Array.isArray(operands) || operands.length === 0) {
                errors.push(`${operator} requires at least one expression`);
                return;
            }

            for (const item of operands) {
                validateExpression(item, depth + 1);
            }

            return;
        }

        if (operator === "not") {
            validateExpression(operands, depth + 1);
            return;
        }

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

        errors.push(`unknown filter operator: ${operator}`);
    };

    if (query.filter) {
        validateExpression(query.filter as NqpExpression);
    }

    return {
        valid: errors.length === 0,
        errors
    };
}
