import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";

import {
    evaluateConformanceCase,
    type NqpConformanceCase
} from "@nexus-query/core";

interface ConformanceManifest {
    cases: Array<{
        file: string;
        category: string;
    }>;
}

export async function runConformanceCommand(args: string[]): Promise<number> {
    const optionIndex = args.indexOf("--directory");
    const directoryArgument = optionIndex >= 0
        ? args[optionIndex + 1]
        : args[0] ?? "conformance";

    if (optionIndex >= 0 && !directoryArgument) {
        console.error("Usage: nqp conformance [--directory <path>]");
        return 1;
    }

    const directory = resolve(directoryArgument);

    try {
        const manifest = JSON.parse(
            await readFile(join(directory, "manifest.json"), "utf8")
        ) as ConformanceManifest;

        let passed = 0;
        const failures: string[] = [];

        for (const entry of manifest.cases) {
            try {
                const testCase = JSON.parse(
                    await readFile(join(directory, "cases", entry.file), "utf8")
                ) as NqpConformanceCase;

                if (testCase.category !== entry.category) {
                    failures.push(
                        `${entry.file}: manifest category '${entry.category}' does not match '${testCase.category}'`
                    );
                    console.log(`FAIL ${entry.file}`);
                    continue;
                }

                const result = evaluateConformanceCase(testCase);

                if (result.passed) {
                    passed++;
                    console.log(`PASS ${entry.file}`);
                } else {
                    failures.push(`${entry.file}: ${result.errors.join("; ")}`);
                    console.log(`FAIL ${entry.file}`);
                }
            } catch (error) {
                failures.push(
                    `${entry.file}: ${
                        error instanceof Error ? error.message : String(error)
                    }`
                );
                console.log(`FAIL ${entry.file}`);
            }
        }

        console.log(`Conformance: ${passed}/${manifest.cases.length} passed`);

        for (const failure of failures) {
            console.error(failure);
        }

        return failures.length > 0 ? 2 : 0;
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        return 1;
    }
}
