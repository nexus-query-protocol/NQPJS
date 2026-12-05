// Mutations end to end: builders -> service -> pg provider -> SQL, then the same over HTTP.
// Run from the repository root after `npm run build`:  node examples/mutations-basic.mjs
//
// The "database" below only logs SQL so the example runs anywhere. For a real
// database replace `client` with:  new Pool({ host, user, password, database })  (from "pg")
import Fastify from "fastify";
import { and, deleteFrom, field, insert, update } from "@nexus-query/core";
import { NqpNamedQueryService } from "@nexus-query/node";
import { PgNqpSource } from "@nexus-query/pg";
import nqpFastifyPlugin from "@nexus-query/fastify";

const columns = ["id", "name", "email", "status"].map((column_name) => ({
    table_type: "BASE TABLE", column_name, data_type: "text", is_nullable: "YES"
}));

const client = {
    async query({ text, values }) {
        if (text.includes("information_schema")) return { rows: columns };
        console.log("SQL   ", text, JSON.stringify(values));
        return { rows: text.includes("RETURNING") ? [{ id: 1 }] : [], rowCount: 1 };
    }
};

const source = new PgNqpSource({
    client,
    sources: {
        // Writable: lists the allowed actions. A plain string would be read-only.
        customers: { schema: "public", object: "customers", mutations: ["insert", "update", "delete"] },
        auditLog: "public.audit_log"
    }
});

const service = new NqpNamedQueryService(source);

// 1. Typed builders produce plain protocol documents.
const created = await service.insert(
    "customers",
    insert("customers")
        .values({ name: "Alice", email: "alice@example.com" })
        .conflictStrategy("update", "email")
        .returning("id")
        .build()
);
console.log("INSERT", created, "\n");

await service.update(
    "customers",
    update("customers")
        .where(and(field("status").eq("active"), field("name").startsWith("A")))
        .values({ status: "inactive" })
        .limit(10)
        .build()
);

await service.delete("customers", deleteFrom("customers").where(field("id").eq(1)).build());

// 2. Unsafe or forbidden requests fail before reaching the database.
for (const attempt of [
    () => service.delete("customers", { action: "delete" }),                                 // no filter
    () => service.insert("auditLog", { action: "insert", values: { msg: "x" } }),            // read-only source
    () => service.insert("customers", { action: "insert", values: { nope: 1 } })             // unknown column
]) {
    await attempt().catch((error) => console.log("REJECTED", error.status, error.code));
}

// 3. The same service over HTTP (mutation routes are opt-in).
const app = Fastify();
await app.register(nqpFastifyPlugin, { postgreSql: source, mutations: true });

const response = await app.inject({
    method: "POST",
    url: "/api/pg/customers/insert",
    headers: { "content-type": "application/nqp+json" },
    payload: JSON.stringify({ values: { name: "Bob" }, returning: ["id"] })
});
console.log("\nHTTP  ", response.statusCode, response.body);

await app.close();
