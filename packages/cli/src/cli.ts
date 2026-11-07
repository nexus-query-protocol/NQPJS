import { runVersionCommand } from "./commands/version.js";
import { runValidateCommand } from "./commands/validate.js";
import { runFormatCommand } from "./commands/format.js";
import { runConformanceCommand } from "./commands/conformance.js";
import { printHelp } from "./utils/console.js";

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<number> {
    const [command, ...args] = argv;

    switch (command) {
        case "version":
            return runVersionCommand();

        case "validate":
            return runValidateCommand(args);

        case "format":
            return runFormatCommand(args);

        case "conformance":
            return runConformanceCommand(args);

        case undefined:
        case "help":
        case "--help":
        case "-h":
            printHelp();
            return 0;

        default:
            console.error(`Unknown command: ${command}`);
            printHelp();
            return 1;
    }
}
