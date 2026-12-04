import { checkSpellingFeedback, delay, pause, returnToTop, shot, startSession, url } from "./shared";

const { session, call } = await startSession();
await call(["open", url]);
console.log(`Sessão: ${session} | pausa entre ações: ${delay} ms`);
await pause();
await checkSpellingFeedback(call, "acessibilidade:inicial");

console.log("\n=== Tema / Acessibilidade / UI ===");

console.log("\n--- Cenário 1: toggle de tema ---");
const themeBefore = await call(["get", "attr", "html", "data-theme"]);
const labelBefore = await call(["get", "attr", "#theme-toggle", "aria-label"]);
console.log(`  Tema antes: ${themeBefore} | aria-label: ${labelBefore}`);
await call(["click", "#theme-toggle"]);
await pause();
const themeAfter = await call(["get", "attr", "html", "data-theme"]);
const labelAfter = await call(["get", "attr", "#theme-toggle", "aria-label"]);
console.log(`  Tema depois: ${themeAfter} | aria-label: ${labelAfter}`);
await call(["screenshot", shot("tema-alternado")]);
await call(["click", "#theme-toggle"]);
await pause();
const themeBack = await call(["get", "attr", "html", "data-theme"]);
console.log(`  Tema restaurado: ${themeBack}`);

console.log("\n--- Cenário 2: menu responsivo ---");
await call(["set", "viewport", "390", "844"]);
await pause();
await call(["open", url]);
await pause();
const menuExpandedBefore = await call(["get", "attr", "#menu-toggle", "aria-expanded"]);
console.log(`  Menu aria-expanded (inicial): ${menuExpandedBefore}`);
await call(["screenshot", shot("menu-mobile-fechado")]);
await call(["click", "#menu-toggle"]);
await pause();
const menuExpandedAfter = await call(["get", "attr", "#menu-toggle", "aria-expanded"]);
const navOpen = await call(["get", "attr", "#primary-navigation", "data-open"]);
console.log(`  Menu aria-expanded após clique: ${menuExpandedAfter} | nav data-open: ${navOpen}`);
await call(["screenshot", shot("menu-mobile-aberto")]);
await call(["click", "#menu-toggle"]);
await pause();
const menuExpandedClosed = await call(["get", "attr", "#menu-toggle", "aria-expanded"]);
console.log(`  Menu aria-expanded após fechar: ${menuExpandedClosed}`);
await call(["set", "viewport", "1280", "720"]);
await pause();

console.log("\n--- Cenário 3: personalização de cores ---");
await call(["open", url]);
await pause();
await call(["scrollintoview", "#user-text-color"]);
await pause();
await call(["eval", "(() => { const el = document.getElementById('user-text-color'); el.value='#ffcc00'; el.dispatchEvent(new Event('input',{bubbles:true})); return el.value; })()"]);
await pause();
const textColor = await call(["eval", "document.getElementById('user-text-color').value"]);
console.log(`  Cor texto definida: ${textColor}`);
await call(["eval", "(() => { const el = document.getElementById('user-bg-color'); el.value='#112233'; el.dispatchEvent(new Event('input',{bubbles:true})); return el.value; })()"]);
await pause();
const bgColor = await call(["eval", "document.getElementById('user-bg-color').value"]);
console.log(`  Cor fundo definida: ${bgColor}`);
await call(["screenshot", shot("cores-personalizadas")]);
const warningVisible = (await call(["is", "visible", "#color-contrast-warning"])).toLowerCase().includes("true");
const warningText = warningVisible ? await call(["get", "text", "#color-contrast-warning"]) : "";
console.log(`  Aviso de contraste visível: ${warningVisible}`);
if (warningText) console.log(`  Aviso: ${warningText}`);

await call(["click", "#reset-colors"]);
await pause();
const textReset = await call(["eval", "document.getElementById('user-text-color').value"]);
const bgReset = await call(["eval", "document.getElementById('user-bg-color').value"]);
console.log(`  Após restaurar: texto=${textReset} fundo=${bgReset}`);
await call(["screenshot", shot("cores-restauradas")]);

console.log("\n--- Cenário 4: landmarks/skip link ---");
const skipLink = await call(["get", "count", "a.skip-link"]);
const mainLandmark = await call(["get", "count", "main#conteudo"]);
const navLandmark = await call(["get", "count", "nav#primary-navigation"]);
console.log(`  Skip link: ${skipLink}`);
console.log(`  Main landmark: ${mainLandmark}`);
console.log(`  Nav landmark: ${navLandmark}`);

const errors = await call(["errors"]);
console.log(`\nErros de página: ${errors || "nenhum"}`);
console.log("Resumo:");
console.log(`  - Toggle de tema: ${themeBefore !== themeAfter && themeBefore === themeBack ? "OK" : "FALHOU"}`);
console.log(`  - Menu mobile abre/fecha: ${menuExpandedAfter === "true" && menuExpandedClosed === "false" ? "OK" : "FALHOU"}`);
console.log(`  - Cores personalizadas/reset: ${(textColor !== textReset || bgColor !== bgReset) ? "OK" : "verificar"}`);
console.log(`  - Landmarks básicos: ${Number(skipLink) > 0 && Number(mainLandmark) > 0 ? "OK" : "FALHOU"}`);

await checkSpellingFeedback(call, "acessibilidade:fim");
await returnToTop(call, "acessibilidade-topo");
export {};
