import { checkSpellingFeedback, delay, pause, returnToTop, shot, startSession, url } from "./shared";

async function createPromptViaApi(title: string) {
  const res = await fetch(`${url}/api/prompts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      description: "Prompt para teste de exclusão pública.",
      content: `Objetivo ${Date.now()}: testar exclusao publica. Contexto local. Restricoes: sem producao. Resultado: movido para lixeira.`,
      category: "Engenharia",
      tags: ["qa", "exclusao"],
      confirmDuplicates: true,
    }),
  });
  if (!res.ok) throw new Error(`Setup falhou (${res.status}): ${await res.text()}`);
  return (await res.json()) as { item: { id: string; title: string } };
}

const stamp = Date.now();
const title = `Prompt QA exclusão pública ${stamp}`;
console.log("\n=== Setup: criando prompt alvo via API ===");
const created = await createPromptViaApi(title);
console.log(`  Prompt criado: ${created.item.title} (${created.item.id})`);

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();

await call(["fill", "#search-input", title]);
await pause();
await call(["wait", "--text", title]);
await checkSpellingFeedback(call, "exclusao-publica:apos-busca");

console.log("\n--- Cenário 1: cancelar exclusão ---");
await call(["scrollintoview", `[aria-label="Excluir prompt ${title}"]`]);
await pause();
await call(["click", `[aria-label="Excluir prompt ${title}"]`]);
await pause();
const modalOpen = (await call(["is", "visible", "#app-confirm-dialog"])).toLowerCase().includes("true");
const modalTitle = modalOpen ? await call(["get", "text", "#app-confirm-title"]) : "";
const modalMsg = modalOpen ? await call(["get", "text", "#app-confirm-message"]) : "";
console.log(`  Modal aberto: ${modalOpen}`);
console.log(`  Título: ${modalTitle}`);
console.log(`  Mensagem: ${modalMsg}`);
await call(["screenshot", shot("exclusao-publica-modal")]);
await call(["click", "#app-confirm-cancel"]);
await pause();
const closed = (await call(["is", "visible", "#app-confirm-dialog"])).toLowerCase().includes("false");
const stillVisible = (await call(["get", "text", "#prompt-list"])).includes(title);
console.log(`  Modal fechou: ${closed}`);
console.log(`  Prompt ainda na lista: ${stillVisible}`);

console.log("\n--- Cenário 2: confirmar exclusão ---");
await call(["click", `[aria-label="Excluir prompt ${title}"]`]);
await pause();
await call(["click", "#app-confirm-submit"]);
await pause();
await call(["wait", "--text", "Prompt movido para a lixeira."]);
const toast = await call(["get", "text", "#toast"]);
console.log(`  Toast: ${toast}`);
await pause();
await call(["fill", "#search-input", title]);
await pause();
await Bun.sleep(1000);
const listAfter = await call(["get", "text", "#prompt-list"]);
const gone = !listAfter.includes(title);
console.log(`  Prompt removido da lista pública: ${gone}`);
await call(["screenshot", shot("exclusao-publica-confirmada")]);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log(`  - Cancelar exclusão: ${closed && stillVisible ? "OK" : "FALHOU"}`);
console.log(`  - Confirmar exclusão: ${toast.includes("lixeira") && gone ? "OK" : "FALHOU"}`);

await checkSpellingFeedback(call, "exclusao-publica:fim");
await returnToTop(call, "exclusao-publica-topo");
export {};
