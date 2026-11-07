# Nexus Query Protocol 1.0

## Wire contract

NQP defines read-only JSON query documents transported independently of any database, ORM, or HTTP framework. The normative machine-readable contracts are:

- `query.schema.json`
- `response.schema.json`
- `error.schema.json`
- `capabilities.schema.json`

The v1 schemas use JSON Schema Draft 2020-12 and identify the protocol version as `1.0`.

## HTTP representation

HTTP integrations use:

```http
Content-Type: application/nqp+json
Accept: application/nqp+json
```

The recommended query operation is `POST /{resource}/query`. Query execution is read-only and must not mutate the resource.

## Version handling

Wire documents conforming strictly to the v1 query schema include `"version": "1.0"`. The Node runtime accepts `0.1` and `1.0` by default to execute the shared compatibility vectors. Applications can set `NqpQueryServiceOptions.supportedVersions` to narrow or extend that set. An explicitly requested unsupported version is rejected during validation.

When an in-memory query omits `version`, Node providers serialize successful responses as version `1.0`. Applications requiring strict wire validation should require the v1 query schema at their transport boundary.

## Canonical JSON

Canonical NQP JSON is compact UTF-8 JSON with object keys sorted recursively in ascending Unicode code-point order. Array order is preserved. No whitespace is emitted. `canonicalJson` in `@nexus-query/core` implements this representation for signing, caching, and comparisons.

## Security limits

Servers must enforce a positive maximum page size and a maximum number of sort fields before provider execution. Provider adapters may enforce stricter limits. PostgreSQL sources must use explicit public source mappings, validate fields through catalog metadata, parameterize values, and execute through a database role with least privilege.