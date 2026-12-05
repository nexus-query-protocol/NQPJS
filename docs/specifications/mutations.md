# NQP Mutation Protocol Specification

**Status:** implemented in `@nexus-query/core`, `node`, `postgresql`, `pg`, `prisma`, `fastify`.  
INSERT, UPDATE and DELETE extend NQP's read-only SELECT with the same pipeline: validation → authorization → capability check → provider → parameterized SQL.

| Document | Covers |
|----------|--------|
| this file | Wire format, validation, conflict strategies, response, capabilities, error codes |
| [mutations-runtime.md](./mutations-runtime.md) | Source contracts, services, security pipeline, execution context |
| [mutations-postgresql.md](./mutations-postgresql.md) | SQL generation, transactions helpers |
| [mutations-pg.md](./mutations-pg.md) / [mutations-prisma.md](./mutations-prisma.md) | Providers |
| [mutations-fastify.md](./mutations-fastify.md) | HTTP endpoints |
| [mutations-builders.md](./mutations-builders.md) | TypeScript builders |

## Documents

All mutations share `version` (default `"1.0"`), `action` and `resource` (a source name, or `schema.table`; each part `[A-Za-z_][A-Za-z0-9_]*`).

### INSERT

```json
{
  "version": "1.0",
  "action": "insert",
  "resource": "customers",
  "values": { "name": "Alice", "email": "alice@example.com" },
  "conflictStrategy": "update",
  "conflictFields": ["email"],
  "returning": ["id", "created_at"]
}
```

| Field | Required | Description |
|-------|----------|-------------|
| `values` | yes | One row (object) or a batch (non-empty array of objects). A row that omits a column the batch uses gets the database `DEFAULT`; `null` stores NULL. |
| `conflictStrategy` | no | `"error"` (default), `"ignore"` or `"update"`; see below. |
| `conflictFields` | for `"update"` | Columns forming the conflict target. Optional for `"ignore"`. |
| `returning` | no | Columns to return for the affected rows. |

### UPDATE

```json
{
  "action": "update",
  "resource": "customers",
  "filter": { "and": [{ "eq": ["status", "active"] }, { "lt": ["age", 18] }] },
  "values": { "status": "inactive" },
  "limit": 100,
  "returning": ["id"]
}
```

`filter` (an NQP expression, same operators as queries) and `values` are required. `limit` caps the rows changed. `conflictStrategy` must be `"error"` or omitted for PostgreSQL providers.

### DELETE

```json
{ "action": "delete", "resource": "audit_logs", "filter": { "lt": ["created_at", "2026-01-01"] }, "limit": 1000, "returning": ["id"] }
```

### Rules (enforced by `validateInsert/Update/Delete/Mutation`)

- **Rows and values:** field names are identifiers; values are scalars (`string | number | boolean | null`) or arrays of scalars; no nested objects, no empty rows. Defaults: ≤ 1000 rows per batch, ≤ 100 fields per row, ≤ 50 `returning` fields.
- **Filters:** exactly one operator per expression, operands shaped as in queries (`[field, value]`, `[field]`, non-empty `and`/`or`, array for `in`/`notIn`), nested at most 10 levels. `limit`, if present, must be positive (an integer for PostgreSQL).
- **Filter required:** UPDATE and DELETE without a filter are rejected, unless `allowUnfilteredUpdate` / `allowUnfilteredDelete` is set. This is enforced again in the SQL translator and the providers.
- **`version`** must be one of the supported versions (default `["1.0"]`).
- `validateMutation` dispatches on `action`; unknown actions are rejected.

## Conflict strategies (INSERT)

| Strategy | SQL | Result |
|----------|-----|--------|
| `error` | none | A constraint violation fails the statement (`409 mutation.constraintViolation`). |
| `ignore` | `ON CONFLICT [(fields)] DO NOTHING` | Conflicting rows are skipped; `rowsAffected` counts only inserted rows (may be 0). |
| `update` | `ON CONFLICT (fields) DO UPDATE SET c = EXCLUDED.c` | Existing rows are updated with the inserted values of every column that is not a conflict field (upsert). Needs `conflictFields` and at least one other column. |

## Response

```json
{ "version": "1.0", "action": "insert", "rowsAffected": 1, "data": [{ "id": 42 }] }
```

`rowsAffected` is the number of rows inserted/updated/deleted; `data` contains the `returning` columns (empty without `returning`). `meta` is reserved and not emitted by the current providers.

## Provider capabilities

`NqpProviderCapabilities` gains optional `supportsInsert`, `supportsUpdate`, `supportsDelete`, `supportedConflictStrategies`, `supportsTransactions`, `supportsBatchMutations`, `supportsReturningClause`, `maxMutationBatchSize`, `maxMutationFields`. **Mutations are opt-in**: `undefined`/`false` means unsupported, and the baseline `nqpCoreProviderCapabilities` sets all three action flags to `false`. `unsupportedMutationCapabilities(mutation, capabilities)` lists what a provider cannot do.

| | `pg` / `prisma` provider |
|---|---|
| Actions | Reported true only if some configured source lists them in `mutations: [...]` |
| Conflict strategies | `error`, `ignore`, `update` |
| RETURNING, batch, transactions | supported |

## Error codes

Errors are `{ "error": { "code", "message", "details"? } }` over HTTP, or an `NqpProtocolError` in code.

| Code | Status | Meaning / typical fix |
|------|--------|------------------------|
| `validation.invalidMutation` | 400 | Failed validation; the message lists every problem. |
| `validation.actionMismatch` | 400 | HTTP body `action` contradicts the route. |
| `validation.resourceMismatch` | 400 | `resource` differs from the named source. Omit it or use the source name. |
| `mutation.unsupported` | 501 / 400 | Source has no such method (501), or provider capabilities reject the request (400). |
| `mutation.forbidden` | 403 | Source does not list the action in `mutations`, or a policy denied it. |
| `mutation.unknownField` | 400 | A written, filtered, returned or conflict column is not in the source's metadata (`details` has paths). |
| `mutation.limitUnsupported` | 400 | `limit` on a view. |
| `mutation.filterRequired` | 400 | UPDATE/DELETE without a filter. |
| `mutation.batchTooLarge`, `mutation.tooManyFields` | 400 | Over `maxMutationBatchSize` / `maxMutationFields`. |
| `mutation.emptyValues`, `.invalidValues`, `.invalidLimit`, `.invalidAction`, `.conflictTargetRequired`, `.nothingToUpdate`, `.unsupportedConflictStrategy` | 400 | Translator-level rejections of malformed documents. |
| `mutation.constraintViolation` | 409 | `details.kind`: `unique`, `foreignKey`, `notNull`, `check`, `exclusion`. |
| `mutation.invalidValue` | 400 | A value does not fit its column (type, length, range). |
| `mutation.retryable` | 409 | Deadlock, serialization failure or lock timeout; retry the mutation. |
| `transaction.invalid`, `transaction.invalidIsolationLevel` | 400 | Bad `context.transaction` / isolation level. |
| `request.unsupportedMediaType` | 415 | HTTP: Content-Type is not JSON or NQP JSON. |
| `query.cancelled` | 408 | Cancelled before start, or transaction timeout. |
| `source.forbidden`, `source.notFound` | 403 / 404 | Source not configured / database denies or lacks it. |
| `provider.queryFailed`, `internal.error` | 500 | Unexpected failure; details are logged, never returned. |

Error messages never contain row values: PostgreSQL's `detail` text is dropped on purpose.

## Security model

- **Parameterized SQL only.** Values are `$n` parameters; every identifier (table, column, `returning`, conflict field, filter field) is validated and quoted.
- **Layered authorization:** HTTP authentication (application) → `NqpSecurityPipeline.authorizeMutation` (use `getMutationWriteFields` for column rules) → per-source `mutations` allowlist → database roles/RLS.
- **Opt-in at every layer:** provider capabilities, per-source `mutations`, and the Fastify `mutations` option are all off by default.
- **Cancellation:** a mutation is not started if already cancelled, but once sent the provider waits for the result.
- **Not implemented:** rate limiting, audit-log persistence and change tracking. `NqpExecutionContext.audit` is carried to providers but nothing stores it; apply these in the application.
