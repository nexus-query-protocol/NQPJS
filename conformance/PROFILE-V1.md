# NQP v1 Core Conformance Profile

The v1 core profile defines the minimum stable behavior expected from an NQP 1.0
implementation.

A conformant implementation must:

1. Parse valid NQP documents.
2. Reject structurally invalid documents.
3. Preserve the meaning of supported operations.
4. Expose provider capabilities.
5. Reject unsupported semantics rather than silently changing them.
6. Produce deterministic canonical JSON for equivalent in-memory query documents.
7. Use stable error codes.
8. Follow the v1 version negotiation rules.

Provider-specific features are outside the core profile and must be advertised separately.
