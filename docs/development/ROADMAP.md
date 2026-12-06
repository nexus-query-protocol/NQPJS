> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# NQP Framework Roadmap

## Phase 0 — v0.1 protocol foundation (completed)
- Protocol specification
- JSON Schemas
- Query model and AST
- Serialization
- Validation
- Standard response/error contracts
- Initial conformance-oriented tests

## Phase 1 — ASP.NET Core server (completed)
- `Nexus.Query.AspNetCore`
- endpoint mapping
- request/response pipeline
- dependency injection
- ProblemDetails-style NQP errors
- cancellation, logging and diagnostics

## Phase 2 — Resource metadata and capabilities (completed)
- field metadata
- filter/sort/select capability discovery
- operator capabilities
- server limits
- authorization-aware metadata

## Phase 3 — EF Core provider (completed)
- AST → expression tree
- IQueryable translation
- projection
- filtering
- ordering
- paging
- query translation diagnostics
- provider limitations

## Phase 4 — Security and query governance (completed)
- field-level allowlists
- tenant isolation hooks
- maximum complexity
- expansion/aggregation limits
- authorization policies
- denial-safe errors

## Phase 5 — TypeScript SDK
- protocol types
- HTTP client
- query builder
- typed fluent API
- runtime validation
- capability-aware client

## Phase 6 — C# client SDK
- fluent query builder
- expression-based API
- HTTP transport
- strongly typed result models

## Phase 7 — Advanced query language
- expand
- search
- count
- distinct
- groupBy
- aggregate
- calculated fields
- functions

## Phase 8 — Query planner and provider abstraction
- provider interface
- query normalization
- optimization
- provider capability negotiation
- explain/query-plan diagnostics

## Phase 9 — Conformance suite
- canonical JSON test vectors
- AST equivalence tests
- validation vectors
- response/error vectors
- implementation compliance tooling

## Phase 10 — Tooling and ecosystem
- `nqp` CLI
- query playground
- OpenAPI integration
- metadata-driven UI query builder
- documentation site
- package publishing

## Phase 11 — v1.0 stabilization
- compatibility rules
- versioning policy
- finalized media types
- security model
- caching semantics
- performance requirements
- formal specification release

## Phase 12 — Future protocol capabilities
Potential future work:
- cursor/keyset pagination
- subscriptions/live queries
- batch queries
- federated queries
- AI-agent query constraints
- query cost estimation
- distributed query execution

- Phase 6 — C# / .NET SDK — **completed**

- Phase 10 — Tooling / ecosystem — **completed**

- Phase 12 — future protocol capabilities — **completed**

- Phase 13 — PostgreSQL provider — **completed**
