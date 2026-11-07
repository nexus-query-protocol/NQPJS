import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson, validateQuery } from "../dist/index.js";

test("rejects expressions containing multiple operators", () => {
  const result = validateQuery({ filter: { eq: ["status", "active"], gt: ["age", 30] } });
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /exactly one operator/);
});

test("rejects unknown filter operators", () => {
  const result = validateQuery({ filter: { regex: ["name", "^A"] } });
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /unknown filter operator/);
});

test("accepts nested function and membership expressions", () => {
  const result = validateQuery({
    filter: {
      and: [
        { contains: ["name", "smith"] },
        { in: ["status", ["active", "pending"]] },
      ],
    },
  });
  assert.deepEqual(result, { valid: true, errors: [] });
});

test("accepts supported protocol versions and rejects unknown versions", () => {
  assert.equal(validateQuery({ version: "0.1" }).valid, true);
  assert.equal(validateQuery({ version: "1.0" }).valid, true);
  const result = validateQuery({ version: "2.0" });
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /unsupported protocol version/);
  assert.equal(validateQuery({ version: "2.0" }, { supportedVersions: ["2.0"] }).valid, true);
});

test("canonicalizes object keys recursively while preserving array order", () => {
  assert.equal(
    canonicalJson({ version: "1.0", filter: { eq: ["status", "active"] }, select: ["name", "id"] }),
    '{"filter":{"eq":["status","active"]},"select":["name","id"],"version":"1.0"}',
  );
});