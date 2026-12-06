# @nqp/pg

[node-postgres](https://node-postgres.com) execution adapter for the Nexus Query Protocol (NQP). It runs NQP queries and mutations against PostgreSQL through the shared `@nqp/postgresql` translator, using parameterized SQL and an allow-list of sources.

## Requirements

- Node.js 20 or later. The package is ESM-only.
- `pg` 8 or later, installed as a peer dependency.

## Install

```sh
npm install @nqp/pg @nqp/node @nqp/core pg
```

## Usage

```ts
import { Pool } from "pg";
import { NqpNamedQueryService } from "@nqp/node";
import { PgNqpSource } from "@nqp/pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const source = new PgNqpSource({
  client: pool,
  sources: {
    customers: "public.customers",
    auditLog: { schema: "public", object: "audit_log", mutations: ["insert"] },
  },
  maxPageSize: 100,
  queryTimeoutMs: 10_000,
});

const service = new NqpNamedQueryService(source);
```

Only the listed sources are reachable, and mutations are available only for sources that opt in. Pass `pool` and `mutationIsolationLevel` to run each mutation in its own transaction.

## Documentation

See the [tutorials](https://github.com/nexus-query-protocol/NQPJS/tree/main/docs/tutorials) for the full guide, including [mutations](https://github.com/nexus-query-protocol/NQPJS/blob/main/docs/tutorials/14-mutations.md).
