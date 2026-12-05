import type {
    NqpDelete,
    NqpExpression,
    NqpInsert,
    NqpQuery,
    NqpUpdate,
} from "@nexus-query/core";
import { NqpProtocolError } from "@nexus-query/node";

import { quoteIdentifier, parsePostgreSqlSource } from "../identifiers/postgres-identifier.js";
import type { SqlFragment } from "./sql-fragment.js";

export interface NqpPostgreSqlMutationOptions {
    /** Allow UPDATE without a filter. Defense in depth; off by default. */
    allowUnfilteredUpdate?: boolean;
    /** Allow DELETE without a filter. Defense in depth; off by default. */
    allowUnfilteredDelete?: boolean;
}

function invalid(code: string, message: string): NqpProtocolError {
    return new NqpProtocolError(code, message, 400);
}

export class NqpPostgreSqlTranslator {
    private parameterIndex = 0;
    private params: unknown[] = [];

    constructor(
        private readonly mutationOptions: NqpPostgreSqlMutationOptions = {},
    ) {}

    private value(value: unknown): string {
        this.params.push(value);
        return `$${++this.parameterIndex}`;
    }

    expression(expression: NqpExpression): string {
        const operator = Object.keys(expression)[0] as keyof NqpExpression;
        const operands = (expression as any)[operator];

        switch (operator) {
            case "eq":
                return `${quoteIdentifier(operands[0])} = ${this.value(operands[1])}`;

            case "neq":
                return `${quoteIdentifier(operands[0])} <> ${this.value(operands[1])}`;

            case "gt":
                return `${quoteIdentifier(operands[0])} > ${this.value(operands[1])}`;

            case "gte":
                return `${quoteIdentifier(operands[0])} >= ${this.value(operands[1])}`;

            case "lt":
                return `${quoteIdentifier(operands[0])} < ${this.value(operands[1])}`;

            case "lte":
                return `${quoteIdentifier(operands[0])} <= ${this.value(operands[1])}`;

            case "isNull":
                return `${quoteIdentifier(operands[0])} IS NULL`;

            case "isNotNull":
                return `${quoteIdentifier(operands[0])} IS NOT NULL`;

            case "contains":
                return `${quoteIdentifier(operands[0])} ILIKE '%' || ${this.value(operands[1])} || '%'`;

            case "startsWith":
                return `${quoteIdentifier(operands[0])} ILIKE ${this.value(operands[1])} || '%'`;

            case "endsWith":
                return `${quoteIdentifier(operands[0])} ILIKE '%' || ${this.value(operands[1])}`;

            case "in":
                return `${quoteIdentifier(operands[0])} IN (${operands[1]
                    .map((item: unknown) => this.value(item))
                    .join(", ")})`;

            case "notIn":
                return `${quoteIdentifier(operands[0])} NOT IN (${operands[1]
                    .map((item: unknown) => this.value(item))
                    .join(", ")})`;

            case "lower":
                return `LOWER(${quoteIdentifier(operands[0])})`;

            case "upper":
                return `UPPER(${quoteIdentifier(operands[0])})`;

            case "and":
                return `(${operands
                    .map((item: NqpExpression) => this.expression(item))
                    .join(" AND ")})`;

            case "or":
                return `(${operands
                    .map((item: NqpExpression) => this.expression(item))
                    .join(" OR ")})`;

            case "not":
                return `(NOT ${this.expression(operands)})`;

            default:
                throw new NqpProtocolError(
                    "query.unsupportedOperator",
                    `Unsupported operator ${String(operator)}`,
                    400,
                );
        }
    }

    translate(
        query: NqpQuery,
        source: string,
        defaultSchema = "public",
    ): SqlFragment {
        this.parameterIndex = 0;
        this.params = [];

        const [schema, object] = parsePostgreSqlSource(
            source,
            defaultSchema,
        );

        const select = query.select?.length
            ? query.select.map(quoteIdentifier)
            : ["*"];

        const columns =
            query.groupBy?.flatMap((group) => group.fields) ?? [];

        const aggregates = query.aggregate ?? [];
        const groupColumns = columns.map(quoteIdentifier);

        const aggregateSql = aggregates.map((aggregate) => {
            const expression =
                aggregate.function === "count"
                    ? `COUNT(${quoteIdentifier(aggregate.field)})`
                    : aggregate.function === "countDistinct"
                      ? `COUNT(DISTINCT ${quoteIdentifier(aggregate.field)})`
                      : `${aggregate.function.toUpperCase()}(${quoteIdentifier(aggregate.field)})`;

            return `${expression}${
                aggregate.alias
                    ? ` AS ${quoteIdentifier(aggregate.alias)}`
                    : ""
            }`;
        });

        const projection = [...select, ...aggregateSql].join(", ");

        let sql = `SELECT ${
            query.distinct?.length ? "DISTINCT " : ""
        }${projection} FROM ${quoteIdentifier(schema)}.${quoteIdentifier(object)}`;

        if (query.filter) {
            sql += ` WHERE ${this.expression(query.filter)}`;
        }

        if (groupColumns.length) {
            sql += ` GROUP BY ${groupColumns.join(", ")}`;
        }

        if (query.sort?.length) {
            sql += ` ORDER BY ${query.sort
                .map(
                    (sort) =>
                        `${quoteIdentifier(sort.field)} ${(sort.direction ?? "asc").toUpperCase()}`,
                )
                .join(", ")}`;
        }

        if (query.page?.limit !== undefined) {
            sql += ` LIMIT ${query.page.limit}`;
        }

        if (query.page?.offset !== undefined) {
            sql += ` OFFSET ${query.page.offset}`;
        }

        return {
            text: sql,
            params: [...this.params],
        };
    }

    translateInsert(
        mutation: NqpInsert,
        source: string,
        defaultSchema = "public",
    ): SqlFragment {
        const table = this.startMutation(mutation, "insert", source, defaultSchema);

        const rows = Array.isArray(mutation.values)
            ? mutation.values
            : [mutation.values];

        if (rows.length === 0) {
            throw invalid("mutation.emptyValues", "INSERT requires at least one row");
        }

        const columns: string[] = [];
        for (const row of rows) {
            if (typeof row !== "object" || row === null || Array.isArray(row)) {
                throw invalid("mutation.invalidValues", "INSERT rows must be objects");
            }

            for (const [column, value] of Object.entries(row)) {
                if (value !== undefined && !columns.includes(column)) {
                    columns.push(column);
                }
            }
        }

        if (columns.length === 0) {
            throw invalid("mutation.emptyValues", "INSERT requires at least one column");
        }

        const quotedColumns = columns.map(quoteIdentifier);
        const tuples = rows.map((row) => {
            const record = row as Record<string, unknown>;
            return `(${columns
                .map((column) =>
                    record[column] === undefined
                        ? "DEFAULT"
                        : this.value(record[column]),
                )
                .join(", ")})`;
        });

        return this.finish(
            `INSERT INTO ${table} (${quotedColumns.join(", ")}) VALUES ${tuples.join(", ")}` +
                this.conflictClause(mutation, columns) +
                this.returningClause(mutation.returning),
        );
    }

    translateUpdate(
        mutation: NqpUpdate,
        source: string,
        defaultSchema = "public",
    ): SqlFragment {
        const table = this.startMutation(mutation, "update", source, defaultSchema);

        if (mutation.conflictStrategy && mutation.conflictStrategy !== "error") {
            throw invalid(
                "mutation.unsupportedConflictStrategy",
                `UPDATE does not support conflictStrategy "${mutation.conflictStrategy}"`,
            );
        }

        const entries = Object.entries(mutation.values ?? {}).filter(
            ([, value]) => value !== undefined,
        );

        if (entries.length === 0) {
            throw invalid("mutation.emptyValues", "UPDATE requires at least one value");
        }

        const assignments = entries.map(
            ([column, value]) => `${quoteIdentifier(column)} = ${this.value(value)}`,
        );

        return this.finish(
            `UPDATE ${table} SET ${assignments.join(", ")}` +
                this.whereClause(
                    table,
                    mutation.filter,
                    mutation.limit,
                    this.mutationOptions.allowUnfilteredUpdate,
                    "UPDATE",
                ) +
                this.returningClause(mutation.returning),
        );
    }

    translateDelete(
        mutation: NqpDelete,
        source: string,
        defaultSchema = "public",
    ): SqlFragment {
        const table = this.startMutation(mutation, "delete", source, defaultSchema);

        return this.finish(
            `DELETE FROM ${table}` +
                this.whereClause(
                    table,
                    mutation.filter,
                    mutation.limit,
                    this.mutationOptions.allowUnfilteredDelete,
                    "DELETE",
                ) +
                this.returningClause(mutation.returning),
        );
    }

    private startMutation(
        mutation: { action: string },
        expected: string,
        source: string,
        defaultSchema: string,
    ): string {
        if (mutation?.action !== expected) {
            throw invalid(
                "mutation.invalidAction",
                `Expected action "${expected}", got "${String(mutation?.action)}"`,
            );
        }

        this.parameterIndex = 0;
        this.params = [];

        const [schema, object] = parsePostgreSqlSource(source, defaultSchema);
        return `${quoteIdentifier(schema)}.${quoteIdentifier(object)}`;
    }

    private finish(text: string): SqlFragment {
        return { text, params: [...this.params] };
    }

    private returningClause(fields?: string[]): string {
        return fields?.length
            ? ` RETURNING ${fields.map(quoteIdentifier).join(", ")}`
            : "";
    }

    // PostgreSQL has no UPDATE/DELETE ... LIMIT, so limited statements target
    // the ctid of a locked subselect. Without ORDER BY the affected rows are
    // arbitrary; ctid is not available on views.
    private whereClause(
        table: string,
        filter: NqpExpression | undefined,
        limit: number | undefined,
        allowUnfiltered: boolean | undefined,
        verb: string,
    ): string {
        if (!filter && !allowUnfiltered) {
            throw invalid(
                "mutation.filterRequired",
                `${verb} requires a filter`,
            );
        }

        const where = filter ? ` WHERE ${this.expression(filter)}` : "";

        if (limit === undefined) {
            return where;
        }

        if (!Number.isInteger(limit) || limit <= 0) {
            throw invalid("mutation.invalidLimit", "limit must be a positive integer");
        }

        return ` WHERE ctid IN (SELECT ctid FROM ${table}${where} LIMIT ${this.value(limit)} FOR UPDATE)`;
    }

    private conflictClause(mutation: NqpInsert, columns: string[]): string {
        const strategy = mutation.conflictStrategy ?? "error";
        const targetFields = mutation.conflictFields ?? [];
        const target = targetFields.length
            ? ` (${targetFields.map(quoteIdentifier).join(", ")})`
            : "";

        switch (strategy) {
            case "error":
                return "";

            case "ignore":
                return ` ON CONFLICT${target} DO NOTHING`;

            case "update": {
                if (!targetFields.length) {
                    throw invalid(
                        "mutation.conflictTargetRequired",
                        'conflictFields is required when conflictStrategy is "update"',
                    );
                }

                const updatable = columns.filter(
                    (column) => !targetFields.includes(column),
                );

                if (updatable.length === 0) {
                    throw invalid(
                        "mutation.nothingToUpdate",
                        "Upsert needs at least one column that is not a conflict field",
                    );
                }

                return ` ON CONFLICT${target} DO UPDATE SET ${updatable
                    .map(
                        (column) =>
                            `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`,
                    )
                    .join(", ")}`;
            }

            default:
                throw invalid(
                    "mutation.unsupportedConflictStrategy",
                    `Unsupported conflictStrategy "${String(strategy)}"`,
                );
        }
    }
}
