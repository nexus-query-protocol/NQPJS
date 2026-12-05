import assert from "node:assert/strict";
import test from "node:test";
import {
  NqpNamedQueryService,
  NqpQueryService,
  NqpSecurityPipeline,
  getMutationWriteFields,
} from "../dist/index.js";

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
  supportedConflictStrategies: ["error"],
  supportsReturningClause: true,
};

function recordingSource(capabilities = writable) {
  const calls = [];
  const respond = (action) => async (...args) => {
    calls.push({ action, args });
    return { version: "1.0", action, rowsAffected: 1, data: [] };
  };
  return {
    calls,
    async metadata() { return { name: "x", fields: [] }; },
    async capabilities() { return capabilities; },
    async execute() { return { version: "1.0", data: [] }; },
    insert: respond("insert"),
    update: respond("update"),
    delete: respond("delete"),
  };
}

const insert = { action: "insert", resource: "customers", values: { name: "Alice" } };
const update = { action: "update", resource: "customers", filter: { eq: ["id", 1] }, values: { name: "Bob" } };
const del = { action: "delete", resource: "customers", filter: { eq: ["id", 1] } };

test("routes insert, update and delete to the source with context", async () => {
  const source = recordingSource();
  const service = new NqpQueryService(source);
  const context = { requestId: "r1" };

  assert.equal((await service.insert(insert, context)).action, "insert");
  assert.equal((await service.update(update, context)).action, "update");
  assert.equal((await service.delete(del, context)).action, "delete");
  assert.deepEqual(source.calls.map((c) => c.action), ["insert", "update", "delete"]);
  assert.equal(source.calls[0].args[1], context);
});

test("rejects invalid mutations before reaching the source", async () => {
  const source = recordingSource();
  const service = new NqpQueryService(source);

  await assert.rejects(
    service.delete({ action: "delete", resource: "customers" }),
    (e) => e.code === "validation.invalidMutation" && e.status === 400,
  );
  assert.equal(source.calls.length, 0);
});

test("allows unfiltered deletes only when configured", async () => {
  const source = recordingSource();
  const service = new NqpQueryService(source, { mutation: { allowUnfilteredDelete: true } });
  await service.delete({ action: "delete", resource: "customers" });
  assert.equal(source.calls.length, 1);
});

test("returns 501 for read-only sources", async () => {
  const { insert: _i, update: _u, delete: _d, ...readOnly } = recordingSource();
  const service = new NqpQueryService(readOnly);

  await assert.rejects(
    service.insert(insert),
    (e) => e.code === "mutation.unsupported" && e.status === 501,
  );
});

test("rejects mutations the provider capabilities do not allow", async () => {
  const source = recordingSource({ ...writable, supportsDelete: false });
  const service = new NqpQueryService(source);

  await assert.rejects(
    service.delete(del),
    (e) => e.code === "mutation.unsupported" && e.status === 400,
  );
  await assert.rejects(
    service.insert({ ...insert, conflictStrategy: "ignore" }),
    (e) => e.code === "mutation.unsupported",
  );
  assert.equal(source.calls.length, 0);
});

test("runs the security pipeline before execution and honours denial", async () => {
  const source = recordingSource();
  const seen = [];
  const security = new NqpSecurityPipeline([
    {
      authorize() {},
      authorizeMutation(mutation, context) {
        seen.push(getMutationWriteFields(mutation));
        if (getMutationWriteFields(mutation).includes("role")) {
          throw Object.assign(new Error("denied"), { code: "mutation.forbidden", status: 403 });
        }
      },
    },
  ]);
  const service = new NqpQueryService(source, { security });

  await service.insert(insert);
  await assert.rejects(
    service.update({ ...update, values: { role: "admin" } }),
    (e) => e.code === "mutation.forbidden",
  );
  assert.deepEqual(seen, [["name"], ["role"]]);
  assert.deepEqual(source.calls.map((c) => c.action), ["insert"]);
});

test("getMutationWriteFields collects fields across batch rows", () => {
  assert.deepEqual(
    getMutationWriteFields({ action: "insert", resource: "t", values: [{ a: 1 }, { b: 2 }] }).sort(),
    ["a", "b"],
  );
  assert.deepEqual(getMutationWriteFields(del), []);
});

function namedSource() {
  const calls = [];
  const respond = (action) => async (sourceName, mutation, context) => {
    calls.push({ action, sourceName, mutation, context });
    return { version: "1.0", action, rowsAffected: 1, data: [] };
  };
  return {
    calls,
    async metadataFor(name) { return { name, fields: [] }; },
    async capabilities() { return writable; },
    async executeFor() { return { version: "1.0", data: [] }; },
    insertFor: respond("insert"),
    updateFor: respond("update"),
    deleteFor: respond("delete"),
  };
}

test("named service binds the source name as the mutation resource", async () => {
  const source = namedSource();
  const service = new NqpNamedQueryService(source);

  await service.insert("public.customers", { action: "insert", values: { name: "A" } });
  await service.update("public.customers", { ...update, resource: undefined });
  await service.delete("public.customers", { ...del, resource: "public.customers" });

  assert.deepEqual(source.calls.map((c) => c.mutation.resource), Array(3).fill("public.customers"));
  assert.deepEqual(source.calls.map((c) => c.sourceName), Array(3).fill("public.customers"));
});

test("named service rejects a resource that differs from the source name", async () => {
  const source = namedSource();
  const service = new NqpNamedQueryService(source);

  await assert.rejects(
    service.delete("customers", { ...del, resource: "secrets" }),
    (e) => e.code === "validation.resourceMismatch" && e.status === 400,
  );
  assert.equal(source.calls.length, 0);
});

test("existing SELECT behaviour is unchanged for read-only named sources", async () => {
  const service = new NqpNamedQueryService({
    async executeFor() { return { version: "1.0", data: [{ id: 1 }] }; },
    async metadataFor(name) { return { name, fields: [] }; },
    async capabilities() { return {}; },
  });
  assert.deepEqual((await service.query("customers", {})).data, [{ id: 1 }]);
});
