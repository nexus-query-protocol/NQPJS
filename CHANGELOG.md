# Changelog

## Node.js 1.0.0 — Phase 14

- Added framework-agnostic TypeScript/Node.js implementation.
- Added `@nexus-query/core` protocol model, builder, validation, canonical JSON, cost estimation and AI constraints.
- Added `@nexus-query/node` execution/security/runtime abstractions.
- Added Prisma/PostgreSQL adapter replacing EF Core for the Node edition.
- Added reusable PostgreSQL translation/catalog and direct `node-postgres` execution packages.
- Added PostgreSQL table/view endpoint contract: `POST /api/pg/{sourceName}/query`.
- Added metadata and capability discovery for PostgreSQL sources.
- Added Fastify adapter.
- Added batch, federation, subscription and distributed-planning abstractions.
- Added executable Node CLI conformance reporting and reusable provider conformance harnesses.
- Reworked tutorials and examples around Node.js, TypeScript, Prisma and Fastify.

### Compatibility notes from 0.1

- The stable wire version is `1.0`; the Node runtime retains `0.1` validation compatibility by default.
- Paged responses use `totalCount` instead of the v0.1 `count` and `hasMore` fields.
- Null and unary field operators use tuple form, for example `{ "isNull": ["deletedAt"] }`.
- Queries can include distinct fields, aggregation, grouping, and cursor members. Providers must advertise and explicitly reject unsupported capabilities.
- PostgreSQL URLs use public source aliases configured by the application rather than accepting arbitrary database object names.
- Framework adapters use `application/nqp+json` and preserve protocol error HTTP statuses.
