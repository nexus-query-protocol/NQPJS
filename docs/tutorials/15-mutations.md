# 15 — Mutations: INSERT, UPDATE and DELETE

Mutations use the same pipeline as queries: validation → authorization → capability check → provider → parameterized SQL. Everything is **opt-in**, so existing read-only setups are unchanged.

## 1. Allow writes on a source

A source is read-only unless it lists the actions it allows:

```ts
const pg = new PgNqpSource({
  client: pool,
  sources: {
    auditLog: "public.audit_log",                                  // read-only
    customers: { schema: "public", object: "customers",
                 mutations: ["insert", "update", "delete"] }       // writable
  }
});
```

The same `sources` option works with `PrismaNqpSource`. Use a database role that can only write the tables you intend.

## 2. Build and run documents

```ts
import { deleteFrom, field, insert, update } from "@nexus-query/core";
import { NqpNamedQueryService } from "@nexus-query/node";

const service = new NqpNamedQueryService(pg);

await service.insert("customers",
  insert<Customer>("customers").values({ name: "Alice", email: "a@x" }).returning("id").build());

await service.update("customers",
  update<Customer>("customers").where(field("id").eq(1)).values({ status: "inactive" }).build());

await service.delete("customers",
  deleteFrom<Customer>("customers").where(field("status").eq("old")).limit(1000).build());
```

`update` and `delete` cannot be built without `where()`; the service, providers and SQL translator all reject unfiltered writes as well. A batch is `values([{...}, {...}])`.

## 3. Conflicts (upsert)

```ts
insert("customers").values({ email: "a@x", name: "A" })
  .conflictStrategy("update", "email")   // ON CONFLICT (email) DO UPDATE ...
  .build();
```

`"error"` (default) fails on a duplicate, `"ignore"` skips it, `"update"` updates the existing row and needs the conflict columns.

## 4. HTTP

```ts
await app.register(nqpFastifyPlugin, { postgreSql: pg, mutations: true });
```

```http
POST /api/pg/customers/insert     → 201 (200 if nothing was created)
POST /api/pg/customers/update     → 200
POST /api/pg/customers/delete     → 200
Content-Type: application/nqp+json   (or application/json)
```

Mutation routes are not registered without `mutations: true`. Authentication stays your application's job; authorize writes with `postgreSqlOptions.security` (see [09](09-security.md)).

## 5. Transactions

A single mutation is already atomic. To group several, pass your own transaction connection; each mutation runs in a savepoint, so one failure does not abort the others:

```ts
const conn = await pool.connect();
try {
  await conn.query({ text: "BEGIN" });
  await service.insert("customers", doc1, { transaction: conn });
  await service.update("customers", doc2, { transaction: conn });
  await conn.query({ text: "COMMIT" });
} catch (e) { await conn.query({ text: "ROLLBACK" }); throw e; }
finally { conn.release(); }
```

Or set `mutationIsolationLevel: "serializable"` (with `pool`) to wrap each mutation in its own transaction. Over HTTP, add a transaction only through `mutations.context`; clients cannot set it.

## 6. When something fails

| Status / code | Likely cause and fix |
|---|---|
| 400 `validation.invalidMutation` | Read the message: it lists every problem (missing filter, bad field name, nested value…). |
| 400 `mutation.unknownField` | Column not in the source's metadata; check spelling and refresh metadata. |
| 400 `mutation.unsupported` / 501 | Provider or source lacks the action. Check `$capabilities` and `mutations: [...]`. |
| 403 `mutation.forbidden` | Source does not list the action, or a policy denied it. |
| 409 `mutation.constraintViolation` | `details.kind` says which: `unique`, `foreignKey`, `notNull`, `check`. |
| 409 `mutation.retryable` | Deadlock or serialization failure: retry the whole mutation. |
| 415 | Send `application/json` or `application/nqp+json`. |

`limit` on UPDATE/DELETE picks arbitrary rows (no ordering) and is not available on views. `bigint` columns come back from Prisma as `BigInt`; avoid returning them over JSON. The full list of codes is in [specifications/mutations.md](../specifications/mutations.md); a runnable end-to-end example is [examples/mutations-basic.mjs](../../examples/mutations-basic.mjs).
