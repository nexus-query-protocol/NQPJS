# 05 — Framework-Agnostic Node.js Server

NQP's runtime does not require Fastify. Implement `NqpQuerySource` for any framework/database.

```ts
import type { NqpQuerySource } from "@nexus-query/node";

const source: NqpQuerySource<Customer> = {
  async metadata() { return /* metadata */; },
  async capabilities() { return /* capabilities */; },
  async execute(query, context) { return /* execute query */; }
};
```

Wrap it in the service:

```ts
import { NqpQueryService } from "@nexus-query/node";
const service = new NqpQueryService(source, { maxPageSize: 100, maxSortFields: 10 });
```

Your HTTP framework only has to:

1. accept POST JSON;
2. parse the body;
3. create `NqpExecutionContext`;
4. call `service.query()`;
5. serialize `NqpResponse` or an NQP error.

This makes NQP portable to Fastify, Express, Hono, Koa, native `http`, serverless handlers, or a custom gateway.

For named PostgreSQL endpoints, wrap the provider in `NqpNamedQueryService` and pass the route parameter separately from the NQP document:

```ts
import { NqpNamedQueryService } from "@nexus-query/node";

const service = new NqpNamedQueryService(pgSource, {
  maxPageSize: 100,
  maxSortFields: 10
});

const response = await service.query(sourceName, requestBody, {
  signal: requestSignal,
  principal: authenticatedUser,
  requestId
});
```

This service is suitable for Express and NestJS controllers as well as native Node handlers. The transport remains responsible for authentication and for mapping `NqpProtocolError.status` to the HTTP response status.
