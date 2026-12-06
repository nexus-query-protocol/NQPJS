# Architecture Overview

NQP is a POST-based query protocol. A query is a JSON document rather than an OData-style URL query string.

```text
Client / UI / AI agent
        |
        | POST application/nqp+json
        v
HTTP adapter (Fastify, custom Node server, ...)
        |
        v
@nqp/node
 validation → authorization → complexity → provider
        |
         +-------------------------+-------------------------+
         |                         |                         |
         v                         v                         v
 @nqp/pg        @nqp/prisma         custom NqpQuerySource
         |                         |
         +------------+------------+
                        |
                        v
           @nqp/postgresql
                        |
                        v
                  PostgreSQL
```

## Package boundaries

`@nqp/core` contains no server framework and no database dependency.

`@nqp/node` contains runtime contracts and orchestration, not HTTP or SQL.

`@nqp/postgresql` contains driver-independent identifier validation and NQP-to-PostgreSQL translation.

`@nqp/pg` executes translated statements directly through `node-postgres`.

`@nqp/prisma` executes translated statements through Prisma's raw SQL boundary. It re-exports the translator API for compatibility.

`@nqp/fastify` maps HTTP requests to NQP services. You can replace it with an adapter for another framework.

## Key rule

```text
NQP document → logical query → provider capability check → provider execution
```

A provider limitation must not redefine the protocol.
