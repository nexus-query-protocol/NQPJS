# NQP Prisma Adapter

## Source structure

- `types/prisma-options.ts` — Prisma raw-client interface and adapter options.
- `prisma-nqp-source.ts` — `PrismaNqpSource` implementation.
- `query/with-postgresql-source.ts` — helper for associating a source name with an NQP query.
- `index.ts` — public exports, including the PostgreSQL translator/catalog exports.

## Public imports

```ts
import {
    PrismaNqpSource,
    withPostgreSqlSource,
    type PrismaRawClient,
    type PrismaNqpOptions,
    NqpPostgreSqlTranslator,
    PostgreSqlSourceCatalog,
    parsePostgreSqlSource,
    quoteIdentifier,
    type PostgreSqlResourceMetadata,
    type PostgreSqlSourceDefinition,
    type SqlFragment,
} from "@nexus-query/prisma";
```

Relative imports use `.js` extensions for Node.js ESM projects using
TypeScript `moduleResolution: "NodeNext"`.

## Change scope

The supplied code has been split into related modules and formatted.
No intended changes have been made to query execution, source resolution,
metadata handling, provider capabilities, or the `withPostgreSqlSource`
helper.

The original imports `NqpCapabilities` and `NqpFieldMetadata` are retained
in the provider module, although they are not referenced in the supplied
implementation. The `restrictToDefaultSchema` option and `_ctx` parameter
are also retained as supplied.

The archive does not include `package.json` or `tsconfig.json`; use the
configuration from the existing workspace.
