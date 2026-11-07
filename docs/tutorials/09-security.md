# 09 — Security and AI Constraints

Treat every query as untrusted input.

## Security pipeline

```text
HTTP authentication
 → resource authorization
 → NQP validation
 → query policy
 → complexity/cost admission
 → provider capability check
 → database authorization
 → execution
```

## Policies

Implement `NqpPolicy`:

```ts
const policy = {
  authorize(query, context) {
    if (!context.tenantId) throw new Error("tenant required");
  }
};
```

Use server-side tenant enforcement. Never trust a client-provided tenant filter as the sole isolation mechanism.

## AI-agent constraints

```ts
import { validateAiConstraints } from "@nexus-query/core";

const errors = validateAiConstraints(query, {
  requireFilter: true,
  maxResultItems: 100,
  allowedFields: ["id", "name", "status"],
  allowAggregation: false,
  allowFederation: false
});
```

An AI-generated query must pass the same normal authorization and validation pipeline as a human-generated query.

## PostgreSQL defense in depth

Use a restricted PostgreSQL role, approved tables/views, `allowedSources`, application authorization and (where appropriate) PostgreSQL row-level security.
