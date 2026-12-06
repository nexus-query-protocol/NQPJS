> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 12 — Future Protocol Capabilities

Phase 12 implements the future-capability layer described by the NQP v1 roadmap.

| Capability | Reference implementation |
|---|---|
| Cursor/keyset pagination | `NqpPage.After/Before`, `INqpCursorCodec` |
| Subscriptions/live queries | subscription request/event/store/change-feed contracts |
| Batch queries | `NqpBatchRequest`, `NqpBatchExecutor` |
| Federated queries | source contracts + parallel federation coordinator |
| AI-agent constraints | `NqpAiQueryGuard` |
| Cost estimation | `NqpCostEstimator` |
| Distributed execution | fragments, dependencies, nodes and coordinator |

## Architectural rule

These features do not turn NQP Core into a database engine.

```text
                 NQP document
                      |
             protocol validation
                      |
               security / AI guard
                      |
                cost estimation
                      |
                 logical plan
                      |
       +--------------+--------------+
       |              |              |
    local          federated      distributed
   provider          sources         plan
       |              |              |
       +--------------+--------------+
                      |
                   results
```

Transport-specific concerns remain outside Core. For example, a live query can be carried
over SSE or WebSocket without changing the query document itself.

## Production considerations

The reference implementations are deliberately conservative building blocks. Production
deployments should add:

- signed/encrypted cursors and cursor expiry
- authorization per batch item and federated source
- tenant-aware federation
- backpressure and connection limits for subscriptions
- distributed tracing
- durable subscription state when required
- provider-native cardinality statistics
- resource quotas and admission control
- authenticated execution-node communication
