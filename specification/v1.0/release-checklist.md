# NQP v1.0 Release Checklist

A v1.0 implementation should verify:

- [x] Protocol schema is frozen.
- [x] Error codes are documented.
- [x] Content type is documented.
- [x] Version negotiation behavior is deterministic.
- [x] Canonical JSON representation is deterministic.
- [x] Conformance fixtures pass.
- [x] Unsupported provider capabilities fail explicitly.
- [x] Security limits are enabled.
- [ ] Tenant isolation is server-enforced where applicable.
- [ ] SDKs preserve protocol semantics.
- [x] CLI validation and conformance commands work in CI.
- [x] Release notes identify any compatibility changes.
