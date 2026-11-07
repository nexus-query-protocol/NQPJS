import { estimateQueryCost, type NqpQuery } from "@nexus-query/core";

export function createDistributedPlan(
    q: NqpQuery,
    targets: string[],
    estimatedRows: number,
) {
    return {
        fragments: targets.map((target, i) => ({
            id: `fragment-${i + 1}`,
            target,
            query: q,
        })),
        estimate: estimateQueryCost(q, estimatedRows),
    };
}
