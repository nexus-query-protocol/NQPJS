export { quoteIdentifier, parsePostgreSqlSource } from "./identifiers/postgres-identifier.js";

export type { SqlFragment } from "./translator/sql-fragment.js";
export { NqpPostgreSqlTranslator } from "./translator/postgres-translator.js";

export type {
    PostgreSqlCatalogClient,
    PostgreSqlSourceDefinition,
    PostgreSqlSourceCatalogOptions,
    PostgreSqlResourceMetadata,
} from "./catalog/catalog-types.js";

export { PostgreSqlSourceCatalog } from "./catalog/postgres-source-catalog.js";
