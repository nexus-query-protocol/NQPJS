export { quoteIdentifier, parsePostgreSqlSource } from "./identifiers/postgres-identifier.js";

export type { SqlFragment } from "./translator/sql-fragment.js";
export { NqpPostgreSqlTranslator } from "./translator/postgres-translator.js";
export type { NqpPostgreSqlMutationOptions } from "./translator/postgres-translator.js";
export * from "./translator/transaction.js";

export type {
    PostgreSqlCatalogClient,
    PostgreSqlMutationAction,
    PostgreSqlSourceDefinition,
    PostgreSqlSourceCatalogOptions,
    PostgreSqlResourceMetadata,
} from "./catalog/catalog-types.js";

export { PostgreSqlSourceCatalog } from "./catalog/postgres-source-catalog.js";
export * from "./catalog/mutation-limits.js";
export { mutationErrorForSqlState } from "./errors/mutation-errors.js";
