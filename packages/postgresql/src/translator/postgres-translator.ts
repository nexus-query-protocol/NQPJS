import type { NqpExpression, NqpQuery } from "@nexus-query/core";
import { NqpProtocolError } from "@nexus-query/node";

import { quoteIdentifier, parsePostgreSqlSource } from "../identifiers/postgres-identifier.js";
import type { SqlFragment } from "./sql-fragment.js";

export class NqpPostgreSqlTranslator {
    private parameterIndex = 0;
    private params: unknown[] = [];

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
}
