import type { NqpQuery } from "../types/core.js";

export interface NqpQueryCostEstimate {
    score: number;
    estimatedRows: number;
    reasons: string[];
    requiresDistributedExecution: boolean;
}

export function estimateQueryCost(
    query: NqpQuery,
    estimatedRows: number
): NqpQueryCostEstimate {
    let score = Math.max(1, estimatedRows / 10_000);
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

    const requiresDistributedExecution =
        estimatedRows >= 1_000_000 ||
        (query.groupBy?.length ?? 0) > 1;

    if (requiresDistributedExecution) {
        reasons.push("distributed execution may be beneficial");
    }

    return {
        score,
        estimatedRows: Math.min(
            estimatedRows,
            query.page?.limit ?? estimatedRows
        ),
        reasons,
        requiresDistributedExecution
    };
}
