import assert from "node:assert/strict";
import test from "node:test";
import { PostgreSqlSourceCatalog } from "../dist/index.js";

function catalogWith(rows, options = {}) {
  const calls = [];
  const catalog = new PostgreSqlSourceCatalog({
    client: {
      async query(text, params) {
        calls.push({ text, params });
        return { rows };
      },
    },
    sources: { customers: "api.customer_view" },
    ...options,
  });
  return { calls, catalog };
}

const columns = [
  { table_type: "VIEW", column_name: "id", data_type: "integer", is_nullable: "NO" },
  { table_type: "VIEW", column_name: "name", data_type: "text", is_nullable: "YES" },
  { table_type: "VIEW", column_name: "status", data_type: "text", is_nullable: "NO" },
];

test("resolves configured aliases and caches table/view metadata", async () => {
  const { calls, catalog } = catalogWith(columns);
  const first = await catalog.metadataFor("customers");
  const second = await catalog.metadataFor("customers");

  assert.deepEqual(first, {
    name: "customers",
    schema: "api",
    object: "customer_view",
    objectType: "view",
    fields: [
      { name: "id", type: "integer", nullable: false, selectable: true, filterable: true, sortable: true },
      { name: "name", type: "text", nullable: true, selectable: true, filterable: true, sortable: true },
      { name: "status", type: "text", nullable: false, selectable: true, filterable: true, sortable: true },
    ],
  });
  assert.strictEqual(second, first);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].params, ["api", "customer_view"]);
  assert.match(calls[0].text, /t\.table_type IN \('BASE TABLE', 'VIEW'\)/);
});

test("denies aliases that are not explicitly configured", async () => {
  const { calls, catalog } = catalogWith(columns);

  await assert.rejects(
    catalog.metadataFor("users"),
    (error) => error.code === "source.forbidden" && error.status === 403,
  );
  assert.equal(calls.length, 0);
});

test("reports configured objects that do not exist", async () => {
  const { catalog } = catalogWith([]);

  await assert.rejects(
    catalog.metadataFor("customers"),
    (error) => error.code === "source.notFound" && error.status === 404,
  );
});

test("validates every query field and permits aggregate aliases in sorting", async () => {
  const { catalog } = catalogWith(columns);
  await catalog.validateQuery("customers", {
    select: ["status"],
    filter: { eq: ["status", "active"] },
    aggregate: [{ field: "id", function: "count", alias: "total" }],
    groupBy: [{ fields: ["status"] }],
    sort: [{ field: "total", direction: "desc" }],
  });

  await assert.rejects(
    catalog.validateQuery("customers", { filter: { eq: ["password", "secret"] }, select: ["private_note"] }),
    (error) => error.code === "query.unknownField"
      && error.status === 400
      && error.details.length === 2
      && error.details[0].path === "$.select[0]",
  );
});

test("supports explicit cache invalidation", async () => {
  const { calls, catalog } = catalogWith(columns);
  await catalog.metadataFor("customers");
  catalog.invalidate("customers");
  await catalog.metadataFor("customers");

  assert.equal(calls.length, 2);
});