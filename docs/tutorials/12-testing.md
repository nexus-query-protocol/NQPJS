# 12 — Testing and Conformance

## Unit tests

Test the core builder, validator, planner and security helpers independently of HTTP and databases.

## Provider tests

For Prisma/PostgreSQL test:

- identifier validation/quoting
- parameterization
- filtering
- null semantics
- sorting
- pagination
- aggregation/grouping
- source allow-list
- unsupported capabilities
- cancellation/timeouts

## Conformance

The shared `conformance/` directory contains protocol vectors. A query can be protocol-valid while unsupported by a provider; test these conditions separately.

Run all manifest cases with the CLI:

```bash
npm run conformance
# or
nqp conformance --directory ./conformance
```

Use `evaluateConformanceCase` from `@nexus-query/core` for protocol and capability checks. Named providers can use `runNamedSourceConformance` from `@nexus-query/node`; valid and planning-valid cases execute against the provider, while rejection cases are evaluated without execution.

The manifest currently identifies protocol version `0.1`. These are compatibility vectors used by the v1 implementation profile, not a complete v1 version-negotiation suite.

## Integration CI

Use an ephemeral PostgreSQL instance in CI:

```text
start PostgreSQL
 → migrate/create fixtures
 → run pg and Prisma integration tests
 → run conformance tests
 → destroy instance
```

The Fastify package includes a read-only integration test that discovers a relation dynamically. Run it with configured PostgreSQL environment variables:

```bash
NQP_PG_INTEGRATION=1 node --env-file=.env --test packages/fastify/tests/pg-integration.test.mjs
```

## Cross-language compatibility

The same JSON vectors should be consumable by .NET and Node implementations. This prevents protocol drift between implementations.
