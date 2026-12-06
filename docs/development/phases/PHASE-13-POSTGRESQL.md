> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# PostgreSQL Provider — Phase 13

## Status

PostgreSQL support was **missing** from NQP. Phase 3 provided an EF Core provider and
SQLite sample, but there was no Npgsql-backed provider or PostgreSQL-specific resource
endpoint.

Phase 13 adds a direct PostgreSQL provider based on `Npgsql`.

## Architecture

```text
POST /api/pg/{sourceName}/query
            |
            v
       NQP JSON parser
            |
            v
    PostgreSQL source resolver
            |
            +--> information_schema
            |       validates table/view
            |
            v
     NQP → SQL translator
            |
      parameterized SQL
            |
            v
        Npgsql
            |
            v
      PostgreSQL table/view
```

The route follows the requested shape:

```http
POST /api/pg/customers/query
Content-Type: application/nqp+json
```

`sourceName` identifies a PostgreSQL table or view. `schema.object` is also supported.

## Why direct Npgsql?

EF Core already exists as a provider abstraction, but the requested API is explicitly
database-object oriented. A direct Npgsql provider avoids creating CLR entity classes just
to query arbitrary PostgreSQL tables/views and makes the endpoint useful for reporting,
legacy schemas and database-owned APIs.

## Safety

- Table/view names are validated before being quoted.
- The provider resolves the object through PostgreSQL catalog metadata.
- Values are always parameters; user values are never concatenated into SQL.
- Schema restrictions and source allow-lists are configurable.
- Page limits are enforced at the provider boundary.
- Only `BASE TABLE` and `VIEW` objects are exposed.

## Supported NQP features

The Phase 13 translator supports:

- select
- filter
- comparison operators
- logical operators
- null checks
- contains / startsWith / endsWith
- in / notIn
- distinct
- sorting
- offset/limit pagination
- count
- aggregate functions
- groupBy

Cursor/keyset pagination is intentionally left as a provider-specific follow-up because it
requires deterministic sort-key extraction and cursor decoding per PostgreSQL data type.

## Registration

```csharp
builder.Services.AddNexusQueryPostgreSql(
    new NqpPostgreSqlOptions
    {
        ConnectionString = builder.Configuration.GetConnectionString("Postgres")!,
        DefaultSchema = "public",
        MaxPageSize = 100
    });

app.MapNqpPostgreSqlQuery("/api/pg/{sourceName}/query");
app.MapNqpPostgreSqlMetadata("/api/pg/{sourceName}/metadata");
```

Example request:

```json
{
  "version": "1.0",
  "select": ["id", "name", "email"],
  "filter": {
    "and": [
      { "eq": ["status", "active"] },
      { "gt": ["age", 30] }
    ]
  },
  "sort": [
    { "field": "name", "direction": "asc" }
  ],
  "page": {
    "limit": 20,
    "offset": 40
  }
}
```

## Endpoint design

The requested endpoint is accepted as the canonical PostgreSQL endpoint:

`/api/pg/{sourceName}/query`

A source can be:

- `customers`
- `orders`
- `report_customer_summary`
- `analytics.monthly_sales`

Applications should generally use an explicit allow-list in production rather than exposing
every table/view in a schema.
