import { NqpProtocolError } from "@nexus-query/node";

const POSTGRESQL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;

export function quoteIdentifier(identifier: string): string {
    if (!POSTGRESQL_IDENTIFIER.test(identifier)) {
        throw new NqpProtocolError(
            "source.invalidIdentifier",
            `Invalid PostgreSQL identifier: ${identifier}`,
            400,
        );
    }

    return `"${identifier.replaceAll('"', '""')}"`;
}

export function parsePostgreSqlSource(
    source: string,
    defaultSchema = "public",
): [schema: string, object: string] {
    const parts = source.split(".");

    if (
        parts.length > 2 ||
        parts.some((part) => !POSTGRESQL_IDENTIFIER.test(part))
    ) {
        throw new NqpProtocolError(
            "source.invalidIdentifier",
            "Invalid PostgreSQL source name",
            400,
        );
    }

    return parts.length === 2
        ? [parts[0], parts[1]]
        : [defaultSchema, parts[0]];
}
