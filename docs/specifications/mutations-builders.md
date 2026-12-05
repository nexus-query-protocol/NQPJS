# NQP Mutation Builders Specification (Phase 6)

**Package:** `@nexus-query/core`  
**Builds on:** [mutations.md](./mutations.md) (document types)

Fluent builders that produce the mutation documents defined in Phase 0. They are API sugar only: no new protocol, no I/O. Output goes straight to `NqpQueryService`, the Fastify routes, or `validateMutation`.

```ts
import { insert, update, deleteFrom, field, and } from "@nexus-query/core";

interface Customer { id: number; name: string; email: string; status: string }

const doc = insert<Customer>("customers")
  .values({ name: "Alice", email: "a@x" })
  .conflictStrategy("update", "email")
  .returning("id")
  .build();
```

## Entry points

| Function | Builder | Returns from `build()` |
|----------|---------|------------------------|
| `insert<T>(resource)` | `NqpInsertBuilder<T>` | `NqpInsert<T>` |
| `update<T>(resource)` | `NqpUpdateBuilder<T>` | `NqpUpdate<T>` |
| `deleteFrom<T>(resource)` | `NqpDeleteBuilder<T>` | `NqpDelete<T>` |

`delete` is a reserved word, so the function is `deleteFrom`; it is also exported under the name `delete` (`import { delete as del }` or `nqp.delete(...)`). `T` is optional (defaults to `Record<string, unknown>`) and may be an interface or type alias. `resource` is a source name or `schema.table`; for named-source routes it must equal the source name.

## Methods

| Builder | Method | Effect |
|---------|--------|--------|
| Insert | `values(row \| rows[])` | Replaces the rows. |
| Insert | `addRow(row)` | Appends a row to the batch. |
| Insert | `conflictStrategy(strategy, ...conflictFields)` | `"error"`, `"ignore"` or `"update"`; fields become `conflictFields` (required by the validator and PostgreSQL for `"update"`). Calling it again replaces both. |
| Update | `values(changes)`, `where(expr)`, `limit(n)` | |
| Delete | `where(expr)`, `limit(n)` | |
| All | `returning(...fields)` | Fields to return (`RETURNING`). |

Field-name parameters are typed `keyof T & string`, and values are `Partial<T>`, so unknown columns and wrong value types fail at compile time. `where` takes an `NqpExpression` (use `field()`, `and()`, `or()`, `not()`; field names there are not type-checked, as with `query()`).

## Behaviour

- **Documents carry `version: "1.0"`**, the `action` and the `resource`.
- **Single vs batch:** one row is emitted as an object, several as an array (a one-element array collapses to an object).
- **`undefined` is dropped** from rows. It is not a protocol value; JSON drops it, but the validator would reject it in an in-process document.
- **Inputs are snapshotted** (deep copy) when passed in, and `build()` returns an independent copy, so changing an object after passing it, or mutating a built document, never affects other documents from the same builder.
- **Incomplete builders throw** (plain `Error`) from `build()`:
  - `insert` without `values()`/`addRow()`
  - `update` without `where()` or without `values()`
  - `deleteFrom` without `where()`

  The types require `filter` on `NqpUpdate`/`NqpDelete`, so the builders cannot produce an unfiltered write. A deliberately unfiltered write must be written by hand and enabled with `allowUnfilteredUpdate/Delete`.
- **`build()` does not validate.** Run `validateMutation(doc)` (or let `NqpQueryService` do it) for limits, field-name rules, and the upsert-needs-target rule.

## Differences from the plan

- `NqpUpdateBuilder` has **no `conflictStrategy()`**. The plan listed it, but PostgreSQL has no equivalent for UPDATE and the translator rejects any non-`error` strategy (Phase 2), so exposing it would only create runtime errors. `NqpUpdate` still allows the field for other providers.
- `conflictStrategy()` takes the conflict fields as extra arguments instead of a separate method.
- `addRow()` and `limit()` on update were added; `resource` is a required argument.

## Verification

- `packages/core/tests/mutation-builder.test.mjs` (10 tests): document shapes, batch handling, conflict fields, `undefined` handling, snapshot semantics, the `delete` alias, incomplete-builder errors, and that every output passes `validateMutation` (also after a JSON round trip).
- `packages/postgresql/tests/mutation-builder.test.mjs`: builder output through the real translator.
- A one-off compile check (not committed) confirmed 10 invalid usages fail to compile (unknown column in values/returning/conflict fields, wrong value type, invalid strategy, `conflictStrategy` on update, `values` on delete, missing resource, non-numeric limit) while the valid usages compile, including with an `interface` as `T`. There is no committed type-level test suite in this repo.
