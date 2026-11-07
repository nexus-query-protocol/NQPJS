import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execute = promisify(execFile);

test("runs every repository conformance fixture", async () => {
  const directory = fileURLToPath(new URL("../../../conformance", import.meta.url));
  const cli = fileURLToPath(new URL("../dist/index.js", import.meta.url));
  const { stdout, stderr } = await execute(process.execPath, [cli, "conformance", "--directory", directory]);

  assert.equal(stderr, "");
  assert.match(stdout, /PASS valid-basic\.json/);
  assert.match(stdout, /PASS planning-invalid-groupby\.json/);
  assert.match(stdout, /Conformance: 8\/8 passed/);
});