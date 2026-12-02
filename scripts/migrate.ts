import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createClient } from "@libsql/client";
import { DEFAULT_TURSO_DATABASE_URL } from "../src/prompts/turso.js";

const url = process.env.TURSO_DATABASE_URL?.trim() || DEFAULT_TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
const isLocalFile = url.startsWith("file:");

if (!isLocalFile && !authToken) {
  throw new Error("TURSO_AUTH_TOKEN é obrigatório para executar migrations no Turso remoto.");
}

const client = createClient({ url, ...(authToken ? { authToken } : {}) });
const migrationsDirectory = join(resolve(import.meta.dir, ".."), "migrations");
const migrations = (await readdir(migrationsDirectory))
  .filter((file) => file.endsWith(".sql"))
  .sort();

try {
  for (const migration of migrations) {
    const sql = await readFile(join(migrationsDirectory, migration), "utf8");
    await client.executeMultiple(sql);
    console.log(`Migration ${migration} aplicada com sucesso.`);
  }
} finally {
  client.close();
}
