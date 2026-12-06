> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# NQP Phase 3 — EF Core Provider

Phase 3 adds the first database-backed NQP provider.

```text
NQP JSON
   ↓
NQP AST
   ↓
Validation
   ↓
EF Core NQP Executor
   ↓
LINQ Expression Tree
   ↓
IQueryable<T>
   ↓
EF Core
   ↓
SQL
   ↓
Database
```

Package: `Nexus.Query.EntityFrameworkCore`

Supported translation:
- comparisons
- logical expressions
- null checks
- nested member paths
- sorting
- offset/limit paging

The provider is an adapter: NQP Core remains independent of EF Core.

### Registration

```csharp
builder.Services.AddNexusQuery();
builder.Services.AddNexusQueryEntityFrameworkCore();
```

### Phase 3 limitation

`select` remains part of the protocol but is not yet applied to the result shape. Projection needs a deliberate typed/dynamic result design and is deferred to the next execution-focused phase. Expand, aggregation, authorization policies and provider capability negotiation are also deferred.
