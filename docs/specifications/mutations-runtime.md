# NQP Mutation Runtime Specification (Phase 1)

**Package:** `@nexus-query/node` (with validator changes in `@nexus-query/core`)  
**Builds on:** [mutations.md](./mutations.md) (wire format and types)

## Source contracts

Mutation methods are **optional** on sources, so existing read-only providers are unaffected.

| Contract | Methods |
|----------|---------|
| `NqpQuerySource<T>` | `insert?(mutation, ctx)`, `update?(mutation, ctx)`, `delete?(mutation, ctx)` |
| `NqpNamedQuerySource<T>` | `insertFor?(sourceName, mutation, ctx)`, `updateFor?(...)`, `deleteFor?(...)` |

All return `Promise<NqpMutationResponse<T>>`. A source that omits a method is read-only for that action.

## Query services

`NqpQueryService` exposes `insert(m, ctx)`, `update(m, ctx)`, `delete(m, ctx)`.  
`NqpNamedQueryService` exposes `insert(sourceName, m, ctx)`, `update(...)`, `delete(...)`.

Every mutation passes through this pipeline, in order:

1. **Validate** with `validateMutation` (skipped only if `options.validate === false`) → `400 validation.invalidMutation`.
2. **Source support**: the source must implement the method → `501 mutation.unsupported`.
3. **Authorize** with `options.security.authorizeMutation(mutation, ctx)`; a policy denies by throwing.
4. **Capabilities**: if the source advertises provider capabilities (`comparisonOperators` present), `unsupportedMutationCapabilities` must be empty → `400 mutation.unsupported`. Protocol-level capability documents cannot be checked here; the provider enforces them.
5. **Execute** on the source.

SELECT (`query`) is unchanged.

### Options (`NqpQueryServiceOptions`)

| Option | Purpose |
|--------|---------|
| `mutation` | `MutationValidationOptions`: `maxBatchSize`, `maxFields`, `maxReturningFields`, `maxFilterDepth`, `allowUnfilteredUpdate`, `allowUnfilteredDelete` |
| `security` | `NqpSecurityPipeline` applied to mutations |

### Named sources and `resource`

For `NqpNamedQueryService`, the source name is authoritative. `resource` may be omitted (it is set to the source name). If present and different, the request fails with `400 validation.resourceMismatch`, so a client cannot target a table other than the authorized source.

## Security pipeline

`NqpPolicy.authorizeMutation?(mutation, ctx)` is optional; policies without it are skipped for mutations. `NqpSecurityPipeline.authorizeMutation` runs all policies in order.  
`getMutationWriteFields(mutation)` returns the columns written by an insert (all rows) or update, and `[]` for delete, for field-level write rules.

## Execution context

`NqpExecutionContext` gains `transaction?: unknown` (opaque provider handle) and `audit?: { actor?, reason?, metadata? }`. The runtime only forwards them; providers decide how to use them.

## Error codes

Defined in `NqpMutationErrorCodes`.

| Code | Status | Raised when |
|------|--------|-------------|
| `validation.invalidMutation` | 400 | Mutation fails validation |
| `validation.resourceMismatch` | 400 | Named-source `resource` differs from source name |
| `mutation.unsupported` | 501 / 400 | Source lacks the method (501) or provider capabilities reject the request (400) |
| `mutation.forbidden` | 403 | Reserved for policies to throw on denial |
| `mutation.constraintViolation` | 409 | Reserved for providers (Phase 2+) |

## Changes to Phase 0 behaviour

- `nqpCoreProviderCapabilities` now sets `supportsInsert/Update/Delete` to `false`. Providers must opt in. (Phase 0 had defaulted them to `true`, which made read-only sources fallback-capable of writes.)
- The mutation validator now reports field-name, value-type and empty-values problems as errors (they were previously only logged). Values must be scalars or scalar arrays, with identifier field names.
- Filters are checked structurally (operand shape per operator, non-empty `and`/`or`, `in`/`notIn` need arrays) and limited to `maxFilterDepth` (default 10).

## Tests

- `packages/core/tests/mutation-validator.test.mjs`
- `packages/node/tests/mutation-service.test.mjs`
