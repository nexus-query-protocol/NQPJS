import type { NqpExpression, NqpFieldMetadata, NqpQuery, NqpResourceMetadata } from "@nexus-query/core";
import { NqpProtocolError } from "@nexus-query/node";

const POSTGRESQL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;

export interface SqlFragment {
  text: string;
  params: unknown[];
}

export function quoteIdentifier(identifier: string): string {
  if (!POSTGRESQL_IDENTIFIER.test(identifier)) {
    throw new NqpProtocolError("source.invalidIdentifier", `Invalid PostgreSQL identifier: ${identifier}`, 400);
  }
  return `"${identifier.replaceAll('"', '""')}"`;
}

export function parsePostgreSqlSource(source: string, defaultSchema = "public"): [schema: string, object: string] {
  const parts = source.split(".");
  if (parts.length > 2 || parts.some((part) => !POSTGRESQL_IDENTIFIER.test(part))) {
    throw new NqpProtocolError("source.invalidIdentifier", "Invalid PostgreSQL source name", 400);
  }
  return parts.length === 2 ? [parts[0], parts[1]] : [defaultSchema, parts[0]];
}

export class NqpPostgreSqlTranslator {
  private parameterIndex = 0;
  private params: unknown[] = [];

  private value(value: unknown): string {
    this.params.push(value);
    return `$${++this.parameterIndex}`;
  }

  expression(expression: NqpExpression): string {
    const operator = Object.keys(expression)[0] as keyof NqpExpression;
    const operands = (expression as any)[operator];
    switch (operator) {
      case "eq": return `${quoteIdentifier(operands[0])} = ${this.value(operands[1])}`;
      case "neq": return `${quoteIdentifier(operands[0])} <> ${this.value(operands[1])}`;
      case "gt": return `${quoteIdentifier(operands[0])} > ${this.value(operands[1])}`;
      case "gte": return `${quoteIdentifier(operands[0])} >= ${this.value(operands[1])}`;
      case "lt": return `${quoteIdentifier(operands[0])} < ${this.value(operands[1])}`;
      case "lte": return `${quoteIdentifier(operands[0])} <= ${this.value(operands[1])}`;
      case "isNull": return `${quoteIdentifier(operands[0])} IS NULL`;
      case "isNotNull": return `${quoteIdentifier(operands[0])} IS NOT NULL`;
      case "contains": return `${quoteIdentifier(operands[0])} ILIKE '%' || ${this.value(operands[1])} || '%'`;
      case "startsWith": return `${quoteIdentifier(operands[0])} ILIKE ${this.value(operands[1])} || '%'`;
      case "endsWith": return `${quoteIdentifier(operands[0])} ILIKE '%' || ${this.value(operands[1])}`;
      case "in": return `${quoteIdentifier(operands[0])} IN (${operands[1].map((item: unknown) => this.value(item)).join(", ")})`;
      case "notIn": return `${quoteIdentifier(operands[0])} NOT IN (${operands[1].map((item: unknown) => this.value(item)).join(", ")})`;
      case "lower": return `LOWER(${quoteIdentifier(operands[0])})`;
      case "upper": return `UPPER(${quoteIdentifier(operands[0])})`;
      case "and": return `(${operands.map((item: NqpExpression) => this.expression(item)).join(" AND ")})`;
      case "or": return `(${operands.map((item: NqpExpression) => this.expression(item)).join(" OR ")})`;
      case "not": return `(NOT ${this.expression(operands)})`;
      default: throw new NqpProtocolError("query.unsupportedOperator", `Unsupported operator ${String(operator)}`, 400);
    }
  }

  translate(query: NqpQuery, source: string, defaultSchema = "public"): SqlFragment {
    this.parameterIndex = 0;
    this.params = [];
    const [schema, object] = parsePostgreSqlSource(source, defaultSchema);
    const select = query.select?.length ? query.select.map(quoteIdentifier) : ["*"];
    const columns = query.groupBy?.flatMap((group) => group.fields) ?? [];
    const aggregates = query.aggregate ?? [];
    const groupColumns = columns.map(quoteIdentifier);
    const aggregateSql = aggregates.map((aggregate) => {
      const expression = aggregate.function === "count"
        ? `COUNT(${quoteIdentifier(aggregate.field)})`
        : aggregate.function === "countDistinct"
          ? `COUNT(DISTINCT ${quoteIdentifier(aggregate.field)})`
          : `${aggregate.function.toUpperCase()}(${quoteIdentifier(aggregate.field)})`;
      return `${expression}${aggregate.alias ? ` AS ${quoteIdentifier(aggregate.alias)}` : ""}`;
    });
    const projection = [...select, ...aggregateSql].join(", ");
    let sql = `SELECT ${query.distinct?.length ? "DISTINCT " : ""}${projection} FROM ${quoteIdentifier(schema)}.${quoteIdentifier(object)}`;
    if (query.filter) sql += ` WHERE ${this.expression(query.filter)}`;
    if (groupColumns.length) sql += ` GROUP BY ${groupColumns.join(", ")}`;
    if (query.sort?.length) sql += ` ORDER BY ${query.sort.map((sort) => `${quoteIdentifier(sort.field)} ${(sort.direction ?? "asc").toUpperCase()}`).join(", ")}`;
    if (query.page?.limit !== undefined) sql += ` LIMIT ${query.page.limit}`;
    if (query.page?.offset !== undefined) sql += ` OFFSET ${query.page.offset}`;
    return { text: sql, params: [...this.params] };
  }
}

export interface PostgreSqlCatalogClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params: readonly unknown[],
  ): Promise<{ rows: Row[] }>;
}

export interface PostgreSqlSourceDefinition {
  schema?: string;
  object: string;
}

export interface PostgreSqlSourceCatalogOptions {
  client: PostgreSqlCatalogClient;
  sources: Record<string, string | PostgreSqlSourceDefinition>;
  defaultSchema?: string;
  metadataCacheTtlMs?: number;
}

export interface PostgreSqlResourceMetadata extends NqpResourceMetadata {
  schema: string;
  object: string;
  objectType: "table" | "view";
}

interface PostgreSqlCatalogRow extends Record<string, unknown> {
  table_type: "BASE TABLE" | "VIEW";
  column_name: string;
  data_type: string;
  is_nullable: "YES" | "NO";
}

interface CachedMetadata {
  expiresAt: number;
  value: Promise<PostgreSqlResourceMetadata>;
}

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
  private readonly definitions = new Map<string, [schema: string, object: string]>();
  private readonly cache = new Map<string, CachedMetadata>();

  constructor(private readonly options: PostgreSqlSourceCatalogOptions) {
    this.defaultSchema = options.defaultSchema ?? "public";
    this.metadataCacheTtlMs = Math.max(0, options.metadataCacheTtlMs ?? 300_000);
    for (const [sourceName, definition] of Object.entries(options.sources)) {
      const qualifiedName = typeof definition === "string"
        ? definition
        : `${definition.schema ?? this.defaultSchema}.${definition.object}`;
      this.definitions.set(sourceName, parsePostgreSqlSource(qualifiedName, this.defaultSchema));
    }
  }

  async metadataFor(sourceName: string): Promise<PostgreSqlResourceMetadata> {
    const definition = this.definitions.get(sourceName);
    if (!definition) {
      throw new NqpProtocolError("source.forbidden", `Source '${sourceName}' is not allowed`, 403);
    }

    const cached = this.cache.get(sourceName);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const value = this.loadMetadata(sourceName, definition);
    if (this.metadataCacheTtlMs > 0) {
      this.cache.set(sourceName, { expiresAt: Date.now() + this.metadataCacheTtlMs, value });
      value.catch(() => this.cache.delete(sourceName));
    }
    return value;
  }

  async validateQuery(sourceName: string, query: NqpQuery): Promise<PostgreSqlResourceMetadata> {
    const metadata = await this.metadataFor(sourceName);
    const fields = new Set(metadata.fields.map((field) => field.name));
    const aggregateAliases = new Set(query.aggregate?.flatMap((aggregate) => aggregate.alias ? [aggregate.alias] : []) ?? []);
    const references = collectFieldReferences(query);
    const invalid = references.filter(({ field, allowAggregateAlias }) => !fields.has(field) && !(allowAggregateAlias && aggregateAliases.has(field)));
    if (invalid.length) {
      throw new NqpProtocolError(
        "query.unknownField",
        `Query references unknown field '${invalid[0].field}'`,
        400,
        invalid.map(({ field, path }) => ({ code: "query.unknownField", message: `Unknown field '${field}'`, path })),
      );
    }
    return metadata;
  }

  invalidate(sourceName?: string): void {
    if (sourceName === undefined) this.cache.clear();
    else this.cache.delete(sourceName);
  }

  private async loadMetadata(sourceName: string, [schema, object]: [string, string]): Promise<PostgreSqlResourceMetadata> {
    const result = await this.options.client.query<PostgreSqlCatalogRow>(SOURCE_METADATA_SQL, [schema, object]);
    if (!result.rows.length) {
      throw new NqpProtocolError("source.notFound", `PostgreSQL source '${sourceName}' was not found`, 404);
    }
    const objectType = result.rows[0].table_type === "VIEW" ? "view" : "table";
    const fields: NqpFieldMetadata[] = result.rows.map((row) => ({
      name: row.column_name,
      type: row.data_type,
      nullable: row.is_nullable === "YES",
      selectable: true,
      filterable: true,
      sortable: true,
    }));
    return { name: sourceName, schema, object, objectType, fields };
  }
}

interface FieldReference {
  field: string;
  path: string;
  allowAggregateAlias?: boolean;
}

function collectFieldReferences(query: NqpQuery): FieldReference[] {
  const references: FieldReference[] = [];
  query.select?.forEach((field, index) => references.push({ field, path: `$.select[${index}]` }));
  query.sort?.forEach((sort, index) => references.push({ field: sort.field, path: `$.sort[${index}].field`, allowAggregateAlias: true }));
  query.distinct?.forEach((field, index) => references.push({ field, path: `$.distinct[${index}]` }));
  query.aggregate?.forEach((aggregate, index) => references.push({ field: aggregate.field, path: `$.aggregate[${index}].field` }));
  query.groupBy?.forEach((group, groupIndex) => group.fields.forEach((field, fieldIndex) => references.push({ field, path: `$.groupBy[${groupIndex}].fields[${fieldIndex}]` })));
  if (query.filter) collectExpressionFields(query.filter, "$.filter", references);
  return references;
}

function collectExpressionFields(expression: NqpExpression, path: string, references: FieldReference[]): void {
  const operator = Object.keys(expression)[0] as keyof NqpExpression;
  const operands = (expression as any)[operator];
  if (operator === "and" || operator === "or") {
    operands.forEach((item: NqpExpression, index: number) => collectExpressionFields(item, `${path}.${operator}[${index}]`, references));
  } else if (operator === "not") {
    collectExpressionFields(operands, `${path}.not`, references);
  } else if (Array.isArray(operands) && typeof operands[0] === "string") {
    references.push({ field: operands[0], path: `${path}.${operator}[0]` });
  }
}