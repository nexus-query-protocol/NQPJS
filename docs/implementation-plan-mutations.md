# Implementation Plan: INSERT, UPDATE, DELETE Actions for NQP

> **Status (Phases 0–7 implemented).** This is the original plan; the accurate description of what was built is in [specifications/](./specifications/) (start with [mutations.md](./specifications/mutations.md)). Where they differ, the specifications win. Notable deviations: `conflictFields` is required for the `"update"` strategy; the update builder has no `conflictStrategy()`; mutations are opt-in per source (`mutations: [...]`) and in the Fastify plugin (`mutations: true`); documentation was kept to one tutorial ([15](./tutorials/15-mutations.md)), the reference sheet and one example instead of four tutorials and a troubleshooting guide; change tracking and rate limiting were not implemented. **Phase 8 (conformance suite, coverage and performance baselines) is not started.**

## Executive Summary

This document outlines a comprehensive plan to extend the Nexus Query Protocol (NQP) from supporting read-only SELECT operations to full CRUD capabilities with INSERT, UPDATE, and DELETE operations. The implementation will maintain architectural consistency with the existing SELECT implementation while introducing write-operation-specific concerns such as conflict resolution, transaction management, and change tracking.

## Current Architecture Review

### Existing SELECT Implementation

The current architecture follows this flow:

```
Client JSON Document (NqpQuery)
    ↓
@nexus-query/core (validation, types, capabilities)
    ↓
@nexus-query/node (orchestration, security pipeline)
    ↓
Provider Selection (PostgreSQL, Prisma, Custom)
    ↓
@nexus-query/postgresql (SQL translation)
    ↓
@nexus-query/pg or @nexus-query/prisma (execution)
    ↓
Response Formatting (NqpResponse)
```

### Key Design Principles

1. **Provider-agnostic protocol**: The protocol defines the logical operation, not SQL syntax
2. **Capability checking**: Providers declare what they support, protocol doesn't override
3. **Security-first**: Validation and authorization happen before provider execution
4. **Driver independence**: @nexus-query/postgresql translates NQP to SQL independently
5. **Framework separation**: Core runtime has no dependency on Fastify or HTTP

### Current Type System

```typescript
export interface NqpQuery {
    version?: NqpVersion;
    select?: string[];
    filter?: NqpExpression;
    sort?: NqpSort[];
    page?: NqpPage;
    count?: boolean;
    distinct?: string[];
    aggregate?: NqpAggregate[];
    groupBy?: NqpGroupBy[];
}
```

## Implementation Phases

### Phase 0: Specification & Type Design (VERIFICATION REQUIRED)

**Objective**: Define the protocol contract for INSERT, UPDATE, DELETE operations with explicit wire formats and capabilities.

**Tasks**:

0.1. **Document NQP Mutation Protocol**
   - File: `docs/specifications/mutations.md`
   - Define INSERT, UPDATE, DELETE wire formats
   - Specify conflict resolution strategies
   - Define transaction semantics
   - Document change tracking contracts

0.2. **Design Mutation Types** (`@nexus-query/core`)
   - File: `packages/core/src/types/mutations.ts`
   - Create `NqpInsert<T>` interface
   - Create `NqpUpdate<T>` interface
   - Create `NqpDelete<T>` interface
   - Create `NqpMutationResponse<T>` interface
   - Define conflict resolution types
   - Define return-value strategies

0.3. **Extend Core Capabilities**
   - File: `packages/core/src/capabilities/provider-capabilities.ts`
   - Add mutation support flags
   - Define supported conflict resolution strategies
   - Add transaction support capabilities
   - Add change tracking capabilities

0.4. **Validation Rules**
   - File: `packages/core/src/validation/mutation-validator.ts`
   - Validate INSERT required fields
   - Validate UPDATE filter and values
   - Validate DELETE filter
   - Check for provider capability alignment

**Verification Checklist**:
- [ ] Specification document reviewed and approved
- [ ] All 4 mutation types defined with examples
- [ ] Capabilities types support all 3 operations
- [ ] Validation logic correctly rejects invalid mutations
- [ ] Unit tests pass for all validators

---

### Phase 1: Core Runtime Integration (VERIFICATION REQUIRED)

**Objective**: Extend the NQP runtime to orchestrate mutation operations with the same security and authorization patterns as SELECT.

**Tasks**:

1.1. **Query Source Interface Extension** (`@nexus-query/node`)
   - File: `packages/node/src/types/query-source.ts`
   - Add `insert()` method to `NqpQuerySource`
   - Add `update()` method to `NqpQuerySource`
   - Add `delete()` method to `NqpQuerySource`
   - Add same methods to `NqpNamedQuerySource`
   - Update interface documentation

1.2. **Execution Context Enhancement**
   - File: `packages/node/src/types/execution-context.ts`
   - Add transaction context
   - Add change tracking context
   - Add audit information

1.3. **Query Service Extension** (`@nexus-query/node`)
   - File: `packages/node/src/services/query-service.ts`
   - Add `insert()` async method
   - Add `update()` async method
   - Add `delete()` async method
   - Add same methods to `NqpNamedQueryService`
   - Integrate security pipeline
   - Integrate validation

1.4. **Security Pipeline Extension**
   - File: `packages/node/src/security/security-pipeline.ts`
   - Extend to handle mutation authorization
   - Add field-level write authorization
   - Add mutation-specific constraints

1.5. **Error Handling for Mutations**
   - File: `packages/node/src/errors/protocol-error.ts`
   - Add mutation-specific error codes
   - Document conflict resolution errors
   - Document constraint violation errors

**Verification Checklist**:
- [ ] All 3 mutation methods added to both query sources
- [ ] Execution context properly tracks mutations
- [ ] Security pipeline correctly validates write permissions
- [ ] Error codes document all mutation failure modes
- [ ] Unit tests pass for all new methods
- [ ] Integration tests pass for security constraints

---

### Phase 2: PostgreSQL SQL Translation (VERIFICATION REQUIRED)

**Objective**: Extend the PostgreSQL translator to convert NQP mutations into parameterized SQL statements.

**Tasks**:

2.1. **INSERT Translation** (`@nexus-query/postgresql`)
   - File: `packages/postgresql/src/translator/postgres-translator.ts`
   - Add `translateInsert()` method
   - Handle single-row INSERT
   - Handle multi-row INSERT
   - Handle RETURNING clauses for result projection
   - Handle DEFAULT values
   - Parameterize all values

2.2. **UPDATE Translation**
   - File: `packages/postgresql/src/translator/postgres-translator.ts`
   - Add `translateUpdate()` method
   - Translate filter to WHERE clause
   - Support SET clause generation
   - Handle conditional updates (ON CONFLICT)
   - Handle RETURNING for affected rows
   - Parameterize all values

2.3. **DELETE Translation**
   - File: `packages/postgresql/src/translator/postgres-translator.ts`
   - Add `translateDelete()` method
   - Translate filter to WHERE clause
   - Handle RETURNING for deleted rows
   - Parameterize all values
   - Add safeguards (e.g., require filter, limit rows)

2.4. **Conflict Resolution**
   - Extend translator with ON CONFLICT handling
   - Support DO NOTHING strategy
   - Support DO UPDATE strategy
   - Document conflict detection logic

2.5. **Transaction Support**
   - File: `packages/postgresql/src/translator/postgres-translator.ts`
   - Add transaction wrapper generation
   - Support isolation levels
   - Document savepoint handling

**Verification Checklist**:
- [ ] INSERT generates valid parameterized SQL
- [ ] UPDATE generates valid parameterized SQL
- [ ] DELETE generates valid parameterized SQL
- [ ] All values are parameterized (no SQL injection vectors)
- [ ] RETURNING clauses properly projected
- [ ] Conflict resolution SQL correct
- [ ] SQL translator tests pass (100% coverage for new paths)
- [ ] PostgreSQL integration tests pass

---

### Phase 3: Direct PostgreSQL Provider Implementation (VERIFICATION REQUIRED)

**Objective**: Implement mutation execution in the `@nexus-query/pg` provider.

**Tasks**:

3.1. **PgNqpSource Mutation Methods** (`@nexus-query/pg`)
   - File: `packages/pg/src/pg-nqp-source.ts`
   - Implement `insert()` method
   - Implement `update()` method
   - Implement `delete()` method
   - Add transaction management
   - Add connection pooling awareness

3.2. **Result Mapping**
   - Handle INSERT result → NqpMutationResponse
   - Handle UPDATE result → NqpMutationResponse
   - Handle DELETE result → NqpMutationResponse
   - Support optional row return

3.3. **Error Handling**
   - Catch PostgreSQL constraint errors
   - Map to NqpProtocolError
   - Provide actionable error messages
   - Handle deadlock scenarios

3.4. **Transaction Handling**
   - Implement transaction scope
   - Handle rollback on error
   - Support nested transactions (savepoints)
   - Implement timeout handling

**Verification Checklist**:
- [ ] INSERT executes correctly with single/multiple rows
- [ ] UPDATE executes with proper WHERE filtering
- [ ] DELETE executes with proper WHERE filtering
- [ ] Result rows returned and formatted correctly
- [ ] Constraint violations return proper errors
- [ ] Transactions rollback on error
- [ ] Query timeout properly enforced
- [ ] Integration tests pass (real PostgreSQL)
- [ ] Connection pooling tested

---

### Phase 4: Prisma Provider Implementation (VERIFICATION REQUIRED)

**Objective**: Implement mutation execution in the `@nexus-query/prisma` provider using Prisma's raw SQL.

**Tasks**:

4.1. **PrismaNqpSource Mutation Methods** (`@nexus-query/prisma`)
   - File: `packages/prisma/src/prisma-nqp-source.ts`
   - Implement `insert()` method
   - Implement `update()` method
   - Implement `delete()` method
   - Use Prisma's `$queryRaw` for execution

4.2. **Result Mapping**
   - Map Prisma results to NqpMutationResponse
   - Handle Prisma error translation
   - Support row projection via RETURNING

4.3. **Transaction Integration**
   - Use Prisma's transaction API
   - Handle errors within transaction context
   - Support nested transactions

4.4. **Compatibility Notes**
   - Document differences from direct `pg` provider
   - Note Prisma schema validation
   - Document any Prisma version requirements

**Verification Checklist**:
- [ ] INSERT executes correctly via Prisma
- [ ] UPDATE executes correctly via Prisma
- [ ] DELETE executes correctly via Prisma
- [ ] Error handling consistent with pg provider
- [ ] Transaction handling correct
- [ ] Integration tests pass (Prisma + PostgreSQL)

---

### Phase 5: Fastify HTTP Adapter Extension (VERIFICATION REQUIRED)

**Objective**: Extend the Fastify adapter to expose mutation endpoints.

**Tasks**:

5.1. **Mutation Endpoints** (`@nexus-query/fastify`)
   - File: `packages/fastify/src/index.ts`
   - Add POST `/:sourceName/insert` endpoint
   - Add POST `/:sourceName/update` endpoint
   - Add POST `/:sourceName/delete` endpoint
   - Set proper HTTP semantics (201 for INSERT, 200 for UPDATE/DELETE)

5.2. **Request Body Parsing**
   - Validate Content-Type: `application/nqp+json`
   - Parse mutation document
   - Call appropriate service method

5.3. **Response Formatting**
   - Return NqpMutationResponse
   - Use appropriate HTTP status codes
   - Include proper headers

5.4. **Error Responses**
   - Map NqpProtocolError to HTTP status
   - Format error responses per specification
   - Include helpful error details

**Verification Checklist**:
- [ ] POST /api/pg/:sourceName/insert works
- [ ] POST /api/pg/:sourceName/update works
- [ ] POST /api/pg/:sourceName/delete works
- [ ] Proper HTTP status codes returned
- [ ] Content-Type validation working
- [ ] Error responses formatted correctly
- [ ] Integration tests pass

---

### Phase 6: Query Builder Extensions (VERIFICATION REQUIRED)

**Objective**: Extend the TypeScript query builder with mutation fluent API.

**Tasks**:

6.1. **Insert Builder** (`@nexus-query/core`)
   - File: `packages/core/src/query/mutation-builder.ts`
   - Create `NqpInsertBuilder<T>` class
   - Method: `values(record: Partial<T>)`
   - Method: `returning(...fields)`
   - Method: `conflictStrategy(strategy)`
   - Method: `build()` → returns `NqpInsert<T>`

6.2. **Update Builder**
   - Method: `values(updates: Partial<T>)`
   - Method: `where(filter: NqpExpression)`
   - Method: `returning(...fields)`
   - Method: `conflictStrategy(strategy)`
   - Method: `build()` → returns `NqpUpdate<T>`

6.3. **Delete Builder**
   - Method: `where(filter: NqpExpression)`
   - Method: `returning(...fields)`
   - Method: `limit(count: number)`
   - Method: `build()` → returns `NqpDelete<T>`

6.4. **Export Helpers**
   - Export `insert<T>()` function
   - Export `update<T>()` function
   - Export `delete<T>()` function
   - Update main index.ts

**Verification Checklist**:
- [ ] All builders compile with proper types
- [ ] Fluent API is ergonomic
- [ ] Generated documents are valid
- [ ] Unit tests pass
- [ ] TypeScript documentation auto-generates

---

### Phase 7: Documentation & Examples (VERIFICATION REQUIRED)

**Objective**: Create comprehensive documentation and working examples.

**Tasks**:

7.1. **Create Mutation Protocol Spec** (`docs/`)
   - File: `docs/specifications/mutations.md`
   - Full protocol specification
   - Wire format examples
   - Error scenarios

7.2. **Tutorial Series** (`docs/tutorials/`)
   - File: `docs/tutorials/15-mutations-insert.md`
     - INSERT protocol & examples
     - Builder usage
     - Conflict handling
   - File: `docs/tutorials/16-mutations-update.md`
     - UPDATE protocol & examples
     - Filter semantics
     - Bulk updates
   - File: `docs/tutorials/17-mutations-delete.md`
     - DELETE protocol & examples
     - Safety considerations
     - Transaction handling
   - File: `docs/tutorials/18-mutations-advanced.md`
     - Transactions
     - Change tracking
     - Batch mutations

7.3. **API Reference Updates** (`docs/tutorials/14-reference.md`)
   - Update cheat sheet with mutation examples
   - Add error codes table
   - Add capability matrix

7.4. **Working Examples** (`examples/`)
   - File: `examples/mutations-basic.ts`
   - File: `examples/mutations-transactions.ts`
   - File: `examples/mutations-builder.ts`

7.5. **Troubleshooting Guide** (`docs/`)
   - File: `docs/mutations-troubleshooting.md`
   - Common errors and solutions
   - PostgreSQL-specific issues
   - Transaction deadlock guidance

**Verification Checklist**:
- [ ] All documentation follows existing style guide
- [ ] Examples compile and run
- [ ] Specification is complete and testable
- [ ] Tutorial path is clear (phase order)
- [ ] API docs auto-generate without warnings
- [ ] Links are working

---

### Phase 8: Conformance & Testing (VERIFICATION REQUIRED)

**Objective**: Ensure mutations comply with NQP specification across implementations.

**Tasks**:

8.1. **Conformance Tests**
   - File: `conformance/mutations/insert-basic.json`
   - File: `conformance/mutations/update-filter.json`
   - File: `conformance/mutations/delete-filter.json`
   - File: `conformance/mutations/conflict-resolution.json`
   - File: `conformance/mutations/constraints.json`
   - Test per-provider behavior

8.2. **Unit Test Coverage**
   - Ensure 100% coverage for mutation paths
   - Test all error scenarios
   - Test all conflict strategies
   - Test all return-value options

8.3. **Integration Tests**
   - Test END-TO-END with real PostgreSQL
   - Test with Prisma adapter
   - Test with pg adapter
   - Test via Fastify HTTP

8.4. **Performance Tests**
   - Benchmark bulk INSERT (1K, 10K, 100K rows)
   - Benchmark bulk UPDATE
   - Benchmark bulk DELETE
   - Measure overhead vs raw SQL

**Verification Checklist**:
- [ ] All conformance tests pass
- [ ] Coverage > 95% for mutation code
- [ ] Performance baseline documented
- [ ] No regressions in SELECT operations
- [ ] All adapters pass same test suite

---

## Cross-Cutting Concerns

### Transaction Management

**Requirement**: All mutations must support optional transactions.

**Design**:
- `NqpExecutionContext` tracks active transaction
- Mutations can participate in broader transaction
- Explicit rollback on error
- Document savepoint requirements

### Change Tracking

**Requirement**: Mutations should optionally track changes.

**Design**:
- Optional `auditFields` in execution context
- Populate automatically (created_at, updated_at, created_by, updated_by)
- Document filtering by audit fields in SELECT

### Conflict Resolution

**Requirement**: Handle unique constraint violations gracefully.

**Design**:
- `conflictStrategy` enum: `"error" | "update" | "ignore"`
- Default: `"error"` (throw error)
- `"update"`: ON CONFLICT DO UPDATE
- `"ignore"`: ON CONFLICT DO NOTHING
- Support upsert patterns

### Authorization

**Requirement**: All writes require authorization.

**Design**:
- Security pipeline checks write permissions
- Field-level authorization for update/insert
- Row-level authorization for delete
- Enforce principal context

### Batch Mutations

**Requirement**: Support multiple mutations in single request (Phase 12).

**Design**:
- Document in 18-mutations-advanced.md
- Reuse existing `NqpBatchRequest` with support for mutations
- Atomic vs. non-atomic execution
- Partial failure handling

---

## Verification Gates

Each phase must pass verification before proceeding to the next:

### Phase 0 Verification
- Specification document reviewed
- All types compile
- Validation logic correct
- No blockers identified

**Owner**: Protocol Architect
**Duration**: 2-3 days review cycle

### Phase 1 Verification
- All interfaces added
- Security integration tested
- No breaking changes to SELECT
- Authorization tested

**Owner**: Runtime Team
**Duration**: 1-2 days

### Phase 2 Verification
- All SQL generation correct
- Parameterization verified
- No SQL injection vectors
- All edge cases handled

**Owner**: SQL Team
**Duration**: 2-3 days (includes PostgreSQL testing)

### Phase 3 Verification
- Real PostgreSQL tests pass
- Connection handling correct
- Error handling complete
- Performance acceptable

**Owner**: Driver Team
**Duration**: 2-3 days

### Phase 4 Verification
- Prisma integration works
- Error mapping correct
- No Prisma version issues
- Transaction handling tested

**Owner**: Prisma Integration Team
**Duration**: 1-2 days

### Phase 5 Verification
- HTTP endpoints working
- Status codes correct
- Request/response formatting correct
- Error handling correct

**Owner**: HTTP Adapter Team
**Duration**: 1-2 days

### Phase 6 Verification
- Builders compile
- Generated documents valid
- Types are ergonomic
- No TypeScript errors

**Owner**: API Design Team
**Duration**: 1 day

### Phase 7 Verification
- Documentation complete
- Examples compile and run
- No dead links
- Tutorials follow sequence

**Owner**: Documentation Team
**Duration**: 2-3 days

### Phase 8 Verification
- Conformance tests pass
- Coverage > 95%
- Performance baseline documented
- No regressions

**Owner**: QA Team
**Duration**: 3-5 days

---

## Risk Assessment

### High-Risk Areas

1. **Transaction Semantics**
   - Risk: Inconsistent behavior across providers
   - Mitigation: Comprehensive conformance tests
   - Testing: Real database isolation level testing

2. **Authorization Integration**
   - Risk: Security vulnerabilities in write authorization
   - Mitigation: Security review gate
   - Testing: Adversarial test cases

3. **Backward Compatibility**
   - Risk: Breaking changes to SELECT
   - Mitigation: No changes to existing SELECT code paths
   - Testing: Full SELECT test suite regression

### Medium-Risk Areas

1. **Prisma Compatibility**
   - Risk: Version incompatibilities
   - Mitigation: Test against multiple Prisma versions
   - Contingency: Vendor-specific documentation

2. **Error Message Clarity**
   - Risk: Unhelpful error messages
   - Mitigation: Comprehensive error catalog
   - Testing: User feedback cycle

### Low-Risk Areas

1. **Documentation**
   - Mitigation: Peer review
   - Testing: Link checking

2. **Performance**
   - Baseline established before optimization
   - Regressions detected by benchmarks

---

## Success Criteria

- [ ] All 8 phases completed and verified
- [ ] 100% unit test coverage for mutation paths
- [ ] All conformance tests pass
- [ ] Zero SQL injection vulnerabilities
- [ ] Authorization enforced on all writes
- [ ] Performance ≤ 10% overhead vs direct SQL
- [ ] Documentation complete and examples working
- [ ] No breaking changes to SELECT
- [ ] All adapters (pg, Prisma) functional
- [ ] Fastify adapter exposes all endpoints

---

## Timeline Estimate

- **Phase 0**: 3-5 days
- **Phase 1**: 3-5 days
- **Phase 2**: 3-5 days
- **Phase 3**: 3-5 days
- **Phase 4**: 2-3 days
- **Phase 5**: 2-3 days
- **Phase 6**: 2-3 days
- **Phase 7**: 3-5 days
- **Phase 8**: 5-7 days

**Total: 26-41 days** (6-8 weeks with verification gates)

---

## Appendix: Mutation Type Examples

### INSERT Example

```json
{
  "version": "1.0",
  "action": "insert",
  "resource": "public.customers",
  "values": {
    "name": "John Doe",
    "email": "john@example.com",
    "status": "active"
  },
  "returning": ["id", "created_at"]
}
```

### UPDATE Example

```json
{
  "version": "1.0",
  "action": "update",
  "resource": "public.customers",
  "filter": {"eq": ["id", 123]},
  "values": {
    "status": "inactive",
    "updated_at": "2026-11-07T15:11:13Z"
  },
  "returning": ["id", "updated_at"]
}
```

### DELETE Example

```json
{
  "version": "1.0",
  "action": "delete",
  "resource": "public.customers",
  "filter": {"eq": ["id", 123]},
  "returning": ["id", "name"]
}
```

### Builder Usage Examples

```typescript
// INSERT
const insertQuery = insert<Customer>()
  .values({name: "John", email: "john@example.com"})
  .returning("id", "created_at")
  .build();

// UPDATE
const updateQuery = update<Customer>()
  .where(field("id").eq(123))
  .values({status: "inactive"})
  .returning("id", "updated_at")
  .build();

// DELETE
const deleteQuery = delete<Customer>()
  .where(field("status").eq("archived"))
  .returning("id", "name")
  .build();
```

---

**Document Version**: 1.0
**Last Updated**: 2026-11-07
**Status**: Draft - Awaiting Phase 0 Verification
