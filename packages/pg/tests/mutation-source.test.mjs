import assert from "node:assert/strict";
import test from "node:test";
import { NqpNamedQueryService } from "@nexus-query/node";
import { PgNqpSource, mapPostgreSqlMutationError } from "../dist/index.js";

const metadataRows = ["id", "email", "name", "status"].map((column_name) => ({
  table_type: "BASE TABLE", column_name, data_type: "text", is_nullable: "YES",
}));

const sources = {
  customers: { schema: "api", object: "customers", mutations: ["insert", "update", "delete"] },
  audit: "api.audit_log",
};

function createSource(handler = async () => ({ rows: [], rowCount: 0 }), options = {}) {
  const calls = [];
  const client = {
    async query(config) {
      calls.push(config);
      if (config.text.includes("information_schema.tables")) return { rows: metadataRows };
      return handler(config, calls);
    },
  };
  const source = new PgNqpSource({ client, sources, queryTimeoutMs: 1500, ...options });
  const dml = () => calls.filter((c) => !c.text.includes("information_schema"));
  return { calls, dml, source, client };
}

const insert = { action: "insert", resource: "customers", values: { email: "a@x", name: "A" }, returning: ["id"] };
const update = { action: "update", resource: "customers", filter: { eq: ["id", 1] }, values: { status: "gone" } };
const del = { action: "delete", resource: "customers", filter: { eq: ["id", 1] } };

test("executes parameterized mutations and maps results", async () => {
  const { dml, source } = createSource(async (config) =>
    config.text.startsWith("INSERT")
      ? { rows: [{ id: 5 }], rowCount: 1 }
      : { rows: [], rowCount: 3 });

  const inserted = await source.insertFor("customers", insert);
  assert.deepEqual(inserted, { version: "1.0", action: "insert", rowsAffected: 1, data: [{ id: 5 }] });

  const updated = await source.updateFor("customers", update);
  assert.deepEqual([updated.action, updated.rowsAffected, updated.data], ["update", 3, []]);

  const deleted = await source.deleteFor("customers", del);
  assert.equal(deleted.rowsAffected, 3);

  assert.deepEqual(dml().map((c) => c.text), [
    'INSERT INTO "api"."customers" ("email", "name") VALUES ($1, $2) RETURNING "id"',
    'UPDATE "api"."customers" SET "status" = $1 WHERE "id" = $2',
    'DELETE FROM "api"."customers" WHERE "id" = $1',
  ]);
  assert.deepEqual(dml()[0].values, ["a@x", "A"]);
  assert.equal(dml()[0].query_timeout, 1500);
});

test("insert/update/delete without sourceName use mutation.resource as the alias", async () => {
  const { dml, source } = createSource();
  await source.insert(insert);
  await source.update(update);
  await source.delete(del);
  assert.equal(dml().length, 3);
  await assert.rejects(source.insert({ ...insert, resource: "api.secrets" }), (e) => e.code === "mutation.forbidden");
});

test("sources are read-only unless they list mutations", async () => {
  const { calls, source } = createSource();
  await assert.rejects(
    source.insertFor("audit", { ...insert, resource: "audit" }),
    (e) => e.code === "mutation.forbidden" && e.status === 403,
  );
  assert.equal(calls.length, 0);
});

test("rejects unknown fields and action mismatches before executing", async () => {
  const { dml, source } = createSource();
  await assert.rejects(source.insertFor("customers", { ...insert, values: { nope: 1 } }), (e) => e.code === "mutation.unknownField");
  await assert.rejects(source.deleteFor("customers", { ...del, filter: { eq: ["nope", 1] } }), (e) => e.code === "mutation.unknownField");
  await assert.rejects(source.deleteFor("customers", { ...del, action: "update" }), (e) => e.code === "mutation.invalidAction");
  assert.equal(dml().length, 0);
});

test("enforces filter requirement, batch size and field count at the provider", async () => {
  const { dml, source } = createSource(undefined, { maxMutationBatchSize: 2, maxMutationFields: 1 });
  await assert.rejects(source.deleteFor("customers", { action: "delete", resource: "customers" }), (e) => e.code === "mutation.filterRequired");
  await assert.rejects(source.insertFor("customers", { ...insert, values: [{ name: "a" }, { name: "b" }, { name: "c" }] }), (e) => e.code === "mutation.batchTooLarge");
  await assert.rejects(source.insertFor("customers", { ...insert, values: { name: "a", email: "b" } }), (e) => e.code === "mutation.tooManyFields");
  assert.equal(dml().length, 0);

  const open = createSource(undefined, { allowUnfilteredDelete: true });
  await open.source.deleteFor("customers", { action: "delete", resource: "customers" });
  assert.equal(open.dml()[0].text, 'DELETE FROM "api"."customers"');
});

test("does not start a mutation that is already cancelled and does not abandon in-flight writes", async () => {
  const controller = new AbortController();
  controller.abort();
  const cancelled = createSource();
  await assert.rejects(cancelled.source.insertFor("customers", insert, { signal: controller.signal }), (e) => e.code === "query.cancelled");
  assert.equal(cancelled.calls.length, 0);

  const live = new AbortController();
  let finish;
  const { source } = createSource(() => new Promise((resolve) => { finish = () => resolve({ rows: [], rowCount: 1 }); }));
  const pending = source.deleteFor("customers", del, { signal: live.signal });
  await new Promise((r) => setTimeout(r, 20));
  live.abort();
  finish();
  assert.equal((await pending).rowsAffected, 1);
});

test("maps constraint, value, retryable and generic failures without leaking details", async () => {
  const fail = (code) => createSource(async () => {
    throw Object.assign(new Error('Key (email)=(secret@x) already exists'), { code, detail: "Key (email)=(secret@x)" });
  }).source.insertFor("customers", insert);

  await assert.rejects(fail("23505"), (e) => e.code === "mutation.constraintViolation" && e.status === 409 && e.details.kind === "unique" && !JSON.stringify(e).includes("secret"));
  await assert.rejects(fail("23503"), (e) => e.details.kind === "foreignKey");
  await assert.rejects(fail("23502"), (e) => e.details.kind === "notNull");
  await assert.rejects(fail("22P02"), (e) => e.code === "mutation.invalidValue" && e.status === 400);
  await assert.rejects(fail("40P01"), (e) => e.code === "mutation.retryable" && e.details.retryable === true);
  await assert.rejects(fail("40001"), (e) => e.code === "mutation.retryable");
  await assert.rejects(fail("42501"), (e) => e.code === "source.forbidden");
  await assert.rejects(fail(undefined), (e) => e.code === "provider.queryFailed" && e.status === 500);
  assert.equal(mapPostgreSqlMutationError({ code: "57014" }).code, "query.cancelled");
});

test("runs inside a savepoint on a caller-owned transaction and rolls back to it on failure", async () => {
  const log = [];
  const transaction = {
    async query(config) {
      log.push(config.text);
      if (config.text.startsWith("INSERT")) throw Object.assign(new Error("dup"), { code: "23505" });
      return { rows: [], rowCount: 1 };
    },
  };
  const { dml, source } = createSource();

  await source.deleteFor("customers", del, { transaction });
  assert.deepEqual(log, ['SAVEPOINT "nqp_sp_1"', 'DELETE FROM "api"."customers" WHERE "id" = $1', 'RELEASE SAVEPOINT "nqp_sp_1"']);
  assert.equal(dml().length, 0, "the pooled client is not used");

  log.length = 0;
  await assert.rejects(source.insertFor("customers", insert, { transaction }), (e) => e.code === "mutation.constraintViolation");
  assert.equal(log.length, 4);
  assert.equal(log[0], 'SAVEPOINT "nqp_sp_2"');
  assert.match(log[1], /^INSERT INTO "api"\."customers"/);
  assert.equal(log[2], 'ROLLBACK TO SAVEPOINT "nqp_sp_2"');
  assert.equal(log[3], 'RELEASE SAVEPOINT "nqp_sp_2"');

  await assert.rejects(source.deleteFor("customers", del, { transaction: {} }), (e) => e.code === "transaction.invalid");
});

function fakePool(behaviour = {}) {
  const log = [];
  const released = [];
  const connection = {
    async query(config) {
      log.push(config.text);
      if (behaviour.fail?.(config.text)) throw Object.assign(new Error("boom"), { code: behaviour.code ?? "40001" });
      return { rows: [], rowCount: 2 };
    },
    release(error) { released.push(error); },
  };
  return { log, released, pool: { async connect() { return connection; } } };
}

test("isolation level wraps the mutation in BEGIN/COMMIT on a pooled connection", async () => {
  const { log, released, pool } = fakePool();
  const { dml, source } = createSource(undefined, { pool, mutationIsolationLevel: "serializable" });

  const result = await source.updateFor("customers", update);
  assert.equal(result.rowsAffected, 2);
  assert.deepEqual(log, ["BEGIN ISOLATION LEVEL SERIALIZABLE", 'UPDATE "api"."customers" SET "status" = $1 WHERE "id" = $2', "COMMIT"]);
  assert.deepEqual(released, [undefined]);
  assert.equal(dml().length, 0);
});

test("transaction rolls back and releases the connection when the statement fails", async () => {
  const { log, released, pool } = fakePool({ fail: (t) => t.startsWith("UPDATE") });
  const { source } = createSource(undefined, { pool, mutationIsolationLevel: "repeatable read" });

  await assert.rejects(source.updateFor("customers", update), (e) => e.code === "mutation.retryable");
  assert.deepEqual(log.map((t) => t.split(" ")[0]), ["BEGIN", "UPDATE", "ROLLBACK"]);
  assert.deepEqual(released, [undefined]);
});

test("a failed rollback destroys the connection instead of returning it to the pool", async () => {
  const { released, pool } = fakePool({ fail: (t) => !t.startsWith("BEGIN") });
  const { source } = createSource(undefined, { pool, mutationIsolationLevel: "serializable" });

  await assert.rejects(source.updateFor("customers", update));
  assert.equal(released.length, 1);
  assert.ok(released[0] instanceof Error);
});

test("mutationIsolationLevel requires a pool", () => {
  assert.throws(() => createSource(undefined, { mutationIsolationLevel: "serializable" }), /requires a `pool`/);
});

test("capabilities advertise only the mutations that sources allow", async () => {
  const caps = await createSource().source.capabilities();
  assert.deepEqual([caps.supportsInsert, caps.supportsUpdate, caps.supportsDelete], [true, true, true]);
  assert.equal(caps.supportsReturningClause, true);

  const readOnly = new PgNqpSource({ client: { async query() { return { rows: [] }; } }, sources: { a: "public.a" } });
  const roCaps = await readOnly.capabilities();
  assert.deepEqual([roCaps.supportsInsert, roCaps.supportsUpdate, roCaps.supportsDelete], [false, false, false]);

  const partial = await createSource(undefined, {
    sources: { a: { object: "a", mutations: ["update"] } },
  }).source.capabilities();
  assert.deepEqual([partial.supportsInsert, partial.supportsUpdate, partial.supportsDelete], [false, true, false]);
});

test("works end to end through NqpNamedQueryService with validation and capability checks", async () => {
  const { dml, source } = createSource(async () => ({ rows: [{ id: 9 }], rowCount: 1 }));
  const service = new NqpNamedQueryService(source);

  const res = await service.insert("customers", { action: "insert", values: { email: "z@x" }, returning: ["id"], conflictStrategy: "update", conflictFields: ["email"] }).catch((e) => e);
  assert.equal(res.code, "mutation.nothingToUpdate");

  const ok = await service.insert("customers", { action: "insert", values: { email: "z@x", name: "Z" }, returning: ["id"], conflictStrategy: "update", conflictFields: ["email"] });
  assert.deepEqual(ok.data, [{ id: 9 }]);
  assert.match(dml().at(-1).text, /ON CONFLICT \("email"\) DO UPDATE SET "name" = EXCLUDED\."name" RETURNING "id"$/);

  await assert.rejects(service.delete("customers", { action: "delete" }), (e) => e.code === "validation.invalidMutation");
  await assert.rejects(service.insert("audit", { action: "insert", values: { a: 1 } }), (e) => e.code === "mutation.forbidden");
  await assert.rejects(service.delete("customers", { ...del, resource: "audit" }), (e) => e.code === "validation.resourceMismatch");
});
