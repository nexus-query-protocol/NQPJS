# NQP PostgreSQL

## Source organization

- `identifiers/postgres-identifier.ts` — PostgreSQL identifier validation, quoting, and source-name parsing.
- `translator/sql-fragment.ts` — SQL fragment contract.
- `translator/postgres-translator.ts` — NQP expression and query translation.
- `catalog/catalog-types.ts` — catalog client, source definition, metadata, and cache contracts.
- `catalog/field-references.ts` — field-reference collection from queries and expressions.
- `catalog/postgres-source-catalog.ts` — source allow-list, metadata lookup/cache, and query field validation.
- `index.ts` — public barrel exports.

## Imports

Import public APIs from the package entry point:

```ts
import {
    NqpPostgreSqlTranslator,
    PostgreSqlSourceCatalog,
    quoteIdentifier,
    parsePostgreSqlSource,
    type SqlFragment,
    type PostgreSqlCatalogClient,
    type PostgreSqlSourceDefinition,
    type PostgreSqlSourceCatalogOptions,
    type PostgreSqlResourceMetadata,
} from "@nexus-query/postgresql";
```

Relative imports use `.js` extensions for Node.js ESM projects using
TypeScript `moduleResolution: "NodeNext"`.

## Change scope

The supplied implementation has been divided into related modules and
formatted for readability. No intended changes were made to SQL generation,
parameter ordering, validation rules, metadata caching, or error behavior.

The archive does not include package or TypeScript build configuration;
those should remain aligned with the existing workspace.
