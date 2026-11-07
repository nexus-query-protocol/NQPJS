# @nexus-query/pg

Direct `node-postgres` execution adapter for Nexus Query Protocol.

The adapter is independent of HTTP frameworks and accepts a `pg` `Pool`, `Client`, or compatible object. Public source aliases must be mapped explicitly to PostgreSQL tables or views.

```ts
import { Pool } from "pg";
import { PgNqpSource } from "@nexus-query/pg";

const source = new PgNqpSource({
  client: new Pool({ connectionString: process.env.DATABASE_URL }),
  sources: {
    customers: "api.customers",
    customerReport: "reporting.customer_summary"
  },
  maxPageSize: 100,
  queryTimeoutMs: 10_000
});
```

`NqpExecutionContext.signal` stops awaiting an in-flight request when it is aborted. Because `node-postgres` does not natively consume `AbortSignal`, configure `queryTimeoutMs` to bound the corresponding database operation.