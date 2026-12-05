import type { NqpExpression, NqpFieldValue, NqpVersion } from "./core.js";

/**
 * Conflict resolution strategy for INSERT operations.
 *
 * - "error": Throw an error if a constraint violation occurs (default)
 * - "ignore": ON CONFLICT DO NOTHING (silently skip if exists)
 * - "update": ON CONFLICT DO UPDATE (upsert: update if exists, insert if new)
 */
export type NqpConflictStrategy = "error" | "ignore" | "update";

/**
 * Strategy for returning values from mutation operations.
 * Controls what data is returned in the mutation response.
 */
export type NqpReturnStrategy = "all" | "keys" | "changes" | "none";

/**
 * INSERT mutation operation.
 * Creates one or more new records.
 *
 * @template T The type of the resource being inserted
 *
 * @example
 * ```json
 * {
 *   "version": "1.0",
 *   "action": "insert",
 *   "resource": "public.customers",
 *   "values": {
 *     "name": "Alice Smith",
 *     "email": "alice@example.com",
 *     "status": "active"
 *   },
 *   "returning": ["id", "created_at"],
 *   "conflictStrategy": "error"
 * }
 * ```
 */
export interface NqpInsert<T extends Record<string, any> = Record<string, any>> {
    /**
     * Protocol version. Must be "1.0" or compatible version.
     */
    version?: NqpVersion;

    /**
     * Action type. Must be "insert" for mutation operations.
     */
    action: "insert";

    /**
     * The resource to insert into. Format: "schema.table" or "table"
     * e.g., "public.customers", "users"
     */
    resource: string;

    /**
     * Single record or array of records to insert.
     * Each record is a partial object of type T.
     * Fields not specified will use database defaults.
     */
    values: Partial<T> | Partial<T>[];

    /**
     * Fields to return from the inserted rows.
     * If omitted, only rowsAffected is returned.
     * Common values: ["id"], ["id", "created_at"]
     */
    returning?: string[];

    /**
     * Strategy for handling constraint violations (e.g., unique constraint).
     * @default "error"
     *
     * - "error": Throw constraint violation error
     * - "ignore": Silently skip violating rows (ON CONFLICT DO NOTHING)
     * - "update": Update existing rows with new values (upsert)
     */
    conflictStrategy?: NqpConflictStrategy;

    /**
     * For upsert operations (conflictStrategy: "update").
     * Specifies which fields should be compared for the unique constraint.
     * If omitted, uses the table's primary unique constraint.
     *
     * @example ["email"] for email-based uniqueness
     */
    conflictFields?: string[];

    /**
     * Optional execution hints or directives.
     * Provider-specific options that affect execution behavior.
     */
    hints?: Record<string, unknown>;
}

/**
 * UPDATE mutation operation.
 * Modifies existing records matching a filter condition.
 *
 * @template T The type of the resource being updated
 *
 * @example
 * ```json
 * {
 *   "version": "1.0",
 *   "action": "update",
 *   "resource": "public.customers",
 *   "filter": {
 *     "and": [
 *       {"eq": ["id", 42]},
 *       {"eq": ["status", "active"]}
 *     ]
 *   },
 *   "values": {
 *     "status": "inactive",
 *     "updated_at": "2026-11-07T15:25:31Z"
 *   },
 *   "returning": ["id", "updated_at"]
 * }
 * ```
 */
export interface NqpUpdate<T extends Record<string, any> = Record<string, any>> {
    /**
     * Protocol version. Must be "1.0" or compatible version.
     */
    version?: NqpVersion;

    /**
     * Action type. Must be "update" for mutation operations.
     */
    action: "update";

    /**
     * The resource to update. Format: "schema.table" or "table"
     */
    resource: string;

    /**
     * Filter expression to select which rows to update.
     * Same format as NqpQuery filter: supports all operators (eq, neq, and, or, etc.)
     * If filter is empty or undefined, returns an error for safety.
     */
    filter: NqpExpression;

    /**
     * Values to set on matched rows.
     * Only specified fields will be updated.
     * Common pattern: {"status": "inactive", "updated_at": "2026-11-07T..."}
     */
    values: Partial<T>;

    /**
     * Fields to return from the updated rows.
     * If omitted, only rowsAffected is returned.
     */
    returning?: string[];

    /**
     * Maximum number of rows to update.
     * If omitted, all matching rows are updated.
     * Use this as a safety mechanism for bulk updates.
     */
    limit?: number;

    /**
     * Strategy for handling constraint violations during update.
     * @default "error"
     */
    conflictStrategy?: NqpConflictStrategy;

    /**
     * Optional execution hints or directives.
     */
    hints?: Record<string, unknown>;
}

/**
 * DELETE mutation operation.
 * Removes records matching a filter condition.
 *
 * @template T The type of the resource being deleted
 *
 * @example
 * ```json
 * {
 *   "version": "1.0",
 *   "action": "delete",
 *   "resource": "public.customers",
 *   "filter": {"eq": ["archived_at", null]},
 *   "returning": ["id", "name"]
 * }
 * ```
 */
export interface NqpDelete<T extends Record<string, any> = Record<string, any>> {
    /**
     * Protocol version. Must be "1.0" or compatible version.
     */
    version?: NqpVersion;

    /**
     * Action type. Must be "delete" for mutation operations.
     */
    action: "delete";

    /**
     * The resource to delete from. Format: "schema.table" or "table"
     */
    resource: string;

    /**
     * Filter expression to select which rows to delete.
     * MUST be provided. Unfiltered deletes are not allowed for safety.
     * Same format as NqpQuery filter.
     */
    filter: NqpExpression;

    /**
     * Fields to return from the deleted rows.
     * If omitted, only rowsAffected is returned.
     * Useful for logging deleted records.
     */
    returning?: string[];

    /**
     * Maximum number of rows to delete.
     * If omitted, all matching rows are deleted.
     * Recommended for safety on potentially large deletes.
     */
    limit?: number;

    /**
     * Optional execution hints or directives.
     */
    hints?: Record<string, unknown>;
}

/**
 * Mutation response returned from INSERT, UPDATE, or DELETE operations.
 *
 * @template T The type of the data returned (if any)
 *
 * @example
 * ```json
 * {
 *   "version": "1.0",
 *   "action": "insert",
 *   "rowsAffected": 1,
 *   "data": [
 *     {
 *       "id": 42,
 *       "created_at": "2026-11-07T15:25:31Z"
 *     }
 *   ]
 * }
 * ```
 */
export interface NqpMutationResponse<T = unknown> {
    /**
     * Protocol version matching the request.
     */
    version: NqpVersion;

    /**
     * The action that was performed.
     */
    action: "insert" | "update" | "delete";

    /**
     * Number of rows affected by the mutation.
     * - INSERT: number of rows inserted (may be 0 if conflictStrategy: "ignore")
     * - UPDATE: number of rows updated
     * - DELETE: number of rows deleted
     */
    rowsAffected: number;

    /**
     * Array of returned rows (if returning was specified in the mutation).
     * Each object contains only the fields requested in the "returning" array.
     * Empty array if no rows were affected or returning was not specified.
     */
    data: T[];

    /**
     * Optional metadata about the mutation execution.
     * May include timing, query plan info, or other provider-specific data.
     */
    meta?: Record<string, unknown>;
}

/**
 * Union type of all mutation operations.
 * Useful for handlers that accept any mutation type.
 */
export type NqpMutation<T extends Record<string, any> = Record<string, any>> =
    | NqpInsert<T>
    | NqpUpdate<T>
    | NqpDelete<T>;

/**
 * Type guard to check if a value is an NqpInsert mutation.
 */
export function isNqpInsert<T extends Record<string, any>>(
    mutation: unknown,
): mutation is NqpInsert<T> {
    return typeof mutation === "object" && mutation !== null && (mutation as any).action === "insert";
}

/**
 * Type guard to check if a value is an NqpUpdate mutation.
 */
export function isNqpUpdate<T extends Record<string, any>>(
    mutation: unknown,
): mutation is NqpUpdate<T> {
    return typeof mutation === "object" && mutation !== null && (mutation as any).action === "update";
}

/**
 * Type guard to check if a value is an NqpDelete mutation.
 */
export function isNqpDelete<T extends Record<string, any>>(
    mutation: unknown,
): mutation is NqpDelete<T> {
    return typeof mutation === "object" && mutation !== null && (mutation as any).action === "delete";
}

/**
 * Extract action type from a mutation.
 * Returns the action string or undefined if not a mutation.
 */
export function getMutationAction(mutation: unknown): "insert" | "update" | "delete" | undefined {
    if (typeof mutation === "object" && mutation !== null) {
        const action = (mutation as any).action;
        if (action === "insert" || action === "update" || action === "delete") {
            return action;
        }
    }
    return undefined;
}
