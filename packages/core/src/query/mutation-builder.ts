import type { NqpExpression } from "../types/core.js";
import type {
    NqpConflictStrategy,
    NqpDelete,
    NqpInsert,
    NqpUpdate
} from "../types/mutations.js";

type FieldName<T> = keyof T & string;

/**
 * `undefined` is not a protocol value; JSON drops it, so drop it up front.
 * The record is deep-copied so later changes by the caller cannot alter the builder.
 */
function snapshot<R extends object>(record: R): R {
    return structuredClone(
        Object.fromEntries(
            Object.entries(record).filter(([, value]) => value !== undefined)
        )
    ) as R;
}

function requireDefined<V>(value: V | undefined, message: string): V {
    if (value === undefined) {
        throw new Error(message);
    }

    return value;
}

/** Fluent builder for INSERT documents. */
export class NqpInsertBuilder<T extends object = Record<string, unknown>> {
    private rows?: Partial<T>[];
    private returningFields?: string[];
    private strategy?: NqpConflictStrategy;
    private targetFields?: string[];

    constructor(private readonly resource: string) {}

    /** Replaces the rows to insert. Pass an array for a batch insert. */
    values(rows: Partial<T> | Partial<T>[]): this {
        this.rows = (Array.isArray(rows) ? rows : [rows]).map(snapshot);
        return this;
    }

    /** Appends one row to the batch. */
    addRow(row: Partial<T>): this {
        (this.rows ??= []).push(snapshot(row));
        return this;
    }

    returning(...fields: FieldName<T>[]): this {
        this.returningFields = [...fields];
        return this;
    }

    /**
     * Chooses what happens on a constraint violation. `"update"` (upsert)
     * requires the conflict target fields; `"ignore"` accepts them optionally.
     */
    conflictStrategy(
        strategy: NqpConflictStrategy,
        ...conflictFields: FieldName<T>[]
    ): this {
        this.strategy = strategy;
        this.targetFields = conflictFields.length ? [...conflictFields] : undefined;
        return this;
    }

    build(): NqpInsert<T> {
        const rows = requireDefined(
            this.rows,
            "insert() requires values() or addRow()"
        );

        return structuredClone({
            version: "1.0",
            action: "insert",
            resource: this.resource,
            // A single row is sent as an object, several as an array.
            values: rows.length === 1 ? rows[0] : rows,
            ...(this.returningFields && { returning: this.returningFields }),
            ...(this.strategy && { conflictStrategy: this.strategy }),
            ...(this.targetFields && { conflictFields: this.targetFields })
        }) as NqpInsert<T>;
    }
}

/**
 * Fluent builder for UPDATE documents. `where()` and `values()` are required;
 * an update cannot be built without a filter.
 */
export class NqpUpdateBuilder<T extends object = Record<string, unknown>> {
    private changes?: Partial<T>;
    private filter?: NqpExpression;
    private returningFields?: string[];
    private maxRows?: number;

    constructor(private readonly resource: string) {}

    /** Replaces the column values to set. */
    values(changes: Partial<T>): this {
        this.changes = snapshot(changes);
        return this;
    }

    where(expression: NqpExpression): this {
        this.filter = structuredClone(expression);
        return this;
    }

    returning(...fields: FieldName<T>[]): this {
        this.returningFields = [...fields];
        return this;
    }

    /** Caps the number of updated rows. */
    limit(count: number): this {
        this.maxRows = count;
        return this;
    }

    build(): NqpUpdate<T> {
        return structuredClone({
            version: "1.0",
            action: "update",
            resource: this.resource,
            filter: requireDefined(
                this.filter,
                "update() requires where(); unfiltered updates cannot be built"
            ),
            values: requireDefined(this.changes, "update() requires values()"),
            ...(this.returningFields && { returning: this.returningFields }),
            ...(this.maxRows !== undefined && { limit: this.maxRows })
        }) as NqpUpdate<T>;
    }
}

/**
 * Fluent builder for DELETE documents. `where()` is required; a delete
 * cannot be built without a filter.
 */
export class NqpDeleteBuilder<T extends object = Record<string, unknown>> {
    private filter?: NqpExpression;
    private returningFields?: string[];
    private maxRows?: number;

    constructor(private readonly resource: string) {}

    where(expression: NqpExpression): this {
        this.filter = structuredClone(expression);
        return this;
    }

    returning(...fields: FieldName<T>[]): this {
        this.returningFields = [...fields];
        return this;
    }

    /** Caps the number of deleted rows. */
    limit(count: number): this {
        this.maxRows = count;
        return this;
    }

    build(): NqpDelete<T> {
        return structuredClone({
            version: "1.0",
            action: "delete",
            resource: this.resource,
            filter: requireDefined(
                this.filter,
                "deleteFrom() requires where(); unfiltered deletes cannot be built"
            ),
            ...(this.returningFields && { returning: this.returningFields }),
            ...(this.maxRows !== undefined && { limit: this.maxRows })
        }) as NqpDelete<T>;
    }
}

/** Starts an INSERT for `resource` (a source name or `schema.table`). */
export const insert = <T extends object = Record<string, unknown>>(
    resource: string
): NqpInsertBuilder<T> => new NqpInsertBuilder<T>(resource);

/** Starts an UPDATE for `resource`. */
export const update = <T extends object = Record<string, unknown>>(
    resource: string
): NqpUpdateBuilder<T> => new NqpUpdateBuilder<T>(resource);

/** Starts a DELETE for `resource`. Also exported as `delete`. */
export const deleteFrom = <T extends object = Record<string, unknown>>(
    resource: string
): NqpDeleteBuilder<T> => new NqpDeleteBuilder<T>(resource);

export { deleteFrom as delete };
