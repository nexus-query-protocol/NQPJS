> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 10 — Tooling & Ecosystem

Phase 10 turns NQP from a collection of libraries into a usable protocol ecosystem.

## NQP CLI

The first command-line tool is under `tools/nqp`.

```text
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
nqp version
```

### Validate

Validates a query using the reference protocol validator. This makes query documents
testable before they reach an API.

### Format

Parses and reserializes an NQP document with canonical JSON formatting. This is useful for
source control, debugging and review.

### Conformance

Executes the shared Phase 9 JSON fixtures and reports pass/fail status with process exit codes,
making the suite suitable for CI.

```text
PASS valid-basic.json [valid]
PASS invalid-page.json [invalid]
...
Conformance: 8 passed, 0 failed.
```

## Architecture

```text
                 NQP Specification
                        |
              +---------+---------+
              |                   |
              v                   v
          SDKs / Apps          nqp CLI
                                  |
                    +-------------+-------------+
                    |             |             |
                 validate      format      conformance
                    |             |             |
                    +-------------+-------------+
                                  |
                         NQP Core / Protocol
                                  |
                                  v
                         Shared test vectors
```

## Ecosystem direction

The CLI is intentionally protocol-first. It does not need an HTTP server or database to
validate, format or test query documents.

The next natural tooling additions are:

- interactive playground,
- capability inspector,
- query generation,
- code generation,
- OpenAPI integration,
- machine-readable CI reports,
- package publishing automation.

Phase 10 therefore establishes the developer-experience boundary without prematurely
coupling NQP to a particular UI or hosting platform.
