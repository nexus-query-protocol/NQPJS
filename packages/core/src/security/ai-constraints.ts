import type { NqpQuery } from "../types/core.js";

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
