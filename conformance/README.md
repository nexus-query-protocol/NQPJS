# NQP Conformance Suite

Phase 9 introduces provider-neutral conformance fixtures. The suite separates protocol
correctness from provider implementation details.

Categories:
- `valid` — must parse and pass protocol validation.
- `invalid` — must be rejected by protocol validation.
- `planning-valid` — structurally valid and accepted by default planner capabilities.
- `planning-invalid` — structurally valid but rejected by a constrained provider.

Planning cases may include a `capabilities` object containing the provider capability overrides required by that scenario. This keeps capability-dependent expectations explicit and portable across implementations.

The canonical manifest is `manifest.json`. Fixtures are JSON so implementations in .NET,
TypeScript and other languages can share the same test vectors.

Run the suite from the repository root:

```bash
npm run conformance
```

The command exits with `0` when every manifest entry passes, `2` when a case fails, and `1` when the suite cannot be loaded. `@nexus-query/core` exports `evaluateConformanceCase` for custom runners, while `@nexus-query/node` exports `runNamedSourceConformance` for named database adapters.

The current manifest contains the v0.1 cross-language compatibility vectors. The v1 core profile requires implementations to retain this baseline while additional v1 version-negotiation vectors are developed.
