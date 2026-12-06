# NQP Node.js Edition

The Node.js edition is the active implementation in this repository. It is TypeScript-first and framework agnostic.

## Runtime split

- `@nqp/core`: protocol semantics.
- `@nqp/node`: server/runtime abstractions.
- `@nqp/postgresql`: driver-independent PostgreSQL SQL translation.
- `@nqp/pg`: direct PostgreSQL execution through `node-postgres`.
- `@nqp/prisma`: PostgreSQL execution adapter through Prisma.
- `@nqp/fastify`: Fastify HTTP adapter.
- `@nqp/cli`: command-line tooling.

The original .NET implementation remains useful as a protocol/reference implementation, but this edition replaces its EF Core integration with Prisma.

For the complete guide see `docs/tutorials/README.md`. Architecture details: [overview.md](overview.md).
