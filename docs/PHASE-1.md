> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# NQP Phase 1 — ASP.NET Core Integration

Phase 1 turns the protocol foundation into a working HTTP query endpoint.

## Endpoint

```http
POST /api/customers/query
Content-Type: application/nqp+json
Accept: application/nqp+json
```

## Pipeline

```text
HTTP
 ↓
MapNqpQuery<T>
 ↓
Content-Type check
 ↓
NQP JSON deserialization
 ↓
NQP validation
 ↓
INqpQueryExecutor
 ↓
Queryable<T>
 ↓
Filter / Sort / Page
 ↓
NQP response envelope
```

## Current provider

`InMemoryNqpQueryExecutor` is deliberately a reference provider for Phase 1. It uses expression trees and LINQ over `IQueryable<T>`.

It is NOT the EF Core provider. EF Core translation is Phase 3.

## Usage

```csharp
builder.Services.AddNexusQuery();

app.MapNqpQuery(
    "/api/customers/query",
    _ => db.Customers);
```

The same endpoint shape can therefore later receive an EF Core provider without changing the protocol.

## Error behavior

- 415 when the media type is not `application/nqp+json`
- 400 for malformed JSON
- 400 for semantically invalid NQP documents

## Deliberate Phase 1 limitations

- No EF Core dependency
- No authorization policy engine
- No metadata endpoint
- No `$expand`
- No aggregation
- No cursor pagination
- No query caching

These are intentionally deferred to later phases.
