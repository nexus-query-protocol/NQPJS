import type { NqpMutation } from "@nexus-query/core";
import { NqpProtocolError } from "@nexus-query/node";

export interface PostgreSqlMutationLimits {
    /** Maximum rows per INSERT. Default 1000. */
    maxMutationBatchSize?: number;
    /** Maximum fields per inserted row. Default 100. */
    maxMutationFields?: number;
}

export const DEFAULT_MAX_MUTATION_BATCH_SIZE = 1000;
export const DEFAULT_MAX_MUTATION_FIELDS = 100;

export function assertMutationWithinLimits(
    mutation: NqpMutation,
    limits: PostgreSqlMutationLimits = {},
): void {
    if (mutation.action !== "insert") return;

    const maxBatch = limits.maxMutationBatchSize ?? DEFAULT_MAX_MUTATION_BATCH_SIZE;
    const maxFields = limits.maxMutationFields ?? DEFAULT_MAX_MUTATION_FIELDS;
    const rows = Array.isArray(mutation.values)
        ? mutation.values
        : [mutation.values];

    if (rows.length > maxBatch) {
        throw new NqpProtocolError(
            "mutation.batchTooLarge",
            "Batch size exceeds maximum",
            400,
        );
    }

    if (rows.some((row) => Object.keys(row ?? {}).length > maxFields)) {
        throw new NqpProtocolError(
            "mutation.tooManyFields",
            "Field count exceeds maximum",
            400,
        );
    }
}
