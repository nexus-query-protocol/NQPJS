import assert from "node:assert/strict";
import test from "node:test";
import {
  NqpPostgreSqlTranslator,
  beginTransactionSql,
  releaseSavepointSql,
  rollbackToSavepointSql,
  savepointSql,
} from "../dist/index.js";

const translator = () => new NqpPostgreSqlTranslator();

test("translates a single-row insert with returning", () => {
  const f = translator().translateInsert({
    action: "insert",
    resource: "x",
    values: { name: "Alice", age: 30 },
    returning: ["id", "created_at"],
  }, "api.customers");

  assert.equal(f.text, 'INSERT INTO "api"."customers" ("name", "age") VALUES ($1, $2) RETURNING "id", "created_at"');
  assert.deepEqual(f.params, ["Alice", 30]);
});

test("multi-row insert unions columns and uses DEFAULT for missing values", () => {
  const f = translator().translateInsert({
    action: "insert",
    resource: "x",
    values: [{ a: 1 }, { b: 2 }, { a: 3, b: null, c: undefined }],
  }, "t");

  assert.equal(f.text, 'INSERT INTO "public"."t" ("a", "b") VALUES ($1, DEFAULT), (DEFAULT, $2), ($3, $4)');
  assert.deepEqual(f.params, [1, 2, 3, null]);
});

test("insert conflict strategies", () => {
  const base = { action: "insert", resource: "x", values: { email: "a@b.c", name: "A" } };

  assert.equal(translator().translateInsert({ ...base, conflictStrategy: "error" }, "t").text.includes("ON CONFLICT"), false);
  assert.match(translator().translateInsert({ ...base, conflictStrategy: "ignore" }, "t").text, / ON CONFLICT DO NOTHING$/);
  assert.match(
    translator().translateInsert({ ...base, conflictStrategy: "ignore", conflictFields: ["email"] }, "t").text,
    / ON CONFLICT \("email"\) DO NOTHING$/,
  );
  assert.match(
    translator().translateInsert({ ...base, conflictStrategy: "update", conflictFields: ["email"] }, "t").text,
    / ON CONFLICT \("email"\) DO UPDATE SET "name" = EXCLUDED\."name"$/,
  );
});

test("upsert requires a target and a column to update", () => {
  const base = { action: "insert", resource: "x", values: { email: "a" }, conflictStrategy: "update" };
  assert.throws(() => translator().translateInsert(base, "t"), (e) => e.code === "mutation.conflictTargetRequired");
  assert.throws(
    () => translator().translateInsert({ ...base, conflictFields: ["email"] }, "t"),
    (e) => e.code === "mutation.nothingToUpdate",
  );
});

test("insert rejects empty and malformed values", () => {
  const t = translator();
  assert.throws(() => t.translateInsert({ action: "insert", resource: "x", values: [] }, "t"), (e) => e.code === "mutation.emptyValues");
  assert.throws(() => t.translateInsert({ action: "insert", resource: "x", values: {} }, "t"), (e) => e.code === "mutation.emptyValues");
  assert.throws(() => t.translateInsert({ action: "insert", resource: "x", values: [null] }, "t"), (e) => e.code === "mutation.invalidValues");
});

test("translates update with SET before WHERE parameters", () => {
  const f = translator().translateUpdate({
    action: "update",
    resource: "x",
    filter: { and: [{ eq: ["status", "active"] }, { lt: ["age", 5] }] },
    values: { status: "inactive", note: null },
    returning: ["id"],
  }, "customers");

  assert.equal(f.text, 'UPDATE "public"."customers" SET "status" = $1, "note" = $2 WHERE ("status" = $3 AND "age" < $4) RETURNING "id"');
  assert.deepEqual(f.params, ["inactive", null, "active", 5]);
});

test("update with limit targets a locked ctid subselect and parameterizes the limit", () => {
  const f = translator().translateUpdate({
    action: "update",
    resource: "x",
    filter: { eq: ["a", 1] },
    values: { b: 2 },
    limit: 10,
  }, "t");

  assert.equal(
    f.text,
    'UPDATE "public"."t" SET "b" = $1 WHERE ctid IN (SELECT ctid FROM "public"."t" WHERE "a" = $2 LIMIT $3 FOR UPDATE)',
  );
  assert.deepEqual(f.params, [2, 1, 10]);
});

test("update rejects empty values and non-error conflict strategies", () => {
  const base = { action: "update", resource: "x", filter: { eq: ["a", 1] }, values: { b: 1 } };
  assert.throws(() => translator().translateUpdate({ ...base, values: {} }, "t"), (e) => e.code === "mutation.emptyValues");
  assert.throws(() => translator().translateUpdate({ ...base, conflictStrategy: "ignore" }, "t"), (e) => e.code === "mutation.unsupportedConflictStrategy");
});

test("translates delete with filter, returning and limit", () => {
  const simple = translator().translateDelete({
    action: "delete",
    resource: "x",
    filter: { in: ["id", [1, 2, 3]] },
    returning: ["id"],
  }, "t");
  assert.equal(simple.text, 'DELETE FROM "public"."t" WHERE "id" IN ($1, $2, $3) RETURNING "id"');
  assert.deepEqual(simple.params, [1, 2, 3]);

  const limited = translator().translateDelete({ action: "delete", resource: "x", filter: { isNull: ["a"] }, limit: 5 }, "t");
  assert.equal(
    limited.text,
    'DELETE FROM "public"."t" WHERE ctid IN (SELECT ctid FROM "public"."t" WHERE "a" IS NULL LIMIT $1 FOR UPDATE)',
  );
  assert.deepEqual(limited.params, [5]);
});

test("unfiltered update and delete are rejected unless the translator allows them", () => {
  const del = { action: "delete", resource: "x" };
  const upd = { action: "update", resource: "x", values: { a: 1 } };

  assert.throws(() => translator().translateDelete(del, "t"), (e) => e.code === "mutation.filterRequired");
  assert.throws(() => translator().translateUpdate(upd, "t"), (e) => e.code === "mutation.filterRequired");

  const permissive = new NqpPostgreSqlTranslator({ allowUnfilteredDelete: true, allowUnfilteredUpdate: true });
  assert.equal(permissive.translateDelete(del, "t").text, 'DELETE FROM "public"."t"');
  assert.equal(permissive.translateUpdate(upd, "t").text, 'UPDATE "public"."t" SET "a" = $1');
});

test("rejects invalid limits and mismatched actions", () => {
  const del = { action: "delete", resource: "x", filter: { eq: ["a", 1] } };
  for (const limit of [0, -1, 1.5, "5; DROP TABLE t"]) {
    assert.throws(() => translator().translateDelete({ ...del, limit }, "t"), (e) => e.code === "mutation.invalidLimit");
  }
  assert.throws(() => translator().translateDelete({ ...del, action: "update" }, "t"), (e) => e.code === "mutation.invalidAction");
});

test("never interpolates values or identifiers into SQL", () => {
  const evil = "x'; DROP TABLE users; --";

  const f = translator().translateInsert({ action: "insert", resource: "x", values: { name: evil } }, "t");
  assert.equal(f.text.includes("DROP"), false);
  assert.deepEqual(f.params, [evil]);

  const u = translator().translateUpdate({ action: "update", resource: "x", filter: { eq: ["id", evil] }, values: { name: evil } }, "t");
  assert.equal(u.text.includes("DROP"), false);
  assert.deepEqual(u.params, [evil, evil]);

  const bad = [
    () => translator().translateInsert({ action: "insert", resource: "x", values: { 'a"; DROP TABLE t; --': 1 } }, "t"),
    () => translator().translateUpdate({ action: "update", resource: "x", filter: { eq: ["id", 1] }, values: { a: 1 }, returning: ["id; DROP"] }, "t"),
    () => translator().translateDelete({ action: "delete", resource: "x", filter: { eq: ["bad col", 1] } }, "t"),
    () => translator().translateDelete({ action: "delete", resource: "x", filter: { eq: ["id", 1] } }, "t; DROP TABLE x"),
    () => translator().translateInsert({ action: "insert", resource: "x", values: { a: 1 }, conflictStrategy: "ignore", conflictFields: ["a) DO NOTHING; --"] }, "t"),
  ];
  for (const run of bad) {
    assert.throws(run, (e) => e.code === "source.invalidIdentifier");
  }
});

test("resets parameter numbering between mutations", () => {
  const t = translator();
  t.translateDelete({ action: "delete", resource: "x", filter: { eq: ["id", 1] } }, "t");
  const f = t.translateDelete({ action: "delete", resource: "x", filter: { eq: ["id", 2] } }, "t");
  assert.match(f.text, /"id" = \$1/);
  assert.deepEqual(f.params, [2]);
});

test("generates transaction and savepoint statements", () => {
  assert.equal(beginTransactionSql().text, "BEGIN");
  assert.equal(beginTransactionSql({ isolationLevel: "serializable", readOnly: false }).text, "BEGIN ISOLATION LEVEL SERIALIZABLE READ WRITE");
  assert.throws(() => beginTransactionSql({ isolationLevel: "serializable; DROP" }), (e) => e.code === "transaction.invalidIsolationLevel");
  assert.equal(savepointSql("sp_1").text, 'SAVEPOINT "sp_1"');
  assert.equal(releaseSavepointSql("sp_1").text, 'RELEASE SAVEPOINT "sp_1"');
  assert.equal(rollbackToSavepointSql("sp_1").text, 'ROLLBACK TO SAVEPOINT "sp_1"');
  assert.throws(() => savepointSql("a; b"), (e) => e.code === "source.invalidIdentifier");
});
