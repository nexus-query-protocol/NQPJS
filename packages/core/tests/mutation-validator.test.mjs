import assert from "node:assert/strict";
import test from "node:test";
import {
  getMutationAction,
  nqpCoreProviderCapabilities,
  unsupportedMutationCapabilities,
  validateDelete,
  validateInsert,
  validateMutation,
  validateUpdate,
} from "../dist/index.js";

const insert = { action: "insert", resource: "public.customers", values: { name: "Alice" } };
const update = { action: "update", resource: "customers", filter: { eq: ["id", 1] }, values: { name: "Bob" } };
const del = { action: "delete", resource: "customers", filter: { eq: ["id", 1] } };

test("accepts valid insert, update and delete", () => {
  assert.equal(validateInsert(insert).valid, true);
  assert.equal(validateInsert({ ...insert, values: [{ a: 1 }, { a: 2 }] }).valid, true);
  assert.equal(validateUpdate(update).valid, true);
  assert.equal(validateDelete(del).valid, true);
});

test("validateMutation dispatches by action and rejects unknown actions", () => {
  assert.equal(validateMutation(del).valid, true);
  assert.equal(validateMutation({ action: "truncate" }).valid, false);
  assert.equal(validateMutation(null).valid, false);
  assert.equal(getMutationAction(update), "update");
  assert.equal(getMutationAction({ action: "select" }), undefined);
});

test("rejects invalid resource names", () => {
  for (const resource of ["", "a.b.c", "users; DROP TABLE x", "1abc"]) {
    assert.equal(validateInsert({ ...insert, resource }).valid, false, resource);
  }
});

test("rejects empty, malformed and nested values", () => {
  assert.equal(validateInsert({ ...insert, values: {} }).valid, false);
  assert.equal(validateInsert({ ...insert, values: [] }).valid, false);
  assert.equal(validateInsert({ ...insert, values: { "bad name": 1 } }).valid, false);
  assert.equal(validateInsert({ ...insert, values: { a: { nested: 1 } } }).valid, false);
  assert.equal(validateInsert({ ...insert, values: [{ a: 1 }, null] }).valid, false);
  assert.equal(validateUpdate({ ...update, values: {} }).valid, false);
  assert.equal(validateUpdate({ ...update, values: [{ a: 1 }] }).valid, false);
});

test("enforces batch size, field count and returning limits", () => {
  assert.equal(validateInsert({ ...insert, values: [{ a: 1 }, { a: 2 }] }, { maxBatchSize: 1 }).valid, false);
  assert.equal(validateInsert({ ...insert, values: { a: 1, b: 2 } }, { maxFields: 1 }).valid, false);
  assert.equal(validateInsert({ ...insert, returning: ["a", "b"] }, { maxReturningFields: 1 }).valid, false);
});

test("validates conflict strategy and conflict fields", () => {
  assert.equal(validateInsert({ ...insert, conflictStrategy: "ignore" }).valid, true);
  assert.equal(validateInsert({ ...insert, conflictStrategy: "merge" }).valid, false);
  assert.equal(validateInsert({ ...insert, conflictStrategy: "update", conflictFields: [] }).valid, false);
  assert.equal(validateInsert({ ...insert, conflictStrategy: "update" }).valid, false);
  assert.equal(validateInsert({ ...insert, conflictStrategy: "update", conflictFields: ["name"] }).valid, true);
});

test("requires filters for update and delete unless explicitly allowed", () => {
  const { filter: _u, ...noFilterUpdate } = update;
  const { filter: _d, ...noFilterDelete } = del;
  assert.equal(validateUpdate(noFilterUpdate).valid, false);
  assert.equal(validateDelete(noFilterDelete).valid, false);
  assert.equal(validateUpdate(noFilterUpdate, { allowUnfilteredUpdate: true }).valid, true);
  assert.equal(validateDelete(noFilterDelete, { allowUnfilteredDelete: true }).valid, true);
});

test("validates filter expressions in mutations", () => {
  assert.equal(validateDelete({ ...del, filter: {} }).valid, false);
  assert.equal(validateDelete({ ...del, filter: { regex: ["a", "b"] } }).valid, false);
  assert.equal(validateDelete({ ...del, filter: { eq: "id" } }).valid, false);
  assert.equal(validateDelete({ ...del, filter: { in: ["id", 1] } }).valid, false);
  assert.equal(validateDelete({ ...del, filter: { and: [] } }).valid, false);
  assert.equal(validateDelete({ ...del, filter: { and: [{ eq: ["a", 1] }, { not: { isNull: ["b"] } }] } }).valid, true);

  let deep = { eq: ["a", 1] };
  for (let i = 0; i < 12; i += 1) deep = { not: deep };
  assert.equal(validateDelete({ ...del, filter: deep }).valid, false);
});

test("rejects non-positive limits and unsupported versions", () => {
  assert.equal(validateUpdate({ ...update, limit: 0 }).valid, false);
  assert.equal(validateDelete({ ...del, limit: -5 }).valid, false);
  assert.equal(validateDelete({ ...del, version: "9.9" }).valid, false);
});

test("mutation support is opt-in for providers", () => {
  assert.notEqual(unsupportedMutationCapabilities(insert, nqpCoreProviderCapabilities).length, 0);

  const writable = {
    ...nqpCoreProviderCapabilities,
    supportsInsert: true,
    supportedConflictStrategies: ["error", "ignore"],
    supportsReturningClause: true,
  };
  assert.deepEqual(unsupportedMutationCapabilities(insert, writable), []);
  assert.equal(unsupportedMutationCapabilities({ ...insert, conflictStrategy: "update" }, writable).length, 1);
  assert.equal(unsupportedMutationCapabilities(update, writable).length, 1);
  assert.equal(unsupportedMutationCapabilities({ ...insert, returning: ["id"] }, { ...writable, supportsReturningClause: false }).length, 1);
});
