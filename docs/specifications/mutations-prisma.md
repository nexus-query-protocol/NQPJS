# NQP Prisma Provider Mutation Specification (Phase 4)

**Package:** `@nexus-query/prisma` (shared pieces in `@nexus-query/postgresql`)  
**Builds on:** [mutations-pg.md](./mutations-pg.md). Behaviour is the same as the `pg` provider except where listed below.

## Same as the `pg` provider

- Methods `insertFor/updateFor/deleteFor` and `insert/update/delete` (alias = `mutation.resource`), response `{ version, action, rowsAffected, data }`.
- Per-source opt-in through `sources: { name: { object, schema?, mutations: [...] } }`. Sources given as a string or through `allowedSources` stay read-only (`403 mutation.forbidden`).
- Catalog field checks (`mutation.unknownField`), `limit` rejected on views, batch/field limits (`maxMutationBatchSize`, `maxMutationFields`), filter required unless `allowUnfilteredUpdate/Delete`.
- Already-aborted signals prevent the mutation from starting; once sent, the provider waits for the result.
- Capabilities report `supportsInsert/Update/Delete` from the configured sources.
- Errors use the same SQLSTATE mapping (`mutationErrorForSqlState`, now shared from `@nexus-query/postgresql`): constraint violations → `409 mutation.constraintViolation` with `details.kind`, class 22 → `400 mutation.invalidValue`, 40001/40P01/55P03 → `409 mutation.retryable`.

## Execution

| Statement | Prisma call | `rowsAffected` |
|-----------|-------------|----------------|
| Has `returning` | `$queryRawUnsafe(sql, ...params)` | number of returned rows (`RETURNING` yields one row per affected row) |
| No `returning` | `$executeRawUnsafe(sql, ...params)` | the count Prisma returns |

`$executeRawUnsafe` is optional on `PrismaRawClient` so existing read-only clients and mocks still type-check. A mutation without `returning` on a client lacking it fails with `501 mutation.unsupported`.

## Transactions

A single statement is atomic and runs directly on `client` by default. Opt-in modes:

| Mode | Behaviour |
|------|-----------|
| `context.transaction` (a Prisma interactive-transaction client) | Caller owns the transaction. Each mutation runs in `SAVEPOINT nqp_sp_n`, with `ROLLBACK TO` + `RELEASE` on failure, so the caller's transaction survives. The value must provide `$queryRawUnsafe` and `$executeRawUnsafe`, else `400 transaction.invalid`. |
| `mutationIsolationLevel` | Runs the statement inside `client.$transaction(fn, { isolationLevel, timeout })`. Prisma commits when the callback returns and rolls back when it throws. Levels map to `ReadCommitted` / `RepeatableRead` / `Serializable`. `transactionTimeoutMs` becomes Prisma's `timeout`. Setting the level without `client.$transaction` throws at construction. |

Unlike `pg`, no connection handling is needed, because Prisma owns the pool.

## Prisma error mapping (`mapPrismaMutationError`)

Prisma wraps database errors, so the SQLSTATE is read from `meta.code` (for `P2010`), or from `code` when it is not a Prisma `Pxxxx` code.

| Input | Result |
|-------|--------|
| `P2034` (write conflict / deadlock) | `409 mutation.retryable` |
| `P2028` (transaction timeout / closed) | `408 query.cancelled` |
| SQLSTATE handled by the shared mapping | as in the table above |
| 42501 / 42P01 / 57014 | `403 source.forbidden` / `404 source.notFound` / `408 query.cancelled` |
| anything else | `500 provider.queryFailed` (the raw Prisma message is never exposed; it can contain row values) |

## Compatibility notes

- Peer dependency stays `@prisma/client >= 5.0.0`; the provider only needs `$queryRawUnsafe`, `$executeRawUnsafe` and, optionally, interactive `$transaction` (isolation levels need Prisma ≥ 4.7).
- The Prisma schema is **not** consulted. Tables, columns and permissions come from the PostgreSQL catalog and the `sources` allowlist, so models and column names in `schema.prisma` (`@map`, `@@map`) are irrelevant; use the real database names.
- Prisma returns PostgreSQL `bigint` columns as JavaScript `BigInt` in raw queries. `RETURNING` of such columns can therefore fail JSON serialization in an HTTP layer; cast to `text`/`int` in a view or avoid returning them. (SELECT has the same limitation.)
- The generated SQL is the same as for `pg`, with Prisma's own parameter encoding. Edge types (dates, JSON, arrays, `LIMIT $n` typing) were not exercised against a real Prisma client.

## Verification

- `packages/prisma/tests/mutation-source.test.mjs` (13 tests, fake client mimicking Prisma's `P2010` errors and interactive transactions) and `packages/postgresql/tests/mutation-shared.test.mjs` (2 tests for the shared helpers). The existing `pg` tests still pass after the shared pieces were extracted.
- One-off run of the whole stack against a real PostgreSQL engine (PGlite) behind an adapter imitating Prisma's raw API: inserts with and without `RETURNING`, upsert/ignore, real SQLSTATEs, limited update, delete, permissions, savepoint recovery in a caller-owned transaction, and isolation-level commit/rollback.
- Not covered: a real `PrismaClient` against a real server (Prisma's actual error objects, parameter encoding and transaction engine). That needs a database server, which isn't available in this environment.
