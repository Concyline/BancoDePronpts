import { delay, handleDuplicateDialog, pause, returnToTop, shot, startSession, url } from "./shared";

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();

console.log("\n=== Edição: árvore de decisão ===");
console.log("  1) real: editar e salvar (sem conflito/sem modal ou semântico confirmado)");
console.log("  2) exato (mock): bloqueado com 'Entendi'");
console.log("  3) semântico (mock): 'Voltar e revisar' e 'Salvar mesmo assim'");
console.log("  4) Jev indisponível (mock): 'Voltar e revisar' e 'Salvar sem verificação semântica'");
console.log("  5) cancelar edição (diálogo de edição)");

const stamp = Date.now();
const results: Record<string, string> = {};

async function createPromptViaApi(title: string) {
  const res = await fetch(`${url}/api/prompts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      description: "Prompt criado para teste de edição.",
      content: `Objetivo ${stamp}: base para edicao. Contexto: teste local. Restricoes: unico ${Math.random()}. Resultado: editavel.`,
      category: "Engenharia",
      tags: ["qa", "edicao"],
      confirmDuplicates: true,
    }),
  });
  if (!res.ok) throw new Error(`Setup falhou (${res.status}): ${await res.text()}`);
  return (await res.json()) as { item: { id: string; title: string; content: string; description: string; category: string } };
}

async function fillEditForm(data: { title: string; category: string; description: string; content: string }) {
  await call(["fill", "#edit-prompt-title", data.title]);
  await pause();
  await call(["fill", "#edit-prompt-category", data.category]);
  await pause();
  await call(["fill", "#edit-prompt-description", data.description]);
  await pause();
  await call(["fill", "#edit-prompt-content", data.content]);
  await pause();
}

async function openEditByTitle(title: string) {
  await call(["fill", "#search-input", title]);
  await pause();
  await call(["wait", "--text", title]);
  await call(["scrollintoview", `[aria-label="Editar prompt ${title}"]`]);
  await pause();
  await call(["click", `[aria-label="Editar prompt ${title}"]`]);
  await call(["wait", "#edit-prompt-dialog"]);
  await pause();
}

async function routeCheckDuplicate(body: unknown) {
  await call(["network", "route", "**/api/prompts/check-duplicate", "--body", JSON.stringify(body)]);
}
async function unrouteAll() { await call(["network", "unroute"]); }
function fakePrompt(id: string, title: string, content: string) {
  const now = Date.now();
  return { id, title, description: "Prompt existente (mock)", content, category: "Engenharia", tags: ["qa"], createdAt: now, updatedAt: now, deletedAt: null };
}
async function routePatchSuccess(id: string, title: string, description: string, content: string) {
  const now = Date.now();
  const body = {
    item: { id, title, description, content, category: "Engenharia", tags: ["qa", "editado"], createdAt: now - 1000, updatedAt: now, deletedAt: null },
    duplicateCheck: { exact: [], semantic: { available: true, threshold: 0.9, matches: [] }, hasConflicts: false },
    tagging: { tags: ["qa", "editado"], source: "fallback" },
  };
  await call(["network", "route", `**/api/prompts/${id}`, "--body", JSON.stringify(body)]);
}

console.log("\n=== Setup: criando prompt alvo via API ===");
const base = await createPromptViaApi(`Prompt QA edição ${stamp}`);
console.log(`  Prompt base: ${base.item.title} (${base.item.id})`);

// Cenário 0: cancelar edição
console.log("\n--- Cenário 0: abrir e cancelar edição ---");
await openEditByTitle(base.item.title);
await call(["screenshot", shot("edicao-cenario0-aberto")]);
await call(["click", "#cancel-edit-prompt"]);
await pause();
const closedAfterCancel = (await call(["is", "visible", "#edit-prompt-dialog"])).toLowerCase().includes("false");
results["0-cancelar"] = closedAfterCancel ? "cancelou" : "inesperado";
console.log(`  Diálogo fechado após cancelar: ${closedAfterCancel}`);

// Cenário 1: edição real (fluxo completo)
console.log("\n--- Cenário 1: edição real (fluxo completo) ---");
const editedTitle = `${base.item.title} (editado)`;
await openEditByTitle(base.item.title);
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Descrição editada pelo QA.", content: `${base.item.content} Atualizacao real ${stamp}.` });
await call(["click", "#save-edit-prompt"]);
await pause();
const realDecision = await handleDuplicateDialog(call, { mode: "edit" });
results["1-real"] = realDecision;
if (realDecision === "sem-modal" || realDecision === "semantica-confirmada" || realDecision === "jev-indisponivel-confirmada") {
  await call(["wait", "--text", "Prompt atualizado"]);
  await call(["screenshot", shot("edicao-cenario1-real")]);
  console.log("  Toast: Prompt atualizado.");
} else {
  await call(["screenshot", shot("edicao-cenario1-real-resultado")]);
}
console.log(`  Decisão aplicada: ${realDecision}`);

// Cenário 2: exato bloqueado (mock)
console.log("\n--- Cenário 2: duplicidade exata na edição (bloqueio) ---");
await openEditByTitle(editedTitle);
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Teste exato", content: `Conteudo exato edicao ${stamp}.` });
await routeCheckDuplicate({ exact: [fakePrompt("qa-existente", "Outro prompt", "conteudo")], semantic: { available: true, threshold: 0.9, matches: [] }, hasConflicts: true });
await call(["click", "#save-edit-prompt"]);
await pause();
const exactDecision = await handleDuplicateDialog(call, { mode: "edit" });
results["2-exato-bloqueio"] = exactDecision;
await call(["screenshot", shot("edicao-cenario2-exato")]);
console.log(`  Decisão aplicada: ${exactDecision}`);
await unrouteAll();
await pause();
// fechar diálogo de edição para continuar
await call(["click", "#cancel-edit-prompt"]);
await pause();

// Cenário 3a: semântico -> revisar
console.log("\n--- Cenário 3: semântico na edição (voltar e revisar) ---");
await openEditByTitle(editedTitle);
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Teste semantico revisar", content: `Conteudo semantico revisar ${stamp}.` });
await routeCheckDuplicate({ exact: [], semantic: { available: true, threshold: 0.9, matches: [{ prompt: fakePrompt("qa-sem", "Prompt semelhante", "x"), probability: 0.94 }] }, hasConflicts: true });
await call(["click", "#save-edit-prompt"]);
await pause();
const semReview = await handleDuplicateDialog(call, { mode: "edit", confirmSemantic: false });
results["3-semantico-revisar"] = semReview;
await call(["screenshot", shot("edicao-cenario3-semantico-revisar")]);
console.log(`  Decisão aplicada: ${semReview}`);
await unrouteAll();
await pause();

// Cenário 3b: semântico -> confirmar salvar
console.log("\n--- Cenário 4: semântico na edição (Salvar mesmo assim) ---");
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Teste semantico confirmar", content: `Conteudo semantico confirmar ${stamp}.` });
await routeCheckDuplicate({ exact: [], semantic: { available: true, threshold: 0.9, matches: [{ prompt: fakePrompt("qa-sem2", "Prompt semelhante B", "y"), probability: 0.95 }] }, hasConflicts: true });
await call(["click", "#save-edit-prompt"]);
await pause();
// handle manually to swap route before PATCH
const semOpen = (await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true");
let semConfirm = "desconhecida";
if (semOpen) {
  const kind = await call(["get", "attr", "#duplicate-dialog", "data-kind"]);
  console.log(`  Modal aberto [${kind}]`);
  await unrouteAll();
  await routePatchSuccess(base.item.id, editedTitle, "Teste semantico confirmar", `Conteudo semantico confirmar ${stamp}.`);
  await call(["find", "role", "button", "click", "--name", "Salvar mesmo assim"]);
  await pause();
  await call(["wait", "--text", "Prompt atualizado"]);
  semConfirm = "semantica-confirmada";
  await call(["screenshot", shot("edicao-cenario4-semantico-confirmar")]);
}
results["4-semantico-confirmar"] = semConfirm;
console.log(`  Decisão aplicada: ${semConfirm}`);
await unrouteAll();
await pause();

// reopen for unavailable scenarios
console.log("\n--- Cenário 5: Jev indisponível na edição (voltar e revisar) ---");
await openEditByTitle(editedTitle);
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Teste indisponivel revisar", content: `Conteudo indisponivel revisar ${stamp}.` });
await routeCheckDuplicate({ exact: [], semantic: { available: false, threshold: 0.9, matches: [], message: "Jev indisponível (simulado)." }, hasConflicts: false });
await call(["click", "#save-edit-prompt"]);
await pause();
const unavailReview = await handleDuplicateDialog(call, { mode: "edit", confirmUnavailable: false });
results["5-indisponivel-revisar"] = unavailReview;
await call(["screenshot", shot("edicao-cenario5-indisponivel-revisar")]);
console.log(`  Decisão aplicada: ${unavailReview}`);
await unrouteAll();
await pause();

console.log("\n--- Cenário 6: Jev indisponível na edição (Salvar sem verificação semântica) ---");
await fillEditForm({ title: editedTitle, category: "Engenharia", description: "Teste indisponivel confirmar", content: `Conteudo indisponivel confirmar ${stamp}.` });
await routeCheckDuplicate({ exact: [], semantic: { available: false, threshold: 0.9, matches: [], message: "Jev indisponível (simulado)." }, hasConflicts: false });
await call(["click", "#save-edit-prompt"]);
await pause();
let unavailConfirm = "desconhecida";
if ((await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true")) {
  const kind = await call(["get", "attr", "#duplicate-dialog", "data-kind"]);
  console.log(`  Modal aberto [${kind}]`);
  await unrouteAll();
  await routePatchSuccess(base.item.id, editedTitle, "Teste indisponivel confirmar", `Conteudo indisponivel confirmar ${stamp}.`);
  await call(["find", "role", "button", "click", "--name", "Salvar sem verificação semântica"]);
  await pause();
  await call(["wait", "--text", "Prompt atualizado"]);
  unavailConfirm = "jev-indisponivel-confirmada";
  await call(["screenshot", shot("edicao-cenario6-indisponivel-confirmar")]);
}
results["6-indisponivel-confirmar"] = unavailConfirm;
console.log(`  Decisão aplicada: ${unavailConfirm}`);
await unrouteAll();

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo da árvore de decisão (edição):");
for (const [name, decision] of Object.entries(results)) console.log(`  - ${name}: ${decision}`);

await returnToTop(call, "edicao-topo");
export {};
