import type {
    NqpExpression,
    NqpMutation,
    NqpQuery,
} from "@nexus-query/core";

import type { FieldReference } from "./catalog-types.js";

export function collectMutationFieldReferences(
    mutation: NqpMutation,
): FieldReference[] {
    const references: FieldReference[] = [];
    const add = (field: string, path: string) =>
        references.push({ field, path });

    if (mutation.action === "insert") {
        const rows = Array.isArray(mutation.values)
            ? mutation.values
            : [mutation.values];

        rows.forEach((row, index) =>
            Object.keys(row ?? {}).forEach((field) =>
                add(field, `$.values[${index}].${field}`),
            ),
        );

        mutation.conflictFields?.forEach((field, index) =>
            add(field, `$.conflictFields[${index}]`),
        );
    }

    if (mutation.action === "update") {
        Object.keys(mutation.values ?? {}).forEach((field) =>
            add(field, `$.values.${field}`),
        );
    }

    if (mutation.action !== "insert" && mutation.filter) {
        collectExpressionFields(mutation.filter, "$.filter", references);
    }

    mutation.returning?.forEach((field, index) =>
        add(field, `$.returning[${index}]`),
    );

    return references;
}

export function collectFieldReferences(
    query: NqpQuery,
): FieldReference[] {
    const references: FieldReference[] = [];

    query.select?.forEach((field, index) =>
        references.push({
            field,
            path: `$.select[${index}]`,
        }),
    );

    query.sort?.forEach((sort, index) =>
        references.push({
            field: sort.field,
            path: `$.sort[${index}].field`,
            allowAggregateAlias: true,
        }),
    );

    query.distinct?.forEach((field, index) =>
        references.push({
            field,
            path: `$.distinct[${index}]`,
        }),
    );

    query.aggregate?.forEach((aggregate, index) =>
        references.push({
            field: aggregate.field,
            path: `$.aggregate[${index}].field`,
        }),
    );

    query.groupBy?.forEach((group, groupIndex) =>
        group.fields.forEach((field, fieldIndex) =>
            references.push({
                field,
                path: `$.groupBy[${groupIndex}].fields[${fieldIndex}]`,
            }),
        ),
    );

    if (query.filter) {
        collectExpressionFields(query.filter, "$.filter", references);
    }

    return references;
}

function collectExpressionFields(
    expression: NqpExpression,
    path: string,
    references: FieldReference[],
): void {
    const operator = Object.keys(expression)[0] as keyof NqpExpression;
    const operands = (expression as any)[operator];

    if (operator === "and" || operator === "or") {
        operands.forEach((item: NqpExpression, index: number) =>
            collectExpressionFields(
                item,
                `${path}.${operator}[${index}]`,
                references,
            ),
        );
    } else if (operator === "not") {
        collectExpressionFields(
            operands,
            `${path}.not`,
            references,
        );
    } else if (
        Array.isArray(operands) &&
        typeof operands[0] === "string"
    ) {
        references.push({
            field: operands[0],
            path: `${path}.${operator}[0]`,
        });
    }
}
