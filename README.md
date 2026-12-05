# Nexus Query Protocol — Node.js / TypeScript

**NQP** is a POST-based, JSON query protocol inspired by the problem OData solves, but designed around a structured query document instead of a long URL query string.

This repository is the **Node.js / TypeScript implementation of NQP 1.0 / Phase 14**.

## Goals

- framework agnostic Node.js runtime;
- TypeScript-first API;
- identical protocol semantics across implementations;
- Prisma-based database integration replacing the .NET EF Core provider;
- direct PostgreSQL table/view querying;
- Fastify adapter without coupling the core to Fastify;
- reusable validation, security, planning and advanced protocol abstractions;
- CLI and conformance tooling.

## Packages

```text
packages/
├── core/       @nqp/core
├── node/       @nqp/node
├── postgresql/ @nqp/postgresql
├── pg/         @nqp/pg
├── prisma/     @nqp/prisma
├── fastify/    @nqp/fastify
└── cli/        @nqp/cli
```

## Install

```bash
npm install @nqp/core @nqp/node
npm install @nqp/pg pg
npm install @nqp/prisma @prisma/client
npm install @nqp/fastify fastify fastify-plugin
```

## Fastify + Prisma example

```ts
import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";
import { NqpQueryService } from "@nqp/node";
import { PrismaNqpSource } from "@nqp/prisma";
import nqpFastifyPlugin from "@nqp/fastify";

const app = Fastify();
const prisma = new PrismaClient();
const pg = new PrismaNqpSource({
  client: prisma,
  sources: {
    customers: "public.customers",
    orders: "public.orders"
  }
});

const service = new NqpQueryService(pg, { maxPageSize: 100 });
await app.register(nqpFastifyPlugin, {
  service,
  postgreSql: pg,
  pgPrefix: "/api/pg"
});

await app.listen({ port: 3000 });
```

The PostgreSQL endpoint is:

```text
POST /api/pg/{sourceName}/query
```

For example:

```text
POST /api/pg/customers/query
```

## Query example

```json
{
  "version": "1.0",
  "select": ["id", "name", "email"],
  "filter": {
    "and": [
      {"eq": ["status", "active"]},
      {"gt": ["age", 30]}
    ]
  },
  "sort": [{"field": "name", "direction": "asc"}],
  "page": {"limit": 20, "offset": 0}
}
```

## Tutorials

Start at [`docs/tutorials/README.md`](docs/tutorials/README.md). It contains the complete Node.js installation, query, Prisma, Fastify, security, advanced-feature, CLI, testing and production guides.

## Build

```bash
npm install
npm run build
```

## Test

```bash
npm test
npm run conformance
```

## CLI

```bash
nqp version
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
```

## Framework independence

Only `@nqp/fastify` depends on Fastify. The protocol core, Node runtime, PostgreSQL translator and Prisma adapter do not depend on Fastify. A different HTTP adapter can call `NqpQueryService` directly.

## Database independence

`@nqp/postgresql` owns driver-independent PostgreSQL translation. Use `@nqp/pg` for direct `node-postgres` execution or `@nqp/prisma` for Prisma raw execution. The runtime uses `NqpQuerySource`, so another provider can be implemented without changing the protocol.

## Protocol documents

The `specification/` and `conformance/` directories remain the language-neutral source of truth. The Node implementation is expected to stay compatible with those documents.
