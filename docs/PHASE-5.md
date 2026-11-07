> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 5 — TypeScript SDK

Phase 5 introduces the first official client SDK for NQP.

## Goals

The SDK should make NQP pleasant to consume from TypeScript applications without changing
the protocol itself. The wire document remains plain JSON and can still be produced manually.

## Packages

### `@nexus-query/core`

Provides:

- `NqpQuery`, `NqpExpression`, response/error and capability types.
- `NqpQueryBuilder`.
- `field()`, `fields()`, `and()`, `or()`, `not()`.
- client-side structural validation.

### `@nexus-query/client`

Provides:

- `NqpClient`.
- POST query execution.
- `application/nqp+json` content negotiation.
- NQP error normalization through `NqpHttpError`.
- metadata and capabilities GET helpers.
- configurable base URL and headers.
- injectable `fetch` implementation for testing.

## Example

```ts
const client = new NqpClient({ baseUrl: "https://api.example.com" });

const q = query<Customer>()
  .select("id", "name", "email")
  .where(
    and(
      field("status").eq("active"),
      field("age").gt(30)
    )
  )
  .orderBy("name")
  .page(20, 40)
  .build();

const response = await client.query<Customer>("/api/customers/query", q);
```

## Architectural boundary

```text
TypeScript application
        |
        v
NQP SDK
  +-----------+
  | Core      | -> document model / builder / validation
  | Client    | -> HTTP transport
  +-----------+
        |
        | application/nqp+json
        v
NQP server
        |
        v
validation -> policy -> executor -> provider
```

The SDK has no dependency on ASP.NET Core or EF Core. This is important because NQP is a
protocol, not a .NET API.

## Design choices

### Plain document first

The SDK always produces a serializable `NqpQuery`. This makes queries easy to:

- log,
- persist,
- replay,
- test,
- sign,
- send through queues,
- inspect in browser developer tools.

### Explicit field expressions

The initial SDK uses `field("age").gt(30)` rather than relying exclusively on complex
JavaScript proxies. Proxies are provided as an optional `fields<T>()` helper, but the explicit
API remains the clearest foundation for serialization and debugging.

### Validation before transport

Invalid structural queries fail before a network request. Server-side validation remains
mandatory; client validation is only an ergonomic optimization.

## Verification

From `sdk/typescript`, install dependencies with your preferred package manager and run:

```bash
npm install
npm run build
```

The SDK is intentionally kept dependency-light and uses the platform `fetch` API.
