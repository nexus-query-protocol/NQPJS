import { readFile } from "node:fs/promises";
import { validateQuery } from "@nexus-query/core";

export async function runValidateCommand(args: string[]): Promise<number> {
    const file = args[0];

    if (!file) {
        console.error("Usage: nqp validate <query.json>");
        return 1;
    }

    try {
        const query: unknown = JSON.parse(await readFile(file, "utf8"));
        const result = validateQuery(query as Parameters<typeof validateQuery>[0]);

        if (result.valid) {
            console.log("Valid NQP query");
            return 0;
        }

        console.error(result.errors.join("\n"));
        return 2;
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        return 1;
    }
}
