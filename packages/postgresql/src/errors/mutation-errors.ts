import { NqpProtocolError } from "@nexus-query/node";

const CONSTRAINT_KINDS: Record<string, string> = {
    "23505": "unique",
    "23503": "foreignKey",
    "23502": "notNull",
    "23514": "check",
    "23P01": "exclusion",
};

/**
 * Maps mutation-specific PostgreSQL SQLSTATEs to protocol errors, or returns
 * undefined for states it does not handle. Messages are generic on purpose:
 * PostgreSQL's `detail` text echoes row values.
 */
export function mutationErrorForSqlState(
    code: unknown,
): NqpProtocolError | undefined {
    if (typeof code !== "string") return undefined;

    const kind = CONSTRAINT_KINDS[code];
    if (kind) {
        return new NqpProtocolError(
            "mutation.constraintViolation",
            `Mutation violates a ${kind} constraint`,
            409,
            { kind },
        );
    }

    if (code.startsWith("22")) {
        return new NqpProtocolError(
            "mutation.invalidValue",
            "A value is invalid for its column",
            400,
        );
    }

    // serialization_failure, deadlock_detected, lock_not_available
    if (code === "40001" || code === "40P01" || code === "55P03") {
        return new NqpProtocolError(
            "mutation.retryable",
            "Mutation conflicted with a concurrent operation; retry it",
            409,
            { retryable: true },
        );
    }

    return undefined;
}
