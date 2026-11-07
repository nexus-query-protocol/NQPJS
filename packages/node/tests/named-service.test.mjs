import assert from "node:assert/strict";
import test from "node:test";
import { NqpNamedQueryService } from "../dist/index.js";

test("validates named queries before provider execution", async () => {
  let executions = 0;
  const service = new NqpNamedQueryService({
    async executeFor() { executions += 1; return { version: "1.0", data: [] }; },
    async metadataFor(sourceName) { return { name: sourceName, fields: [] }; },
    async capabilities() { return {}; },
  }, { maxPageSize: 25 });

  await assert.rejects(
    service.query("customers", { page: { limit: 26 } }),
    (error) => error.code === "validation.invalidQuery" && error.status === 400,
  );
  assert.equal(executions, 0);
});

test("forwards source names, protocol documents, and execution context", async () => {
  let received;
  const source = {
    async executeFor(sourceName, query, context) {
      received = { sourceName, query, context };
      return { version: "1.0", data: [] };
    },
    async metadataFor(sourceName) { return { name: sourceName, fields: [] }; },
    async capabilities() { return {}; },
  };
  const service = new NqpNamedQueryService(source);
  const query = { select: ["id"] };
  const context = { requestId: "request-1" };

  await service.query("customers", query, context);

  assert.deepEqual(received, { sourceName: "customers", query, context });
});