import assert from "node:assert/strict";
import test from "node:test";
import { NqpNamedQueryService } from "@nexus-query/node";
import { PrismaNqpSource, mapPrismaMutationError } from "../dist/index.js";

const metadataRows = ["id", "email", "name", "status"].map((column_name) => ({
  table_type: "BASE TABLE", column_name, data_type: "text", is_nullable: "YES",
}));

const sources = {
  customers: { schema: "api", object: "customers", mutations: ["insert", "update", "delete"] },
  audit: "api.audit_log",
};

// Mimics PrismaClientKnownRequestError for failed raw queries.
const prismaDbError = (sqlState) =>
  Object.assign(new Error(`Raw query failed. Code: ${sqlState}. Message: Key (email)=(secret@x)`), { code: "P2010", meta: { code: sqlState, message: "Key (email)=(secret@x)" } });

function createSource(options = {}) {
  const log = [];
  const client = {
    async $queryRawUnsafe(text, ...params) {
      log.push({ method: "query", text, params });
      if (text.includes("information_schema.tables")) return metadataRows;
      if (options.fail?.(text)) throw options.fail(text);
      return options.rows ?? [{ id: 5 }];
    },
    async $executeRawUnsafe(text, ...params) {
      log.push({ method: "execute", text, params });
      if (options.fail?.(text)) throw options.fail(text);
      return options.count ?? 3;
    },
    ...options.client,
  };
  const source = new PrismaNqpSource({ client, sources, ...options.source });
  const dml = () => log.filter((c) => !c.text.includes("information_schema"));
  return { log, dml, source, client };
}

const insert = { action: "insert", resource: "customers", values: { email: "a@x", name: "A" } };
const update = { action: "update", resource: "customers", filter: { eq: ["id", 1] }, values: { status: "gone" } };
const del = { action: "delete", resource: "customers", filter: { eq: ["id", 1] } };

test("uses $queryRawUnsafe with RETURNING and $executeRawUnsafe without it", async () => {
  const { dml, source } = createSource();

  const withRows = await source.insertFor("customers", { ...insert, returning: ["id"] });
  assert.deepEqual(withRows, { version: "1.0", action: "insert", rowsAffected: 1, data: [{ id: 5 }] });

  const withoutRows = await source.updateFor("customers", update);
  assert.deepEqual([withoutRows.action, withoutRows.rowsAffected, withoutRows.data], ["update", 3, []]);

  await source.deleteFor("customers", del);

  assert.deepEqual(dml().map((c) => [c.method, c.text]), [
    ["query", 'INSERT INTO "api"."customers" ("email", "name") VALUES ($1, $2) RETURNING "id"'],
    ["execute", 'UPDATE "api"."customers" SET "status" = $1 WHERE "id" = $2'],
    ["execute", 'DELETE FROM "api"."customers" WHERE "id" = $1'],
  ]);
  assert.deepEqual(dml()[0].params, ["a@x", "A"]);
});

test("insert/update/delete without sourceName use mutation.resource as the alias", async () => {
  const { dml, source } = createSource();
  await source.insert(insert);
  await source.update(update);
  await source.delete(del);
  assert.equal(dml().length, 3);
  await assert.rejects(source.insert({ ...insert, resource: "api.secrets" }), (e) => e.code === "mutation.forbidden");
});

test("sources are read-only unless they list mutations; fields are checked before executing", async () => {
  const { log, dml, source } = createSource();

  await assert.rejects(source.insertFor("audit", { ...insert, resource: "audit" }), (e) => e.code === "mutation.forbidden" && e.status === 403);
  assert.equal(log.length, 0);

  await assert.rejects(source.deleteFor("customers", { ...del, filter: { eq: ["nope", 1] } }), (e) => e.code === "mutation.unknownField");
  await assert.rejects(source.deleteFor("customers", { action: "delete", resource: "customers" }), (e) => e.code === "mutation.filterRequired");
  assert.equal(dml().length, 0);
});

test("enforces batch size and field limits before touching the database", async () => {
  const { log, source } = createSource({ source: { maxMutationBatchSize: 1, maxMutationFields: 1 } });

  await assert.rejects(source.insertFor("customers", { ...insert, values: [{ name: "a" }, { name: "b" }] }), (e) => e.code === "mutation.batchTooLarge");
  await assert.rejects(source.insertFor("customers", insert), (e) => e.code === "mutation.tooManyFields");
  assert.equal(log.length, 0);
});

test("does not start an already-cancelled mutation", async () => {
  const controller = new AbortController();
  controller.abort();
  const { log, source } = createSource();
  await assert.rejects(source.deleteFor("customers", del, { signal: controller.signal }), (e) => e.code === "query.cancelled");
  assert.equal(log.length, 0);
});

test("errors map like the pg provider and never expose Prisma messages", async () => {
  const failing = (error) => createSource({ fail: (t) => (t.startsWith("INSERT") ? error : undefined) }).source.insertFor("customers", { ...insert, returning: ["id"] });

  await assert.rejects(failing(prismaDbError("23505")), (e) => e.code === "mutation.constraintViolation" && e.status === 409 && e.details.kind === "unique" && !JSON.stringify(e).includes("secret"));
  await assert.rejects(failing(prismaDbError("23503")), (e) => e.details.kind === "foreignKey");
  await assert.rejects(failing(prismaDbError("22P02")), (e) => e.code === "mutation.invalidValue" && e.status === 400);
  await assert.rejects(failing(prismaDbError("40P01")), (e) => e.code === "mutation.retryable");
  await assert.rejects(failing(Object.assign(new Error("conflict"), { code: "P2034" })), (e) => e.code === "mutation.retryable" && e.status === 409);
  await assert.rejects(failing(Object.assign(new Error("expired"), { code: "P2028" })), (e) => e.code === "query.cancelled" && e.status === 408);
  await assert.rejects(failing(prismaDbError("42501")), (e) => e.code === "source.forbidden");
  await assert.rejects(failing(prismaDbError("42P01")), (e) => e.status === 404);
  await assert.rejects(failing(new Error("raw prisma internals")), (e) => e.code === "provider.queryFailed" && e.status === 500 && !e.message.includes("internals"));
  await assert.rejects(failing(Object.assign(new Error("x"), { code: "23505" })), (e) => e.code === "mutation.constraintViolation");
  assert.equal(mapPrismaMutationError(undefined).code, "provider.queryFailed");
});

test("reports a clear error when $executeRawUnsafe is unavailable and no rows are requested", async () => {
  const { source } = createSource({ client: { $executeRawUnsafe: undefined } });
  await assert.rejects(source.deleteFor("customers", del), (e) => e.code === "mutation.unsupported" && e.status === 501);
  assert.equal((await source.deleteFor("customers", { ...del, returning: ["id"] })).rowsAffected, 1);
});

test("runs inside a savepoint on a caller-owned Prisma transaction", async () => {
  const log = [];
  const tx = {
    async $queryRawUnsafe(text) { log.push(text); return [{ id: 1 }]; },
    async $executeRawUnsafe(text) {
      log.push(text);
      if (text.startsWith("DELETE")) throw prismaDbError("23503");
      return 1;
    },
  };
  const { dml, source } = createSource();

  await source.insertFor("customers", { ...insert, returning: ["id"] }, { transaction: tx });
  assert.equal(log[0], 'SAVEPOINT "nqp_sp_1"');
  assert.match(log[1], /^INSERT INTO/);
  assert.equal(log[2], 'RELEASE SAVEPOINT "nqp_sp_1"');

  log.length = 0;
  await assert.rejects(source.deleteFor("customers", del, { transaction: tx }), (e) => e.code === "mutation.constraintViolation");
  assert.deepEqual(log.map((t) => t.split(" ").slice(0, 2).join(" ")), ["SAVEPOINT \"nqp_sp_2\"", "DELETE FROM", "ROLLBACK TO", "RELEASE SAVEPOINT"]);

  assert.equal(dml().length, 0, "the root client is not used");
  await assert.rejects(source.deleteFor("customers", del, { transaction: {} }), (e) => e.code === "transaction.invalid");
  await assert.rejects(source.deleteFor("customers", del, { transaction: { $queryRawUnsafe() {} } }), (e) => e.code === "transaction.invalid");
});

test("mutationIsolationLevel runs the statement in an interactive transaction", async () => {
  const txLog = [];
  const calls = [];
  const tx = {
    async $executeRawUnsafe(text) { txLog.push(text); return 2; },
    async $queryRawUnsafe(text) { txLog.push(text); return [{ id: 1 }]; },
  };
  const { dml, source } = createSource({
    source: { mutationIsolationLevel: "serializable", transactionTimeoutMs: 4000 },
    client: { async $transaction(fn, options) { calls.push(options); return fn(tx); } },
  });

  const res = await source.updateFor("customers", update);
  assert.equal(res.rowsAffected, 2);
  assert.deepEqual(calls, [{ isolationLevel: "Serializable", timeout: 4000 }]);
  assert.equal(txLog.length, 1);
  assert.equal(dml().length, 0, "the root client is not used outside the transaction");
});

test("failures inside the interactive transaction propagate (Prisma rolls back) and are mapped", async () => {
  const tx = { async $executeRawUnsafe() { throw prismaDbError("40001"); }, async $queryRawUnsafe() { return []; } };
  const { source } = createSource({
    source: { mutationIsolationLevel: "repeatable read" },
    client: { async $transaction(fn) { return fn(tx); } },
  });
  await assert.rejects(source.deleteFor("customers", del), (e) => e.code === "mutation.retryable");
});

test("mutationIsolationLevel requires client.$transaction", () => {
  assert.throws(() => createSource({ source: { mutationIsolationLevel: "serializable" } }), /requires client\.\$transaction/);
});

test("capabilities advertise only the mutations that sources allow; SELECT metadata is unchanged", async () => {
  const caps = await createSource().source.capabilities();
  assert.deepEqual([caps.supportsInsert, caps.supportsUpdate, caps.supportsDelete], [true, true, true]);
  assert.equal(caps.supportsFederation, true);

  const readOnly = new PrismaNqpSource({ client: { async $queryRawUnsafe() { return []; } }, allowedSources: ["a"] });
  const ro = await readOnly.capabilities();
  assert.deepEqual([ro.supportsInsert, ro.supportsUpdate, ro.supportsDelete], [false, false, false]);
});

test("works end to end through NqpNamedQueryService", async () => {
  const { dml, source } = createSource();
  const service = new NqpNamedQueryService(source);

  const ok = await service.insert("customers", { action: "insert", values: { email: "z@x", name: "Z" }, conflictStrategy: "ignore", returning: ["id"] });
  assert.deepEqual(ok.data, [{ id: 5 }]);
  assert.match(dml().at(-1).text, /ON CONFLICT DO NOTHING RETURNING "id"$/);

  await assert.rejects(service.delete("customers", { action: "delete" }), (e) => e.code === "validation.invalidMutation");
  await assert.rejects(service.insert("audit", { action: "insert", values: { a: 1 } }), (e) => e.code === "mutation.forbidden");
});
