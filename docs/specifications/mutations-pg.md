# NQP `pg` Provider Mutation Specification (Phase 3)

**Packages:** `@nexus-query/pg` (execution), `@nexus-query/postgresql` (catalog)  
**Builds on:** [mutations-runtime.md](./mutations-runtime.md), [mutations-postgresql.md](./mutations-postgresql.md)

## Enabling mutations (opt-in per source)

Sources are read-only unless their definition lists allowed actions:

```ts
new PgNqpSource({
  client,
  sources: {
    audit:     "public.audit_log",                                         // read-only
    customers: { schema: "api", object: "customers",
                 mutations: ["insert", "update", "delete"] },              // writable
  },
});
```

An action not listed → `403 mutation.forbidden`, checked before any database call. Existing string/object definitions without `mutations` keep their current read-only behaviour.

## Methods

`PgNqpSource` implements `insertFor/updateFor/deleteFor(sourceName, mutation, ctx)` (used by `NqpNamedQueryService`) and `insert/update/delete(mutation, ctx)`, which use `mutation.resource` as the source alias. Both resolve the alias through the catalog allowlist, never as a raw table name.

Response: `{ version, action, rowsAffected, data }`, where `rowsAffected` is the driver's `rowCount` (falling back to `rows.length`) and `data` holds the `RETURNING` rows.

## Provider checks (before SQL runs)

In order: `action` matches the method → batch size / fields per row → signal not already aborted → catalog check → translate → execute.

| Check | Failure |
|-------|---------|
| Source allows the action | `403 mutation.forbidden` |
| Every written, filtered, returned and conflict field exists in the source metadata | `400 mutation.unknownField` (with per-path `details`) |
| `limit` on a view | `400 mutation.limitUnsupported` (limit needs `ctid`) |
| Rows ≤ `maxMutationBatchSize` (default 1000), fields per row ≤ `maxMutationFields` (default 100) | `400 mutation.batchTooLarge` / `mutation.tooManyFields` |
| UPDATE/DELETE have a filter unless `allowUnfilteredUpdate` / `allowUnfilteredDelete` | `400 mutation.filterRequired` |

`capabilities()` reports `supportsInsert/Update/Delete` as true only if some configured source allows that action, plus `supportedConflictStrategies: ["error","ignore","update"]`, `supportsReturningClause`, `supportsTransactions`, `supportsBatchMutations` and the two max values.

## Transactions

A single INSERT/UPDATE/DELETE is atomic, so by default it is sent as one statement on `client`. Two opt-in modes:

| Mode | Behaviour |
|------|-----------|
| `context.transaction` (a connection with `query()`) | The caller owns the transaction. Each mutation runs inside `SAVEPOINT nqp_sp_n`; on failure it does `ROLLBACK TO SAVEPOINT` + `RELEASE`, so the caller's transaction is not aborted. The provider never issues BEGIN/COMMIT here. A value without `query()` → `400 transaction.invalid`. |
| `mutationIsolationLevel` (+ `pool`) | Each mutation runs in `BEGIN ISOLATION LEVEL …` / `COMMIT` on a pooled connection, with `ROLLBACK` on failure. The connection is always released; if the rollback itself fails it is released with an error so the pool destroys it. Setting the level without `pool` throws at construction. |

`pool` is an explicit option (`{ connect(): Promise<{ query, release }> }`, i.e. a `pg.Pool`) rather than being detected on `client`, because `pg.Client` also has an unrelated `connect()`.

## Cancellation and timeouts

- If `ctx.signal` is already aborted, the mutation is not started (`408 query.cancelled`).
- Once sent, the provider **waits for the result** even if the signal aborts. A write cannot be un-sent, and reporting "cancelled" while it may still commit would be misleading. SELECT keeps its stop-waiting behaviour.
- `queryTimeoutMs` applies to every statement (including savepoint and transaction statements) as the `pg` `query_timeout`.

## Error mapping (`mapPostgreSqlMutationError`)

Mutation errors use this mapping first and fall back to the existing SELECT mapping, so SELECT error behaviour is unchanged. Messages are generic because PostgreSQL's `detail` echoes row values.

| SQLSTATE | Code | Status | Details |
|----------|------|--------|---------|
| 23505, 23503, 23502, 23514, 23P01 | `mutation.constraintViolation` | 409 | `{ kind: "unique" \| "foreignKey" \| "notNull" \| "check" \| "exclusion" }` |
| class 22 (invalid value, too long, out of range…) | `mutation.invalidValue` | 400 | |
| 40001, 40P01, 55P03 | `mutation.retryable` | 409 | `{ retryable: true }` |
| 57014 / 42501 / 42P01 | `query.cancelled` / `source.forbidden` / `source.notFound` | 408 / 403 / 404 | existing mapping |
| other | `provider.queryFailed` | 500 | |

## Options added to `PgNqpSourceOptions`

`maxMutationBatchSize`, `maxMutationFields`, `allowUnfilteredUpdate`, `allowUnfilteredDelete`, `mutationIsolationLevel`, `pool`. `PgQueryResult` gains optional `rowCount`.

## Verification

- `packages/pg/tests/mutation-source.test.mjs` (14 tests, fake client/pool) and `packages/postgresql/tests/catalog-mutation.test.mjs` (3 tests).
- One-off run of the whole stack (`NqpNamedQueryService` → `PgNqpSource` → catalog → translator) against a real PostgreSQL engine (PGlite), not part of the repo suite: real catalog metadata, upsert/ignore, actual SQLSTATEs for unique/not-null/check/foreign-key/invalid-value, view delete, savepoint recovery inside a caller transaction, and isolation-level commit/rollback leaving no open transaction.
- Not covered: multi-connection behaviour (real pool concurrency, deadlocks, `query_timeout` firing). PGlite is a single connection; this needs a real server, which isn't available in this environment.
