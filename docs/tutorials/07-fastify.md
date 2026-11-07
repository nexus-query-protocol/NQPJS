# 07 — Fastify Adapter

Install:

```bash
npm install fastify fastify-plugin @nexus-query/fastify
```

## Generic NQP endpoint

```ts
import Fastify from "fastify";
import nqpFastifyPlugin from "@nexus-query/fastify";

const app = Fastify();
await app.register(nqpFastifyPlugin, {
  service,
  prefix: "/api/nqp"
});

await app.listen({ port: 3000 });
```

This exposes:

```text
POST /api/nqp/query
GET  /api/nqp/$metadata
GET  /api/nqp/$capabilities
```

## PostgreSQL routes

Pass either a direct `pg` source or a Prisma source through the plugin. A generic `service` is not required when the application exposes only named PostgreSQL routes:

```ts
import { Pool } from "pg";
import { PgNqpSource } from "@nexus-query/pg";

const [host, port = "5432"] = process.env.PG_HOST!.split(":");
const pool = new Pool({
  host,
  port: Number(port),
  user: process.env.PG_USER,
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DATABASE
});
const pg = new PgNqpSource({
  client: pool,
  sources: {
    customers: "public.customers",
    customerReport: "reporting.customer_summary"
  },
  maxPageSize: 100,
  queryTimeoutMs: 10_000
});

await app.register(nqpFastifyPlugin, {
  postgreSql: pg,
  postgreSqlOptions: { maxPageSize: 100, maxSortFields: 10 },
  pgPrefix: "/api/pg"
});
```

It exposes:

```text
POST /api/pg/:sourceName/query
GET  /api/pg/:sourceName/metadata
GET  /api/pg/$capabilities
```

## Content type

Clients should send:

```http
Content-Type: application/nqp+json
Accept: application/nqp+json
```

The Fastify adapter converts an aborted request into `NqpExecutionContext.signal`. The direct `pg` adapter stops awaiting that request and uses `queryTimeoutMs` to bound the underlying database operation.

Protocol errors are returned using their declared HTTP status, such as `400` for invalid queries, `403` for forbidden sources, and `404` for configured sources that no longer exist.

## Authentication

Authentication remains the application's responsibility. Attach your authenticated principal to the NQP execution context and enforce authorization before provider execution.
