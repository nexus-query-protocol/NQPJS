# 01 — Architecture

NQP is a POST-based query protocol. A query is a JSON document rather than an OData-style URL query string.

```text
Client / UI / AI agent
        |
        | POST application/nqp+json
        v
HTTP adapter (Fastify, custom Node server, ...)
        |
        v
@nexus-query/node
 validation → authorization → complexity → provider
        |
         +-------------------------+-------------------------+
         |                         |                         |
         v                         v                         v
 @nexus-query/pg        @nexus-query/prisma         custom NqpQuerySource
         |                         |
         +------------+------------+
                        |
                        v
           @nexus-query/postgresql
                        |
                        v
                  PostgreSQL
```

## Package boundaries

`@nexus-query/core` contains no server framework and no database dependency.

`@nexus-query/node` contains runtime contracts and orchestration, not HTTP or SQL.

`@nexus-query/postgresql` contains driver-independent identifier validation and NQP-to-PostgreSQL translation.

`@nexus-query/pg` executes translated statements directly through `node-postgres`.

`@nexus-query/prisma` executes translated statements through Prisma's raw SQL boundary. It re-exports the translator API for compatibility.

`@nexus-query/fastify` maps HTTP requests to NQP services. You can replace it with an adapter for another framework.

## Key rule

```text
NQP document → logical query → provider capability check → provider execution
```

A provider limitation must not redefine the protocol.
