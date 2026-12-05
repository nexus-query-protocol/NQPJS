import type { NqpQuery } from "@nqp/core";

export function withPostgreSqlSource(
    q: NqpQuery,
    sourceName: string,
): NqpQuery {
    return {
        ...q,
        __source: sourceName,
    } as NqpQuery;
}
