const protocolErrorBrand = Symbol.for("@nqp/node.NqpProtocolError");

/**
 * Identifies a protocol error across duplicate installed copies of
 * `@nqp/node`, where `instanceof` would fail.
 */
export function isNqpProtocolError(error: unknown): error is NqpProtocolError {
    return typeof error === "object"
        && error !== null
        && (error as Record<symbol, unknown>)[protocolErrorBrand] === true;
}

export class NqpProtocolError extends Error {
    readonly [protocolErrorBrand] = true;

    constructor(
        public readonly code: string,
        message: string,
        public readonly status = 400,
        public readonly details?: unknown,
    ) {
        super(message);
        this.name = "NqpProtocolError";
    }
}

/** Error codes raised for mutation requests. */
export const NqpMutationErrorCodes = {
    invalid: "validation.invalidMutation",
    resourceMismatch: "validation.resourceMismatch",
    unsupported: "mutation.unsupported",
    forbidden: "mutation.forbidden",
    constraintViolation: "mutation.constraintViolation",
} as const;
