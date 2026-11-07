# 13 — Production Architecture

Recommended deployment:

```text
Client
 ↓
API gateway / auth
 ↓
Fastify NQP adapter
 ↓
@nexus-query/node
 ↓
policy + complexity + provider
 ↓
Prisma
 ↓
PostgreSQL
```

## Production checklist

- restrict database role to required `SELECT` privileges;
- allow-list NQP sources;
- prefer approved views for reporting;
- enforce maximum page size;
- enforce expression depth/sort limits;
- apply authentication and authorization;
- enforce tenant isolation server-side;
- propagate `AbortSignal` and database timeouts;
- log query hash, resource, duration, provider and outcome without leaking sensitive values;
- make cache keys authorization-aware;
- sign/scoped cursor tokens;
- use tracing for federated/distributed calls;
- treat AI-generated queries as untrusted input.

## Observability

Canonicalize the query and derive a non-sensitive query hash for correlation. Keep parameter values out of logs unless there is a strong operational reason and appropriate protection.
