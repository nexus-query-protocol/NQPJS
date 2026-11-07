/**
 * Serializes objects with recursively sorted keys.
 * Arrays retain their original order and Date instances are preserved.
 */
export function canonicalJson(value: unknown): string {
    const normalize = (input: any): any => {
        if (Array.isArray(input)) {
            return input.map(normalize);
        }

        if (
            input &&
            typeof input === "object" &&
            !(input instanceof Date)
        ) {
            return Object.fromEntries(
                Object.keys(input)
                    .sort()
                    .map(key => [key, normalize(input[key])])
            );
        }

        return input;
    };

    return JSON.stringify(normalize(value));
}
