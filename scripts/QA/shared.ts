import { existsSync } from "node:fs";
import { join } from "node:path";

function resolveBin(): string {
  if (process.env.AGENT_BROWSER_BIN) return process.env.AGENT_BROWSER_BIN;
  if (process.platform === "win32") {
    const appData = process.env.APPDATA ?? "";
    const exe = join(appData, "npm", "node_modules", "agent-browser", "bin", "agent-browser-win32-x64.exe");
    if (existsSync(exe)) return exe;
  }
  return "agent-browser";
}

export const bin = resolveBin();
export const url = process.env.AGENT_BROWSER_TARGET ?? "http://localhost:3000";
export const shotDir = "C:\\Users\\concy\\AppData\\Local\\Temp\\opencode";

const parsedDelay = Number(process.env.AGENT_BROWSER_DELAY_MS ?? "1200");
export const delay = Number.isFinite(parsedDelay) ? Math.max(0, parsedDelay) : 1200;
export const pause = () => Bun.sleep(delay);
export const shot = (name: string) => `${shotDir}\\agent-browser-${name}.png`;

async function invoke(args: string[], session?: string): Promise<string> {
  const child = Bun.spawn([bin, ...(session ? ["--session", session] : []), ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const code = await child.exited;
  if (code !== 0) {
    throw new Error(`agent-browser ${args.join(" ")} falhou (${code}): ${err.trim() || out.trim()}`);
  }
  return out.trim();
}

export type Caller = (args: string[]) => Promise<string>;

export async function startSession(prefix = "banco-prompts") {
  const session = await invoke(["session", "id", "--scope", "worktree", "--prefix", prefix]);
  const call: Caller = (args) => invoke(args, session);
  return { session, call };
}

export async function returnToTop(call: Caller, name = "topo"): Promise<void> {
  await call(["scroll", "up", "100000"]);
  await pause();
  const path = shot(name);
  await call(["screenshot", path]);
  console.log(`Voltou ao topo. Screenshot: ${path}`);
}

export type DuplicateDecision =
  | "sem-modal"
  | "exata-bloqueada"
  | "semantica-confirmada"
  | "semantica-revisar"
  | "jev-indisponivel-confirmada"
  | "jev-indisponivel-revisar"
  | "desconhecida";

export async function handleDuplicateDialog(
  call: Caller,
  options: { confirmSemantic?: boolean; confirmUnavailable?: boolean; mode?: "create" | "edit" } = {},
): Promise<DuplicateDecision> {
  const confirmSemantic = options.confirmSemantic ?? true;
  const confirmUnavailable = options.confirmUnavailable ?? true;
  const mode = options.mode ?? "create";
  const confirmSemanticLabel = mode === "edit" ? "Salvar mesmo assim" : "Cadastrar mesmo assim";
  const confirmUnavailableLabel = mode === "edit" ? "Salvar sem verificação semântica" : "Cadastrar sem verificação semântica";

  const open = (await call(["is", "visible", "#duplicate-dialog"])).toLowerCase().includes("true");
  if (!open) {
    console.log("  Duplicidade: nenhum modal (sem conflito bloqueante).");
    return "sem-modal";
  }

  const kind = await call(["get", "attr", "#duplicate-dialog", "data-kind"]);
  const title = await call(["get", "text", "#duplicate-dialog-title"]);
  const message = await call(["get", "text", "#duplicate-dialog-message"]);
  console.log(`  Modal de duplicidade aberto [${kind}]: ${title}`);
  console.log(`  Mensagem: ${message}`);

  if (kind === "exact") {
    console.log("  Decisão: bloqueio por conteúdo exato. Operação NÃO confirmada (botão 'Entendi').");
    await call(["find", "role", "button", "click", "--name", "Entendi"]);
    await pause();
    return "exata-bloqueada";
  }

  if (kind === "semantic") {
    if (confirmSemantic) {
      console.log(`  Decisão: correspondência semântica encontrada. Confirmando '${confirmSemanticLabel}'.`);
      await call(["find", "role", "button", "click", "--name", confirmSemanticLabel]);
      await pause();
      return "semantica-confirmada";
    }
    console.log("  Decisão: correspondência semântica encontrada. Voltando para revisar.");
    await call(["find", "role", "button", "click", "--name", "Voltar e revisar"]);
    await pause();
    return "semantica-revisar";
  }

  if (kind === "unavailable") {
    if (confirmUnavailable) {
      console.log(`  Decisão: Jev indisponível. Confirmando '${confirmUnavailableLabel}'.`);
      await call(["find", "role", "button", "click", "--name", confirmUnavailableLabel]);
      await pause();
      return "jev-indisponivel-confirmada";
    }
    console.log("  Decisão: Jev indisponível. Voltando para revisar.");
    await call(["find", "role", "button", "click", "--name", "Voltar e revisar"]);
    await pause();
    return "jev-indisponivel-revisar";
  }

  console.log("  Decisão: tipo de modal desconhecido; nenhuma ação automática.");
  await call(["screenshot", shot("duplicidade-desconhecida")]);
  return "desconhecida";
}

const SPELLING_RE = /ortograf|grafia|corre[cç][aã]o ortogr[aá]fica|palavra.*incorret|poss[ií]vel erro de escrita|erro de ortografia/i;

export async function checkSpellingFeedback(call: Caller, context = ""): Promise<string[]> {
  const selectors = ["#form-error", "#edit-form-error", "#toast", "[role='alert']"];
  const hits: string[] = [];
  for (const sel of selectors) {
    try {
      const visible = await call(["is", "visible", sel]);
      if (!visible.toLowerCase().includes("true")) continue;
      const text = await call(["get", "text", sel]);
      if (text && SPELLING_RE.test(text)) {
        hits.push(`[${sel}] ${text}`);
      }
    } catch {
      // ignore missing selectors
    }
  }
  if (hits.length > 0) {
    console.warn(`ALERTA ortografia${context ? ` (${context})` : ""}: feedback de ortografia detectado:\n  - ${hits.join("\n  - ")}`);
  } else {
    console.log(`Ortografia${context ? ` (${context})` : ""}: nenhum feedback de ortografia detectado.`);
  }
  return hits;
}
