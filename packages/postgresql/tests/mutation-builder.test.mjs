import assert from "node:assert/strict";
import test from "node:test";
import { deleteFrom, field, insert, update } from "@nexus-query/core";
import { NqpPostgreSqlTranslator } from "../dist/index.js";

test("builder documents translate to the expected parameterized SQL", () => {
  const t = new NqpPostgreSqlTranslator();

  const ins = t.translateInsert(
    insert("customers").values({ email: "a@x", name: "A" }).conflictStrategy("update", "email").returning("id").build(),
    "api.customers",
  );
  assert.equal(
    ins.text,
    'INSERT INTO "api"."customers" ("email", "name") VALUES ($1, $2) ON CONFLICT ("email") DO UPDATE SET "name" = EXCLUDED."name" RETURNING "id"',
  );

  const upd = t.translateUpdate(
    update("customers").where(field("id").eq(1)).values({ name: "B" }).limit(1).build(),
    "api.customers",
  );
  assert.equal(
    upd.text,
    'UPDATE "api"."customers" SET "name" = $1 WHERE ctid IN (SELECT ctid FROM "api"."customers" WHERE "id" = $2 LIMIT $3 FOR UPDATE)',
  );
  assert.deepEqual(upd.params, ["B", 1, 1]);

  const del = t.translateDelete(deleteFrom("customers").where(field("status").in(["x", "y"])).build(), "api.customers");
  assert.equal(del.text, 'DELETE FROM "api"."customers" WHERE "status" IN ($1, $2)');
});
