# NQP v0.1 Conformance

Conformance is layered so protocol correctness is independent from database/provider
implementation details.

## Parser conformance

Parse every valid fixture and reject malformed documents.

## Validation conformance

Accept every `valid` fixture and reject every `invalid` fixture.

## Planning conformance

Produce a logical plan for `planning-valid` fixtures. Reject unsupported operations when
the provider capability profile does not advertise them.

## Provider conformance

A provider is conformant only for operations it advertises. It must never silently execute
an unsupported operation with different semantics.

Shared test vectors are under `/conformance/cases`.
