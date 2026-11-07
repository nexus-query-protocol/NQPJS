# NQP TypeScript Core

A modular TypeScript organization of the NQP protocol types and helper logic.

## Structure

```text
src/
├── capabilities/
│   └── provider-capabilities.ts
├── conformance/
│   └── conformance.ts
├── expressions/
│   └── field.ts
├── planning/
│   └── query-cost.ts
├── query/
│   └── query-builder.ts
├── security/
│   └── ai-constraints.ts
├── serialization/
│   └── canonical-json.ts
├── types/
│   ├── conformance.ts
│   ├── core.ts
│   └── operations.ts
├── validation/
│   └── query-validator.ts
└── index.ts
```

## Responsibilities

| File | Responsibility |
|---|---|
| `types/core.ts` | Core query, expression, response, metadata, and provider contracts |
| `types/operations.ts` | Batch, federation, subscription, and distributed execution contracts |
| `types/conformance.ts` | Conformance test contracts |
| `expressions/field.ts` | Field expression builder and logical expression helpers |
| `query/query-builder.ts` | Fluent, strongly typed query builder |
| `validation/query-validator.ts` | Protocol query validation |
| `serialization/canonical-json.ts` | Deterministic JSON serialization |
| `planning/query-cost.ts` | Query cost estimation |
| `security/ai-constraints.ts` | AI query policy validation |
| `capabilities/provider-capabilities.ts` | Default provider capabilities and capability checks |
| `conformance/conformance.ts` | Conformance test evaluation |
| `index.ts` | Public package exports |

## Usage

```ts
import {
    field,
    and,
    query,
    validateQuery,
    canonicalJson
} from "./index";

interface User {
    id: number;
    name: string;
    active: boolean;
}

const userQuery = query<User>()
    .select("id", "name")
    .where(
        and(
            field("active").eq(true),
            field("name").startsWith("A")
        )
    )
    .orderBy("name")
    .page(25)
    .build();

const validation = validateQuery(userQuery);
const serialized = canonicalJson(userQuery);
```

## Notes

This package split is intended as an organizational refactor. It preserves the original feature set and broadly preserves the original behavior. It does not add runtime execution, database adapters, or transport functionality.
