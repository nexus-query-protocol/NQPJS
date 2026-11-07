# NQP PostgreSQL Provider

## Source layout

- `types/pg-client.ts` — PostgreSQL client contracts and provider options.
- `errors/postgres-error.ts` — PostgreSQL error-to-protocol-error mapping.
- `execution/execute-with-signal.ts` — AbortSignal-aware query execution.
- `pg-nqp-source.ts` — `PgNqpSource` implementation.
- `index.ts` — public exports.

## Public imports

```ts
import {
    PgNqpSource,
    mapPostgreSqlError,
    executeWithSignal,
    type PgNqpSourceOptions,
    type PgQueryable,
    type PgQueryConfig,
    type PgQueryResult,
} from "@nexus-query/postgresql-provider";
```

Relative imports use `.js` extensions for Node.js ESM projects configured
with TypeScript `moduleResolution: "NodeNext"`.

## Notes

This is a file-organization and formatting pass over the supplied code.
No algorithms, conditions, error mappings, or public class behavior were
intentionally changed. `PostgreSqlSourceDefinition` remains imported from
`@nexus-query/postgresql` in the client-options module and should be
re-exported by that package as in the original code.

The archive does not include `package.json` or `tsconfig.json`; those should
be aligned with the existing workspace.
