# @nexus-query/cli

Node.js/TypeScript package for the Nexus Query Protocol 1.0 implementation.

```bash
nqp validate query.json
nqp format query.json
nqp conformance --directory ./conformance
```

The conformance command loads `manifest.json`, evaluates protocol and provider-capability expectations, prints one result per fixture, and returns a nonzero exit code when a case fails.

See `docs/tutorials/README.md` for installation and usage.
