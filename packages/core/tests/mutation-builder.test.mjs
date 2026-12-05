import assert from "node:assert/strict";
import test from "node:test";
import * as nqp from "../dist/index.js";
import {
  NqpDeleteBuilder,
  NqpInsertBuilder,
  NqpUpdateBuilder,
  deleteFrom,
  field,
  and,
  insert,
  update,
  validateDelete,
  validateInsert,
  validateMutation,
  validateUpdate,
} from "../dist/index.js";

test("insert builds a single-row document", () => {
  const doc = insert("public.customers").values({ name: "Alice", email: "a@x" }).returning("id", "created_at").build();

  assert.deepEqual(doc, {
    version: "1.0",
    action: "insert",
    resource: "public.customers",
    values: { name: "Alice", email: "a@x" },
    returning: ["id", "created_at"],
  });
  assert.equal(validateInsert(doc).valid, true);
});

test("insert supports batches through an array or addRow, and a one-element array collapses to an object", () => {
  const viaArray = insert("t").values([{ a: 1 }, { a: 2 }]).build();
  const viaAddRow = insert("t").addRow({ a: 1 }).addRow({ a: 2 }).build();
  assert.deepEqual(viaArray.values, [{ a: 1 }, { a: 2 }]);
  assert.deepEqual(viaAddRow, viaArray);
  assert.deepEqual(insert("t").values([{ a: 1 }]).build().values, { a: 1 });
  assert.equal(validateInsert(viaArray).valid, true);
});

test("insert conflict strategies carry their conflict fields", () => {
  const upsert = insert("t").values({ email: "a", name: "A" }).conflictStrategy("update", "email").build();
  assert.equal(upsert.conflictStrategy, "update");
  assert.deepEqual(upsert.conflictFields, ["email"]);
  assert.equal(validateInsert(upsert).valid, true);

  const ignore = insert("t").values({ a: 1 }).conflictStrategy("ignore").build();
  assert.equal(ignore.conflictStrategy, "ignore");
  assert.equal("conflictFields" in ignore, false);

  const reset = insert("t").values({ a: 1 }).conflictStrategy("update", "a").conflictStrategy("error").build();
  assert.equal("conflictFields" in reset, false);

  // upsert without a target is still caught by the validator
  assert.equal(validateInsert(insert("t").values({ a: 1 }).conflictStrategy("update").build()).valid, false);
});

test("undefined values are dropped so in-process documents validate like their JSON form", () => {
  const doc = insert("t").values({ a: 1, b: undefined }).build();
  assert.deepEqual(doc.values, { a: 1 });
  assert.equal(validateInsert(doc).valid, true);

  const batch = insert("t").values([{ a: 1, b: undefined }, { a: 2 }]).build();
  assert.deepEqual(batch.values, [{ a: 1 }, { a: 2 }]);
  assert.deepEqual(update("t").where(field("id").eq(1)).values({ x: undefined, y: 2 }).build().values, { y: 2 });
});

test("update builds a valid document", () => {
  const doc = update("customers")
    .where(and(field("status").eq("active"), field("age").lt(5)))
    .values({ status: "inactive" })
    .returning("id")
    .limit(10)
    .build();

  assert.deepEqual(doc, {
    version: "1.0",
    action: "update",
    resource: "customers",
    filter: { and: [{ eq: ["status", "active"] }, { lt: ["age", 5] }] },
    values: { status: "inactive" },
    returning: ["id"],
    limit: 10,
  });
  assert.equal(validateUpdate(doc).valid, true);
});

test("delete builds a valid document and is exported as both deleteFrom and delete", () => {
  const doc = deleteFrom("audit_logs").where(field("created_at").lt("2026-01-01")).limit(1000).returning("id").build();

  assert.deepEqual(doc, {
    version: "1.0",
    action: "delete",
    resource: "audit_logs",
    filter: { lt: ["created_at", "2026-01-01"] },
    returning: ["id"],
    limit: 1000,
  });
  assert.equal(validateDelete(doc).valid, true);
  assert.equal(nqp.delete, deleteFrom);
  assert.equal(nqp.delete("t").where(field("a").eq(1)).build().action, "delete");
});

test("incomplete builders refuse to build, so unfiltered writes cannot be produced", () => {
  assert.throws(() => insert("t").build(), /requires values/);
  assert.throws(() => update("t").values({ a: 1 }).build(), /requires where\(\).*unfiltered updates/);
  assert.throws(() => update("t").where(field("a").eq(1)).build(), /requires values/);
  assert.throws(() => deleteFrom("t").build(), /requires where\(\).*unfiltered deletes/);
});

test("inputs are snapshotted when passed in, and build() returns independent copies", () => {
  const row = { a: 1, tags: ["x"] };
  const filter = { eq: ["id", 1] };
  const builder = update("t").values(row).where(filter);

  // later changes to the caller's objects do not affect the builder
  row.a = 50;
  row.tags.push("y");
  filter.eq[1] = 50;

  const first = builder.build();
  assert.deepEqual(first.values, { a: 1, tags: ["x"] });
  assert.deepEqual(first.filter, { eq: ["id", 1] });

  // changes to a built document do not affect later builds
  first.values.a = 99;
  first.filter.eq[1] = 99;
  assert.deepEqual(builder.build().values, { a: 1, tags: ["x"] });
  assert.deepEqual(builder.build().filter, { eq: ["id", 1] });
  assert.notEqual(builder.build(), builder.build());
});

test("the factory functions return the exported builder classes", () => {
  assert.ok(insert("t") instanceof NqpInsertBuilder);
  assert.ok(update("t") instanceof NqpUpdateBuilder);
  assert.ok(deleteFrom("t") instanceof NqpDeleteBuilder);
});

test("builder output is accepted by validateMutation for every action", () => {
  for (const doc of [
    insert("t").values({ a: 1 }).build(),
    update("t").where(field("a").eq(1)).values({ b: 2 }).build(),
    deleteFrom("t").where(field("a").eq(1)).build(),
  ]) {
    assert.equal(validateMutation(doc).valid, true, doc.action);
    assert.equal(validateMutation(JSON.parse(JSON.stringify(doc))).valid, true, `${doc.action} after a JSON round trip`);
  }
});
