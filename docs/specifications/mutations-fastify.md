# NQP Fastify Mutation Endpoints Specification (Phase 5)

**Package:** `@nexus-query/fastify`  
**Builds on:** [mutations-runtime.md](./mutations-runtime.md) (service pipeline), [mutations-pg.md](./mutations-pg.md)

## Enabling

Mutation routes are **off by default**; read-only deployments never gain write endpoints.

```ts
await app.register(nqpFastifyPlugin, {
  postgreSql: source,
  postgreSqlOptions: { security, mutation: { /* validation limits */ } },
  mutations: true,                       // or { bodyLimit?, context? }
});
```

| Option | Purpose |
|--------|---------|
| `mutations: true \| {…}` | Registers the routes below. |
| `mutations.bodyLimit` | Max body size in bytes for mutation routes (default 1 MiB, `413` when exceeded). |
| `mutations.context(request, base)` | Returns the `NqpExecutionContext` used for the mutation, to set `audit`, `tenantId` or a caller-managed `transaction`. These can only come from this hook, never from the request body. |

Authentication is the application's responsibility, as for queries: use Fastify hooks and set `request.user` (forwarded as `context.principal`). Authorization belongs in `postgreSqlOptions.security`. Rate limiting is also left to the app (e.g. `@fastify/rate-limit`).

## Routes

| Route | Service call | Success |
|-------|--------------|---------|
| `POST {pgPrefix}/:sourceName/insert` (default `/api/pg`) | `NqpNamedQueryService.insert` | `201`, or `200` if no row was created (`rowsAffected: 0`, e.g. conflict `ignore`) |
| `POST {pgPrefix}/:sourceName/update` | `.update` | `200` |
| `POST {pgPrefix}/:sourceName/delete` | `.delete` | `200` |
| `POST {prefix}/insert \| update \| delete` (default `/api/nqp`, only with the `service` option) | `NqpQueryService.*` | same as above |

The body is the mutation document (see [mutations.md](./mutations.md)). Responses are `NqpMutationResponse` with `Content-Type: application/nqp+json` and `Cache-Control: no-store`.

- **Action** is fixed by the route. The body may omit `action` or repeat it; a different value → `400 validation.actionMismatch`.
- **Resource** on named routes comes from `:sourceName`; a body `resource` must equal it (`400 validation.resourceMismatch`). Generic routes require `resource` in the body.
- The body must be a JSON object (arrays, strings, numbers, `null` → `400 validation.invalidMutation`).

## Request safety

- **Content type.** Only `application/json` and `application/nqp+json` (any charset) are accepted; anything else, including a missing header, → `415 request.unsupportedMediaType`. The check runs in `onRequest`, before body parsing, so `text/plain`, form and multipart posts (the cross-site "simple request" types) never reach a handler.
- **Malformed JSON** (either media type) → `400`. This also fixes the existing parser, which returned `500` for malformed `application/nqp+json`; query routes benefit too.
- **Unexpected errors** on mutation routes → `500 { error: { code: "internal.error", message: "Internal server error" } }`; the real error is logged via `request.log`. Fastify's default handler, which echoes the message, is not used for mutations.
- Query routes otherwise keep their existing behaviour, including accepting `text/plain` bodies.

## Error mapping

Errors are `{ "error": { "code", "message", "details"? } }` with the status from `NqpProtocolError`:

| Status | Codes |
|--------|-------|
| 400 | `validation.invalidMutation`, `validation.actionMismatch`, `validation.resourceMismatch`, `mutation.unsupported` (capability), `mutation.unknownField`, `mutation.invalidValue`, `mutation.filterRequired`, … |
| 403 | `mutation.forbidden`, `source.forbidden` |
| 404 | route disabled, `source.notFound` |
| 408 | `query.cancelled` |
| 409 | `mutation.constraintViolation` (`details.kind`), `mutation.retryable` |
| 413 / 415 | body too large / `request.unsupportedMediaType` |
| 501 | `mutation.unsupported` (source has no such method) |
| 500 | `provider.queryFailed`, `internal.error` |

`GET .../$capabilities` already reports `supportsInsert/Update/Delete` from the provider.

## Verification

- `packages/fastify/tests/mutations.test.mjs` (14 tests via `app.inject`): routes absent unless enabled, status codes and media type, action/resource binding, content-type and malformed-body handling, body limit, error pass-through and generic 500s, context hook vs. body-supplied `audit`/`transaction`/`tenantId`, security policy denial, generic service routes, and HTTP → SQL through `PgNqpSource` with a fake client.
- One-off run with a real listening server, `fetch`, and PGlite behind `PgNqpSource` (not part of the repo suite): 201/200/409/403/400/413/415 responses, no row values in error bodies, and 20 concurrent inserts.
- Not covered: the existing live-database integration test (`NQP_PG_INTEGRATION=1`) still has no mutation counterpart because no PostgreSQL server is available here.
