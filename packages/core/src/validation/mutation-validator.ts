import type { NqpDelete, NqpInsert, NqpUpdate } from "../types/mutations.js";
import type { NqpVersion, NqpExpression } from "../types/core.js";

/**
 * Validation result for a mutation.
 */
export interface MutationValidationResult {
    valid: boolean;
    errors: string[];
}

/**
 * Options for mutation validation.
 */
export interface MutationValidationOptions {
    /**
     * Maximum allowed fields in a single mutation.
     * @default 100
     */
    maxFields?: number;

    /**
     * Maximum allowed rows in a batch mutation.
     * @default 1000
     */
    maxBatchSize?: number;

    /**
     * Maximum nesting depth of the filter expression.
     * @default 10
     */
    maxFilterDepth?: number;

    /**
     * Supported protocol versions.
     * @default ["1.0"]
     */
    supportedVersions?: readonly string[];

    /**
     * Whether to allow unfiltered UPDATE operations.
     * @default false (safe default: require filter)
     */
    allowUnfilteredUpdate?: boolean;

    /**
     * Whether to allow unfiltered DELETE operations.
     * @default false (safe default: require filter)
     */
    allowUnfilteredDelete?: boolean;

    /**
     * Maximum number of returning fields.
     * @default 50
     */
    maxReturningFields?: number;
}

/**
 * Validates an INSERT mutation.
 *
 * Checks:
 * - Resource name is provided and valid
 * - Values are provided and not empty
 * - Values is either a single object or array of objects
 * - Field names are non-empty strings
 * - conflictStrategy is valid if provided
 * - returning fields are valid if provided
 */
export function validateInsert(
    mutation: unknown,
    options: MutationValidationOptions = {},
): MutationValidationResult {
    const errors: string[] = [];
    const insert = mutation as Partial<NqpInsert>;

    // Check basic structure
    if (typeof mutation !== "object" || mutation === null) {
        return {
            valid: false,
            errors: ["INSERT mutation must be an object"],
        };
    }

    if (insert.action !== "insert") {
        errors.push(`Expected action "insert", got "${insert.action}"`);
    }

    // Validate version
    const supportedVersions = options.supportedVersions ?? ["1.0"];
    if (insert.version && !supportedVersions.includes(insert.version)) {
        errors.push(`Unsupported version "${insert.version}". Supported: ${supportedVersions.join(", ")}`);
    }

    // Validate resource
    if (!insert.resource || typeof insert.resource !== "string") {
        errors.push("Resource name must be a non-empty string");
    } else if (!isValidResourceName(insert.resource)) {
        errors.push(`Invalid resource name "${insert.resource}". Expected format: "schema.table" or "table"`);
    }

    // Validate values
    if (!insert.values) {
        errors.push("Values must be provided");
    } else if (Array.isArray(insert.values)) {
        if (insert.values.length === 0) {
            errors.push("Values array cannot be empty");
        } else if (insert.values.length > (options.maxBatchSize ?? 1000)) {
            errors.push(`Too many rows: ${insert.values.length} > ${options.maxBatchSize ?? 1000}`);
        }

        // Validate each row
        insert.values.forEach((row, index) => {
            if (typeof row !== "object" || row === null) {
                errors.push(`Row ${index} must be an object`);
            } else {
                validateRecordFields(row, options, `row ${index}`, errors);
            }
        });
    } else if (typeof insert.values === "object") {
        validateRecordFields(insert.values, options, "values", errors);
    } else {
        errors.push("Values must be an object or array of objects");
    }

    // Validate conflictStrategy
    if (insert.conflictStrategy && !["error", "ignore", "update"].includes(insert.conflictStrategy)) {
        errors.push(`Invalid conflictStrategy "${insert.conflictStrategy}". Must be: error, ignore, or update`);
    }

    if (insert.conflictStrategy === "update" && !insert.conflictFields) {
        errors.push('conflictFields is required when conflictStrategy is "update"');
    }

    // Validate conflictFields
    if (insert.conflictFields) {
        if (!Array.isArray(insert.conflictFields)) {
            errors.push("conflictFields must be an array of field names");
        } else if (insert.conflictFields.length === 0) {
            errors.push("conflictFields cannot be empty");
        } else {
            insert.conflictFields.forEach((field) => {
                if (typeof field !== "string" || field.length === 0) {
                    errors.push("conflictFields must contain non-empty strings");
                }
            });
        }
    }

    // Validate returning
    if (insert.returning) {
        if (!Array.isArray(insert.returning)) {
            errors.push("returning must be an array of field names");
        } else if (insert.returning.length > (options.maxReturningFields ?? 50)) {
            errors.push(`Too many returning fields: ${insert.returning.length} > ${options.maxReturningFields ?? 50}`);
        } else {
            insert.returning.forEach((field) => {
                if (typeof field !== "string" || field.length === 0) {
                    errors.push("returning fields must be non-empty strings");
                }
            });
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Validates an UPDATE mutation.
 *
 * Checks:
 * - Resource name is provided and valid
 * - Filter is provided and valid
 * - Values are provided and not empty
 * - Update is not unfiltered (safety)
 * - limit is positive if provided
 * - returning fields are valid if provided
 */
export function validateUpdate(
    mutation: unknown,
    options: MutationValidationOptions = {},
): MutationValidationResult {
    const errors: string[] = [];
    const update = mutation as Partial<NqpUpdate>;

    // Check basic structure
    if (typeof mutation !== "object" || mutation === null) {
        return {
            valid: false,
            errors: ["UPDATE mutation must be an object"],
        };
    }

    if (update.action !== "update") {
        errors.push(`Expected action "update", got "${update.action}"`);
    }

    // Validate version
    const supportedVersions = options.supportedVersions ?? ["1.0"];
    if (update.version && !supportedVersions.includes(update.version)) {
        errors.push(`Unsupported version "${update.version}". Supported: ${supportedVersions.join(", ")}`);
    }

    // Validate resource
    if (!update.resource || typeof update.resource !== "string") {
        errors.push("Resource name must be a non-empty string");
    } else if (!isValidResourceName(update.resource)) {
        errors.push(`Invalid resource name "${update.resource}"`);
    }

    // Validate filter (must be present for safety)
    if (!update.filter) {
        if (!options.allowUnfilteredUpdate) {
            errors.push(
                "Filter must be provided for UPDATE. " +
                "Unfiltered updates are not allowed for safety. " +
                "Set allowUnfilteredUpdate: true to override.",
            );
        }
    } else {
        validateFilterExpression(update.filter, options, errors);
    }

    // Validate values
    if (!update.values) {
        errors.push("Values must be provided");
    } else if (typeof update.values !== "object") {
        errors.push("Values must be an object");
    } else {
        validateRecordFields(update.values, options, "values", errors);
    }

    // Validate limit
    if (update.limit !== undefined) {
        if (typeof update.limit !== "number" || update.limit <= 0) {
            errors.push("limit must be a positive number");
        }
    }

    // Validate conflictStrategy
    if (update.conflictStrategy && !["error", "ignore", "update"].includes(update.conflictStrategy)) {
        errors.push(`Invalid conflictStrategy "${update.conflictStrategy}"`);
    }

    // Validate returning
    if (update.returning) {
        if (!Array.isArray(update.returning)) {
            errors.push("returning must be an array of field names");
        } else if (update.returning.length > (options.maxReturningFields ?? 50)) {
            errors.push(`Too many returning fields: ${update.returning.length}`);
        } else {
            update.returning.forEach((field) => {
                if (typeof field !== "string" || field.length === 0) {
                    errors.push("returning fields must be non-empty strings");
                }
            });
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Validates a DELETE mutation.
 *
 * Checks:
 * - Resource name is provided and valid
 * - Filter is provided and valid (required for safety)
 * - limit is positive if provided
 * - returning fields are valid if provided
 */
export function validateDelete(
    mutation: unknown,
    options: MutationValidationOptions = {},
): MutationValidationResult {
    const errors: string[] = [];
    const del = mutation as Partial<NqpDelete>;

    // Check basic structure
    if (typeof mutation !== "object" || mutation === null) {
        return {
            valid: false,
            errors: ["DELETE mutation must be an object"],
        };
    }

    if (del.action !== "delete") {
        errors.push(`Expected action "delete", got "${del.action}"`);
    }

    // Validate version
    const supportedVersions = options.supportedVersions ?? ["1.0"];
    if (del.version && !supportedVersions.includes(del.version)) {
        errors.push(`Unsupported version "${del.version}". Supported: ${supportedVersions.join(", ")}`);
    }

    // Validate resource
    if (!del.resource || typeof del.resource !== "string") {
        errors.push("Resource name must be a non-empty string");
    } else if (!isValidResourceName(del.resource)) {
        errors.push(`Invalid resource name "${del.resource}"`);
    }

    // Validate filter (MUST be present for safety)
    if (!del.filter) {
        if (!options.allowUnfilteredDelete) {
            errors.push(
                "Filter must be provided for DELETE. " +
                "Unfiltered deletes are not allowed for safety. " +
                "Set allowUnfilteredDelete: true to override.",
            );
        }
    } else {
        validateFilterExpression(del.filter, options, errors);
    }

    // Validate limit
    if (del.limit !== undefined) {
        if (typeof del.limit !== "number" || del.limit <= 0) {
            errors.push("limit must be a positive number");
        }
    }

    // Validate returning
    if (del.returning) {
        if (!Array.isArray(del.returning)) {
            errors.push("returning must be an array of field names");
        } else if (del.returning.length > (options.maxReturningFields ?? 50)) {
            errors.push(`Too many returning fields: ${del.returning.length}`);
        } else {
            del.returning.forEach((field) => {
                if (typeof field !== "string" || field.length === 0) {
                    errors.push("returning fields must be non-empty strings");
                }
            });
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Helper: Validate a record's fields.
 */
function validateRecordFields(
    record: unknown,
    options: MutationValidationOptions,
    context: string,
    errors: string[],
): void {
    const maxFields = options.maxFields ?? 100;

    if (typeof record !== "object" || record === null || Array.isArray(record)) {
        errors.push(`${context} must be an object`);
        return;
    }

    const fields = Object.keys(record);
    if (fields.length === 0) {
        errors.push(`${context} must contain at least one field`);
    }
    if (fields.length > maxFields) {
        errors.push(`${context}: too many fields (${fields.length} > ${maxFields})`);
    }

    for (const [key, value] of Object.entries(record)) {
        if (!IDENTIFIER_PATTERN.test(key)) {
            errors.push(`${context}: invalid field name "${key}"`);
        }

        const scalar = (item: unknown) =>
            item === null || ["string", "number", "boolean"].includes(typeof item);

        if (!scalar(value) && !(Array.isArray(value) && value.every(scalar))) {
            errors.push(`${context}: field "${key}" must be a scalar or an array of scalars`);
        }
    }
}

const IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * Helper: Validate a filter expression recursively.
 */
function validateFilterExpression(
    expression: NqpExpression,
    options: MutationValidationOptions,
    errors: string[],
    depth = 1,
): void {
    const maxDepth = options.maxFilterDepth ?? 10;
    if (depth > maxDepth) {
        errors.push(`Filter is nested deeper than ${maxDepth} levels`);
        return;
    }

    if (typeof expression !== "object" || expression === null || Array.isArray(expression)) {
        errors.push("Filter must be an object");
        return;
    }

    const keys = Object.keys(expression);
    if (keys.length !== 1) {
        errors.push("Filter expression must have exactly one operator");
        return;
    }

    const operator = keys[0];
    const operands = (expression as any)[operator];

    switch (operator) {
        case "and":
        case "or":
            if (!Array.isArray(operands) || operands.length === 0) {
                errors.push(`${operator} operator requires a non-empty array of expressions`);
            } else {
                for (const operand of operands) {
                    validateFilterExpression(operand, options, errors, depth + 1);
                }
            }
            break;

        case "not":
            validateFilterExpression(operands, options, errors, depth + 1);
            break;

        case "isNull":
        case "isNotNull":
        case "lower":
        case "upper":
            if (!Array.isArray(operands) || operands.length !== 1 || !isFieldName(operands[0])) {
                errors.push(`${operator} requires [field]`);
            }
            break;

        case "eq":
        case "neq":
        case "gt":
        case "gte":
        case "lt":
        case "lte":
        case "contains":
        case "startsWith":
        case "endsWith":
        case "in":
        case "notIn":
            if (!Array.isArray(operands) || operands.length !== 2 || !isFieldName(operands[0])) {
                errors.push(`${operator} requires [field, value]`);
            } else if (
                (operator === "in" || operator === "notIn") &&
                !Array.isArray(operands[1])
            ) {
                errors.push(`${operator} requires an array of values`);
            }
            break;

        default:
            errors.push(`Unknown filter operator: "${operator}"`);
    }
}

function isFieldName(value: unknown): value is string {
    return typeof value === "string" && IDENTIFIER_PATTERN.test(value);
}

/**
 * Helper: Validate resource name format.
 * Accepts "table" or "schema.table"
 */
function isValidResourceName(resource: string): boolean {
    if (typeof resource !== "string" || resource.length === 0) {
        return false;
    }

    // Allow "table" or "schema.table"
    const parts = resource.split(".");
    if (parts.length > 2) {
        return false; // Too many dots
    }

    return parts.every((part) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(part));
}

/**
 * Validates any mutation (INSERT, UPDATE, or DELETE).
 * Routes to the appropriate validator based on action.
 */
export function validateMutation(
    mutation: unknown,
    options: MutationValidationOptions = {},
): MutationValidationResult {
    if (typeof mutation !== "object" || mutation === null) {
        return {
            valid: false,
            errors: ["Mutation must be an object"],
        };
    }

    const action = (mutation as any).action;

    switch (action) {
        case "insert":
            return validateInsert(mutation, options);
        case "update":
            return validateUpdate(mutation, options);
        case "delete":
            return validateDelete(mutation, options);
        default:
            return {
                valid: false,
                errors: [`Unknown mutation action "${action}". Expected: insert, update, or delete`],
            };
    }
}
