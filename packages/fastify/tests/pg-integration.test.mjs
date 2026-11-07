import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import pg from "pg";
import { PgNqpSource } from "@nexus-query/pg";
import { nqpFastifyPlugin } from "../dist/index.js";

const enabled = process.env.NQP_PG_INTEGRATION === "1";

test("serves metadata and queries through the configured PostgreSQL database", { skip: !enabled }, async () => {
  const { host, port } = parseHost(process.env.PG_HOST ?? "localhost");
  const pool = new pg.Pool({
    host,
    port,
    user: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    database: process.env.PG_DATABASE,
  });
  const app = Fastify();

  try {
    const relationResult = await pool.query(`SELECT t.table_schema, t.table_name, c.column_name
FROM information_schema.tables AS t
JOIN information_schema.columns AS c
  ON c.table_schema = t.table_schema AND c.table_name = t.table_name
WHERE t.table_schema NOT IN ('pg_catalog', 'information_schema')
  AND t.table_type IN ('BASE TABLE', 'VIEW')
ORDER BY t.table_schema, t.table_name, c.ordinal_position`);
    const relation = relationResult.rows.find((row) =>
      [row.table_schema, row.table_name, row.column_name].every((value) => /^[A-Za-z_][A-Za-z0-9_$]*$/.test(value)));
    assert.ok(relation, "The database must contain a relation with a queryable column");

    const source = new PgNqpSource({
      client: pool,
      sources: { liveSource: { schema: relation.table_schema, object: relation.table_name } },
      maxPageSize: 10,
      queryTimeoutMs: 5000,
    });
    await app.register(nqpFastifyPlugin, {
      postgreSql: source,
      postgreSqlOptions: { maxPageSize: 10 },
    });

    const metadata = await app.inject({ method: "GET", url: "/api/pg/liveSource/metadata" });
    assert.equal(metadata.statusCode, 200);
    assert.equal(metadata.json().name, "liveSource");
    assert.ok(metadata.json().fields.some((field) => field.name === relation.column_name));

    const query = await app.inject({
      method: "POST",
      url: "/api/pg/liveSource/query",
      payload: { version: "1.0", select: [relation.column_name], page: { limit: 1, offset: 0 } },
    });
    assert.equal(query.statusCode, 200, query.body);
    assert.ok(Array.isArray(query.json().data));
  } finally {
    await app.close();
    await pool.end();
  }
});

function parseHost(value) {
  const match = /^(.*):(\d+)$/.exec(value);
  return match ? { host: match[1], port: Number(match[2]) } : { host: value, port: 5432 };
}