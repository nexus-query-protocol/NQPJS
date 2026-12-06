> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# NQP Phase 4 — Security and Query Governance

Phase 4 adds a policy layer between validation and execution.

## Pipeline

```text
HTTP
 ↓
Deserialize
 ↓
Protocol validation
 ↓
Resource metadata validation
 ↓
Security policy
 ↓
Complexity analysis
 ↓
Query executor
 ↓
Provider
```

## Components

### Field allow-list policy

`NqpAllowListPolicy` can restrict fields used by:
- select
- sort
- filter

### Complexity analyzer

`NqpQueryComplexityAnalyzer` assigns a deterministic cost score based on:
- selected fields
- sort fields
- filter expressions
- paging

Servers can reject queries exceeding a configured score.

### Tenant policy

`NqpRequireTenantPolicy` provides a basic multi-tenant guard. It verifies that a tenant context exists.

The policy intentionally does not inject tenant predicates. Tenant isolation must be enforced in a provider/pipeline boundary that callers cannot bypass.

### ASP.NET Core integration

```csharp
builder.Services.AddNexusQuery();
builder.Services.AddNqpSecurity(
    new NqpComplexityOptions(MaxScore: 50));

builder.Services.AddNqpQueryPolicy<YourPolicy>();
```

The endpoint automatically evaluates registered policies and returns standardized NQP errors.

## Security principles

1. Validation is not authorization.
2. Metadata describes capabilities; policy decides permissions.
3. Complexity limits protect database resources.
4. Tenant isolation must be enforced server-side.
5. Never expose raw SQL or arbitrary expressions through NQP.
6. Authorization failures should not reveal sensitive schema details.
7. Provider execution must occur only after policy approval.

## Deferred security work

- claim/role-based field policies
- authorization-aware metadata
- automatic tenant predicate injection
- provider-level row security
- query cost based on relationship cardinality
- audit events
- rate limiting
- request signing/canonicalization
