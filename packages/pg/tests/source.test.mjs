import assert from "node:assert/strict";
import test from "node:test";
import { PgNqpSource, mapPostgreSqlError } from "../dist/index.js";

const metadataRows = [
  { table_type: "VIEW", column_name: "id", data_type: "integer", is_nullable: "NO" },
  { table_type: "VIEW", column_name: "status", data_type: "text", is_nullable: "NO" },
];

function createSource(handler, options = {}) {
  const calls = [];
  const source = new PgNqpSource({
    client: {
      async query(config) {
        calls.push(config);
        if (config.text.includes("information_schema.tables")) return { rows: metadataRows };
        return handler(config, calls);
      },
    },
    sources: { customers: "api.customer_view" },
    queryTimeoutMs: 2500,
    ...options,
  });
  return { calls, source };
}

test("executes parameterized queries against configured source aliases", async () => {
  const controller = new AbortController();
  const { calls, source } = createSource(async () => ({ rows: [{ id: 7 }] }));
  const response = await source.executeFor("customers", {
    select: ["id"],
    filter: { eq: ["status", "active"] },
    page: { limit: 20, offset: 0 },
  }, { signal: controller.signal });

  assert.deepEqual(response.data, [{ id: 7 }]);
  assert.deepEqual(response.page, { limit: 20, offset: 0, totalCount: 1 });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].text, 'SELECT "id" FROM "api"."customer_view" WHERE "status" = $1 LIMIT 20 OFFSET 0');
  assert.deepEqual(calls[1].values, ["active"]);
  assert.equal(calls[1].query_timeout, 2500);
  assert.equal(Object.hasOwn(calls[1], "signal"), false);
});

test("runs an unpaginated count query when count is requested", async () => {
  const { calls, source } = createSource(async (config) =>
    config.text.startsWith("SELECT COUNT(*)")
      ? { rows: [{ total_count: "42" }] }
      : { rows: [{ id: 7 }] });
  const response = await source.executeFor("customers", {
    select: ["id"],
    page: { limit: 10, offset: 20 },
    count: true,
  });

  assert.equal(response.page.totalCount, 42);
  assert.equal(calls.length, 3);
  assert.match(calls[2].text, /^SELECT COUNT\(\*\) AS total_count FROM \(SELECT "id" FROM "api"\."customer_view"\)/);
  assert.doesNotMatch(calls[2].text, /LIMIT|OFFSET|ORDER BY/);
});

test("rejects provider limits before executing a data query", async () => {
  const { calls, source } = createSource(async () => ({ rows: [] }), { maxPageSize: 25, maxSortFields: 1 });
  await assert.rejects(source.executeFor("customers", { page: { limit: 26 } }), (error) => error.code === "page.limitExceeded");
  await assert.rejects(source.executeFor("customers", { page: { limit: 10, after: "cursor" } }), (error) => error.code === "page.cursorUnsupported");
  await assert.rejects(source.executeFor("customers", { sort: [{ field: "id" }, { field: "status" }] }), (error) => error.code === "sort.limitExceeded");
  assert.equal(calls.length, 0);
});

test("maps PostgreSQL failures without exposing database details", async () => {
  const { source } = createSource(async () => {
    const error = new Error("password and internal SQL must remain private");
    error.code = "42501";
    throw error;
  });

  await assert.rejects(
    source.executeFor("customers", { select: ["id"] }),
    (error) => error.code === "source.forbidden" && error.status === 403 && !error.message.includes("password"),
  );
  assert.equal(mapPostgreSqlError({ code: "57014" }).code, "query.cancelled");
  assert.equal(mapPostgreSqlError({ code: "42P01" }).status, 404);
  assert.equal(mapPostgreSqlError(new Error("secret")).message, "PostgreSQL query execution failed");
});

test("stops awaiting a query when the request signal is aborted", async () => {
  const controller = new AbortController();
  const { source } = createSource(async () => new Promise(() => {}));
  const execution = source.executeFor("customers", { select: ["id"] }, { signal: controller.signal });
  controller.abort();

  await assert.rejects(execution, (error) => error.code === "query.cancelled" && error.status === 408);
});