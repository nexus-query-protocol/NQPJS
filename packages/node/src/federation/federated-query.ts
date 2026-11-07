import type { NqpQuery, NqpResponse } from "@nexus-query/core";

import type { NqpExecutionContext } from "../types/execution-context.js";

export interface NqpFederatedSourceClient {
    query(
        path: string,
        q: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse>;
}

export async function executeFederated(
    q: {
        sources: Array<{
            name: string;
            resource: string;
            endpoint: string;
            priority?: number;
        }>;
        query: NqpQuery;
        merge: "concatenate" | "union" | "sortAndMerge" | "aggregate";
    },
    client: (source: {
        name: string;
        resource: string;
        endpoint: string;
    }) => NqpFederatedSourceClient,
    ctx?: NqpExecutionContext,
): Promise<NqpResponse> {
    const results = await Promise.all(
        q.sources.map((s) =>
            client(s).query(s.resource, q.query, ctx),
        ),
    );

    let data = results.flatMap((r) => r.data);

    if (q.merge === "union") {
        const seen = new Set<string>();

        data = data.filter((x) => {
            const k = JSON.stringify(x);

            if (seen.has(k)) return false;

            seen.add(k);
            return true;
        });
    }

    return {
        version: q.query.version ?? "1.0",
        data,
    };
}
