import { existsSync } from "node:fs";
import { join } from "node:path";
import { delay, pause, returnToTop, shot, startSession, url } from "./shared";

async function readAdminKey(): Promise<string> {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) throw new Error("ADMIN_KEY não encontrada. Defina ADMIN_KEY ou crie .env.local.");
  const text = await Bun.file(envPath).text();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^ADMIN_KEY=(.*)$/);
    if (match) return match[1]!.trim().replace(/^['"]|['"]$/g, "");
  }
  throw new Error("ADMIN_KEY não encontrada no .env.local.");
}

async function createPromptViaApi(title: string) {
  const res = await fetch(`${url}/api/prompts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      description: "Prompt criado para teste de exclusão e restauração no admin.",
      content: `Objetivo ${Date.now()}: validar exclusao e retorno no painel admin. Contexto: teste local. Restricoes: sem producao. Resultado: restaurado.`,
      category: "Engenharia",
      tags: ["qa", "admin"],
      confirmDuplicates: true,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Falha ao criar prompt de setup (${res.status}): ${body}`);
  }
  const data = (await res.json()) as { item: { id: string; title: string } };
  return data.item;
}

const adminKey = await readAdminKey();
const stamp = Date.now();
const title = `Prompt QA admin exclusão/retorno ${stamp}`;

console.log("\n=== Setup: criando prompt alvo via API local ===");
const created = await createPromptViaApi(title);
console.log(`  Prompt criado: ${created.title} (${created.id})`);

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();

console.log("\n=== Etapa 1: exclusão (UI pública) ===");
await call(["fill", "#search-input", title]);
await pause();
await call(["wait", "--text", title]);
await pause();
await call(["scrollintoview", `[aria-label="Excluir prompt ${title}"]`]);
await pause();
await call(["screenshot", shot("admin-antes-exclusao")]);
await call(["click", `[aria-label="Excluir prompt ${title}"]`]);
await pause();
const confirmVisible = (await call(["is", "visible", "#app-confirm-dialog"])).toLowerCase().includes("true");
if (confirmVisible) {
  console.log("  Modal de confirmação aberto: 'Mover prompt para a lixeira?'");
  await call(["screenshot", shot("admin-modal-exclusao")]);
  await call(["click", "#app-confirm-submit"]);
  await pause();
}
await call(["wait", "--text", "Prompt movido para a lixeira."]);
console.log("  Toast: Prompt movido para a lixeira.");
await call(["screenshot", shot("admin-apos-exclusao")]);

console.log("\n=== Etapa 2: login no painel admin ===");
await call(["open", `${url}/admin`]);
await pause();
const alreadyLogged = (await call(["is", "visible", "#admin-content"])).toLowerCase().includes("true");
if (alreadyLogged) {
  console.log("  Sessão admin já ativa; login não necessário.");
} else {
  await call(["wait", "#admin-key"]);
  await call(["fill", "#admin-key", adminKey]);
  await pause();
  await call(["click", "#admin-login-button"]);
  await call(["wait", "#admin-content"]);
  await pause();
}
const adminVisible = (await call(["is", "visible", "#admin-content"])).toLowerCase().includes("true");
console.log(`  Painel admin visível: ${adminVisible}`);
await call(["screenshot", shot("admin-logado")]);

console.log("\n=== Etapa 3: localizar na lixeira e restaurar ===");
await call(["click", "#tab-trashed"]);
await pause();
await call(["fill", "#admin-search", title]);
await pause();
await call(["wait", "--text", title]);
await pause();
await call(["scrollintoview", `[aria-label="Restaurar prompt ${title}"]`]);
await call(["screenshot", shot("admin-lixeira-item")]);
console.log("  Prompt localizado na lixeira.");
await call(["click", `[aria-label="Restaurar prompt ${title}"]`]);
await pause();
await call(["wait", "--text", "Prompt restaurado."]);
console.log("  Toast: Prompt restaurado.");
await call(["screenshot", shot("admin-apos-restauracao")]);

console.log("\n=== Etapa 4: confirmar retorno na aba Ativos ===");
await call(["click", "#tab-active"]);
await pause();
await call(["fill", "#admin-search", title]);
await pause();
await call(["wait", "--text", title]);
await call(["scrollintoview", "#admin-feedback"]);
const activeShot = shot("admin-ativos-restaurado");
await call(["screenshot", activeShot]);
console.log(`  Prompt encontrado na aba Ativos: ${title}`);
console.log(`  Screenshot: ${activeShot}`);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log("  - Exclusão (UI pública): OK");
console.log("  - Login admin: OK");
console.log("  - Item na lixeira: OK");
console.log("  - Restauração: OK");
console.log("  - Item de volta em Ativos: OK");

await returnToTop(call, "admin-topo");

export {};
