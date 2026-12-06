> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 9 — Conformance Suite

Phase 9 introduces a cross-language conformance foundation for NQP v0.1.

## Goals

The protocol must be testable independently of the reference .NET implementation. Shared
JSON vectors therefore become part of the project contract.

```text
                 NQP v0.1 Specification
                           |
                           v
                  Conformance Fixtures
                    /             \
                   v               v
             .NET tests       TypeScript tests
                   \               /
                    v             v
                  Provider implementations
```

## Fixture categories

- `valid`
- `invalid`
- `planning-valid`
- `planning-invalid`

The last category is deliberately capability-dependent: a query can be valid NQP while being
unsupported by a particular provider.

## Why this matters

Conformance prevents accidental protocol drift between the .NET server, .NET SDK,
TypeScript SDK and future implementations in other languages.

The next tooling phase can turn these vectors into a CLI that discovers providers,
executes fixtures, emits machine-readable reports and produces a conformance scorecard.
