import assert from "node:assert/strict";
import test from "node:test";
import { PrismaNqpSource } from "../dist/index.js";

test("executes an NQP document against an explicit PostgreSQL source", async () => {
  let statement;
  const source = new PrismaNqpSource({
    allowedSources: ["customers"],
    client: {
      async $queryRawUnsafe(text, ...params) {
        if (text.includes("information_schema.tables")) {
          return [
            { table_type: "BASE TABLE", column_name: "id", data_type: "integer", is_nullable: "NO" },
            { table_type: "BASE TABLE", column_name: "status", data_type: "text", is_nullable: "NO" },
          ];
        }
        statement = { text, params };
        return [{ id: 7 }];
      },
    },
  });

  const query = { version: "1.0", select: ["id"], filter: { eq: ["status", "active"] } };
  const response = await source.executeFor("customers", query);

  assert.equal(statement.text, 'SELECT "id" FROM "public"."customers" WHERE "status" = $1');
  assert.deepEqual(statement.params, ["active"]);
  assert.deepEqual(response.data, [{ id: 7 }]);
  assert.equal(Object.hasOwn(query, "__source"), false);
});

test("maps a public source alias to its configured PostgreSQL view", async () => {
  const statements = [];
  const source = new PrismaNqpSource({
    sources: { customerReport: "reporting.customer_summary" },
    client: {
      async $queryRawUnsafe(text, ...params) {
        statements.push({ text, params });
        if (text.includes("information_schema.tables")) {
          return [{ table_type: "VIEW", column_name: "customer_id", data_type: "uuid", is_nullable: "NO" }];
        }
        return [];
      },
    },
  });

  const metadata = await source.metadataFor("customerReport");
  await source.executeFor("customerReport", { select: ["customer_id"] });

  assert.equal(metadata.objectType, "view");
  assert.equal(statements.length, 2);
  assert.match(statements[1].text, /FROM "reporting"\."customer_summary"/);
});

test("legacy execution reports a missing source instead of failing internally", async () => {
  const source = new PrismaNqpSource({
    client: { async $queryRawUnsafe() { return []; } },
  });

  await assert.rejects(
    source.execute({ version: "1.0" }),
    (error) => error.code === "source.required" && error.status === 400,
  );
});