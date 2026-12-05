import type {
    NqpFieldMetadata,
    NqpMutation,
    NqpQuery,
} from "@nexus-query/core";
import { NqpProtocolError } from "@nexus-query/node";

import {
    parsePostgreSqlSource,
} from "../identifiers/postgres-identifier.js";
import {
    collectFieldReferences,
    collectMutationFieldReferences,
} from "./field-references.js";
import type {
    CachedMetadata,
    PostgreSqlCatalogClient,
    PostgreSqlCatalogRow,
    PostgreSqlMutationAction,
    PostgreSqlResourceMetadata,
    PostgreSqlSourceCatalogOptions,
} from "./catalog-types.js";

const SOURCE_METADATA_SQL = `SELECT t.table_type, c.column_name, c.data_type, c.is_nullable
FROM information_schema.tables AS t
JOIN information_schema.columns AS c
  ON c.table_schema = t.table_schema AND c.table_name = t.table_name
WHERE t.table_schema = $1
  AND t.table_name = $2
  AND t.table_type IN ('BASE TABLE', 'VIEW')
ORDER BY c.ordinal_position`;

export class PostgreSqlSourceCatalog {
    private readonly defaultSchema: string;
    private readonly metadataCacheTtlMs: number;
    private readonly definitions = new Map<
        string,
        [schema: string, object: string]
    >();
    private readonly cache = new Map<string, CachedMetadata>();
    private readonly mutationPermissions = new Map<
        string,
        ReadonlySet<PostgreSqlMutationAction>
    >();

    constructor(
        private readonly options: PostgreSqlSourceCatalogOptions,
    ) {
        this.defaultSchema = options.defaultSchema ?? "public";
        this.metadataCacheTtlMs = Math.max(
            0,
            options.metadataCacheTtlMs ?? 300_000,
        );

        for (const [sourceName, definition] of Object.entries(
            options.sources,
        )) {
            const qualifiedName =
                typeof definition === "string"
                    ? definition
                    : `${definition.schema ?? this.defaultSchema}.${definition.object}`;

            this.definitions.set(
                sourceName,
                parsePostgreSqlSource(
                    qualifiedName,
                    this.defaultSchema,
                ),
            );

            if (typeof definition !== "string" && definition.mutations?.length) {
                this.mutationPermissions.set(
                    sourceName,
                    new Set(definition.mutations),
                );
            }
        }
    }

    /** Mutation actions enabled for a source; empty when read-only or unknown. */
    allowedMutations(sourceName: string): PostgreSqlMutationAction[] {
        return [...(this.mutationPermissions.get(sourceName) ?? [])];
    }

    /** Whether any configured source allows the given mutation action. */
    supportsMutation(action: PostgreSqlMutationAction): boolean {
        return [...this.mutationPermissions.values()].some((actions) =>
            actions.has(action),
        );
    }

    async validateMutation(
        sourceName: string,
        mutation: NqpMutation,
    ): Promise<PostgreSqlResourceMetadata> {
        if (!this.mutationPermissions.get(sourceName)?.has(mutation.action)) {
            throw new NqpProtocolError(
                "mutation.forbidden",
                `Source '${sourceName}' does not allow ${mutation.action}`,
                403,
            );
        }

        const metadata = await this.metadataFor(sourceName);

        if (
            metadata.objectType === "view" &&
            "limit" in mutation &&
            mutation.limit !== undefined
        ) {
            throw new NqpProtocolError(
                "mutation.limitUnsupported",
                "limit is not supported on views",
                400,
            );
        }

        const fields = new Set(metadata.fields.map((field) => field.name));
        const invalid = collectMutationFieldReferences(mutation).filter(
            ({ field }) => !fields.has(field),
        );

        if (invalid.length) {
            throw new NqpProtocolError(
                "mutation.unknownField",
                `Mutation references unknown field '${invalid[0].field}'`,
                400,
                invalid.map(({ field, path }) => ({
                    code: "mutation.unknownField",
                    message: `Unknown field '${field}'`,
                    path,
                })),
            );
        }

        return metadata;
    }

    async metadataFor(
        sourceName: string,
    ): Promise<PostgreSqlResourceMetadata> {
        const definition = this.definitions.get(sourceName);

        if (!definition) {
            throw new NqpProtocolError(
                "source.forbidden",
                `Source '${sourceName}' is not allowed`,
                403,
            );
        }

        const cached = this.cache.get(sourceName);

        if (cached && cached.expiresAt > Date.now()) {
            return cached.value;
        }

        const value = this.loadMetadata(sourceName, definition);

        if (this.metadataCacheTtlMs > 0) {
            this.cache.set(sourceName, {
                expiresAt: Date.now() + this.metadataCacheTtlMs,
                value,
            });

            value.catch(() => this.cache.delete(sourceName));
        }

        return value;
    }

    async validateQuery(
        sourceName: string,
        query: NqpQuery,
    ): Promise<PostgreSqlResourceMetadata> {
        const metadata = await this.metadataFor(sourceName);
        const fields = new Set(
            metadata.fields.map((field) => field.name),
        );

        const aggregateAliases = new Set(
            query.aggregate?.flatMap((aggregate) =>
                aggregate.alias ? [aggregate.alias] : [],
            ) ?? [],
        );

        const references = collectFieldReferences(query);

        const invalid = references.filter(
            ({ field, allowAggregateAlias }) =>
                !fields.has(field) &&
                !(allowAggregateAlias && aggregateAliases.has(field)),
        );

        if (invalid.length) {
            throw new NqpProtocolError(
                "query.unknownField",
                `Query references unknown field '${invalid[0].field}'`,
                400,
                invalid.map(({ field, path }) => ({
                    code: "query.unknownField",
                    message: `Unknown field '${field}'`,
                    path,
                })),
            );
        }

        return metadata;
    }

    invalidate(sourceName?: string): void {
        if (sourceName === undefined) {
            this.cache.clear();
        } else {
            this.cache.delete(sourceName);
        }
    }

    private async loadMetadata(
        sourceName: string,
        [schema, object]: [string, string],
    ): Promise<PostgreSqlResourceMetadata> {
        const result =
            await this.options.client.query<PostgreSqlCatalogRow>(
                SOURCE_METADATA_SQL,
                [schema, object],
            );

        if (!result.rows.length) {
            throw new NqpProtocolError(
                "source.notFound",
                `PostgreSQL source '${sourceName}' was not found`,
                404,
            );
        }

        const objectType =
            result.rows[0].table_type === "VIEW" ? "view" : "table";

        const fields: NqpFieldMetadata[] = result.rows.map((row) => ({
            name: row.column_name,
            type: row.data_type,
            nullable: row.is_nullable === "YES",
            selectable: true,
            filterable: true,
            sortable: true,
        }));

        return {
            name: sourceName,
            schema,
            object,
            objectType,
            fields,
        };
    }
}
