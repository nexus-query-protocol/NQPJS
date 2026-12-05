# NQP PostgreSQL Mutation Translation Specification (Phase 2)

**Package:** `@nexus-query/postgresql`  
**Builds on:** [mutations.md](./mutations.md), [mutations-runtime.md](./mutations-runtime.md)

The translator only produces SQL (`{ text, params }`); executing it is the provider's job (Phase 3).

## API

```ts
const t = new NqpPostgreSqlTranslator(options?);   // options: NqpPostgreSqlMutationOptions
t.translateInsert(mutation, source, defaultSchema = "public"): SqlFragment
t.translateUpdate(mutation, source, defaultSchema = "public"): SqlFragment
t.translateDelete(mutation, source, defaultSchema = "public"): SqlFragment
```

- `source` is `table` or `schema.table` and is resolved with `parsePostgreSqlSource`, exactly like SELECT. `mutation.resource` is **not** used for SQL; the caller passes the resolved source.
- Parameter numbering restarts on every call. `translate()` (SELECT) is unchanged.
- All identifiers (table, columns, `returning`, `conflictFields`, filter fields) go through `quoteIdentifier`; all values are `$n` parameters. Violations throw `source.invalidIdentifier`.
- The mutation's `action` must match the method, otherwise `mutation.invalidAction`.

## INSERT

```sql
INSERT INTO "s"."t" ("a", "b") VALUES ($1, $2), ($3, DEFAULT) [ON CONFLICT ...] [RETURNING "id"]
```

- Columns are the union of keys across all rows, in first-seen order. A row that omits a column (or has it `undefined`) gets `DEFAULT`; `null` is sent as a `null` parameter.
- Empty `values`, no columns, or a non-object row → `mutation.emptyValues` / `mutation.invalidValues`.

| `conflictStrategy` | SQL |
|--------------------|-----|
| `error` (default) | no clause |
| `ignore` | `ON CONFLICT [("f")] DO NOTHING` |
| `update` | `ON CONFLICT ("f") DO UPDATE SET "c" = EXCLUDED."c"` for every inserted column that is not a conflict field |

`update` **requires** `conflictFields` (PostgreSQL needs an explicit conflict target) → `mutation.conflictTargetRequired`; the core validator enforces this too. If every inserted column is a conflict field → `mutation.nothingToUpdate`.

## UPDATE

```sql
UPDATE "s"."t" SET "a" = $1, "b" = $2 WHERE <filter> [RETURNING ...]
```

- `SET` parameters come first, then filter parameters, then `limit`.
- `undefined` values are skipped; no values left → `mutation.emptyValues`.
- Only `conflictStrategy` `error`/unset is accepted; anything else → `mutation.unsupportedConflictStrategy`.

## DELETE

```sql
DELETE FROM "s"."t" WHERE <filter> [RETURNING ...]
```

## Filters and `limit`

- Filters use the same expression translation as SELECT.
- **Filter required.** Without a filter, UPDATE/DELETE throw `mutation.filterRequired` unless the translator was built with `allowUnfilteredUpdate` / `allowUnfilteredDelete`. This is a second line of defence behind the validator.
- **`limit`** must be a positive integer (`mutation.invalidLimit`). PostgreSQL has no `UPDATE/DELETE ... LIMIT`, so the statement becomes:

  ```sql
  ... WHERE ctid IN (SELECT ctid FROM "s"."t" [WHERE <filter>] LIMIT $n FOR UPDATE) [RETURNING ...]
  ```

  Limitations: without an `ORDER BY` the affected rows are arbitrary, and `ctid` does not exist on views (the statement fails at execution).

## Transactions

`translator/transaction.ts` exports statement builders only:

| Function | SQL |
|----------|-----|
| `beginTransactionSql({ isolationLevel?, readOnly? })` | `BEGIN [ISOLATION LEVEL ...] [READ ONLY \| READ WRITE]` (isolation level is whitelisted: `read committed`, `repeatable read`, `serializable`; otherwise `transaction.invalidIsolationLevel`) |
| `commitTransactionSql()` / `rollbackTransactionSql()` | `COMMIT` / `ROLLBACK` |
| `savepointSql(n)` / `releaseSavepointSql(n)` / `rollbackToSavepointSql(n)` | `SAVEPOINT "n"` / `RELEASE SAVEPOINT "n"` / `ROLLBACK TO SAVEPOINT "n"` |

## Error codes (all HTTP 400)

`mutation.invalidAction`, `mutation.emptyValues`, `mutation.invalidValues`, `mutation.conflictTargetRequired`, `mutation.nothingToUpdate`, `mutation.unsupportedConflictStrategy`, `mutation.filterRequired`, `mutation.invalidLimit`, `transaction.invalidIsolationLevel`, plus `source.invalidIdentifier`.

## Verification

- `packages/postgresql/tests/mutation-translator.test.mjs` (15 tests: SQL text, parameter order, injection attempts, error codes).
- The generated SQL was also executed against a real PostgreSQL engine (PGlite) covering single/multi-row insert with `DEFAULT`, all three conflict strategies, limited update/delete, `RETURNING`, injection strings stored as data, and savepoint rollback. This was a one-off check, not part of the repo's test suite; repo-level integration tests against a real server belong to Phase 3.
