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

Mutations (only when the plugin is registered with `mutations: true`):

```http
POST /api/nqp/{insert|update|delete}                 # generic service, resource in the body
POST /api/pg/{sourceName}/{insert|update|delete}     # named source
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

## Mutation builders

```ts
insert<T>(resource).values(row | rows).conflictStrategy("update", ...fields).returning(...).build();
update<T>(resource).where(expr).values(changes).limit(n).returning(...).build();
deleteFrom<T>(resource).where(expr).limit(n).returning(...).build();   // also exported as `delete`
```

## Mutation capabilities

```text
supportsInsert supportsUpdate supportsDelete          (opt-in, default false)
supportedConflictStrategies  error | ignore | update
supportsReturningClause supportsTransactions supportsBatchMutations
maxMutationBatchSize maxMutationFields
```

Providers: `pg` and `prisma` report an action only if a configured source lists it in `mutations`.

## Mutation error codes

```text
400 validation.invalidMutation  validation.resourceMismatch  mutation.unknownField
    mutation.filterRequired     mutation.invalidValue        mutation.batchTooLarge
403 mutation.forbidden
409 mutation.constraintViolation (details.kind)  mutation.retryable
415 request.unsupportedMediaType
501 mutation.unsupported
```

Full table: [specifications/mutations.md](../specifications/mutations.md).

## CLI

```bash
nqp version
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
```
