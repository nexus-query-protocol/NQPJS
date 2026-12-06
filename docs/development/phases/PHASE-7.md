> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 7 — Advanced Query Language

Phase 7 expands NQP beyond simple filtering, sorting and paging.

## New protocol capabilities

### Count

```json
{
  "count": true
}
```

Requests a total cardinality alongside the page when supported by the provider.

### Distinct

```json
{
  "distinct": ["status"]
}
```

Requests distinct values/rows for the selected fields.

### String functions

```json
{
  "filter": {
    "contains": ["name", "smith"]
  }
}
```

Supported functions in v0.1 SDKs:

- `contains`
- `startsWith`
- `endsWith`
- `lower`
- `upper`

### Collection membership

```json
{
  "filter": {
    "in": ["status", ["active", "pending"]]
  }
}
```

Also supported: `notIn`.

### Aggregation

```json
{
  "aggregate": [
    { "field": "amount", "function": "sum", "alias": "total" },
    { "field": "id", "function": "count", "alias": "orders" }
  ]
}
```

Functions:

- `count`
- `countDistinct`
- `sum`
- `min`
- `max`
- `avg`

### Grouping

```json
{
  "groupBy": [
    { "fields": ["status"] }
  ]
}
```

Grouping is represented separately from aggregation so providers can reason about grouping
and aggregate projections independently.

## Architecture

```text
NQP JSON
   |
   v
Parser
   |
   v
AST
   |
   +-- comparison
   +-- logical
   +-- null
   +-- functions
   +-- membership
   |
   +-- count
   +-- distinct
   +-- aggregate
   +-- groupBy
   |
   v
Validation
   |
   v
Security / Complexity
   |
   v
Query Planner (Phase 8)
   |
   +--> EF Core
   +--> In-memory
   +--> future providers
```

## Important design decision

Phase 7 does **not** attempt to execute every new operator in every provider immediately.
The protocol defines the semantics and AST representation first. Provider support and
capability negotiation determine what can actually be executed.

This is essential for keeping NQP language semantics separate from database-specific
translation.

## SDK support

Both SDKs now expose the advanced query concepts:

- TypeScript fluent builder.
- .NET core protocol model.
- JSON serialization/deserialization for the new AST/query properties.

Provider execution for the new operations is deliberately the next concern: Phase 8's query
planner and provider abstraction will establish capability-aware translation and optimization.
