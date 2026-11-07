import Fastify from "fastify";
import nqpFastifyPlugin from "@nexus-query/fastify";
import { Pool } from "pg";
import { PgNqpSource } from "@nexus-query/pg";

const app = Fastify({ logger: true });

const pool = new Pool({
    host: "localhost",
    port: 5432,
    user: "postgres",
    password: "postgres",
    database: "Artifex"
});

const pg = new PgNqpSource({
    client: pool,
    defaultSchema: "public",
    maxPageSize: 100,
    sources: {
    customers: "public.customer",
    customerReport: "reporting.customer_summary"
  }
});

app.register(nqpFastifyPlugin, {
    postgreSql: pg,
    pgPrefix: "/api/pg"
});

app.listen({ host: "0.0.0.0", port: 3000 });