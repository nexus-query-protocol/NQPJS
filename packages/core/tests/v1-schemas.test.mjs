import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

const schemaRoot = new URL("../../../specification/v1.0/", import.meta.url);

async function validator(name) {
  const schema = JSON.parse(await readFile(new URL(`${name}.schema.json`, schemaRoot), "utf8"));
  return new Ajv2020({ strict: true }).compile(schema);
}

test("v1 query schema accepts the stable query contract", async () => {
  const validate = await validator("query");
  assert.equal(validate({
    version: "1.0",
    select: ["id", "name"],
    filter: { and: [{ eq: ["status", "active"] }, { in: ["region", ["eu", "us"]] }] },
    sort: [{ field: "name", direction: "asc" }],
    page: { limit: 20, offset: 0 },
    count: true,
  }), true, JSON.stringify(validate.errors));
  assert.equal(validate({ version: "1.0", filter: { regex: ["name", ".*"] } }), false);
  assert.equal(validate({ version: "0.1" }), false);
});

test("v1 response schema supports paged and unpaged responses", async () => {
  const validate = await validator("response");
  assert.equal(validate({ version: "1.0", data: [] }), true, JSON.stringify(validate.errors));
  assert.equal(validate({ version: "1.0", data: [], page: { limit: 10, offset: 0, totalCount: 42 } }), true, JSON.stringify(validate.errors));
  assert.equal(validate({ version: "1.0", data: [], page: { limit: 10, offset: 0 } }), false);
});

test("v1 capability schema supports protocol and provider forms", async () => {
  const validate = await validator("capabilities");
  assert.equal(validate({
    version: "1.0",
    operators: { comparison: ["eq"], logical: ["and"], nullChecks: ["isNull"], functions: ["contains"] },
    limits: { maxPageSize: 100, maxSortFields: 10 },
  }), true, JSON.stringify(validate.errors));
  assert.equal(validate({
    comparisonOperators: ["eq"], logicalOperators: ["and"], functions: [], aggregateFunctions: ["count"],
    supportsCount: true, supportsDistinct: true, supportsGroupBy: true,
  }), true, JSON.stringify(validate.errors));
});

test("v1 error schema enforces stable error envelopes", async () => {
  const validate = await validator("error");
  assert.equal(validate({ error: { code: "query.invalid", message: "Invalid query" } }), true, JSON.stringify(validate.errors));
  assert.equal(validate({ error: { message: "Invalid query" } }), false);
});