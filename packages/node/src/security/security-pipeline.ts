import type { NqpQuery } from "@nexus-query/core";

import type { NqpExecutionContext } from "../types/execution-context.js";

export interface NqpPolicy {
    authorize(
        query: NqpQuery,
        context: NqpExecutionContext,
    ): void | Promise<void>;
}

export class NqpSecurityPipeline {
    constructor(
        private readonly policies: NqpPolicy[] = [],
    ) {}

    async authorize(q: NqpQuery, c: NqpExecutionContext) {
        for (const p of this.policies) {
            await p.authorize(q, c);
        }
    }
}
