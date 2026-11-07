# NQP Node

Organized source layout for the supplied NQP Node TypeScript code.

## Structure

- `types/` — execution context and query-source contracts.
- `errors/` — protocol error type.
- `services/` — standard and named query services.
- `batch/` — batch execution contract and default executor.
- `security/` — authorization policies and security pipeline.
- `federation/` — federated source client and query execution.
- `subscriptions/` — interval-based subscription manager.
- `planning/` — distributed query plan creation.
- `conformance/` — named-source conformance execution.
- `constants/` — protocol content-type constants.
- `index.ts` — public barrel exports.

## Imports

Import public APIs from the package entry point:

```ts
import {
    NqpQueryService,
    NqpNamedQueryService,
    NqpProtocolError,
    DefaultNqpBatchExecutor,
    NqpSecurityPipeline,
    executeFederated,
    NqpSubscriptionManager,
    createDistributedPlan,
    runNamedSourceConformance,
    nqpJsonContentType,
} from "@nexus-query/node";
```

The source files use `.js` extensions in relative imports, which is the
standard TypeScript convention for projects using Node.js ESM with
`moduleResolution: "NodeNext"`.

## Scope of changes

The implementation has been split and formatted. No algorithms or business
rules were intentionally changed. This archive does not include a package
manifest or build configuration because those depend on the surrounding
workspace.
