# 04 — Validation, Canonical JSON and Planning

## Validation

```ts
import { validateQuery } from "@nexus-query/core";

const result = validateQuery(query, {
  maxPageSize: 100,
  maxSortFields: 10,
  maxDepth: 20
});

if (!result.valid) console.error(result.errors);
```

Client validation is developer tooling, not a security boundary. Validate again on the server.

## Canonical JSON

```ts
import { canonicalJson } from "@nexus-query/core";
const stable = canonicalJson(query);
```

Use it for deterministic logs, hashes and cache keys. Include authorization/tenant context in a cache key when it affects the result.

## Cost estimation

```ts
import { estimateQueryCost } from "@nexus-query/core";
const estimate = estimateQueryCost(query, 2_000_000);
```

The estimate is heuristic. A database-native plan is more authoritative.

## Distributed planning

`@nexus-query/node` exposes a logical distributed plan abstraction. It does not force a particular cluster, broker or orchestration engine.
