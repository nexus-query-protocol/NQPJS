import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { NqpProtocolError } from "@nexus-query/node";
import { nqpFastifyPlugin } from "../dist/index.js";

test("passes PostgreSQL source names separately from NQP documents", async () => {
  const app = Fastify();
  let received;

  await app.register(nqpFastifyPlugin, {
    postgreSql: {
      async executeFor(sourceName, query, context) {
        received = { sourceName, query, context };
        return { version: "1.0", data: [] };
      },
      async metadataFor() { return { name: "customers", fields: [] }; },
      async capabilities() { return {}; },
    },
  });

  const query = { version: "1.0", select: ["id"] };
  const response = await app.inject({
    method: "POST",
    url: "/api/pg/customers/query",
    payload: query,
  });

  assert.equal(response.statusCode, 200);
  assert.equal(received.sourceName, "customers");
  assert.deepEqual(received.query, query);
  assert.ok(received.context.signal instanceof AbortSignal);
  assert.equal(Object.hasOwn(received.query, "__source"), false);
  await app.close();
});

test("accepts and returns the NQP media type", async () => {
  const app = Fastify();
  await app.register(nqpFastifyPlugin, {
    postgreSql: {
      async executeFor() { return { version: "1.0", data: [] }; },
      async metadataFor() { return { name: "customers", fields: [] }; },
      async capabilities() { return {}; },
    },
  });

  const response = await app.inject({
    method: "POST",
    url: "/api/pg/customers/query",
    headers: { "content-type": "application/nqp+json", accept: "application/nqp+json" },
    payload: JSON.stringify({ version: "1.0", select: ["id"] }),
  });

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["content-type"], /^application\/nqp\+json/);
  await app.close();
});

test("validates PostgreSQL queries and returns their protocol status", async () => {
  const app = Fastify();
  let executions = 0;
  await app.register(nqpFastifyPlugin, {
    postgreSqlOptions: { maxPageSize: 25 },
    postgreSql: {
      async executeFor() { executions += 1; return { version: "1.0", data: [] }; },
      async metadataFor() { return { name: "customers", fields: [] }; },
      async capabilities() { return {}; },
    },
  });

  const response = await app.inject({
    method: "POST",
    url: "/api/pg/customers/query",
    payload: { version: "1.0", page: { limit: 26 } },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "validation.invalidQuery");
  assert.equal(executions, 0);
  await app.close();
});

test("preserves provider authorization status codes", async () => {
  const app = Fastify();
  await app.register(nqpFastifyPlugin, {
    postgreSql: {
      async executeFor() {
        throw new NqpProtocolError("source.forbidden", "Source is forbidden", 403);
      },
      async metadataFor() { return { name: "customers", fields: [] }; },
      async capabilities() { return {}; },
    },
  });

  const response = await app.inject({ method: "POST", url: "/api/pg/customers/query", payload: {} });
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), {
    error: { code: "source.forbidden", message: "Source is forbidden" },
  });
  await app.close();
});