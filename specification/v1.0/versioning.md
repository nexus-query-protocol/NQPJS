# NQP Versioning Policy

## Protocol versions

NQP uses `major.minor` protocol versions.

- `0.x` — experimental/development contract.
- `1.x` — stable wire contract.
- A patch release does not change the protocol version.
- Minor versions may add optional capabilities without changing existing semantics.
- Major versions may introduce breaking wire or semantic changes.

## Negotiation

Clients send the query `version` when they require a specific protocol version.

Servers advertise the supported version range through capabilities.

A server must reject an unsupported requested major version rather than silently interpreting
the document using different semantics.

## Compatibility

An implementation may support multiple protocol versions simultaneously. Version-specific
serialization, validation and planning should remain isolated so one version cannot silently
change another version's behavior.
