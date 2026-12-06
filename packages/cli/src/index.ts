#!/usr/bin/env node
import { runCli } from "./cli.js";

runCli()
    .then(exitCode => {
        process.exit(exitCode);
    })
    .catch(error => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    });

export { runCli } from "./cli.js";
