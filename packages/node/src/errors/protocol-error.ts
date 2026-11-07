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
