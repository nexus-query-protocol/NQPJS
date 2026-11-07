# 10 — Advanced Capabilities

## Cursor/keyset pagination

NQP represents opaque cursor intent with `after`/`before`. Providers must implement stable keyset semantics; cursor tokens should be signed, scoped and expiry-aware in production.

## Batch

```ts
import type { NqpBatchRequest } from "@nexus-query/core";
const batch: NqpBatchRequest = { atomic: false, queries: [q1, q2] };
```

`DefaultNqpBatchExecutor` executes query documents through the configured service and returns per-item results.

## Subscriptions/live queries

`NqpSubscriptionManager` supplies a transport-neutral polling/lifecycle abstraction. The HTTP transport can be SSE/WebSocket/etc.

## Federation

`executeFederated()` can execute source queries in parallel and merge `concatenate` or `union` results. Production federation requires authentication, deadlines, tracing, tenant propagation and partial-failure policy.

## Cost estimation

Use `estimateQueryCost()` before admission. It is heuristic, not a database query plan.

## Distributed execution

`createDistributedPlan()` produces logical fragments. An actual coordinator/worker implementation is intentionally application-specific.
