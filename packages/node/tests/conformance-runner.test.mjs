import assert from "node:assert/strict";
import test from "node:test";
import { runNamedSourceConformance } from "../dist/index.js";

test("executes successful cases and evaluates rejection cases without execution", async () => {
  const executed = [];
  const source = {
    async executeFor(_sourceName, query) { executed.push(query); return { version: "1.0", data: [] }; },
    async metadataFor(sourceName) { return { name: sourceName, fields: [] }; },
    async capabilities() {
      return {
        comparisonOperators: ["eq"], logicalOperators: ["and", "or", "not"], functions: [], aggregateFunctions: [],
        supportsCount: true, supportsDistinct: true, supportsGroupBy: false,
      };
    },
  };
  const results = await runNamedSourceConformance(source, "customers", [
    { name: "valid", category: "valid", query: { filter: { eq: ["id", 1] } } },
    { name: "invalid", category: "invalid", query: { filter: { regex: ["id", ".*"] } } },
    { name: "unsupported", category: "planning-invalid", query: { groupBy: [{ fields: ["status"] }] } },
  ]);

  assert.equal(results.every((result) => result.passed), true);
  assert.deepEqual(results.map((result) => result.executed), [true, false, false]);
  assert.equal(executed.length, 1);
});