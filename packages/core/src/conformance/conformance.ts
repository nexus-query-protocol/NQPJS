import type {
    NqpConformanceCategory,
    NqpConformanceCase,
    NqpConformanceResult,
    /// NqpProviderCapabilities
} from "../types/conformance.js";
import type { NqpProviderCapabilities as ProviderCapabilities } from "../types/core.js";
import { validateQuery } from "../validation/query-validator.js";
import {
    nqpCoreProviderCapabilities,
    unsupportedQueryCapabilities
} from "../capabilities/provider-capabilities.js";

export function evaluateConformanceCase(
    testCase: NqpConformanceCase,
    providerCapabilities: ProviderCapabilities = nqpCoreProviderCapabilities
): NqpConformanceResult {
    const validation = validateQuery(testCase.query);

    if (testCase.category === "invalid") {
        return {
            category: testCase.category,
            passed: !validation.valid,
            errors: validation.valid
                ? ["query was expected to fail protocol validation"]
                : []
        };
    }

    if (!validation.valid) {
        return {
            category: testCase.category,
            passed: false,
            errors: validation.errors
        };
    }

    if (testCase.category === "valid") {
        return {
            category: testCase.category,
            passed: true,
            errors: []
        };
    }

    const capabilities = {
        ...providerCapabilities,
        ...testCase.capabilities
    };

    const unsupported = unsupportedQueryCapabilities(
        testCase.query,
        capabilities
    );

    const expectsSupport = testCase.category === "planning-valid";

    return {
        category: testCase.category,
        passed: expectsSupport
            ? unsupported.length === 0
            : unsupported.length > 0,
        errors: expectsSupport
            ? unsupported
            : unsupported.length
                ? []
                : ["query was expected to be rejected by provider capabilities"]
    };
}
