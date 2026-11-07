import {
    evaluateConformanceCase,
    nqpCoreProviderCapabilities,
    type NqpConformanceCase,
} from "@nexus-query/core";

import { NqpNamedQueryService } from "../services/query-service.js";
import type { NqpExecutionContext } from "../types/execution-context.js";
import type { NqpNamedQuerySource } from "../types/query-source.js";

export interface NqpNamedConformanceCase extends NqpConformanceCase {
    name: string;
}

export interface NqpNamedConformanceResult {
    name: string;
    category: NqpConformanceCase["category"];
    passed: boolean;
    executed: boolean;
    errors: string[];
}

export async function runNamedSourceConformance(
    source: NqpNamedQuerySource,
    sourceName: string,
    cases: NqpNamedConformanceCase[],
    context?: NqpExecutionContext,
): Promise<NqpNamedConformanceResult[]> {
    const advertised = await source.capabilities(context);

    const capabilities =
        "comparisonOperators" in advertised
            ? advertised
            : nqpCoreProviderCapabilities;

    const service = new NqpNamedQueryService(source);
    const results: NqpNamedConformanceResult[] = [];

    for (const testCase of cases) {
        const evaluation = evaluateConformanceCase(
            testCase,
            capabilities,
        );

        const execute =
            evaluation.passed &&
            (testCase.category === "valid" ||
                testCase.category === "planning-valid");

        if (!execute) {
            results.push({
                name: testCase.name,
                category: testCase.category,
                passed: evaluation.passed,
                executed: false,
                errors: evaluation.errors,
            });

            continue;
        }

        try {
            await service.query(
                sourceName,
                testCase.query,
                context,
            );

            results.push({
                name: testCase.name,
                category: testCase.category,
                passed: true,
                executed: true,
                errors: [],
            });
        } catch (error) {
            results.push({
                name: testCase.name,
                category: testCase.category,
                passed: false,
                executed: true,
                errors: [
                    error instanceof Error
                        ? error.message
                        : String(error),
                ],
            });
        }
    }

    return results;
}
