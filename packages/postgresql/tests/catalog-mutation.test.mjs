import assert from "node:assert/strict";
import test from "node:test";
import { PostgreSqlSourceCatalog } from "../dist/index.js";

const table = (name, nullable = "YES") => ({ table_type: "BASE TABLE", column_name: name, data_type: "text", is_nullable: nullable });
const columns = [table("id", "NO"), table("name"), table("email")];

function catalogWith(sources, rows = columns) {
  const calls = [];
  const catalog = new PostgreSqlSourceCatalog({
    client: { async query(text, params) { calls.push({ text, params }); return { rows }; } },
    sources,
  });
  return { calls, catalog };
}

const sources = {
  readonly: "api.customers",
  rw: { schema: "api", object: "customers", mutations: ["insert", "update"] },
};

test("sources are read-only unless mutations are listed", async () => {
  const { calls, catalog } = catalogWith(sources);

  assert.deepEqual(catalog.allowedMutations("readonly"), []);
  assert.deepEqual(catalog.allowedMutations("rw"), ["insert", "update"]);
  assert.deepEqual(catalog.allowedMutations("unknown"), []);
  assert.equal(catalog.supportsMutation("update"), true);
  assert.equal(catalog.supportsMutation("delete"), false);

  for (const [name, action] of [["readonly", "insert"], ["rw", "delete"], ["unknown", "insert"]]) {
    await assert.rejects(
      catalog.validateMutation(name, { action, resource: name, values: { name: "x" }, filter: { eq: ["id", 1] } }),
      (e) => e.code === "mutation.forbidden" && e.status === 403,
      `${name}/${action}`,
    );
  }
  assert.equal(calls.length, 0, "permission is checked before any metadata query");
});

test("validates written, filtered, returned and conflict fields against metadata", async () => {
  const { catalog } = catalogWith(sources);

  const ok = await catalog.validateMutation("rw", {
    action: "update",
    resource: "rw",
    filter: { and: [{ eq: ["id", 1] }, { not: { isNull: ["email"] } }] },
    values: { name: "x" },
    returning: ["id"],
  });
  assert.equal(ok.object, "customers");

  const bad = [
    { action: "insert", values: { nope: 1 } },
    { action: "insert", values: [{ name: "a" }, { zzz: 1 }] },
    { action: "insert", values: { name: "a" }, conflictStrategy: "ignore", conflictFields: ["missing"] },
    { action: "update", values: { name: "a" }, filter: { eq: ["missing", 1] } },
    { action: "update", values: { name: "a" }, filter: { eq: ["id", 1] }, returning: ["missing"] },
  ];

  for (const mutation of bad) {
    await assert.rejects(
      catalog.validateMutation("rw", { resource: "rw", ...mutation }),
      (e) => e.code === "mutation.unknownField" && e.status === 400 && Array.isArray(e.details),
      JSON.stringify(mutation),
    );
  }
});

test("rejects limit on views", async () => {
  const view = columns.map((c) => ({ ...c, table_type: "VIEW" }));
  const { catalog } = catalogWith({ v: { object: "customer_view", mutations: ["delete"] } }, view);

  await assert.rejects(
    catalog.validateMutation("v", { action: "delete", resource: "v", filter: { eq: ["id", 1] }, limit: 5 }),
    (e) => e.code === "mutation.limitUnsupported",
  );
  assert.ok(await catalog.validateMutation("v", { action: "delete", resource: "v", filter: { eq: ["id", 1] } }));
});
