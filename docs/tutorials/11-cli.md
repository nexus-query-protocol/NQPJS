# 11 — CLI

The CLI package is `@nexus-query/cli` and exposes `nqp`.

## Commands

```bash
nqp version
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
```

## Validate

```bash
nqp validate examples/customer-query.json
```

Exit code `0` means valid; `2` means invalid query; `1` means command/input failure.

## Format

```bash
nqp format query.json
```

Formatting uses canonical JSON ordering so query files can be compared deterministically.

## CI

```bash
nqp validate examples/customer-query.json
nqp conformance --directory ./conformance
```

The CLI is provider-neutral. It does not need PostgreSQL or Prisma to validate a protocol document.
