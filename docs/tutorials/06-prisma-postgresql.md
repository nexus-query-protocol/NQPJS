# 06 — Prisma / PostgreSQL

The .NET EF Core integration is replaced by `@nexus-query/prisma` in the Node.js implementation.

## Prisma client

```ts
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
```

## NQP PostgreSQL source

```ts
import { PrismaNqpSource } from "@nexus-query/prisma";

const pg = new PrismaNqpSource({
  client: prisma,
  maxPageSize: 100,
  sources: {
    customers: "public.customers",
    orders: "public.orders",
    customerReport: "reporting.customer_summary"
  }
});
```

The adapter uses Prisma's raw SQL boundary and parameterizes values. Identifiers are validated and quoted before being inserted into SQL.

Source keys are public API aliases. Values are physical PostgreSQL tables or views. The legacy `allowedSources` option remains available as shorthand when the public and physical names are identical. If neither option is configured, all sources are denied.

## Canonical endpoint

```text
POST /api/pg/{sourceName}/query
GET  /api/pg/{sourceName}/metadata
GET  /api/pg/$capabilities
```

Examples:

```text
/api/pg/customers/query
/api/pg/customerReport/query
```

`sourceName` is a PostgreSQL table or view. Prefer views for reporting/API contracts.

## Query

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
  "page": {"limit": 20, "offset": 40}
}
```

## Important security rule

Do not expose arbitrary database objects. Use `allowedSources`, schema restrictions, PostgreSQL permissions and application authorization together.

## Prisma schema vs direct table/view access

The adapter does not require a Prisma model for every NQP source. That is intentional: database views and legacy/reporting objects can be exposed without creating a complete Prisma domain model.
