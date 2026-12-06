# NQP Node.js / TypeScript Tutorials

This is the complete tutorial path for the framework-agnostic Node.js implementation of Nexus Query Protocol (NQP) 1.0.

## Packages

| Package | Role |
|---|---|
| `@nqp/core` | Protocol types, expressions, builder, validation, canonical JSON, cost/AI helpers |
| `@nqp/node` | Framework-agnostic execution, security, batching, federation, subscriptions and planning abstractions |
| `@nqp/postgresql` | Driver-independent PostgreSQL identifier validation and SQL translation |
| `@nqp/pg` | Direct PostgreSQL execution using `node-postgres` |
| `@nqp/prisma` | PostgreSQL execution adapter using Prisma's raw SQL boundary |
| `@nqp/fastify` | Fastify plugin adapter |
| `@nqp/cli` | Node.js CLI |

The implementation deliberately has **no Express, Fastify or NestJS dependency in the core runtime**. Fastify, `pg`, and Prisma are adapters. Your application can use NQP with another HTTP framework or another database implementation.

## Tutorial groups

Background on the design: [Architecture overview](../architecture/overview.md).

1. [Installation and workspace setup](01-installation.md)
2. [Core query language](02-query-language.md)
3. [Validation, canonical JSON and planning](03-validation-planning.md)
4. [Building a framework-agnostic server](04-node-server.md)
5. [Prisma/PostgreSQL](05-prisma-postgresql.md)
6. [Fastify adapter](06-fastify.md)
7. [Clients and TypeScript builder](07-clients.md)
8. [Security and AI constraints](08-security.md)
9. [Advanced protocol capabilities](09-advanced.md)
10. [CLI](10-cli.md)
11. [Testing and conformance](11-testing.md)
12. [Production architecture](12-production.md)
13. [API/reference cheat sheet](13-reference.md)
14. [Mutations: INSERT, UPDATE and DELETE](14-mutations.md)

Recommended path: 01 → 07 before adopting the advanced features in 08–12.
