import { checkSpellingFeedback, delay, handleDuplicateDialog, pause, returnToTop, shot, startSession, url } from "./shared";

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();
await checkSpellingFeedback(call, "cadastro:inicial");

console.log("\n=== Cadastro: árvore de decisão ===");
console.log("  1) real: sem conflito/sem modal -> cadastra automaticamente");
console.log("  2) real/mock: correspondência semântica -> 'Cadastrar mesmo assim' ou 'Voltar e revisar'");
console.log("  3) mock: Jev indisponível -> 'Cadastrar sem verificação semântica' ou 'Voltar e revisar'");
console.log("  4) mock: conteúdo exato -> bloqueado com 'Entendi' (não cadastra)");

const stamp = Date.now();
const results: Record<string, string> = {};

async function fillForm(data: { title: string; description: string; content: string; category?: string }) {
  await call(["scrollintoview", "#prompt-form"]);
  await pause();
  await call(["fill", "#prompt-title", data.title]);
  await pause();
  await call(["fill", "#prompt-category", data.category ?? "Engenharia"]);
  await pause();
  await call(["fill", "#prompt-description", data.description]);
  await pause();
  await call(["fill", "#prompt-content", data.content]);
  await pause();
}

async function submitAndHandle() {
  await call(["click", "#submit-prompt"]);
  await pause();
  return handleDuplicateDialog(call);
}

async function waitForCreated(title: string, label: string) {
  await call(["wait", "--text", "Prompt cadastrado"]);
  await call(["fill", "#search-input", ""]);
  await pause();
  await call(["wait", "--text", "prompt(s) exibido(s)"]);
  await call(["wait", "--text", title]);
  const firstCard = await call(["get", "text", ".prompt-card h3"]);
  const screenshot = shot(label);
  await call(["screenshot", screenshot]);
  console.log(`  Título: ${title}`);
  console.log("  Toast: cadastrado com sucesso");
  console.log(`  Primeiro card da biblioteca: ${firstCard}`);
  console.log(`  Screenshot: ${screenshot}`);
}

async function routeCheckDuplicate(body: unknown) {
  await call(["network", "route", "**/api/prompts/check-duplicate", "--body", JSON.stringify(body)]);
}

async function routeCreateSuccess(title: string, description: string, content: string) {
  const now = Date.now();
  const body = {
    item: {
      id: `qa-mock-${now}`,
      title,
      description,
      content,
      category: "Engenharia",
      tags: ["qa", "mock"],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    duplicateCheck: { exact: [], semantic: { available: true, threshold: 0.9, matches: [] }, hasConflicts: false },
    tagging: { tags: ["qa", "mock"], source: "fallback" },
  };
  await call(["network", "route", "**/api/prompts", "--body", JSON.stringify(body)]);
}

async function unrouteAll() {
  await call(["network", "unroute"]);
}

function fakePrompt(id: string, title: string, content: string) {
  const now = Date.now();
  return { id, title, description: "Prompt existente (mock de QA)", content, category: "Engenharia", tags: ["qa"], createdAt: now, updatedAt: now, deletedAt: null };
}

// Cenário 1: real (end-to-end, sem mock)
console.log("\n--- Cenário 1: cadastro real (fluxo completo) ---");
const realTitle = `Prompt QA real ${stamp}`;
const realDescription = `Cadastro real de homologação ${stamp}`;
const realContent = `Objetivo ${stamp}: validar cadastro real end-to-end. Contexto: teste local sem mock. Restricoes: conteudo unico ${stamp}. Resultado: prompt cadastrado com sucesso.`;
await fillForm({ title: realTitle, description: realDescription, content: realContent });
const realDecision = await submitAndHandle();
results["1-real"] = realDecision;
if (realDecision === "exata-bloqueada") {
  console.log("  Resultado inesperado: conteúdo único foi bloqueado como exato.");
  await call(["screenshot", shot("cadastro-cenario1-inesperado")]);
} else if (realDecision === "semantica-revisar" || realDecision === "jev-indisponivel-revisar") {
  console.log(`  Fluxo interrompido para revisão (${realDecision}).`);
} else {
  await waitForCreated(realTitle, "cadastro-cenario1-real");
  console.log(`  Decisão aplicada: ${realDecision}`);
}

// Cenário 2: conteúdo exato (bloqueio)
console.log("\n--- Cenário 2: duplicidade exata (bloqueio) ---");
const exactTitle = `Prompt QA exato ${stamp}`;
const exactContent = `Conteudo para simular duplicidade exata ${stamp}.`;
await routeCheckDuplicate({
  exact: [fakePrompt("qa-existente-1", "Prompt já existente", exactContent)],
  semantic: { available: true, threshold: 0.9, matches: [] },
  hasConflicts: true,
});
await fillForm({ title: exactTitle, description: "Cenário de bloqueio exato", content: exactContent });
const exactDecision = await submitAndHandle();
results["2-exato-bloqueio"] = exactDecision;
const exactShot = shot("cadastro-cenario2-exato");
await call(["screenshot", exactShot]);
console.log(`  Decisão aplicada: ${exactDecision}`);
console.log(`  Screenshot: ${exactShot}`);
await unrouteAll();
await pause();

// Cenário 3: semântica -> revisar
console.log("\n--- Cenário 3: correspondência semântica (voltar e revisar) ---");
const semReviewTitle = `Prompt QA semântico revisar ${stamp}`;
const semReviewContent = `Conteudo semanticamente semelhante revisar ${stamp}.`;
await routeCheckDuplicate({
  exact: [],
  semantic: {
    available: true,
    threshold: 0.9,
    matches: [{ prompt: fakePrompt("qa-sem-r1", "Prompt semelhante", "Conteúdo próximo"), probability: 0.93 }],
  },
  hasConflicts: true,
});
await fillForm({ title: semReviewTitle, description: "Cenário semântico/revisar", content: semReviewContent });
await call(["click", "#submit-prompt"]);
await pause();
let semReviewDecision = "desconhecida";
if ((await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true")) {
  console.log(`  Modal aberto [${await call(["get", "attr", "#duplicate-dialog", "data-kind"])}]: ${await call(["get", "text", "#duplicate-dialog-title"])}`);
  console.log("  Decisão: voltando para revisar.");
  await call(["find", "role", "button", "click", "--name", "Voltar e revisar"]);
  await pause();
  semReviewDecision = "semantica-revisar";
} else {
  semReviewDecision = "sem-modal";
}
results["3-semantica-revisar"] = semReviewDecision;
await call(["screenshot", shot("cadastro-cenario3-semantico-revisar")]);
console.log(`  Decisão aplicada: ${semReviewDecision}`);
await unrouteAll();
await pause();

// Cenário 4: semântica -> confirmar
console.log("\n--- Cenário 4: correspondência semântica (cadastrar mesmo assim) ---");
const semConfirmTitle = `Prompt QA semântico confirmar ${stamp}`;
const semConfirmDesc = "Cenário semântico/confirmar";
const semConfirmContent = `Conteudo semanticamente semelhante confirmar ${stamp}.`;
await routeCheckDuplicate({
  exact: [],
  semantic: {
    available: true,
    threshold: 0.9,
    matches: [
      { prompt: fakePrompt("qa-sem-1", "Prompt semelhante A", "Conteúdo próximo A"), probability: 0.96 },
      { prompt: fakePrompt("qa-sem-2", "Prompt semelhante B", "Conteúdo próximo B"), probability: 0.92 },
    ],
  },
  hasConflicts: true,
});
await fillForm({ title: semConfirmTitle, description: semConfirmDesc, content: semConfirmContent });
await call(["click", "#submit-prompt"]);
await pause();
let semConfirmDecision = "desconhecida";
if ((await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true")) {
  const kind = await call(["get", "attr", "#duplicate-dialog", "data-kind"]);
  console.log(`  Modal aberto [${kind}]: ${await call(["get", "text", "#duplicate-dialog-title"])}`);
  await unrouteAll();
  await routeCreateSuccess(semConfirmTitle, semConfirmDesc, semConfirmContent);
  console.log("  Decisão: confirmando 'Cadastrar mesmo assim'.");
  await call(["find", "role", "button", "click", "--name", "Cadastrar mesmo assim"]);
  await pause();
  await call(["wait", "--text", "Prompt cadastrado"]);
  semConfirmDecision = kind === "semantic" ? "semantica-confirmada" : `inesperado-${kind}`;
  await call(["screenshot", shot("cadastro-cenario4-semantico-confirmar")]);
} else {
  semConfirmDecision = "sem-modal";
}
results["4-semantica-confirmar"] = semConfirmDecision;
console.log(`  Decisão aplicada: ${semConfirmDecision}`);
await unrouteAll();
await pause();

// Cenário 5: Jev indisponível -> revisar
console.log("\n--- Cenário 5: Jev indisponível (voltar e revisar) ---");
const unavailReviewTitle = `Prompt QA indisponível revisar ${stamp}`;
const unavailReviewContent = `Conteudo cenario indisponivel revisar ${stamp}.`;
await routeCheckDuplicate({
  exact: [],
  semantic: { available: false, threshold: 0.9, matches: [], message: "Jev indisponível (simulado pelo QA)." },
  hasConflicts: false,
});
await fillForm({ title: unavailReviewTitle, description: "Cenário indisponível/revisar", content: unavailReviewContent });
await call(["click", "#submit-prompt"]);
await pause();
let unavailReviewDecision = "desconhecida";
if ((await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true")) {
  console.log(`  Modal aberto [${await call(["get", "attr", "#duplicate-dialog", "data-kind"])}]: ${await call(["get", "text", "#duplicate-dialog-title"])}`);
  console.log("  Decisão: voltando para revisar.");
  await call(["find", "role", "button", "click", "--name", "Voltar e revisar"]);
  await pause();
  unavailReviewDecision = "jev-indisponivel-revisar";
} else {
  unavailReviewDecision = "sem-modal";
}
results["5-indisponivel-revisar"] = unavailReviewDecision;
await call(["screenshot", shot("cadastro-cenario5-indisponivel-revisar")]);
console.log(`  Decisão aplicada: ${unavailReviewDecision}`);
await unrouteAll();
await pause();

// Cenário 6: Jev indisponível -> confirmar sem verificação semântica
console.log("\n--- Cenário 6: Jev indisponível (cadastrar sem verificação semântica) ---");
const unavailConfirmTitle = `Prompt QA indisponível confirmar ${stamp}`;
const unavailConfirmDesc = "Cenário indisponível/confirmar";
const unavailConfirmContent = `Conteudo cenario indisponivel confirmar ${stamp}.`;
await routeCheckDuplicate({
  exact: [],
  semantic: { available: false, threshold: 0.9, matches: [], message: "Jev indisponível (simulado pelo QA)." },
  hasConflicts: false,
});
await fillForm({ title: unavailConfirmTitle, description: unavailConfirmDesc, content: unavailConfirmContent });
await call(["click", "#submit-prompt"]);
await pause();
let unavailConfirmDecision = "desconhecida";
if ((await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true")) {
  const kind = await call(["get", "attr", "#duplicate-dialog", "data-kind"]);
  console.log(`  Modal aberto [${kind}]: ${await call(["get", "text", "#duplicate-dialog-title"])}`);
  await unrouteAll();
  await routeCreateSuccess(unavailConfirmTitle, unavailConfirmDesc, unavailConfirmContent);
  console.log("  Decisão: confirmando 'Cadastrar sem verificação semântica'.");
  await call(["find", "role", "button", "click", "--name", "Cadastrar sem verificação semântica"]);
  await pause();
  await call(["wait", "--text", "Prompt cadastrado"]);
  unavailConfirmDecision = kind === "unavailable" ? "jev-indisponivel-confirmada" : `inesperado-${kind}`;
  await call(["screenshot", shot("cadastro-cenario6-indisponivel-confirmar")]);
} else {
  unavailConfirmDecision = "sem-modal";
}
results["6-indisponivel-confirmar"] = unavailConfirmDecision;
console.log(`  Decisão aplicada: ${unavailConfirmDecision}`);
await unrouteAll();
await pause();

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo da árvore de decisão:");
for (const [name, decision] of Object.entries(results)) {
  console.log(`  - ${name}: ${decision}`);
}
await checkSpellingFeedback(call, "cadastro:fim");

await returnToTop(call, "cadastro-topo");
await checkSpellingFeedback(call, "cadastro:topo");

export {};
