# 03 — Query Language

## Basic query

```json
{
  "version": "1.0",
  "select": ["id", "name", "email"],
  "filter": {"eq": ["status", "active"]},
  "sort": [{"field": "name", "direction": "asc"}],
  "page": {"limit": 20, "offset": 0},
  "count": true
}
```

## Operators

Comparison: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`.

Logical: `and`, `or`, `not`.

Null: `isNull`, `isNotNull`.

String: `contains`, `startsWith`, `endsWith`, `lower`, `upper`.

Membership: `in`, `notIn`.

## Builder

```ts
import { and, field, query } from "@nexus-query/core";

const q = query<Customer>()
  .select("id", "name", "email")
  .where(and(field("status").eq("active"), field("age").gt(30)))
  .orderBy("name")
  .page(20, 0)
  .count()
  .build();
```

## Aggregation

```ts
query<Order>()
  .aggregate("amount", "sum", "total")
  .aggregate("id", "count", "count")
  .groupBy("country")
  .build();
```

Supported aggregates: `count`, `countDistinct`, `sum`, `min`, `max`, `avg`.

## Pagination

Offset:

```ts
query<Customer>().page(50, 100).build();
```

Cursor contract:

```ts
query<Customer>().after("opaque-cursor", 50).build();
query<Customer>().before("opaque-cursor", 50).build();
```

Cursor execution is provider-dependent; the Prisma PostgreSQL adapter currently does not claim true keyset execution.
