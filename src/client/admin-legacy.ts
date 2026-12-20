import {
  apiRequest,
  confirmAction,
  formatDate,
  queryElement,
  setupColorControls,
  setupReveal,
  setupTheme,
  showToast,
  type AuditEntry,
  type Prompt,
  type MassDeletionAlert,
  type PromptStats,
} from "./shared";
import { nextTrashPurgeAt } from "../prompts/retention";

export function initAdmin(): void {
  if ((window as any).__adminInit) return;
  (window as any).__adminInit = true;
setupTheme(queryElement<HTMLButtonElement>("#admin-theme-toggle"), "banco-de-prompts:tema-admin");
setupColorControls();
setupReveal();

const adminHeader = queryElement<HTMLElement>(".site-header");
let adminLastScrollY = window.scrollY;
let adminScrollTicking = false;
window.addEventListener(
  "scroll",
  () => {
    if (adminScrollTicking) return;
    adminScrollTicking = true;
    requestAnimationFrame(() => {
      const current = window.scrollY;
      if (current <= 10) adminHeader.classList.remove("is-hidden");
      else if (current > adminLastScrollY && current > 80) adminHeader.classList.add("is-hidden");
      else if (current < adminLastScrollY) adminHeader.classList.remove("is-hidden");
      adminLastScrollY = current;
      adminScrollTicking = false;
    });
  },
  { passive: true },
);

const STORAGE_KEY = "banco-de-prompts:admin-session";
const gate = queryElement<HTMLElement>("#admin-gate");
const content = queryElement<HTMLElement>("#admin-content");
const loginForm = queryElement<HTMLFormElement>("#admin-login-form");
const loginButton = queryElement<HTMLButtonElement>("#admin-login-button");
const loginError = queryElement<HTMLElement>("#admin-login-error");
const keyInput = queryElement<HTMLInputElement>("#admin-key");
const list = queryElement<HTMLElement>("#admin-list");
const feedback = queryElement<HTMLElement>("#admin-feedback");
const searchInput = queryElement<HTMLInputElement>("#admin-search");
const auditList = queryElement<HTMLElement>("#audit-list");
const toast = queryElement<HTMLElement>("#admin-toast");
const adminLoadMore = queryElement<HTMLButtonElement>("#admin-load-more");
const massDeletionAlertBox = queryElement<HTMLElement>("#mass-deletion-alert");
const massDeletionMessage = queryElement<HTMLElement>("#mass-deletion-message");
const massDeletionRestore = queryElement<HTMLButtonElement>("#mass-deletion-restore");
let massDeletionCount = 0;

let adminKey = "";
let status: "trashed" | "active" = "trashed";
let items: Prompt[] = [];
let nextCursor: string | null = null;
let loading = false;
let pendingReload = false;
let requestSequence = 0;
let auditSequence = 0;

function element<T extends HTMLElement>(tag: T["tagName"], className?: string, text?: string): T {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node as T;
}

function readStoredKey(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeKey(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(STORAGE_KEY, value);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sem sessionStorage, a chave permanece apenas em memória.
  }
}

function showGate(message = ""): void {
  adminKey = "";
  storeKey("");
  gate.hidden = false;
  content.hidden = true;
  loginError.textContent = message;
  loginError.hidden = !message;
  keyInput.value = "";
  if (message) queryElement<HTMLElement>("#admin-login-error").focus({ preventScroll: true });
  else queryElement<HTMLElement>("#gate-title").focus({ preventScroll: true });
}

function showPanel(): void {
  gate.hidden = true;
  content.hidden = false;
  loginError.hidden = true;
  queryElement<HTMLElement>("#admin-title").focus({ preventScroll: true });
  void Promise.all([loadPrompts(true), loadStats(), loadAudit(), loadAlerts()]);
}

async function authenticate(key: string): Promise<void> {
  await apiRequest<PromptStats>("/api/admin/summary", { adminKey: key });
  adminKey = key;
  storeKey(key);
  showPanel();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!loginForm.reportValidity()) return;
  loginButton.disabled = true;
  loginButton.textContent = "Verificando…";
  loginError.hidden = true;
  try {
    await authenticate(keyInput.value.trim());
  } catch (error) {
    showGate(error instanceof Error ? error.message : "Não foi possível acessar.");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Acessar painel";
  }
});

queryElement<HTMLButtonElement>("#admin-logout").addEventListener("click", () => {
  showGate();
  showToast(toast, "Sessão administrativa encerrada.");
});

async function adminRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!adminKey) throw new Error("Sessão administrativa expirou.");
  try {
    return await apiRequest<T>(path, { ...options, adminKey });
  } catch (error) {
    if (error instanceof Error && error.message === "Chave administrativa inválida.") showGate(error.message);
    throw error;
  }
}

function renderPrompt(prompt: Prompt): HTMLElement {
  const card = element<HTMLElement>("article", "admin-prompt");
  const main = element<HTMLElement>("div");
  main.append(
    element<HTMLElement>("h3", undefined, prompt.title),
    element<HTMLElement>("p", undefined, prompt.description || prompt.content),
  );
  const meta = element<HTMLElement>("div", "admin-prompt-meta");
  meta.append(
    element<HTMLSpanElement>("span", undefined, prompt.category),
    element<HTMLSpanElement>(
      "span",
      undefined,
      prompt.deletedAt !== null ? `Excluído em ${formatDate(prompt.deletedAt)}` : `Criado em ${formatDate(prompt.createdAt)}`,
    ),
  );
  if (status === "trashed" && prompt.deletedAt !== null) {
    meta.append(
      element<HTMLSpanElement>(
        "span",
        "admin-prompt-expiry",
        `Exclusão automática prevista para ${formatDate(nextTrashPurgeAt(prompt.deletedAt))}`,
      ),
    );
  }
  main.append(meta);

  const actions = element<HTMLElement>("div", "admin-prompt-actions");
  if (status === "trashed") {
    const restore = element<HTMLButtonElement>("button", "action-button");
    restore.type = "button";
    restore.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`;
    restore.setAttribute("aria-label", `Restaurar prompt ${prompt.title}`);
    restore.title = "Restaurar prompt";
    restore.addEventListener("click", () => void restorePrompt(prompt, restore));

    const purge = element<HTMLButtonElement>("button", "action-button action-danger");
    purge.type = "button";
    purge.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V6c0 1 1 2 2 2h4c1 0 2-1 2-2V6"/><path d="M14 2H6v4"/></svg>`;
    purge.setAttribute("aria-label", `Excluir definitivamente prompt ${prompt.title}`);
    purge.title = "Excluir definitivamente";
    purge.addEventListener("click", () => void purgePrompt(prompt, purge));
    actions.append(restore, purge);
  } else {
    actions.append(element<HTMLSpanElement>("span", "category-badge", "Ativo"));
  }

  card.append(main, actions);
  return card;
}

function renderLoading(): void {
  list.replaceChildren();
  for (let index = 0; index < 3; index++) {
    list.append(element<HTMLElement>("div", "skeleton-card"));
  }
}

function renderError(message: string): void {
  list.replaceChildren();
  const state = element<HTMLElement>("div", "error-state");
  state.append(
    element<HTMLElement>("h3", undefined, "Não foi possível carregar"),
    element<HTMLElement>("p", undefined, message),
  );
  const retry = element<HTMLButtonElement>("button", "button button-secondary", "Tentar novamente");
  retry.type = "button";
  retry.addEventListener("click", async () => {
    await loadPrompts(true);
    feedback.focus({ preventScroll: true });
  });
  state.append(retry);
  list.append(state);
}

function renderItems(): void {
  list.replaceChildren();
  if (items.length === 0) {
    const empty = element<HTMLElement>("div", "empty-state");
    empty.append(
      element<HTMLElement>("h3", undefined, status === "trashed" ? "Lixeira vazia" : "Nenhum prompt ativo"),
      element<HTMLElement>("p", undefined, status === "trashed" ? "Não há exclusões aguardando revisão." : "Cadastre um prompt na biblioteca pública."),
    );
    list.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  items.forEach((prompt) => fragment.append(renderPrompt(prompt)));
  list.append(fragment);
}

async function loadPrompts(reset = true): Promise<void> {
  const sequence = ++requestSequence;
  if (loading) {
    pendingReload = true;
    return;
  }
  loading = true;
  adminLoadMore.disabled = true;
  list.setAttribute("aria-busy", "true");
  feedback.textContent = "Carregando…";
  if (reset) {
    items = [];
    nextCursor = null;
    adminLoadMore.hidden = true;
    renderLoading();
  }
  const params = new URLSearchParams({ status, limit: "50" });
  if (searchInput.value.trim()) params.set("q", searchInput.value.trim());
  if (!reset && nextCursor) params.set("cursor", nextCursor);
  try {
    const result = await adminRequest<{ items: Prompt[]; nextCursor: string | null }>(
      `/api/admin/prompts?${params.toString()}`,
    );
    if (sequence !== requestSequence) return;
    const previousIds = new Set(items.map((item) => item.id));
    const additions = reset ? result.items : result.items.filter((item) => !previousIds.has(item.id));
    items = [...new Map([...items, ...additions].map((item) => [item.id, item])).values()];
    nextCursor = result.nextCursor;
    renderItems();
    adminLoadMore.hidden = !nextCursor;
    feedback.textContent = `${items.length} prompt(s) ${status === "trashed" ? "na lixeira" : "ativo(s)"}.`;
  } catch (error) {
    if (sequence !== requestSequence) return;
    const message = error instanceof Error ? error.message : "Falha ao carregar.";
    feedback.textContent = message;
    adminLoadMore.hidden = true;
    renderError(message);
    feedback.focus({ preventScroll: true });
  } finally {
    loading = false;
    adminLoadMore.disabled = false;
    list.setAttribute("aria-busy", "false");
    if (pendingReload) {
      pendingReload = false;
      void loadPrompts(true);
    }
  }
}

async function loadStats(): Promise<void> {
  try {
    const stats = await adminRequest<PromptStats>("/api/admin/summary");
    queryElement<HTMLElement>("#trash-count").textContent = String(stats.trashed);
    queryElement<HTMLElement>("#active-count").textContent = String(stats.active);
    queryElement<HTMLElement>("#last-action").textContent = stats.lastActionAt
      ? formatDate(stats.lastActionAt)
      : "Nenhuma";
  } catch {
    // A mensagem de erro da listagem já é exibida.
  }
}

const actionLabels: Record<AuditEntry["action"], string> = {
  create: "cadastro",
  update: "edição",
  soft_delete: "exclusão lógica",
  restore: "restauração",
  permanent_delete: "exclusão definitiva",
};

async function loadAudit(): Promise<void> {
  const sequence = ++auditSequence;
  try {
    const result = await adminRequest<{ items: AuditEntry[] }>("/api/admin/audit?limit=12");
    if (sequence !== auditSequence) return;
    auditList.replaceChildren();
    if (result.items.length === 0) {
      auditList.append(element<HTMLElement>("p", "library-feedback", "Nenhuma atividade registrada."));
      return;
    }
    result.items.forEach((entry) => {
      const row = element<HTMLElement>("div", "audit-item");
      const title = typeof entry.details.title === "string" ? entry.details.title : entry.promptId;
      const actorLabel = entry.actor === "system"
        ? "sistema"
        : entry.actor === "admin"
          ? "admin"
          : "público";
      row.append(
        element<HTMLSpanElement>("span", "audit-action", actionLabels[entry.action]),
        element<HTMLSpanElement>("span", "audit-detail", `${title} · ${actorLabel}`),
        element<HTMLTimeElement>("time", "audit-time", formatDate(entry.createdAt)),
      );
      row.querySelector("time")?.setAttribute("datetime", new Date(entry.createdAt).toISOString());
      auditList.append(row);
    });
  } catch {
    if (sequence !== auditSequence) return;
    auditList.replaceChildren(element<HTMLElement>("p", "library-feedback", "Não foi possível carregar a auditoria."));
  }
}

async function loadAlerts(): Promise<void> {
  try {
    const { massDeletion } = await adminRequest<{ massDeletion: MassDeletionAlert }>("/api/admin/alerts");
    massDeletionCount = massDeletion.count;
    massDeletionAlertBox.hidden = !massDeletion.triggered;
    if (massDeletion.triggered) {
      massDeletionMessage.textContent =
        `${massDeletion.count} prompt(s) foram para a lixeira por exclusão pública nos últimos ` +
        `${massDeletion.windowMinutes} minutos (limite de alerta: ${massDeletion.threshold}). ` +
        "Revise a lixeira e, se for abuso, restaure tudo de uma vez.";
      massDeletionRestore.textContent = `Restaurar ${massDeletion.count} exclusão(ões) recente(s)`;
    }
  } catch {
    massDeletionAlertBox.hidden = true;
  }
}

massDeletionRestore.addEventListener("click", async () => {
  const confirmed = await confirmAction({
    title: "Restaurar exclusões recentes?",
    message:
      `Os ${massDeletionCount} prompt(s) excluídos publicamente na última hora e ainda na lixeira voltam para a biblioteca. ` +
      "Cada restauração fica registrada na auditoria.",
    confirmLabel: "Restaurar tudo",
  });
  if (!confirmed) return;
  massDeletionRestore.disabled = true;
  try {
    const result = await adminRequest<{ restored: number; remaining: number }>(
      "/api/admin/alerts/mass-deletion/restore",
      { method: "POST" },
    );
    showToast(
      toast,
      result.remaining > 0
        ? `${result.restored} prompt(s) restaurado(s). Ainda há ${result.remaining}; repita a ação.`
        : `${result.restored} prompt(s) restaurado(s).`,
    );
    await Promise.all([loadPrompts(true), loadStats(), loadAudit(), loadAlerts()]);
  } catch (error) {
    showToast(toast, error instanceof Error ? error.message : "Falha ao restaurar.", "error");
  } finally {
    massDeletionRestore.disabled = false;
  }
});

interface ImportIssue {
  index: number;
  title: string;
  reason: string;
}

interface ImportResult {
  dryRun: boolean;
  ready: number;
  created: number;
  skipped: ImportIssue[];
  invalid: ImportIssue[];
}

const exportStatus = queryElement<HTMLSelectElement>("#export-status");
const importFile = queryElement<HTMLInputElement>("#import-file");
const importResult = queryElement<HTMLElement>("#import-result");
const importSubmit = queryElement<HTMLButtonElement>("#import-submit");
let importPayload: unknown = null;

async function downloadExport(format: "json" | "markdown", button: HTMLButtonElement): Promise<void> {
  if (!adminKey) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(
      `/api/admin/export?format=${format}&status=${encodeURIComponent(exportStatus.value)}`,
      { headers: { Authorization: `Bearer ${adminKey}` } },
    );
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error ?? `Falha na exportação (${response.status}).`);
    }
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `banco-de-prompts.${format === "json" ? "json" : "md"}`;
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(toast, "Exportação concluída.");
  } catch (error) {
    showToast(toast, error instanceof Error ? error.message : "Falha na exportação.", "error");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

function describeImport(result: ImportResult): string {
  const parts = [
    result.dryRun ? `${result.ready} prompt(s) prontos para importar` : `${result.created} prompt(s) importado(s)`,
  ];
  if (result.skipped.length > 0) parts.push(`${result.skipped.length} ignorado(s) por já existirem`);
  if (result.invalid.length > 0) {
    const first = result.invalid[0];
    parts.push(
      `${result.invalid.length} inválido(s)` +
        (first ? ` (ex.: item ${first.index + 1}, “${first.title}”: ${first.reason})` : ""),
    );
  }
  return `${parts.join(", ")}.`;
}

function markImportInvalid(message: string): void {
  importPayload = null;
  importFile.setAttribute("aria-invalid", "true");
  importResult.textContent = message;
}

importFile.addEventListener("change", async () => {
  importPayload = null;
  importSubmit.disabled = true;
  importFile.removeAttribute("aria-invalid");
  importResult.textContent = "";
  const file = importFile.files?.[0];
  if (!file) return;
  try {
    importPayload = JSON.parse(await file.text()) as unknown;
  } catch {
    markImportInvalid("O arquivo não é um JSON válido.");
    return;
  }
  importResult.textContent = "Verificando o arquivo…";
  try {
    const preview = await adminRequest<ImportResult>("/api/admin/import?dryRun=true", {
      method: "POST",
      body: importPayload,
    });
    importResult.textContent = describeImport(preview);
    importSubmit.disabled = preview.ready === 0;
    if (preview.ready === 0) importFile.setAttribute("aria-invalid", "true");
  } catch (error) {
    markImportInvalid(error instanceof Error ? error.message : "Não foi possível ler o arquivo.");
  }
});

importSubmit.addEventListener("click", async () => {
  if (importPayload === null) return;
  const confirmed = await confirmAction({
    title: "Importar prompts?",
    message: "Os prompts prontos serão cadastrados como ativos e cada cadastro ficará registrado na auditoria.",
    confirmLabel: "Importar",
  });
  if (!confirmed) return;
  importSubmit.disabled = true;
  try {
    const result = await adminRequest<ImportResult>("/api/admin/import", { method: "POST", body: importPayload });
    importResult.textContent = describeImport(result);
    showToast(toast, `${result.created} prompt(s) importado(s).`);
    importPayload = null;
    importFile.value = "";
    await Promise.all([loadPrompts(true), loadStats(), loadAudit()]);
  } catch (error) {
    importSubmit.disabled = false;
    const message = error instanceof Error ? error.message : "Falha na importação.";
    importResult.textContent = message;
    showToast(toast, message, "error");
  }
});

queryElement<HTMLButtonElement>("#export-json").addEventListener("click", (event) => {
  void downloadExport("json", event.currentTarget as HTMLButtonElement);
});
queryElement<HTMLButtonElement>("#export-markdown").addEventListener("click", (event) => {
  void downloadExport("markdown", event.currentTarget as HTMLButtonElement);
});

async function restorePrompt(prompt: Prompt, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  try {
    await adminRequest(`/api/admin/prompts/${encodeURIComponent(prompt.id)}/restore`, { method: "POST" });
    showToast(toast, "Prompt restaurado.");
    await Promise.all([loadPrompts(true), loadStats(), loadAudit(), loadAlerts()]);
    feedback.focus({ preventScroll: true });
  } catch (error) {
    showToast(toast, error instanceof Error ? error.message : "Falha ao restaurar.", "error");
    button.disabled = false;
  }
}

async function purgePrompt(prompt: Prompt, button: HTMLButtonElement): Promise<void> {
  const confirmed = await confirmAction({
    title: "Excluir prompt definitivamente?",
    message: `“${prompt.title}” será removido do acervo permanentemente. Esta ação não pode ser desfeita.`,
    confirmLabel: "Excluir definitivamente",
    requireText: "EXCLUIR",
    tone: "danger",
  });
  if (!confirmed) return;
  button.disabled = true;
  try {
    await adminRequest(`/api/admin/prompts/${encodeURIComponent(prompt.id)}`, { method: "DELETE" });
    showToast(toast, "Prompt excluído definitivamente.");
    await Promise.all([loadPrompts(true), loadStats(), loadAudit(), loadAlerts()]);
    feedback.focus({ preventScroll: true });
  } catch (error) {
    showToast(toast, error instanceof Error ? error.message : "Falha ao excluir.", "error");
    button.disabled = false;
  }
}

document.querySelectorAll<HTMLButtonElement>(".admin-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    status = tab.dataset.status === "active" ? "active" : "trashed";
    document.querySelectorAll(".admin-tab").forEach((item) => {
      const selected = item === tab;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    void loadPrompts(true);
  });
});

adminLoadMore.addEventListener("click", async () => {
  if (loading || adminLoadMore.disabled) return;
  await loadPrompts(false);
  feedback.focus({ preventScroll: true });
});

let searchTimeout = 0;
searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimeout);
  searchTimeout = window.setTimeout(() => void loadPrompts(true), 250);
});
queryElement<HTMLButtonElement>("#refresh-audit").addEventListener("click", () => {
  void loadAudit();
  void loadAlerts();
});

const storedKey = readStoredKey();
if (storedKey) {
  void authenticate(storedKey).catch((error: unknown) => {
    showGate(error instanceof Error ? error.message : "Sessão inválida.");
  });
}

}
