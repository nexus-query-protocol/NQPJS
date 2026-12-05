import { NqpProtocolError } from "@nexus-query/node";

import { quoteIdentifier } from "../identifiers/postgres-identifier.js";
import type { SqlFragment } from "./sql-fragment.js";

export type PostgreSqlIsolationLevel =
    | "read committed"
    | "repeatable read"
    | "serializable";

const ISOLATION_LEVELS: readonly string[] = [
    "read committed",
    "repeatable read",
    "serializable",
];

export interface PostgreSqlTransactionOptions {
    isolationLevel?: PostgreSqlIsolationLevel;
    readOnly?: boolean;
}

export function beginTransactionSql(
    options: PostgreSqlTransactionOptions = {},
): SqlFragment {
    const modes: string[] = [];

    if (options.isolationLevel !== undefined) {
        // Interpolated into SQL, so only whitelisted values are accepted.
        if (!ISOLATION_LEVELS.includes(options.isolationLevel)) {
            throw new NqpProtocolError(
                "transaction.invalidIsolationLevel",
                `Unsupported isolation level "${String(options.isolationLevel)}"`,
                400,
            );
        }

        modes.push(`ISOLATION LEVEL ${options.isolationLevel.toUpperCase()}`);
    }

    if (options.readOnly !== undefined) {
        modes.push(options.readOnly ? "READ ONLY" : "READ WRITE");
    }

    return {
        text: modes.length ? `BEGIN ${modes.join(" ")}` : "BEGIN",
        params: [],
    };
}

export const commitTransactionSql = (): SqlFragment => ({ text: "COMMIT", params: [] });

export const rollbackTransactionSql = (): SqlFragment => ({ text: "ROLLBACK", params: [] });

export const savepointSql = (name: string): SqlFragment => ({
    text: `SAVEPOINT ${quoteIdentifier(name)}`,
    params: [],
});

export const releaseSavepointSql = (name: string): SqlFragment => ({
    text: `RELEASE SAVEPOINT ${quoteIdentifier(name)}`,
    params: [],
});

export const rollbackToSavepointSql = (name: string): SqlFragment => ({
    text: `ROLLBACK TO SAVEPOINT ${quoteIdentifier(name)}`,
    params: [],
});
