# 08 — Clients and TypeScript SDK

The Node.js version uses the same protocol document from browser, Node, mobile, CLI or another language.

## Build with TypeScript

```ts
import { and, field, query } from "@nexus-query/core";

type Customer = { id: number; name: string; age: number; status: string };

const document = query<Customer>()
  .select("id", "name")
  .where(and(field("status").eq("active"), field("age").gte(18)))
  .orderBy("name")
  .page(50, 0)
  .build();
```

## HTTP transport

The Node implementation is transport-neutral at the core. A client can use `fetch`, `undici`, Axios or another HTTP library.

```ts
const response = await fetch("https://api.example.com/api/nqp/query", {
  method: "POST",
  headers: {
    "Content-Type": "application/nqp+json",
    "Accept": "application/nqp+json"
  },
  body: JSON.stringify(document)
});

const result = await response.json();
```

## Metadata-driven clients

A UI/query builder can first obtain metadata and capabilities, then expose only fields/operators supported by the server.
