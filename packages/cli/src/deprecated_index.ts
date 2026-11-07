#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";

import {
    canonicalJson,
    evaluateConformanceCase,
    validateQuery,
    type NqpConformanceCase
} from "@nexus-query/core";


/* ============================================================
 * CLI Initialization
 * ============================================================ */

const [command, ...args] = process.argv.slice(2);


/* ============================================================
 * Version Command
 * ============================================================ */

if (command === "version") {
    console.log("NQP Node.js 1.0.0");
    process.exit(0);
}


/* ============================================================
 * Validate Command
 * ============================================================ */

if (command === "validate") {

    const file = args[0];

    if (!file) {
        console.error("Usage: nqp validate <query.json>");
        process.exit(1);
    }

    try {
        const query = JSON.parse(
            await readFile(file, "utf8")
        );

        const result = validateQuery(query);

        if (result.valid) {
            console.log("Valid NQP query");
            process.exit(0);
        }

        console.error(result.errors.join("\n"));
        process.exit(2);

    } catch (error) {
        console.error(String(error));
        process.exit(1);
    }
}


/* ============================================================
 * Format Command
 * ============================================================ */

if (command === "format") {

    const file = args[0];

    if (!file) {
        console.error("Usage: nqp format <query.json>");
        process.exit(1);
    }

    const query = JSON.parse(
        await readFile(file, "utf8")
    );

    console.log(canonicalJson(query));

    process.exit(0);
}


/* ============================================================
 * Conformance Command
 * ============================================================ */

if (command === "conformance") {

    const optionIndex = args.indexOf("--directory");

    const directory = resolve(
        optionIndex >= 0
            ? (args[optionIndex + 1] ?? "")
            : (args[0] ?? "conformance")
    );

    if (optionIndex >= 0 && !args[optionIndex + 1]) {
        console.error("Usage: nqp conformance [--directory <path>]");
        process.exit(1);
    }

    try {

        // Load conformance manifest.
        const manifest = JSON.parse(
            await readFile(
                join(directory, "manifest.json"),
                "utf8"
            )
        ) as {
            cases: Array<{
                file: string;
                category: string;
            }>;
        };

        let passed = 0;

        const failures: string[] = [];

        // Execute conformance test cases.
        for (const entry of manifest.cases) {

            try {

                const testCase = JSON.parse(
                    await readFile(
                        join(directory, "cases", entry.file),
                        "utf8"
                    )
                ) as NqpConformanceCase;

                // Verify manifest category.
                if (testCase.category !== entry.category) {

                    failures.push(
                        `${entry.file}: manifest category '${entry.category}' does not match '${testCase.category}'`
                    );

                    console.log(`FAIL ${entry.file}`);

                    continue;
                }

                // Evaluate conformance case.
                const result = evaluateConformanceCase(testCase);

                if (result.passed) {

                    passed++;

                    console.log(`PASS ${entry.file}`);

                } else {

                    failures.push(
                        `${entry.file}: ${result.errors.join("; ")}`
                    );

                    console.log(`FAIL ${entry.file}`);
                }

            } catch (error) {

                failures.push(
                    `${entry.file}: ${
                        error instanceof Error
                            ? error.message
                            : String(error)
                    }`
                );

                console.log(`FAIL ${entry.file}`);
            }
        }

        // Print execution summary.
        console.log(
            `Conformance: ${passed}/${manifest.cases.length} passed`
        );

        // Report failures.
        if (failures.length) {

            for (const failure of failures) {
                console.error(failure);
            }

            process.exit(2);
        }

        process.exit(0);

    } catch (error) {

        console.error(
            error instanceof Error
                ? error.message
                : String(error)
        );

        process.exit(1);
    }
}


/* ============================================================
 * Default Help Output
 * ============================================================ */

console.log(
    "NQP CLI\n\n" +
    "Commands: version, validate <file>, format <file>, conformance [options]"
);
