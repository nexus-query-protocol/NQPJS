export function printHelp(): void {
    console.log(
        [
            "NQP CLI",
            "",
            "Commands:",
            "  version",
            "  validate <file>",
            "  format <file>",
            "  conformance [--directory <path>]"
        ].join("\n")
    );
}
