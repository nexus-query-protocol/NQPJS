# 14 — Reference Cheat Sheet

## HTTP

```http
POST /api/nqp/query
POST /api/pg/{sourceName}/query
GET  /api/nqp/$metadata
GET  /api/nqp/$capabilities
GET  /api/pg/{sourceName}/metadata
GET  /api/pg/$capabilities
```

## Query operators

```text
eq neq gt gte lt lte
and or not
isNull isNotNull
contains startsWith endsWith lower upper
in notIn
```

## Query features

```text
select
filter
sort
page (offset / after / before)
count
distinct
aggregate
groupBy
```

## Node packages

```text
@nexus-query/core
@nexus-query/node
@nexus-query/prisma
@nexus-query/fastify
@nexus-query/cli
```

## Fastify

```ts
await app.register(nqpFastifyPlugin, {
  service,
  postgreSql: pg,
  pgPrefix: "/api/pg"
});
```

## Core builder

```ts
query<T>()
  .select(...fields)
  .where(expression)
  .orderBy(field, "asc")
  .page(50, 0)
  .count()
  .build();
```

## CLI

```bash
nqp version
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
```
