import assert from "node:assert/strict";
import test from "node:test";
import { NqpProtocolError, isNqpProtocolError } from "../dist/index.js";

test("recognizes protocol errors", () => {
  assert.equal(isNqpProtocolError(new NqpProtocolError("x.y", "message")), true);
});

test("recognizes protocol errors from another copy of the package", () => {
  const brand = Symbol.for("@nqp/node.NqpProtocolError");
  class ForeignProtocolError extends Error { [brand] = true; }
  const foreign = new ForeignProtocolError("foreign");
  assert.equal(foreign instanceof NqpProtocolError, false);
  assert.equal(isNqpProtocolError(foreign), true);
});

test("rejects other values", () => {
  assert.equal(isNqpProtocolError(new Error("plain")), false);
  assert.equal(isNqpProtocolError(null), false);
  assert.equal(isNqpProtocolError({ code: "x.y" }), false);
});
