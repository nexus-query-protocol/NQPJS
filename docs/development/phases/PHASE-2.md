> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# NQP Phase 2 — Metadata and Capability Discovery

Phase 2 makes an NQP endpoint self-describing.

## Metadata

A resource can expose:

`GET /api/customers/$metadata`

The response describes:
- resource name
- fields
- field types
- nullability
- selectability
- filterability
- sortability

## Capabilities

A resource can expose:

`GET /api/customers/$capabilities`

Capabilities describe:
- supported query operations
- supported operators by data type
- server limits

## Resource-aware validation

`NqpResourceValidator` combines the generic v0.1 validator with resource metadata. It can reject unknown, non-selectable and non-sortable fields before execution.

## Architecture

```text
Client
  |
  +--> $metadata ------> Resource metadata
  |
  +--> $capabilities --> Query capabilities
  |
  +--> /query ---------> Query document
                            |
                            v
                     Resource validation
                            |
                            v
                       Query executor
```

## Design decision

Metadata discovery is separate from capabilities. A field can exist without necessarily being queryable in every way. This separation also gives authorization-aware metadata a clean extension point in later phases.
