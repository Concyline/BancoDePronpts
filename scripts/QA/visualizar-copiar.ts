import { checkSpellingFeedback, delay, pause, returnToTop, shot, startSession, url } from "./shared";

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();

console.log("\n=== Visualizar / Copiar ===");

// Garantir que há pelo menos um card
await call(["wait", ".prompt-card"]);
const firstTitle = await call(["get", "text", ".prompt-card h3"]);
console.log(`  Card alvo: ${firstTitle}`);

console.log("\n--- Cenário 1: abrir visualização ---");
await call(["scrollintoview", `[aria-label="Visualizar prompt ${firstTitle}"]`]);
await pause();
await call(["click", `[aria-label="Visualizar prompt ${firstTitle}"]`]);
await call(["wait", "#view-modal"]);
await pause();
const modalVisible = (await call(["is", "visible", "#view-modal"])).toLowerCase().includes("true");
const modalTitle = await call(["get", "text", "#view-modal-title"]);
const bodyText = await call(["get", "text", "#view-modal-body"]);
console.log(`  Modal visível: ${modalVisible}`);
console.log(`  Título do modal: ${modalTitle}`);
console.log(`  Corpo tem conteúdo: ${bodyText.trim().length > 0}`);
await call(["screenshot", shot("view-aberto")]);

console.log("\n--- Cenário 2: maximizar e restaurar ---");
await call(["click", "#maximize-view-modal"]);
await pause();
const maximized = await call(["get", "attr", "#maximize-view-modal", "aria-pressed"]);
console.log(`  Maximizado (aria-pressed): ${maximized}`);
await call(["screenshot", shot("view-maximizado")]);
await call(["click", "#maximize-view-modal"]);
await pause();
const restored = await call(["get", "attr", "#maximize-view-modal", "aria-pressed"]);
console.log(`  Restaurado (aria-pressed): ${restored}`);

console.log("\n--- Cenário 3: copiar conteúdo pelo modal ---");
await call(["click", "#view-copy-button"]);
await pause();
const copyLabel = await call(["get", "text", "#view-copy-button"]);
console.log(`  Label do botão após copiar: ${copyLabel}`);
await call(["screenshot", shot("view-copiado")]);

console.log("\n--- Cenário 4: fechar modal ---");
await call(["click", "#close-view-modal"]);
await pause();
const modalClosed = (await call(["is", "visible", "#view-modal"])).toLowerCase().includes("false");
console.log(`  Modal fechado: ${modalClosed}`);

console.log("\n--- Cenário 5: copiar pelo card ---");
await call(["scrollintoview", `[aria-label="Copiar prompt ${firstTitle}"]`]);
await pause();
await call(["click", `[aria-label="Copiar prompt ${firstTitle}"]`]);
await pause();
const toastText = await call(["get", "text", "#toast"]);
console.log(`  Toast: ${toastText}`);
await call(["screenshot", shot("view-copy-card")]);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log(`  - Abrir modal: ${modalVisible && modalTitle.includes(firstTitle) && bodyText.trim().length > 0 ? "OK" : "FALHOU"}`);
console.log(`  - Maximizar/restaurar: ${maximized === "true" && restored === "false" ? "OK" : "FALHOU"}`);
console.log(`  - Copiar no modal: ${copyLabel.toLowerCase().includes("copiado") ? "OK" : "verificar (clipboard pode ser bloqueado)"}`);
console.log(`  - Fechar modal: ${modalClosed ? "OK" : "FALHOU"}`);
console.log(`  - Copiar no card: ${toastText.toLowerCase().includes("copiado") ? "OK" : "verificar (clipboard pode ser bloqueado)"}`);

await checkSpellingFeedback(call, "view-copy:fim");
await returnToTop(call, "view-topo");
export {};
