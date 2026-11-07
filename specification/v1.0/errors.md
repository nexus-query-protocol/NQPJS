# NQP v1.0 Error Catalog

Errors use a stable machine-readable `code` plus a human-readable `message`.

The Node implementation emits the following stable codes:

| Code | Meaning |
|---|---|
| `protocol.invalidJson` | Request body is not valid JSON |
| `protocol.unsupportedVersion` | Requested protocol version is unsupported |
| `validation.invalidQuery` | Query failed structural or version validation |
| `query.unsupportedOperator` | Operator is not supported |
| `query.unknownField` | Field is not available on the resource |
| `query.tooComplex` | Query exceeds configured complexity limits |
| `query.unsupported` | Provider cannot execute the requested semantics |
| `query.invalidCount` | Provider returned an invalid count |
| `query.cancelled` | Query was cancelled or timed out |
| `page.limitExceeded` | Page size exceeds the provider maximum |
| `page.cursorUnsupported` | Provider does not support cursor pagination |
| `sort.limitExceeded` | Sort field count exceeds the provider maximum |
| `source.required` | A named source was not supplied |
| `source.invalidIdentifier` | PostgreSQL identifier syntax is invalid |
| `source.forbidden` | Source is not in the configured mapping or database access was denied |
| `source.notFound` | Configured database object does not exist |
| `metadata.sourceRequired` | Metadata requires a named source |
| `provider.queryFailed` | Provider execution failed without a safe client-facing detail |

Transports must preserve `NqpProtocolError.status` and serialize only safe messages and details. Database statements, credentials, and raw provider errors must not be exposed.
