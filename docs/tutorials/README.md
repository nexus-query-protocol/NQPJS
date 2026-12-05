# NQP Node.js / TypeScript Tutorials

This is the complete tutorial path for the framework-agnostic Node.js implementation of Nexus Query Protocol (NQP) 1.0.

## Packages

| Package | Role |
|---|---|
| `@nexus-query/core` | Protocol types, expressions, builder, validation, canonical JSON, cost/AI helpers |
| `@nexus-query/node` | Framework-agnostic execution, security, batching, federation, subscriptions and planning abstractions |
| `@nexus-query/postgresql` | Driver-independent PostgreSQL identifier validation and SQL translation |
| `@nexus-query/pg` | Direct PostgreSQL execution using `node-postgres` |
| `@nexus-query/prisma` | PostgreSQL execution adapter using Prisma's raw SQL boundary |
| `@nexus-query/fastify` | Fastify plugin adapter |
| `@nexus-query/cli` | Node.js CLI |

The implementation deliberately has **no Express, Fastify or NestJS dependency in the core runtime**. Fastify, `pg`, and Prisma are adapters. Your application can use NQP with another HTTP framework or another database implementation.

## Tutorial groups

1. [Architecture](01-architecture.md)
2. [Installation and workspace setup](02-installation.md)
3. [Core query language](03-query-language.md)
4. [Validation, canonical JSON and planning](04-validation-planning.md)
5. [Building a framework-agnostic server](05-node-server.md)
6. [Prisma/PostgreSQL](06-prisma-postgresql.md)
7. [Fastify adapter](07-fastify.md)
8. [Clients and TypeScript builder](08-clients.md)
9. [Security and AI constraints](09-security.md)
10. [Advanced protocol capabilities](10-advanced.md)
11. [CLI](11-cli.md)
12. [Testing and conformance](12-testing.md)
13. [Production architecture](13-production.md)
14. [API/reference cheat sheet](14-reference.md)
15. [Mutations: INSERT, UPDATE and DELETE](15-mutations.md)

Recommended path: 01 → 08 before adopting the advanced features in 09–13.
