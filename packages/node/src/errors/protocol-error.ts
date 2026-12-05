export class NqpProtocolError extends Error {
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
