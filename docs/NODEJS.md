# NQP Node.js Edition

The Node.js edition is the active implementation in this repository. It is TypeScript-first and framework agnostic.

## Runtime split

- `@nexus-query/core`: protocol semantics.
- `@nexus-query/node`: server/runtime abstractions.
- `@nexus-query/postgresql`: driver-independent PostgreSQL SQL translation.
- `@nexus-query/pg`: direct PostgreSQL execution through `node-postgres`.
- `@nexus-query/prisma`: PostgreSQL execution adapter through Prisma.
- `@nexus-query/fastify`: Fastify HTTP adapter.
- `@nexus-query/cli`: command-line tooling.

The original .NET implementation remains useful as a protocol/reference implementation, but this edition replaces its EF Core integration with Prisma.

For the complete guide see `docs/tutorials/README.md`.
