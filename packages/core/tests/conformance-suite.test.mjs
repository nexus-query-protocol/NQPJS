import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { evaluateConformanceCase } from "../dist/index.js";

test("passes every case in the shared conformance manifest", async () => {
  const root = new URL("../../../conformance/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  const results = [];

  for (const entry of manifest.cases) {
    const testCase = JSON.parse(await readFile(new URL(`cases/${entry.file}`, root), "utf8"));
    assert.equal(testCase.category, entry.category);
    results.push({ file: entry.file, ...evaluateConformanceCase(testCase) });
  }

  assert.equal(results.length, 8);
  assert.deepEqual(results.filter((result) => !result.passed), []);
});