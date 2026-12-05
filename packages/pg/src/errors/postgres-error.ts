import { NqpProtocolError } from "@nexus-query/node";
import { mutationErrorForSqlState } from "@nexus-query/postgresql";

interface PostgreSqlErrorLike {
    code?: string;
    message?: string;
    name?: string;
}

export function mapPostgreSqlError(error: unknown): NqpProtocolError {
    if (error instanceof NqpProtocolError) return error;

    const databaseError = error as PostgreSqlErrorLike;

    if (
        databaseError.name === "AbortError" ||
        databaseError.code === "57014"
    ) {
        return new NqpProtocolError(
            "query.cancelled",
            "PostgreSQL query was cancelled",
            408,
        );
    }

    if (databaseError.code === "42501") {
        return new NqpProtocolError(
            "source.forbidden",
            "PostgreSQL denied access to the requested source",
            403,
        );
    }

    if (databaseError.code === "42P01") {
        return new NqpProtocolError(
            "source.notFound",
            "The PostgreSQL source was not found",
            404,
        );
    }

    return new NqpProtocolError(
        "provider.queryFailed",
        "PostgreSQL query execution failed",
        500,
    );
}

/**
 * Maps mutation-specific SQLSTATEs, then falls back to `mapPostgreSqlError`.
 * Messages are generic on purpose: PostgreSQL's `detail` text echoes row values.
 */
export function mapPostgreSqlMutationError(error: unknown): NqpProtocolError {
    if (error instanceof NqpProtocolError) return error;

    return (
        mutationErrorForSqlState((error as PostgreSqlErrorLike | undefined)?.code) ??
        mapPostgreSqlError(error)
    );
}
