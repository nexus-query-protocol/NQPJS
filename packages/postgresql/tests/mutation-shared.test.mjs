import assert from "node:assert/strict";
import test from "node:test";
import { assertMutationWithinLimits, mutationErrorForSqlState } from "../dist/index.js";

test("maps mutation SQLSTATEs and ignores the rest", () => {
  const e = mutationErrorForSqlState("23505");
  assert.deepEqual([e.code, e.status, e.details], ["mutation.constraintViolation", 409, { kind: "unique" }]);
  assert.equal(mutationErrorForSqlState("22001").status, 400);
  assert.equal(mutationErrorForSqlState("55P03").code, "mutation.retryable");
  for (const other of ["42501", "XX000", undefined, 23505]) assert.equal(mutationErrorForSqlState(other), undefined);
});

test("enforces batch size and field limits for inserts only", () => {
  const insert = (values) => ({ action: "insert", resource: "t", values });
  assert.doesNotThrow(() => assertMutationWithinLimits(insert([{ a: 1 }])));
  assert.throws(() => assertMutationWithinLimits(insert([{ a: 1 }, { a: 2 }]), { maxMutationBatchSize: 1 }), (e) => e.code === "mutation.batchTooLarge");
  assert.throws(() => assertMutationWithinLimits(insert({ a: 1, b: 2 }), { maxMutationFields: 1 }), (e) => e.code === "mutation.tooManyFields");
  assert.doesNotThrow(() => assertMutationWithinLimits({ action: "delete", resource: "t", filter: { eq: ["a", 1] } }, { maxMutationBatchSize: 0 }));
});
