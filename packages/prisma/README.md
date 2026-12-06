# @nqp/prisma

[Prisma](https://www.prisma.io) raw SQL execution adapter for the Nexus Query Protocol (NQP) and PostgreSQL. It uses the shared `@nqp/postgresql` translator, with parameterized SQL and an allow-list of sources.

## Requirements

- Node.js 20 or later. The package is ESM-only.
- `@prisma/client` 5 or later, installed as a peer dependency, connected to PostgreSQL.

## Install

```sh
npm install @nqp/prisma @nqp/node @nqp/core @prisma/client
```

## Usage

```ts
import { PrismaClient } from "@prisma/client";
import { NqpNamedQueryService } from "@nqp/node";
import { PrismaNqpSource } from "@nqp/prisma";

const prisma = new PrismaClient();

const source = new PrismaNqpSource({
  client: prisma,
  maxPageSize: 100,
  sources: {
    customers: "public.customers",
    orders: { schema: "public", object: "orders", mutations: ["insert"] },
  },
});

const service = new NqpNamedQueryService(source);
```

Only the listed sources are reachable, and mutations are available only for sources that opt in. Set `mutationIsolationLevel` to run each mutation in an interactive transaction.

## Documentation

See the [Prisma tutorial](https://github.com/nexus-query-protocol/NQPJS/blob/main/docs/tutorials/05-prisma-postgresql.md) and the [tutorial index](https://github.com/nexus-query-protocol/NQPJS/tree/main/docs/tutorials).
