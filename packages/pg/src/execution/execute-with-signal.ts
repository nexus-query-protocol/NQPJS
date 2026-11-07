import { NqpProtocolError } from "@nexus-query/node";

export async function executeWithSignal<Result>(
    operation: Promise<Result>,
    signal?: AbortSignal,
): Promise<Result> {
    if (!signal) return operation;

    if (signal.aborted) {
        throw new NqpProtocolError(
            "query.cancelled",
            "PostgreSQL query was cancelled",
            408,
        );
    }

    return new Promise<Result>((resolve, reject) => {
        const abort = () =>
            reject(
                new NqpProtocolError(
                    "query.cancelled",
                    "PostgreSQL query was cancelled",
                    408,
                ),
            );

        signal.addEventListener("abort", abort, { once: true });

        operation
            .then(resolve, reject)
            .finally(() => signal.removeEventListener("abort", abort));
    });
}
