# NQP CLI

A modular command-line interface for the Nexus Query Protocol.

## Requirements

- Node.js 20 or later
- pnpm workspace
- `@nexus-query/core` workspace package

## Structure

```text
src/
├── commands/
│   ├── conformance.ts
│   ├── format.ts
│   ├── validate.ts
│   └── version.ts
├── utils/
│   ├── console.ts
│   └── file-reader.ts
├── cli.ts
└── index.ts
```

## Commands

```bash
nqp version
nqp validate ./query.json
nqp format ./query.json
nqp conformance
nqp conformance --directory ./conformance
```

## Development

```bash
pnpm install
pnpm --filter @nexus-query/cli typecheck
pnpm --filter @nexus-query/cli build
pnpm --filter @nexus-query/cli dev
```

The package expects `@nexus-query/core` to be available in the same pnpm workspace.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Command succeeded |
| `1` | Usage, input, or execution error |
| `2` | Query validation or conformance failures |

## Design

Each command owns its command-specific behavior and returns an exit code.
`cli.ts` performs command routing. `index.ts` is the only place that assigns
`process.exitCode`, which keeps command handlers straightforward to test.
