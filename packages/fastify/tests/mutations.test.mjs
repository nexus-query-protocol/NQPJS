import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { NqpProtocolError, NqpQueryService, NqpSecurityPipeline } from "@nexus-query/node";
import { PgNqpSource } from "@nexus-query/pg";
import { nqpFastifyPlugin } from "../dist/index.js";

const writable = {
  comparisonOperators: ["eq", "neq", "gt", "gte", "lt", "lte"],
  logicalOperators: ["and", "or", "not"],
  functions: [],
  aggregateFunctions: [],
  supportsCount: true,
  supportsDistinct: true,
  supportsGroupBy: true,
  supportsInsert: true,
  supportsUpdate: true,
  supportsDelete: true,
  supportedConflictStrategies: ["error", "ignore"],
  supportsReturningClause: true,
};

function namedSource(overrides = {}) {
  const calls = [];
  const respond = (action, rowsAffected = 1) => async (sourceName, mutation, context) => {
    calls.push({ action, sourceName, mutation, context });
    return { version: "1.0", action, rowsAffected, data: [] };
  };
  return {
    calls,
    async metadataFor(name) { return { name, fields: [] }; },
    async capabilities() { return writable; },
    async executeFor() { return { version: "1.0", data: [] }; },
    insertFor: respond("insert"),
    updateFor: respond("update"),
    deleteFor: respond("delete"),
    ...overrides,
  };
}

async function build(source, pluginOptions = {}) {
  const app = Fastify();
  await app.register(nqpFastifyPlugin, { postgreSql: source, mutations: true, ...pluginOptions });
  return app;
}

const json = { "content-type": "application/json" };
const nqp = { "content-type": "application/nqp+json" };
const post = (app, url, payload, headers = json) => app.inject({ method: "POST", url, headers, payload: typeof payload === "string" ? payload : JSON.stringify(payload) });

test("mutation routes do not exist unless enabled", async () => {
  const source = namedSource();
  const app = await build(source, { mutations: undefined });
  for (const action of ["insert", "update", "delete"]) {
    assert.equal((await post(app, `/api/pg/customers/${action}`, {})).statusCode, 404);
  }
  assert.equal(source.calls.length, 0);
  await app.close();
});

test("insert returns 201 with the NQP media type and binds the source name and action", async () => {
  const source = namedSource();
  const app = await build(source);
  const body = { values: { email: "a@x" }, returning: ["id"] };

  const res = await post(app, "/api/pg/customers/insert", body, nqp);

  assert.equal(res.statusCode, 201);
  assert.match(res.headers["content-type"], /^application\/nqp\+json/);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.deepEqual(res.json(), { version: "1.0", action: "insert", rowsAffected: 1, data: [] });

  const [call] = source.calls;
  assert.equal(call.sourceName, "customers");
  assert.deepEqual(call.mutation, { ...body, action: "insert", resource: "customers" });
  assert.ok(call.context.signal instanceof AbortSignal);
  assert.equal(typeof call.context.requestId, "string");
  await app.close();
});

test("update and delete return 200; an insert that created nothing returns 200", async () => {
  const source = namedSource({ insertFor: async () => ({ version: "1.0", action: "insert", rowsAffected: 0, data: [] }) });
  const app = await build(source);

  assert.equal((await post(app, "/api/pg/customers/update", { filter: { eq: ["id", 1] }, values: { name: "x" } })).statusCode, 200);
  assert.equal((await post(app, "/api/pg/customers/delete", { filter: { eq: ["id", 1] } })).statusCode, 200);
  assert.equal((await post(app, "/api/pg/customers/insert", { values: { a: 1 }, conflictStrategy: "ignore" })).statusCode, 200);
  await app.close();
});

test("only JSON content types are accepted, checked before any parsing", async () => {
  const source = namedSource();
  const app = await build(source);
  const url = "/api/pg/customers/delete";
  const payload = JSON.stringify({ filter: { eq: ["id", 1] } });

  for (const headers of [{ "content-type": "text/plain" }, { "content-type": "application/x-www-form-urlencoded" }, { "content-type": "multipart/form-data; boundary=x" }, {}]) {
    const res = await app.inject({ method: "POST", url, headers, payload });
    assert.equal(res.statusCode, 415, JSON.stringify(headers));
    assert.equal(res.json().error.code, "request.unsupportedMediaType");
  }
  assert.equal(source.calls.length, 0);

  for (const type of ["application/json; charset=utf-8", "application/nqp+json; charset=utf-8", "APPLICATION/JSON"]) {
    assert.equal((await app.inject({ method: "POST", url, headers: { "content-type": type }, payload })).statusCode, 200, type);
  }
  await app.close();
});

test("malformed or empty bodies are client errors, not 500s", async () => {
  const app = await build(namedSource());
  const url = "/api/pg/customers/insert";

  for (const headers of [json, nqp]) {
    for (const payload of ["{bad", ""]) {
      const res = await app.inject({ method: "POST", url, headers, payload });
      assert.equal(res.statusCode, 400, `${headers["content-type"]} ${JSON.stringify(payload)}`);
    }
  }
  for (const payload of ["[]", "null", "42", '"text"']) {
    const res = await post(app, url, payload, nqp);
    assert.equal(res.statusCode, 400, payload);
    assert.equal(res.json().error.code, "validation.invalidMutation");
  }
  await app.close();
});

test("the same parser fix applies to query routes", async () => {
  const app = await build(namedSource());
  const res = await app.inject({ method: "POST", url: "/api/pg/customers/query", headers: nqp, payload: "{bad" });
  assert.equal(res.statusCode, 400);
  await app.close();
});

test("the route fixes the action; contradictions are rejected", async () => {
  const source = namedSource();
  const app = await build(source);

  const res = await post(app, "/api/pg/customers/delete", { action: "insert", filter: { eq: ["id", 1] } });
  assert.equal(res.statusCode, 400);
  assert.equal(res.json().error.code, "validation.actionMismatch");

  assert.equal((await post(app, "/api/pg/customers/delete", { action: "delete", filter: { eq: ["id", 1] } })).statusCode, 200);
  assert.equal(source.calls.length, 1);
  await app.close();
});

test("service validation, resource binding and unfiltered-write protection reach the client as 400", async () => {
  const source = namedSource();
  const app = await build(source);

  const unfiltered = await post(app, "/api/pg/customers/delete", {});
  assert.equal(unfiltered.statusCode, 400);
  assert.equal(unfiltered.json().error.code, "validation.invalidMutation");

  const mismatch = await post(app, "/api/pg/customers/delete", { resource: "secrets", filter: { eq: ["id", 1] } });
  assert.equal(mismatch.statusCode, 400);
  assert.equal(mismatch.json().error.code, "validation.resourceMismatch");

  const bad = await post(app, "/api/pg/customers/insert", { values: { "bad name": 1 } });
  assert.equal(bad.statusCode, 400);
  assert.equal(source.calls.length, 0);

  const allowed = await build(namedSource(), { postgreSqlOptions: { mutation: { allowUnfilteredDelete: true } } });
  assert.equal((await post(allowed, "/api/pg/customers/delete", {})).statusCode, 200);
  await app.close();
  await allowed.close();
});

test("enforces the mutation body limit", async () => {
  const source = namedSource();
  const app = await build(source, { mutations: { bodyLimit: 200 } });
  const res = await post(app, "/api/pg/customers/insert", { values: { note: "x".repeat(500) } });
  assert.equal(res.statusCode, 413);
  assert.equal(source.calls.length, 0);
  await app.close();
});

test("provider statuses pass through; unexpected errors are generic 500s", async () => {
  const fail = (error) => build(namedSource({ deleteFor: async () => { throw error; } }));
  const del = (app) => post(app, "/api/pg/customers/delete", { filter: { eq: ["id", 1] } });

  let app = await fail(new NqpProtocolError("mutation.constraintViolation", "Mutation violates a unique constraint", 409, { kind: "unique" }));
  let res = await del(app);
  assert.equal(res.statusCode, 409);
  assert.deepEqual(res.json().error, { code: "mutation.constraintViolation", message: "Mutation violates a unique constraint", details: { kind: "unique" } });
  await app.close();

  app = await fail(new Error("password=hunter2 at /srv/db.js"));
  res = await del(app);
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.json(), { error: { code: "internal.error", message: "Internal server error" } });
  assert.equal(res.body.includes("hunter2"), false);
  await app.close();

  const readOnly = namedSource();
  delete readOnly.deleteFor;
  app = await build(readOnly);
  res = await del(app);
  assert.equal(res.statusCode, 501);
  assert.equal(res.json().error.code, "mutation.unsupported");
  await app.close();
});

test("the context hook controls audit/tenant/transaction; the request body cannot", async () => {
  const source = namedSource();
  const transaction = { query() {} };
  const app = await build(source, {
    mutations: {
      context: async (request, base) => ({ ...base, tenantId: "t1", audit: { actor: request.headers["x-actor"] }, transaction }),
    },
  });

  await app.inject({ method: "POST", url: "/api/pg/customers/delete", headers: { ...json, "x-actor": "alice" }, payload: JSON.stringify({ filter: { eq: ["id", 1] } }) });
  assert.equal(source.calls[0].context.tenantId, "t1");
  assert.deepEqual(source.calls[0].context.audit, { actor: "alice" });
  assert.equal(source.calls[0].context.transaction, transaction);
  await app.close();

  const plain = namedSource();
  const app2 = await build(plain);
  await post(app2, "/api/pg/customers/delete", { filter: { eq: ["id", 1] }, transaction: "evil", audit: { actor: "root" }, tenantId: "other" });
  assert.equal(plain.calls[0].context.transaction, undefined);
  assert.equal(plain.calls[0].context.audit, undefined);
  assert.equal(plain.calls[0].context.tenantId, undefined);
  await app2.close();
});

test("security policies run for HTTP mutations and can deny with a status", async () => {
  const security = new NqpSecurityPipeline([{
    authorize() {},
    authorizeMutation(mutation) {
      if (mutation.action === "delete") throw new NqpProtocolError("mutation.forbidden", "Deleting is not allowed", 403);
    },
  }]);
  const source = namedSource();
  const app = await build(source, { postgreSqlOptions: { security } });

  const denied = await post(app, "/api/pg/customers/delete", { filter: { eq: ["id", 1] } });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.json().error.code, "mutation.forbidden");
  assert.equal((await post(app, "/api/pg/customers/insert", { values: { a: 1 } })).statusCode, 201);
  assert.deepEqual(source.calls.map((c) => c.action), ["insert"]);
  await app.close();
});

test("generic service routes expose mutations under the NQP prefix", async () => {
  const calls = [];
  const respond = (action) => async (mutation, context) => { calls.push({ action, mutation, context }); return { version: "1.0", action, rowsAffected: 1, data: [] }; };
  const service = new NqpQueryService({
    async metadata() { return { name: "x", fields: [] }; },
    async capabilities() { return writable; },
    async execute() { return { version: "1.0", data: [] }; },
    insert: respond("insert"), update: respond("update"), delete: respond("delete"),
  });

  const app = Fastify();
  await app.register(nqpFastifyPlugin, { service, mutations: true });

  const res = await post(app, "/api/nqp/insert", { resource: "customers", values: { a: 1 } }, nqp);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(calls[0].mutation, { resource: "customers", values: { a: 1 }, action: "insert" });
  assert.equal((await post(app, "/api/nqp/update", { resource: "customers", filter: { eq: ["id", 1] }, values: { a: 2 } })).statusCode, 200);
  assert.equal((await post(app, "/api/nqp/insert", { values: { a: 1 } })).statusCode, 400, "resource is required without a named source");
  await app.close();

  const off = Fastify();
  await off.register(nqpFastifyPlugin, { service });
  assert.equal((await post(off, "/api/nqp/insert", { resource: "customers", values: { a: 1 } })).statusCode, 404);
  await off.close();
});

test("HTTP to SQL end to end through the pg provider", async () => {
  const sql = [];
  const metadataRows = ["id", "email", "name"].map((column_name) => ({ table_type: "BASE TABLE", column_name, data_type: "text", is_nullable: "YES" }));
  const source = new PgNqpSource({
    client: {
      async query(config) {
        if (config.text.includes("information_schema.tables")) return { rows: metadataRows };
        sql.push(config);
        if (config.text.startsWith("INSERT")) return { rows: [{ id: 7 }], rowCount: 1 };
        if (config.text.includes("23505")) throw Object.assign(new Error("dup"), { code: "23505" });
        return { rows: [], rowCount: 4 };
      },
    },
    sources: { customers: { schema: "api", object: "customers", mutations: ["insert", "delete"] }, audit: "api.audit_log" },
  });
  const app = await build(source);

  const created = await post(app, "/api/pg/customers/insert", { values: { email: "a@x", name: "A" }, returning: ["id"] }, nqp);
  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json().data, [{ id: 7 }]);
  assert.equal(sql[0].text, 'INSERT INTO "api"."customers" ("email", "name") VALUES ($1, $2) RETURNING "id"');
  assert.deepEqual(sql[0].values, ["a@x", "A"]);

  const removed = await post(app, "/api/pg/customers/delete", { filter: { eq: ["email", "x'; DROP TABLE t;--"] } });
  assert.equal(removed.json().rowsAffected, 4);
  assert.equal(sql[1].text, 'DELETE FROM "api"."customers" WHERE "email" = $1');
  assert.deepEqual(sql[1].values, ["x'; DROP TABLE t;--"]);

  const forbiddenUpdate = await post(app, "/api/pg/customers/update", { filter: { eq: ["id", 1] }, values: { name: "n" } });
  assert.equal(forbiddenUpdate.statusCode, 400, "capabilities reject update because no source allows it");
  assert.equal(forbiddenUpdate.json().error.code, "mutation.unsupported");
  const readOnly = await post(app, "/api/pg/audit/insert", { values: { a: 1 } });
  assert.equal(readOnly.statusCode, 403);
  assert.equal(readOnly.json().error.code, "mutation.forbidden");
  await app.close();
});
