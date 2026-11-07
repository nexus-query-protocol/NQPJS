import { readFile } from "node:fs/promises";
import { canonicalJson } from "@nexus-query/core";

export async function runFormatCommand(args: string[]): Promise<number> {
    const file = args[0];

    if (!file) {
        console.error("Usage: nqp format <query.json>");
        return 1;
    }

    try {
        const query: unknown = JSON.parse(await readFile(file, "utf8"));
        console.log(canonicalJson(query));
        return 0;
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        return 1;
    }
}
