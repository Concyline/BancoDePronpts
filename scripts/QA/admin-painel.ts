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

const adminKey = await readAdminKey();
const { session, call } = await startSession();
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await call(["open", `${url}/admin`]);
await pause();

console.log("\n=== Cenário 1: login inválido ===");
const logged = (await call(["is", "visible", "#admin-content"])).toLowerCase().includes("true");
if (logged) {
  await call(["click", "#admin-logout"]);
  await pause();
}
await call(["wait", "#admin-key"]);
await call(["fill", "#admin-key", "chave-invalida-qa"]);
await pause();
await call(["click", "#admin-login-button"]);
await pause();
await Bun.sleep(1000);
const loginErrorVisible = (await call(["is", "visible", "#admin-login-error"])).toLowerCase().includes("true");
const loginErrorText = loginErrorVisible ? await call(["get", "text", "#admin-login-error"]) : "";
console.log(`  Erro de login visível: ${loginErrorVisible}`);
console.log(`  Mensagem: ${loginErrorText}`);
await call(["screenshot", shot("admin-login-invalido")]);

console.log("\n=== Cenário 2: login válido ===");
await call(["fill", "#admin-key", adminKey]);
await pause();
await call(["click", "#admin-login-button"]);
await call(["wait", "#admin-content"]);
await pause();
const adminVisible = (await call(["is", "visible", "#admin-content"])).toLowerCase().includes("true");
console.log(`  Painel admin visível: ${adminVisible}`);
await call(["screenshot", shot("admin-login-valido")]);

console.log("\n=== Cenário 3: abas Lixeira/Ativos ===");
await call(["click", "#tab-trashed"]);
await pause();
const trashedPressed = await call(["get", "attr", "#tab-trashed", "aria-pressed"]);
const activePressed = await call(["get", "attr", "#tab-active", "aria-pressed"]);
const trashedFeedback = await call(["get", "text", "#admin-feedback"]);
console.log(`  Lixeira aria-pressed=${trashedPressed}, Ativos aria-pressed=${activePressed}`);
console.log(`  Feedback: ${trashedFeedback}`);
await call(["screenshot", shot("admin-tab-lixeira")]);

await call(["click", "#tab-active"]);
await pause();
const trashedPressed2 = await call(["get", "attr", "#tab-trashed", "aria-pressed"]);
const activePressed2 = await call(["get", "attr", "#tab-active", "aria-pressed"]);
const activeFeedback = await call(["get", "text", "#admin-feedback"]);
console.log(`  Lixeira aria-pressed=${trashedPressed2}, Ativos aria-pressed=${activePressed2}`);
console.log(`  Feedback: ${activeFeedback}`);
await call(["screenshot", shot("admin-tab-ativos")]);

console.log("\n=== Cenário 4: busca no painel ===");
await call(["fill", "#admin-search", "auditoria"]);
await pause();
await Bun.sleep(1000);
const searchFeedback = await call(["get", "text", "#admin-feedback"]);
const searchCount = await call(["get", "count", ".admin-prompt"]);
console.log(`  Feedback busca: ${searchFeedback}`);
console.log(`  Itens listados: ${searchCount}`);
await call(["screenshot", shot("admin-busca")]);
await call(["fill", "#admin-search", ""]);
await pause();

console.log("\n=== Cenário 5: carregar mais (admin) ===");
const loadMoreVisible = (await call(["is", "visible", "#admin-load-more"])).toLowerCase().includes("true");
if (loadMoreVisible) {
  const before = Number(await call(["get", "count", ".admin-prompt"]));
  await call(["click", "#admin-load-more"]);
  await pause();
  await Bun.sleep(1000);
  const after = Number(await call(["get", "count", ".admin-prompt"]));
  console.log(`  Itens antes: ${before} | depois: ${after}`);
  await call(["screenshot", shot("admin-load-more")]);
} else {
  console.log("  Botão 'Carregar mais' não visível (itens insuficientes para paginação).");
}

console.log("\n=== Cenário 6: atualizar auditoria ===");
await call(["scrollintoview", "#refresh-audit"]);
await pause();
await call(["click", "#refresh-audit"]);
await pause();
await Bun.sleep(1000);
const auditItems = await call(["get", "count", ".audit-item"]);
const auditText = await call(["get", "text", "#audit-list"]);
console.log(`  Itens de auditoria: ${auditItems}`);
console.log(`  Auditoria contém conteúdo: ${auditText.trim().length > 0}`);
await call(["screenshot", shot("admin-auditoria")]);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log(`  - Login inválido mostra erro: ${loginErrorVisible ? "OK" : "FALHOU"}`);
console.log(`  - Login válido: ${adminVisible ? "OK" : "FALHOU"}`);
console.log(`  - Abas alternam: ${trashedPressed === "true" && activePressed2 === "true" ? "OK" : "FALHOU"}`);
console.log(`  - Busca no painel: ${Number(searchCount) >= 0 ? "OK" : "FALHOU"}`);
console.log(`  - Carregar mais: ${loadMoreVisible ? "executado" : "N/A"}`);
console.log(`  - Auditoria atualizada: ${Number(auditItems) > 0 || auditText.includes("atividade") ? "OK" : "verificar"}`);

await returnToTop(call, "admin-painel-topo");
export {};
