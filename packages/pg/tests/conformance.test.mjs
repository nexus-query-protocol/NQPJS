import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runNamedSourceConformance } from "@nexus-query/node";
import { PgNqpSource } from "../dist/index.js";

test("passes shared conformance cases through the pg adapter", async () => {
  const root = new URL("../../../conformance/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  const cases = [];
  const fields = new Set();
  for (const entry of manifest.cases) {
    const testCase = JSON.parse(await readFile(new URL(`cases/${entry.file}`, root), "utf8"));
    collectQueryFields(testCase.query, fields);
    cases.push({ name: entry.file, ...testCase });
  }

  let executions = 0;
  const source = new PgNqpSource({
    sources: { conformance: "public.conformance_rows" },
    client: {
      async query(config) {
        if (config.text.includes("information_schema.tables")) {
          return {
            rows: [...fields].map((field) => ({
              table_type: "BASE TABLE",
              column_name: field,
              data_type: field === "amount" || field === "age" ? "numeric" : "text",
              is_nullable: "YES",
            })),
          };
        }
        executions += 1;
        return config.text.startsWith("SELECT COUNT(*)")
          ? { rows: [{ total_count: "0" }] }
          : { rows: [] };
      },
    },
  });

  const results = await runNamedSourceConformance(source, "conformance", cases);

  assert.deepEqual(results.filter((result) => !result.passed), []);
  assert.equal(results.filter((result) => result.executed).length, 4);
  assert.equal(executions, 5);
});

function collectQueryFields(query, fields) {
  query.select?.forEach((field) => fields.add(field));
  query.sort?.forEach((sort) => fields.add(sort.field));
  query.distinct?.forEach((field) => fields.add(field));
  query.aggregate?.forEach((aggregate) => fields.add(aggregate.field));
  query.groupBy?.forEach((group) => group.fields.forEach((field) => fields.add(field)));
  if (query.filter) collectExpressionFields(query.filter, fields);
}

function collectExpressionFields(expression, fields) {
  const operator = Object.keys(expression)[0];
  const operands = expression[operator];
  if (operator === "and" || operator === "or") operands.forEach((item) => collectExpressionFields(item, fields));
  else if (operator === "not") collectExpressionFields(operands, fields);
  else if (Array.isArray(operands) && typeof operands[0] === "string") fields.add(operands[0]);
}