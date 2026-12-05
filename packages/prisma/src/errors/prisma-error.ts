import { NqpProtocolError } from "@nexus-query/node";
import { mutationErrorForSqlState } from "@nexus-query/postgresql";

interface PrismaErrorLike {
    code?: unknown;
    meta?: { code?: unknown };
}

const PRISMA_CODE = /^P\d{4}$/;

/**
 * Maps errors from Prisma raw queries. Prisma wraps database failures as
 * `P2010` with the PostgreSQL SQLSTATE in `meta.code`; the shared SQLSTATE
 * mapping keeps results identical to the `pg` provider. Raw Prisma messages
 * are never exposed because they can contain row values.
 */
export function mapPrismaMutationError(error: unknown): NqpProtocolError {
    if (error instanceof NqpProtocolError) return error;

    const { code, meta } = (error ?? {}) as PrismaErrorLike;

    // P2034: write conflict or deadlock in a transaction.
    if (code === "P2034") {
        return mutationErrorForSqlState("40001")!;
    }

    // P2028: transaction API error (timeout, expired or closed transaction).
    if (code === "P2028") {
        return new NqpProtocolError(
            "query.cancelled",
            "Prisma transaction timed out or was closed",
            408,
        );
    }

    const sqlState =
        typeof meta?.code === "string"
            ? meta.code
            : typeof code === "string" && !PRISMA_CODE.test(code)
              ? code
              : undefined;

    const mapped = mutationErrorForSqlState(sqlState);
    if (mapped) return mapped;

    if (sqlState === "42501") {
        return new NqpProtocolError(
            "source.forbidden",
            "PostgreSQL denied access to the requested source",
            403,
        );
    }

    if (sqlState === "42P01") {
        return new NqpProtocolError(
            "source.notFound",
            "The PostgreSQL source was not found",
            404,
        );
    }

    if (sqlState === "57014") {
        return new NqpProtocolError(
            "query.cancelled",
            "PostgreSQL query was cancelled",
            408,
        );
    }

    return new NqpProtocolError(
        "provider.queryFailed",
        "PostgreSQL query execution failed",
        500,
    );
}
