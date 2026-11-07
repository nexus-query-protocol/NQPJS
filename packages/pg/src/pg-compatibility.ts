import type { Pool } from "pg";
import type { PgQueryable } from "./index.js";

export function asPgQueryable(client: Pool): PgQueryable {
  return client;
}