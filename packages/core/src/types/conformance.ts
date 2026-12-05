import type {
    NqpProviderCapabilities,
    NqpQuery
} from "./core.js";

export type NqpConformanceCategory =
    | "valid"
    | "invalid"
    | "planning-valid"
    | "planning-invalid";

export interface NqpConformanceCase {
    category: NqpConformanceCategory;
    description?: string;
    query: NqpQuery;
    capabilities?: Partial<NqpProviderCapabilities>;
}

export interface NqpConformanceResult {
    category: NqpConformanceCategory;
    passed: boolean;
    errors: string[];
}
