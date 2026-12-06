> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 8 — Query Planner & Provider Abstraction

Phase 8 establishes the logical query-planning boundary between the NQP protocol and
concrete data providers.

## Why a planner?

Earlier phases could deserialize and execute queries, but advanced operations increasingly
require provider-specific decisions. The planner provides one stable intermediate boundary:

```text
NQP Document
    |
    v
Protocol Parser
    |
    v
NQP AST
    |
    v
Validation / Security
    |
    v
Logical Query Planner
    |
    +--> capability check
    +--> operation ordering
    +--> estimated logical cost
    |
    v
NQP Query Plan
    |
    +--> EF Core
    +--> MongoDB
    +--> PostgreSQL/custom provider
```

## Logical plan

A plan contains operations such as:

- Filter
- Sort
- Distinct
- GroupBy
- Aggregate
- Count
- Page
- Select

The current cost model is intentionally simple and deterministic. It is a governance and
optimization foundation, not a replacement for a database optimizer.

## Provider capabilities

`NqpProviderCapabilities` lets a provider advertise which NQP semantics it can execute.
Unsupported operations are rejected by the planner before provider execution.

This creates a clean distinction:

**Protocol capability** — what NQP can express.

**Provider capability** — what a particular backend can execute.

**Planning** — how an expressible query is mapped to an executable provider plan.

## Optimization opportunities

The Phase 8 architecture enables later optimizations such as:

- filter pushdown,
- projection pushdown,
- paging pushdown,
- sort elimination,
- duplicate sort removal,
- aggregate pushdown,
- count reuse,
- predicate simplification,
- provider-specific cost estimation,
- index-aware planning.

These should be added without changing the wire protocol.

## SDK support

The TypeScript SDK now contains a lightweight logical planner model and capability-aware
planning helper. The .NET Core layer owns the reference planning model.

## Scope boundary

Phase 8 does not attempt to implement a complete cost-based SQL optimizer. Database
optimizers remain responsible for physical execution plans. NQP's planner decides the
logical operation pipeline and provider compatibility.
