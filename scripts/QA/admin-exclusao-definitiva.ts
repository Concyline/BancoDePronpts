import { existsSync } from "node:fs";
import { join } from "node:path";
import { delay, pause, returnToTop, shot, startSession, url } from "./shared";

async function readAdminKey(): Promise<string> {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) throw new Error("ADMIN_KEY não encontrada. Defina ADMIN_KEY ou crie .env.local.");
  const text = await Bun.file(envPath).text();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^ADMIN_KEY=(.*)$/);
    if (m) return m[1]!.trim().replace(/^['"]|['"]$/g, "");
  }
  throw new Error("ADMIN_KEY não encontrada no .env.local.");
}

async function createPromptViaApi(title: string) {
  const res = await fetch(`${url}/api/prompts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      description: "Prompt para teste de exclusão definitiva.",
      content: `Objetivo ${Date.now()}: testar purge admin. Contexto local. Restricoes: sem producao. Resultado: excluido definitivamente.`,
      category: "Engenharia",
      tags: ["qa", "purge"],
      confirmDuplicates: true,
    }),
  });
  if (!res.ok) throw new Error(`Setup falhou (${res.status}): ${await res.text()}`);
  return (await res.json()) as { item: { id: string; title: string } };
}

async function deletePromptViaApi(id: string) {
  const res = await fetch(`${url}/api/prompts/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Soft delete falhou (${res.status}): ${await res.text()}`);
}

const adminKey = await readAdminKey();
const stamp = Date.now();
const title = `Prompt QA purge ${stamp}`;

console.log("\n=== Setup: criando e enviando prompt para a lixeira ===");
const created = await createPromptViaApi(title);
await deletePromptViaApi(created.item.id);
console.log(`  Prompt na lixeira: ${title} (${created.item.id})`);

const { session, call } = await startSession();
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await call(["open", `${url}/admin`]);
await pause();

const alreadyLogged = (await call(["is", "visible", "#admin-content"])).toLowerCase().includes("true");
if (!alreadyLogged) {
  await call(["wait", "#admin-key"]);
  await call(["fill", "#admin-key", adminKey]);
  await pause();
  await call(["click", "#admin-login-button"]);
  await call(["wait", "#admin-content"]);
}
console.log("  Painel admin visível.");

await call(["click", "#tab-trashed"]);
await pause();
await call(["fill", "#admin-search", title]);
await pause();
await call(["wait", "--text", title]);
await pause();

console.log("\n=== Cenário 1: cancelar exclusão definitiva ===");
await call(["click", `[aria-label="Excluir definitivamente prompt ${title}"]`]);
await pause();
const dialogOpen = (await call(["is", "visible", "#app-confirm-dialog"])).toLowerCase().includes("true");
console.log(`  Modal de confirmação aberto: ${dialogOpen}`);
await call(["screenshot", shot("admin-purge-modal")]);
await call(["click", "#app-confirm-cancel"]);
await pause();
const closedAfterCancel = (await call(["is", "visible", "#app-confirm-dialog"])).toLowerCase().includes("false");
console.log(`  Cancelou e modal fechou: ${closedAfterCancel}`);

console.log("\n=== Cenário 2: confirmação exige texto EXCLUIR ===");
await call(["click", `[aria-label="Excluir definitivamente prompt ${title}"]`]);
await pause();
const enabledBefore = (await call(["is", "enabled", "#app-confirm-submit"])).toLowerCase().includes("true");
console.log(`  Botão confirmar habilitado sem digitar: ${enabledBefore}`);
await call(["fill", "#app-confirm-input", "excluir"]);
await pause();
const enabledWrong = (await call(["is", "enabled", "#app-confirm-submit"])).toLowerCase().includes("true");
console.log(`  Botão habilitado com texto errado ('excluir'): ${enabledWrong}`);
await call(["fill", "#app-confirm-input", "EXCLUIR"]);
await pause();
const enabledCorrect = (await call(["is", "enabled", "#app-confirm-submit"])).toLowerCase().includes("true");
console.log(`  Botão habilitado com 'EXCLUIR': ${enabledCorrect}`);
await call(["screenshot", shot("admin-purge-confirmavel")]);

console.log("\n=== Cenário 3: confirmar exclusão definitiva ===");
await call(["click", "#app-confirm-submit"]);
await pause();
await call(["wait", "--text", "Prompt excluído definitivamente."]);
console.log("  Toast: Prompt excluído definitivamente.");
await call(["screenshot", shot("admin-purge-sucesso")]);

// validar que sumiu da lixeira
await call(["fill", "#admin-search", title]);
await pause();
await Bun.sleep(1500);
const listText = await call(["get", "text", "#admin-list"]);
const stillThere = listText.includes(title);
console.log(`  Prompt ainda aparece na lixeira: ${stillThere}`);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log(`  - Cancelar purge: ${closedAfterCancel ? "OK" : "FALHOU"}`);
console.log(`  - Guard de texto EXCLUIR: ${(!enabledBefore && !enabledWrong && enabledCorrect) ? "OK" : "FALHOU"}`);
console.log(`  - Purge confirmado: OK`);
console.log(`  - Removido da lixeira: ${!stillThere ? "OK" : "FALHOU"}`);

await returnToTop(call, "admin-purge-topo");
export {};
