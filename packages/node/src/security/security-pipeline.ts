import type { NqpMutation, NqpQuery } from "@nexus-query/core";

import type { NqpExecutionContext } from "../types/execution-context.js";

export interface NqpPolicy {
    authorize(
        query: NqpQuery,
        context: NqpExecutionContext,
    ): void | Promise<void>;

    /**
     * Optional mutation authorization. Throw to deny. Policies that do not
     * implement it are skipped for mutations; use `getMutationWriteFields`
     * for field-level write rules.
     */
    authorizeMutation?(
        mutation: NqpMutation,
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

    async authorizeMutation(m: NqpMutation, c: NqpExecutionContext) {
        for (const p of this.policies) {
            await p.authorizeMutation?.(m, c);
        }
    }
}

/** Fields a mutation writes (insert/update `values` keys); empty for delete. */
export function getMutationWriteFields(mutation: NqpMutation): string[] {
    if (mutation.action === "delete") {
        return [];
    }

    const rows = Array.isArray(mutation.values)
        ? mutation.values
        : [mutation.values];
    const fields = new Set<string>();

    for (const row of rows) {
        for (const key of Object.keys(row ?? {})) {
            fields.add(key);
        }
    }

    return Array.from(fields);
}
