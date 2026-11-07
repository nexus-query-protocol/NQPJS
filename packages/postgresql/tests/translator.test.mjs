import assert from "node:assert/strict";
import test from "node:test";
import { NqpPostgreSqlTranslator, parsePostgreSqlSource, quoteIdentifier } from "../dist/index.js";

test("translates queries into parameterized PostgreSQL SQL", () => {
  const translator = new NqpPostgreSqlTranslator();
  const fragment = translator.translate({
    select: ["id", "name"],
    filter: { and: [{ eq: ["status", "active"] }, { gt: ["age", 30] }] },
    sort: [{ field: "name", direction: "desc" }],
    page: { limit: 20, offset: 40 },
  }, "api.customers");

  assert.equal(fragment.text, 'SELECT "id", "name" FROM "api"."customers" WHERE ("status" = $1 AND "age" > $2) ORDER BY "name" DESC LIMIT 20 OFFSET 40');
  assert.deepEqual(fragment.params, ["active", 30]);
});

test("resets parameter numbering between translations", () => {
  const translator = new NqpPostgreSqlTranslator();
  translator.translate({ filter: { eq: ["id", 1] } }, "customers");
  const fragment = translator.translate({ filter: { eq: ["id", 2] } }, "customers");

  assert.match(fragment.text, /"id" = \$1/);
  assert.deepEqual(fragment.params, [2]);
});

test("validates source and identifier syntax", () => {
  assert.deepEqual(parsePostgreSqlSource("customers", "api"), ["api", "customers"]);
  assert.equal(quoteIdentifier("order_items"), '"order_items"');
  assert.throws(() => parsePostgreSqlSource("public.customers.extra"), (error) => error.code === "source.invalidIdentifier");
  assert.throws(() => quoteIdentifier("id; DROP TABLE users"), (error) => error.code === "source.invalidIdentifier");
});