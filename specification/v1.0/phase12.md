# NQP v1.0 Phase 12 — Future Protocol Capabilities

Phase 12 turns the future roadmap into explicit protocol models and execution contracts.

## 1. Cursor / keyset pagination

Offset paging remains valid. For stable traversal of large datasets, clients can send:

```json
{
  "version": "1.0",
  "sort": [{"field": "id", "direction": "asc"}],
  "page": {"limit": 50, "after": "opaque-cursor"}
}
```

The cursor is opaque to clients. Servers own its encoding, validation and expiration policy.

## 2. Live queries / subscriptions

The protocol defines `NqpSubscriptionRequest`, subscription options, change records and
a subscription store. Transport remains deliberately separate: SSE, WebSocket or another
streaming transport can carry the events.

## 3. Batch queries

A batch is a document containing multiple independent NQP queries. `atomic` controls whether
the coordinator stops on the first failure. Servers should still apply authorization and
complexity controls to every contained query.

## 4. Federated queries

A federation document names logical sources and a merge strategy. Sources are executed in
parallel by the reference coordinator. Source endpoints remain deployment-specific.

## 5. AI-agent query constraints

AI-generated queries can be passed through an explicit guard before execution. Constraints
can require filters, restrict fields/operators, cap result size, and deny aggregation or
federation.

This is a safety boundary, not an AI implementation.

## 6. Query cost estimation

`NqpCostEstimator` accepts coarse data statistics and returns an explainable estimate.
Providers can replace the heuristic with database-native cardinality statistics.

## 7. Distributed execution

A distributed plan consists of execution fragments, targets and dependencies. The reference
executor runs dependency-aware fragments against registered execution nodes.

The model intentionally separates the **logical NQP query** from the **physical distributed plan**.
