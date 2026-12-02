import { createClient } from "@libsql/client";
import { contentFingerprint } from "../src/prompts/fingerprint.js";
import { DEFAULT_TURSO_DATABASE_URL } from "../src/prompts/turso.js";

const url = process.env.TURSO_DATABASE_URL?.trim() || DEFAULT_TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url.startsWith("file:") && !authToken) {
  throw new Error("TURSO_AUTH_TOKEN é obrigatório para executar o backfill remoto.");
}

const client = createClient({ url, ...(authToken ? { authToken } : {}) });
try {
  const result = await client.execute("SELECT id, content FROM prompts ORDER BY created_at, id");
  let inserted = 0;
  let duplicates = 0;
  for (const row of result.rows) {
    const id = String(row.id);
    const content = String(row.content);
    const write = await client.execute({
      sql: "INSERT OR IGNORE INTO prompt_fingerprints (prompt_id, fingerprint) VALUES (?, ?)",
      args: [id, contentFingerprint(content)],
    });
    if (write.rowsAffected > 0) inserted++;
    else duplicates++;
  }
  console.log(`Backfill concluído: ${inserted} impressão(ões), ${duplicates} conflito(s).`);
} finally {
  client.close();
}
