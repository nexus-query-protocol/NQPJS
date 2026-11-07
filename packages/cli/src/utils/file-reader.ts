import { readFile } from "node:fs/promises";

/**
 * Reads and parses a JSON file.
 * The caller remains responsible for validating the parsed data shape.
 */
export async function readJsonFile<T = unknown>(filePath: string): Promise<T> {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as T;
}
