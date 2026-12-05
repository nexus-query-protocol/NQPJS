import type { NqpQuery } from "./core.js";
import type { NqpQueryCostEstimate } from "../planning/query-cost.js";

export interface NqpBatchRequest {
    queries: NqpQuery[];
    atomic?: boolean;
}

export interface NqpBatchResponse {
    results: Array<{
        index: number;
        success: boolean;
        data?: unknown;
        error?: {
            code: string;
            message: string;
        };
    }>;
}

export interface NqpFederatedSource {
    name: string;
    resource: string;
    endpoint: string;
    priority?: number;
}

export type NqpFederationMerge =
    | "concatenate"
    | "union"
    | "sortAndMerge"
    | "aggregate";

export interface NqpFederatedQuery {
    sources: NqpFederatedSource[];
    query: NqpQuery;
    merge: NqpFederationMerge;
}

export interface NqpSubscriptionOptions {
    pollIntervalMs?: number;
    sendInitialResult?: boolean;
    includeDeletes?: boolean;
}

export interface NqpSubscriptionRequest {
    query: NqpQuery;
    options?: NqpSubscriptionOptions;
}

export interface NqpExecutionFragment {
    id: string;
    target: string;
    query: NqpQuery;
    dependencies?: string[];
}

export interface NqpDistributedPlan {
    fragments: NqpExecutionFragment[];
    estimate: NqpQueryCostEstimate;
}
