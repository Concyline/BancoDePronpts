import { checkSpellingFeedback, delay, pause, returnToTop, shot, startSession, url } from "./shared";

const defaults = ["auditoria", "testes automatizados", "documentação técnica"];
const provided = process.argv.slice(2);
const queries = [0, 1, 2].map((index) => provided[index] ?? defaults[index]!);

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();
await checkSpellingFeedback(call, "busca:inicial");

console.log("\n=== Buscas ===");
for (const [index, query] of queries.entries()) {
  const expected = `“${query}”`;
  await call(["fill", "#search-input", query]);
  await pause();
  await call(["wait", "--text", expected]);
  await call(["wait", ".relevance-badge"]);
  await pause();
  await call(["scrollintoview", "#library-feedback"]);
  await pause();

  const feedback = await call(["get", "text", "#library-feedback"]);
  const cards = await call(["get", "count", ".prompt-card"]);
  const badges = await call(["get", "count", ".relevance-badge"]);
  const remaining = await call(["get", "count", ".relevance-meter-missing"]);
  const path = shot(`search-${index + 1}`);
  await call(["screenshot", path]);

  console.log(`\n[${index + 1}/${queries.length}] ${query}`);
  console.log(`  Feedback: ${feedback}`);
  console.log(`  Cards: ${cards} | Selos: ${badges} | Segmentos restantes: ${remaining}`);
  console.log(`  Screenshot: ${path}`);
  await checkSpellingFeedback(call, `busca:consulta-${index + 1}`);
  await pause();
}

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);

await returnToTop(call, "busca-topo");
await checkSpellingFeedback(call, "busca:topo");

export {};
