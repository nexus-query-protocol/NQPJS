> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 11 — v1.0 Stabilization

Phase 11 prepares NQP for a stable 1.0 contract.

## Stabilization pillars

```text
                    NQP v1.0
                       |
        +--------------+--------------+
        |              |              |
   Versioning     Canonical JSON   Error Catalog
        |              |              |
        +--------------+--------------+
                       |
                 Conformance
                       |
                 SDK compatibility
                       |
                 Provider contracts
```

### Versioning

NQP now has an explicit `major.minor` compatibility policy and a small version abstraction
used by .NET and TypeScript.

### Canonical JSON

`NqpCanonicalJson` produces deterministic object-key ordering. This is useful for:

- request signing,
- cache keys,
- reproducible logs,
- deduplication,
- audit trails.

Array ordering is preserved because array order can be semantically meaningful.

### Error contract

v1.0 defines stable error codes so clients can branch on machine-readable values rather
than parsing messages.

### Core conformance profile

`nqp-v1-core` establishes the minimum stable implementation contract.

## What v1.0 does not freeze

Provider-specific optimizations, physical database plans, authentication mechanisms and
optional extensions remain implementation/provider concerns.

The objective is to freeze the **protocol contract**, not prevent the ecosystem from evolving.
