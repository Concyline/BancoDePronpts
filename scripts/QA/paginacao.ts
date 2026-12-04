import { checkSpellingFeedback, delay, pause, returnToTop, shot, startSession, url } from "./shared";

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();
await checkSpellingFeedback(call, "paginacao:inicial");

console.log("\n=== Paginação ===");
const pageCounts: number[] = [Number(await call(["get", "count", ".prompt-card"]))];
console.log(`  Inicial: ${pageCounts[0]} cards | ${await call(["get", "text", "#library-feedback"])}`);
await call(["screenshot", shot("paginacao-0")]);
await checkSpellingFeedback(call, "paginacao:apos-load-inicial");

for (let page = 1; page <= 2; page++) {
  await call(["click", "#load-more"]);
  await pause();
  await checkSpellingFeedback(call, `paginacao:pagina-${page + 1}`);
  const count = Number(await call(["get", "count", ".prompt-card"]));
  pageCounts.push(count);
  const feedback = await call(["get", "text", "#library-feedback"]);
  const moreVisible = await call(["is", "visible", "#load-more"]);
  console.log(`  Página ${page + 1}: ${count} cards | ${feedback}`);
  console.log(`    Botão "Carregar mais" visível: ${moreVisible}`);
  await call(["screenshot", shot(`paginacao-${page}`)]);
  await pause();
}

if (pageCounts.some((count, index) => index > 0 && count <= pageCounts[index - 1]!)) {
  throw new Error(`Paginação não aumentou a lista: ${pageCounts.join(" -> ")}`);
}
console.log(`  OK: ${pageCounts.join(" -> ")} cards`);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);

await returnToTop(call, "paginacao-topo");
await checkSpellingFeedback(call, "paginacao:topo");

export {};
