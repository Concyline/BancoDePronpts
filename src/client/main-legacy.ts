import {
  ApiRequestError,
  apiRequest,
  confirmAction,
  formatDate,
  isDuplicateCheckResult,
  queryElement,
  setupColorControls,
  setupReveal,
  setupTheme,
  showToast,
  type DuplicateCheckResult,
  type Prompt,
  type PromptFacet,
  type SmartSearchResult,
} from "./shared";

export function initMain(): void {
  if ((window as any).__mainInit) return;
  (window as any).__mainInit = true;
setupTheme(queryElement<HTMLButtonElement>("#theme-toggle"), "banco-de-prompts:tema");
setupReveal();

const promptList = queryElement<HTMLElement>("#prompt-list");
const feedback = queryElement<HTMLElement>("#library-feedback");
const searchInput = queryElement<HTMLInputElement>("#search-input");
const categoryFilter = queryElement<HTMLSelectElement>("#filter-category");
const tagFilter = queryElement<HTMLSelectElement>("#filter-tag");
const clearFiltersButton = queryElement<HTMLButtonElement>("#clear-filters");
const loadMoreButton = queryElement<HTMLButtonElement>("#load-more");
const toast = queryElement<HTMLElement>("#toast");
const form = queryElement<HTMLFormElement>("#prompt-form");
const formError = queryElement<HTMLElement>("#form-error");
const submitButton = queryElement<HTMLButtonElement>("#submit-prompt");
const contentField = queryElement<HTMLTextAreaElement>("#prompt-content");
const libraryTitle = queryElement<HTMLElement>("#library-title");
const requiredFields = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[required]")];
const duplicateDialog = queryElement<HTMLDialogElement>("#duplicate-dialog");
const duplicateDialogTitle = queryElement<HTMLElement>("#duplicate-dialog-title");
const duplicateDialogMessage = queryElement<HTMLElement>("#duplicate-dialog-message");
const duplicateDialogList = queryElement<HTMLElement>("#duplicate-dialog-list");
const duplicateDialogActions = queryElement<HTMLElement>("#duplicate-dialog-actions");
const editDialog = queryElement<HTMLDialogElement>("#edit-prompt-dialog");
const editForm = queryElement<HTMLFormElement>("#edit-prompt-form");
const editTitleField = queryElement<HTMLInputElement>("#edit-prompt-title");
const editCategoryField = queryElement<HTMLInputElement>("#edit-prompt-category");
const editDescriptionField = queryElement<HTMLInputElement>("#edit-prompt-description");
const editContentField = queryElement<HTMLTextAreaElement>("#edit-prompt-content");
const editContentCount = queryElement<HTMLElement>("#edit-content-count");
const editFormError = queryElement<HTMLElement>("#edit-form-error");
const saveEditButton = queryElement<HTMLButtonElement>("#save-edit-prompt");
const closeEditButton = queryElement<HTMLButtonElement>("#close-edit-prompt");
const historyDialog = queryElement<HTMLDialogElement>("#history-dialog");
const historyList = queryElement<HTMLOListElement>("#history-list");
const historyPreview = queryElement<HTMLElement>("#history-preview");
const historyFeedback = queryElement<HTMLElement>("#history-feedback");
let historyPrompt: Prompt | null = null;
let historyTrigger: HTMLButtonElement | null = null;
let historySequence = 0;
let versionSequence = 0;
const cancelEditButton = queryElement<HTMLButtonElement>("#cancel-edit-prompt");
const editRequiredFields = [...editForm.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[required]")];

contentField.before(createMarkdownToolbar(contentField));
editContentField.before(createMarkdownToolbar(editContentField));

let prompts: Prompt[] = [];
let relevance = new Map<string, { score: number; source: "jev" | "lexical" }>();
let nextCursor: string | null = null;
let loading = false;
let pendingReload = false;
let requestSequence = 0;
let editingPrompt: Prompt | null = null;
let editTrigger: HTMLButtonElement | null = null;
let duplicateDialogReturnFocus: HTMLElement | null = null;

function element<T extends HTMLElement>(tag: T["tagName"], className?: string, text?: string): T {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node as T;
}

function emptyState(title: string, message: string, action = false): HTMLElement {
  const state = element<HTMLElement>("div", "empty-state");
  state.append(element<HTMLElement>("h3", undefined, title), element<HTMLElement>("p", undefined, message));
  if (action) {
    const link = element<HTMLAnchorElement>("a", "button button-primary", "Cadastrar prompt");
    link.href = "#cadastrar";
    state.append(link);
  }
  return state;
}

function relevanceBlock(prompt: Prompt, match: { score: number; source: "jev" | "lexical" }): HTMLElement {
  const wrapper = element<HTMLElement>("div", "prompt-relevance");
  const percentage = match.score * 100;
  const rounded = Math.round(percentage);
  wrapper.dataset.level = match.source === "lexical"
    ? "text"
    : percentage >= 90
      ? "high"
      : "medium";

  const label = match.source === "lexical"
    ? "Coincidência textual"
    : `${rounded}% de aproximação`;
  wrapper.append(element<HTMLElement>("span", "relevance-badge", label));

  if (match.source !== "lexical") {
    const remaining = 100 - rounded;
    const remainingAria = remaining === 0
      ? "100% alcançado"
      : remaining === 1
        ? "Falta 1% para 100%"
        : `Faltam ${remaining}% para 100%`;
    const meter = element<HTMLDivElement>("div", "relevance-meter");
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", `Aproximação de ${rounded}% para ${prompt.title}. ${remainingAria}.`);
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", String(rounded));
    const fill = element<HTMLSpanElement>("span", "relevance-meter-fill");
    fill.style.width = `${percentage}%`;
    fill.setAttribute("aria-hidden", "true");
    const missing = element<HTMLSpanElement>("span", "relevance-meter-missing");
    missing.style.width = `${100 - percentage}%`;
    missing.setAttribute("aria-hidden", "true");
    meter.append(fill, missing);
    wrapper.append(meter);
  }

  return wrapper;
}

function renderPrompt(prompt: Prompt): HTMLElement {
  const card = element<HTMLElement>("article", "prompt-card");
  card.dataset.promptId = prompt.id;

  const header = element<HTMLElement>("div", "prompt-card-header");
  header.append(
    element<HTMLElement>("h3", undefined, prompt.title),
    element<HTMLSpanElement>("span", "category-badge", prompt.category),
  );

  const description = element<HTMLElement>("p", "prompt-description", prompt.description || "Sem descrição.");
  const preview = element<HTMLElement>("p", "prompt-content-preview", prompt.content);
  const tags = element<HTMLUListElement>("ul", "tag-list");
  prompt.tags.forEach((tag) => tags.append(element<HTMLLIElement>("li", undefined, tag)));
  const match = relevance.get(prompt.id);

  const footer = element<HTMLElement>("div", "prompt-card-footer");
  const promptDate = prompt.updatedAt > prompt.createdAt
    ? `Atualizado em ${formatDate(prompt.updatedAt)}`
    : formatDate(prompt.createdAt);
  footer.append(element<HTMLSpanElement>("span", "prompt-date", promptDate));
  const actions = element<HTMLElement>("div", "prompt-actions");
  const copyButton = element<HTMLButtonElement>("button", "action-button");
  copyButton.type = "button";
  copyButton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
  copyButton.setAttribute("aria-label", `Copiar prompt ${prompt.title}`);
  copyButton.title = "Copiar prompt";
  copyButton.addEventListener("click", () => void copyPrompt(prompt, copyButton));

  const viewButton = element<HTMLButtonElement>("button", "action-button");
  viewButton.type = "button";
  viewButton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  viewButton.setAttribute("aria-label", `Visualizar prompt ${prompt.title}`);
  viewButton.title = "Visualizar prompt";
  viewButton.addEventListener("click", () => void openViewModal(prompt));

  const editButton = element<HTMLButtonElement>("button", "action-button");
  editButton.type = "button";
  editButton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
  editButton.setAttribute("aria-label", `Editar prompt ${prompt.title}`);
  editButton.title = "Editar prompt";
  editButton.addEventListener("click", () => openEditDialog(prompt, editButton));

  const deleteButton = element<HTMLButtonElement>("button", "action-button action-danger");
  deleteButton.type = "button";
  deleteButton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V6c0 1 1 2 2 2h4c1 0 2-1 2-2V6"/><path d="M14 2H6v4"/></svg>`;
  deleteButton.setAttribute("aria-label", `Excluir prompt ${prompt.title}`);
  deleteButton.title = "Excluir prompt";
  deleteButton.addEventListener("click", () => void deletePrompt(prompt, deleteButton));

  const historyButton = element<HTMLButtonElement>("button", "action-button");
  historyButton.type = "button";
  historyButton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>`;
  historyButton.setAttribute("aria-label", `Histórico de versões do prompt ${prompt.title}`);
  historyButton.title = "Histórico de versões";
  historyButton.addEventListener("click", () => void openHistoryDialog(prompt, historyButton));

  actions.append(viewButton, copyButton, editButton, historyButton, deleteButton);
  footer.append(actions);
  card.append(header);
  if (match?.source === "jev") card.append(relevanceBlock(prompt, match));
  card.append(description, preview, tags, footer);
  return card;
}

function uniquePrompts(items: Prompt[]): Prompt[] {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

function renderPrompts(): void {
  promptList.replaceChildren();
  if (prompts.length === 0) {
    promptList.append(
      emptyState(
        "Nenhum prompt encontrado",
        "Tente outra busca ou seja a primeira pessoa a compartilhar um prompt.",
        true,
      ),
    );
    return;
  }
  const fragment = document.createDocumentFragment();
  prompts.forEach((prompt) => fragment.append(renderPrompt(prompt)));
  promptList.append(fragment);
}

function renderLoading(): void {
  promptList.replaceChildren();
  for (let index = 0; index < 4; index++) {
    promptList.append(element<HTMLElement>("div", "skeleton-card"));
  }
}

async function copyPrompt(prompt: Prompt, button: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt.content);
    showToast(toast, "Prompt copiado.");
  } catch {
    showToast(toast, "Não foi possível copiar automaticamente.", "error");
  }
}

function renderMarkdown(text: string): string {
  const inline = (value: string): string =>
    value
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
      .replace(/_([^_\n]+)_/g, "<em>$1</em>")
      .replace(/~~(.*?)~~/g, "<del>$1</del>")
      .replace(/==(.*?)==/g, "<mark>$1</mark>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
      );

  const lines = text.split("\n");
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  let paragraph: string[] = [];
  let codeBlock: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      out.push(`<p>${paragraph.map(inline).join("<br>")}</p>`);
      paragraph = [];
    }
  };

  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";

    if (/^```/.test(line.trim())) {
      if (codeBlock === null) {
        closeList();
        flushParagraph();
        codeBlock = [];
      } else {
        out.push(`<pre><code>${codeBlock.join("\n")}</code></pre>`);
        codeBlock = null;
      }
      continue;
    }

    if (codeBlock !== null) {
      codeBlock.push(line);
      continue;
    }

    const next = lines[index + 1] ?? "";
    if (line.includes("|") && /^\s*\|?\s*:?-{2,}/.test(next)) {
      closeList();
      flushParagraph();
      const parseRow = (row: string): string[] =>
        row
          .split("|")
          .map((cell) => cell.trim())
          .filter((cell, cellIndex, cells) => !(cellIndex === 0 && cell === "") && !(cellIndex === cells.length - 1 && cell === ""));
      const headers = parseRow(line);
      const alignments = parseRow(next).map((cell) => {
        const left = cell.startsWith(":");
        const right = cell.endsWith(":");
        return left && right ? "center" : right ? "right" : left ? "left" : "";
      });
      index += 1;
      const rows: string[][] = [];
      while (index + 1 < lines.length) {
        const rowLine = lines[index + 1];
        if (rowLine === undefined || !rowLine.includes("|") || rowLine.trim() === "") break;
        index += 1;
        rows.push(parseRow(rowLine));
      }
      out.push("<table><thead><tr>");
      headers.forEach((header, cellIndex) => {
        const align = alignments[cellIndex] ? ` style="text-align:${alignments[cellIndex]}"` : "";
        out.push(`<th${align}>${inline(header)}</th>`);
      });
      out.push("</tr></thead><tbody>");
      rows.forEach((row) => {
        out.push("<tr>");
        row.forEach((cell, cellIndex) => {
          const align = alignments[cellIndex] ? ` style="text-align:${alignments[cellIndex]}"` : "";
          out.push(`<td${align}>${inline(cell)}</td>`);
        });
        out.push("</tr>");
      });
      out.push("</tbody></table>");
      continue;
    }

    const alert = line.match(/^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
    if (alert) {
      closeList();
      flushParagraph();
      const type = (alert[1] ?? "").toUpperCase();
      const body: string[] = [];
      const initial = alert[2] ?? "";
      if (initial.trim()) body.push(initial.trim());
      while (index + 1 < lines.length) {
        const quoteLine = lines[index + 1];
        if (quoteLine === undefined || !/^>\s?/.test(quoteLine)) break;
        index += 1;
        body.push(quoteLine.replace(/^>\s?/, ""));
      }
      out.push(
        `<div class="md-alert md-alert-${type.toLowerCase()}"><strong>${type}</strong><p>${body.map(inline).join("<br>")}</p></div>`,
      );
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    const quote = line.match(/^>\s?(.*)$/);
    const task = line.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
    const unordered = line.match(/^[-*]\s+(.*)$/);
    const ordered = line.match(/^\d+\.\s+(.*)$/);
    const rule = /^-{3,}$/.test(line.trim());

    if (task) {
      flushParagraph();
      if (list !== "ul") {
        closeList();
        out.push("<ul>");
        list = "ul";
      }
      const checked = (task[1] ?? "").toLowerCase() === "x" ? " checked" : "";
      out.push(
        `<li class="task-item"><input type="checkbox" disabled${checked}> <span>${inline(task[2] ?? "")}</span></li>`,
      );
    } else if (heading) {
      closeList();
      flushParagraph();
      const level = (heading[1] ?? "").length;
      out.push(`<h${level}>${inline(heading[2] ?? "")}</h${level}>`);
    } else if (quote) {
      closeList();
      flushParagraph();
      out.push(`<blockquote>${inline(quote[1] ?? "")}</blockquote>`);
    } else if (unordered) {
      flushParagraph();
      if (list !== "ul") {
        closeList();
        out.push("<ul>");
        list = "ul";
      }
      out.push(`<li>${inline(unordered[1] ?? "")}</li>`);
    } else if (ordered) {
      flushParagraph();
      if (list !== "ol") {
        closeList();
        out.push("<ol>");
        list = "ol";
      }
      out.push(`<li>${inline(ordered[1] ?? "")}</li>`);
    } else if (rule) {
      closeList();
      flushParagraph();
      out.push("<hr>");
    } else if (line.trim() === "") {
      closeList();
      flushParagraph();
    } else {
      closeList();
      paragraph.push(line);
    }
  }

  if (codeBlock !== null) {
    out.push(`<pre><code>${codeBlock.join("\n")}</code></pre>`);
    codeBlock = null;
  }

  closeList();
  flushParagraph();
  return out.join("");
}

function markdownInline(textarea: HTMLTextAreaElement, before: string, after = before): void {
  const { selectionStart, selectionEnd, value } = textarea;
  const selected = value.slice(selectionStart, selectionEnd);
  textarea.setRangeText(before + selected + after, selectionStart, selectionEnd, "end");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function markdownPrefixLine(textarea: HTMLTextAreaElement, prefix: string): void {
  const start = textarea.selectionStart;
  const lineStart = textarea.value.lastIndexOf("\n", start - 1) + 1;
  textarea.setRangeText(prefix, lineStart, lineStart, "end");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function markdownBlock(textarea: HTMLTextAreaElement, before: string, after: string): void {
  const { selectionStart, selectionEnd, value } = textarea;
  const selected = value.slice(selectionStart, selectionEnd) || "código";
  textarea.setRangeText(before + selected + after, selectionStart, selectionEnd, "end");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function markdownInsert(textarea: HTMLTextAreaElement, text: string): void {
  const { selectionStart, selectionEnd } = textarea;
  textarea.setRangeText(text, selectionStart, selectionEnd, "end");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function createMarkdownToolbar(textarea: HTMLTextAreaElement): HTMLElement {
  const toolbar = document.createElement("div");
  toolbar.className = "view-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Ferramentas de Markdown");

  const tools: Array<{ label: string; icon: string; action: () => void } | null> = [
    { label: "Negrito (Ctrl+B)", icon: `<path d="M6 4h8a4 4 0 0 1 0 8H6z"/><path d="M6 12h9a4 4 0 0 1 0 8H6z"/>`, action: () => markdownInline(textarea, "**") },
    { label: "Itálico (Ctrl+I)", icon: `<path d="M19 4h-9M14 20H5M15 4 9 20"/>`, action: () => markdownInline(textarea, "*") },
    { label: "Riscado (Ctrl+Shift+X)", icon: `<path d="M6 12h12"/><path d="M8 7c0-2 1.5-3 4-3s4 1 4 3M8 17c0 2 1.5 3 4 3s4-1 4-3"/>`, action: () => markdownInline(textarea, "~~") },
    { label: "Marca-texto", icon: `<path d="m9 11-6 6v3h3l6-6M13 7l4 4M7 11l6-6 6 6-6 6z"/>`, action: () => markdownInline(textarea, "==") },
    { label: "Título", icon: `<path d="M6 4v16M18 4v16M6 12h12"/>`, action: () => markdownPrefixLine(textarea, "## ") },
    null,
    { label: "Lista", icon: `<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>`, action: () => markdownPrefixLine(textarea, "- ") },
    { label: "Lista numerada", icon: `<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M4 14h2l-2 4h2"/>`, action: () => markdownPrefixLine(textarea, "1. ") },
    { label: "Lista de tarefas", icon: `<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m5 8 1.5 1.5L9 7"/><path d="M13 8h8M13 16h8M3 16h6"/>`, action: () => markdownPrefixLine(textarea, "- [ ] ") },
    { label: "Citação", icon: `<path d="M6 17h3l2-4V7H5v6h3zM16 17h3l2-4V7h-6v6h3z"/>`, action: () => markdownPrefixLine(textarea, "> ") },
    null,
    { label: "Código inline", icon: `<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>`, action: () => markdownInline(textarea, "`") },
    { label: "Bloco de código", icon: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 10 2 2-2 2M13 14h2"/>`, action: () => markdownBlock(textarea, "\n```\n", "\n```\n") },
    { label: "Comentário", icon: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`, action: () => markdownInline(textarea, "<!-- ", " -->") },
    { label: "Link", icon: `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`, action: () => markdownInline(textarea, "[", "](url)") },
    { label: "Tabela", icon: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16M15 4v16"/>`, action: () => markdownInsert(textarea, "\n| Coluna 1 | Coluna 2 |\n| --- | --- |\n| Texto | Texto |\n") },
    { label: "Alerta", icon: `<path d="M12 8v5M12 17h.01"/><path d="M10.3 3.8 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/>`, action: () => markdownInsert(textarea, "\n> [!NOTE]\n> Texto do alerta\n") },
    { label: "Separador", icon: `<path d="M5 12h14"/>`, action: () => markdownInsert(textarea, "\n---\n") },
  ];

  tools.forEach((tool) => {
    if (!tool) {
      const separator = document.createElement("span");
      separator.className = "view-toolbar-sep";
      separator.setAttribute("aria-hidden", "true");
      toolbar.append(separator);
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "view-toolbar-button";
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tool.icon}</svg>`;
    button.setAttribute("aria-label", tool.label);
    button.title = tool.label;
    button.addEventListener("click", tool.action);
    toolbar.append(button);
  });

  textarea.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "b" && !event.shiftKey) {
        event.preventDefault();
        markdownInline(textarea, "**");
        return;
      }
      if (key === "i" && !event.shiftKey) {
        event.preventDefault();
        markdownInline(textarea, "*");
        return;
      }
      if (key === "x" && event.shiftKey) {
        event.preventDefault();
        markdownInline(textarea, "~~");
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const { selectionStart, selectionEnd, value } = textarea;
      if (selectionStart !== selectionEnd) return;
      const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
      const line = value.slice(lineStart, selectionStart);
      const match = line.match(/^(\s*)([-*]|\d+\.)\s+(\[[ xX]\]\s+)?/);
      if (!match) return;
      const [, indent = "", marker = "", task = ""] = match;
      const content = line.slice(match[0].length);
      event.preventDefault();
      if (content.trim() === "") {
        textarea.setRangeText("", lineStart, selectionStart, "end");
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
      const nextMarker = /^\d+\./.test(marker) ? `${parseInt(marker, 10) + 1}.` : marker;
      const prefix = `${indent}${nextMarker} ${task ? "[ ] " : ""}`;
      textarea.setRangeText(`\n${prefix}`, selectionStart, selectionEnd, "end");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    if (event.key === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      const { selectionStart, value } = textarea;
      const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
      if (event.shiftKey) {
        if (value.slice(lineStart, lineStart + 2) === "  ") {
          textarea.setRangeText("", lineStart, lineStart + 2, "end");
          textarea.dispatchEvent(new Event("input", { bubbles: true }));
        }
      } else {
        textarea.setRangeText("  ", lineStart, lineStart, "end");
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  });

  return toolbar;
}

function openViewModal(prompt: Prompt): void {
  const dialog = queryElement<HTMLDialogElement>("#view-modal");
  const body = queryElement<HTMLElement>("#view-modal-body");
  const title = queryElement<HTMLElement>("#view-modal-title");
  title.textContent = prompt.title;
  body.innerHTML = "";
  const split = document.createElement("div");
  split.className = "view-split";
  const editorWrap = document.createElement("div");
  editorWrap.className = "view-editor-wrap";
  const textarea = document.createElement("textarea");
  textarea.className = "view-modal-editor";
  textarea.id = "view-editor";
  textarea.value = prompt.content;
  textarea.spellcheck = false;
  textarea.readOnly = false;
  textarea.autocomplete = "off";
  textarea.autocapitalize = "none";
  textarea.setAttribute("aria-label", `Editar conteúdo do prompt ${prompt.title}`);
  editorWrap.append(textarea);
  const previewWrap = document.createElement("div");
  previewWrap.className = "view-preview-wrap";
  previewWrap.id = "view-preview-wrap";
  const resizer = document.createElement("div");
  resizer.className = "view-resizer";
  resizer.setAttribute("role", "separator");
  resizer.setAttribute("aria-label", "Ajustar largura das colunas");
  resizer.title = "Arraste para redimensionar as colunas";
  resizer.setAttribute("aria-valuenow", "50");
  resizer.setAttribute("aria-valuemin", "25");
  resizer.setAttribute("aria-valuemax", "75");
  resizer.tabIndex = 0;
  split.append(editorWrap, resizer, previewWrap);
  const toolbar = createMarkdownToolbar(textarea);
  body.append(toolbar, split);

  let isResizing = false;
  let startX = 0;
  let startPercent = 50;

  let syncingScroll = false;

  function renderPreview(): void {
    const previous = previewWrap.querySelector<HTMLElement>(".view-preview-content");
    const ratio = previous && previous.scrollHeight > previous.clientHeight
      ? previous.scrollTop / (previous.scrollHeight - previous.clientHeight)
      : 0;
    previewWrap.innerHTML = `<div class="view-preview-content">${renderMarkdown(textarea.value)}</div>`;
    const preview = previewWrap.querySelector<HTMLElement>(".view-preview-content");
    if (preview && ratio > 0) {
      preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight);
    }
  }

  function syncScroll(source: HTMLElement, target: HTMLElement | null): void {
    if (syncingScroll || !target) return;
    const sourceMax = source.scrollHeight - source.clientHeight;
    const targetMax = target.scrollHeight - target.clientHeight;
    if (sourceMax <= 0 || targetMax <= 0) return;
    const ratio = source.scrollTop / sourceMax;
    syncingScroll = true;
    target.scrollTop = ratio * targetMax;
    window.requestAnimationFrame(() => {
      syncingScroll = false;
    });
  }

  textarea.addEventListener("scroll", () => {
    syncScroll(textarea, previewWrap.querySelector<HTMLElement>(".view-preview-content"));
  });

  previewWrap.addEventListener(
    "scroll",
    (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.classList.contains("view-preview-content")) {
        syncScroll(target, textarea);
      }
    },
    true,
  );

  textarea.addEventListener("input", renderPreview);
  renderPreview();
  textarea.focus();
  textarea.scrollTop = 0;
  dialog.showModal();
  dialog.focus({ preventScroll: true });

  const setSplit = (percent: number) => {
    const clamped = Math.min(Math.max(percent, 25), 75);
    split!.style.gridTemplateColumns = `${clamped}% auto ${100 - clamped}%`;
    resizer!.setAttribute("aria-valuenow", String(clamped));
  };
  setSplit(50);

  const onMouseMove = (e: MouseEvent) => {
    if (!isResizing) return;
    const dx = e.clientX - startX;
    const rect = split!.getBoundingClientRect();
    const newPercent = startPercent + (dx / rect.width) * 100;
    setSplit(newPercent);
  };

  const onMouseUp = () => {
    isResizing = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  };

  resizer!.addEventListener("mousedown", (e) => {
    isResizing = true;
    startX = e.clientX;
    startPercent = parseFloat(resizer!.getAttribute("aria-valuenow")!) || 50;
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  });

  resizer!.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") setSplit(startPercent - 2);
    else if (e.key === "ArrowRight") setSplit(startPercent + 2);
  });

  const saveButton = queryElement<HTMLButtonElement>("#view-save-button");
  if (saveButton) {
    saveButton.replaceWith(saveButton.cloneNode(true));
    const freshSaveButton = queryElement<HTMLButtonElement>("#view-save-button");
    freshSaveButton.disabled = false;
    freshSaveButton.textContent = "Salvar alterações";
    freshSaveButton.addEventListener("click", async () => {
      const saveBtn = queryElement<HTMLButtonElement>("#view-save-button");
      saveBtn.disabled = true;
      saveBtn.textContent = "Salvando…";
      try {
        await apiRequest<{ item: Prompt }>(`/api/prompts/${encodeURIComponent(prompt.id)}`, {
          method: "PATCH",
          body: {
            title: prompt.title,
            description: prompt.description,
            category: prompt.category,
            content: textarea.value,
            confirmDuplicates: true,
          },
        });
        showToast(toast, "Prompt salvo com sucesso.");
        await loadPrompts(true);
        dialog.close();
      } catch (error) {
        showToast(toast, error instanceof Error ? error.message : "Falha ao salvar.", "error");
        saveBtn.disabled = false;
        saveBtn.textContent = "Salvar alterações";
      }
    });
  }
}

async function deletePrompt(prompt: Prompt, button: HTMLButtonElement): Promise<void> {
  const confirmed = await confirmAction({
    title: "Mover prompt para a lixeira?",
    message: `“${prompt.title}” será movido para a lixeira. O administrador poderá restaurá-lo nos próximos 30 dias; após esse prazo, será apagado automaticamente e permanentemente.`,
    confirmLabel: "Mover para a lixeira",
    tone: "danger",
  });
  if (!confirmed) return;
  button.disabled = true;
  try {
    await apiRequest<{ changed: boolean }>(`/api/prompts/${encodeURIComponent(prompt.id)}`, {
      method: "DELETE",
    });
    showToast(toast, "Prompt movido para a lixeira.");
    await Promise.all([loadPrompts(true), loadSummary(), loadFacets()]);
    feedback.focus({ preventScroll: true });
  } catch (error) {
    showToast(toast, error instanceof Error ? error.message : "Falha ao excluir.", "error");
    button.disabled = false;
  }
}

function editPromptPayload() {
  const data = new FormData(editForm);
  return {
    title: data.get("title"),
    description: data.get("description") ?? "",
    content: data.get("content"),
    category: data.get("category"),
  };
}

function openEditDialog(prompt: Prompt, trigger: HTMLButtonElement): void {
  editingPrompt = prompt;
  editTrigger = trigger;
  editTitleField.value = prompt.title;
  editCategoryField.value = prompt.category;
  editDescriptionField.value = prompt.description;
  editContentField.value = prompt.content;
  editContentCount.textContent = String(prompt.content.length);
  editRequiredFields.forEach((field) => field.setAttribute("aria-invalid", "false"));
  editFormError.hidden = true;
  setEditSubmitting(false);
  editDialog.showModal();
  editTitleField.focus();
}

interface VersionSummary {
  version: number;
  title: string;
  category: string;
  createdAt: number;
  replacedAt: number;
}

interface VersionDetail extends VersionSummary {
  description: string;
  content: string;
  tags: string[];
}

async function openHistoryDialog(prompt: Prompt, trigger: HTMLButtonElement): Promise<void> {
  historyPrompt = prompt;
  historyTrigger = trigger;
  const sequence = ++historySequence;
  historyList.replaceChildren();
  historyList.setAttribute("aria-busy", "true");
  historyPreview.hidden = true;
  historyPreview.replaceChildren();
  historyFeedback.textContent = "Carregando histórico…";
  historyDialog.showModal();
  queryElement<HTMLButtonElement>("#close-history-dialog").focus();
  try {
    const { items } = await apiRequest<{ items: VersionSummary[] }>(
      `/api/prompts/${encodeURIComponent(prompt.id)}/versions`,
    );
    if (sequence !== historySequence) return;
    if (items.length === 0) {
      historyFeedback.textContent = "Este prompt ainda não foi editado; não há versões anteriores.";
      return;
    }
    historyFeedback.textContent = `${items.length} versão(ões) anterior(es). Selecione uma para ver o conteúdo.`;
    items.forEach((item) => {
      const entry = element<HTMLLIElement>("li");
      const button = element<HTMLButtonElement>("button", "history-item");
      button.type = "button";
      button.append(
        element<HTMLSpanElement>("span", "history-version", `Versão ${item.version}`),
        element<HTMLSpanElement>("span", "history-title", `${item.title} · ${item.category}`),
        element<HTMLSpanElement>("span", "history-date", `Substituída em ${formatDate(item.replacedAt)}`),
      );
      button.addEventListener("click", () => void showVersion(item.version, button));
      entry.append(button);
      historyList.append(entry);
    });
  } catch (error) {
    if (sequence !== historySequence) return;
    historyFeedback.textContent = error instanceof Error ? error.message : "Não foi possível carregar o histórico.";
  } finally {
    if (sequence === historySequence) historyList.removeAttribute("aria-busy");
  }
}

async function showVersion(version: number, button: HTMLButtonElement): Promise<void> {
  const prompt = historyPrompt;
  if (!prompt) return;
  const sequence = historySequence;
  const request = ++versionSequence;
  historyList.querySelectorAll(".history-item").forEach((item) => item.removeAttribute("aria-current"));
  button.setAttribute("aria-current", "true");
  historyFeedback.textContent = `Carregando a versão ${version}…`;
  try {
    const { item } = await apiRequest<{ item: VersionDetail }>(
      `/api/prompts/${encodeURIComponent(prompt.id)}/versions/${version}`,
    );
    if (sequence !== historySequence || request !== versionSequence) return;
    historyFeedback.textContent = `Versão ${version} em exibição abaixo da lista.`;
    const heading = element<HTMLElement>("h3", undefined, `Versão ${item.version}: ${item.title}`);
    heading.tabIndex = -1;
    const meta = element<HTMLElement>(
      "p",
      "history-meta",
      `${item.category} · ${item.tags.join(", ") || "sem tags"} · válida de ${formatDate(item.createdAt)} a ${formatDate(item.replacedAt)}`,
    );
    const description = element<HTMLElement>("p", "history-meta", item.description || "Sem descrição.");
    const content = element<HTMLPreElement>("pre", "history-content", item.content);
    const restoreButton = element<HTMLButtonElement>("button", "button button-primary", "Restaurar esta versão");
    restoreButton.type = "button";
    restoreButton.addEventListener("click", () => void restoreVersion(prompt, item, restoreButton));
    historyPreview.replaceChildren(heading, meta, description, content, restoreButton);
    historyPreview.hidden = false;
    heading.focus();
  } catch (error) {
    if (sequence !== historySequence || request !== versionSequence) return;
    historyFeedback.textContent = error instanceof Error ? error.message : "Não foi possível abrir a versão.";
  }
}

async function restoreVersion(prompt: Prompt, version: VersionDetail, button: HTMLButtonElement): Promise<void> {
  const confirmed = await confirmAction({
    title: "Restaurar esta versão?",
    message: `O conteúdo atual de “${prompt.title}” vira uma nova versão no histórico e a versão ${version.version} volta a valer.`,
    confirmLabel: "Restaurar versão",
  });
  if (!confirmed) return;
  button.disabled = true;
  try {
    await apiRequest<{ item: Prompt }>(
      `/api/prompts/${encodeURIComponent(prompt.id)}/versions/${version.version}/restore`,
      { method: "POST" },
    );
    showToast(toast, `Versão ${version.version} restaurada.`);
    if (historyDialog.open) historyDialog.close();
    await Promise.all([loadPrompts(true), loadSummary(), loadFacets()]);
  } catch (error) {
    button.disabled = false;
    const message = error instanceof Error ? error.message : "Falha ao restaurar a versão.";
    if (historyDialog.open) {
      historyFeedback.textContent = message;
      button.focus();
    } else {
      showToast(toast, message, "error");
    }
  }
}

function closeEditDialog(): void {
  if (editDialog.open) editDialog.close();
}

function setEditSubmitting(active: boolean, label = "Verificar e salvar"): void {
  saveEditButton.disabled = active;
  closeEditButton.disabled = active;
  cancelEditButton.disabled = active;
  saveEditButton.textContent = active ? label : "Verificar e salvar";
}

async function updateEditedPrompt(confirmDuplicates: boolean): Promise<void> {
  const prompt = editingPrompt;
  if (!prompt) return;

  closeDuplicateDialog();
  setEditSubmitting(true, "Salvando…");
  editFormError.hidden = true;
  try {
    const updated = await apiRequest<{
      item: Prompt;
      duplicateCheck: DuplicateCheckResult;
      tagging: { tags: string[]; source: "deepseek" | "fallback" };
    }>(`/api/prompts/${encodeURIComponent(prompt.id)}`, {
      method: "PATCH",
      body: { ...editPromptPayload(), confirmDuplicates },
    });

    closeEditDialog();
    showToast(
      toast,
      updated.tagging.source === "deepseek"
        ? "Prompt atualizado e tags recalculadas."
        : "Prompt atualizado com tags de fallback.",
    );
    await Promise.all([loadPrompts(true), loadSummary(), loadFacets()]);
    libraryTitle.focus({ preventScroll: true });
  } catch (error) {
    const duplicateCheck = duplicateCheckFromError(error);
    if (duplicateCheck) {
      editFormError.hidden = true;
      renderDuplicates(duplicateCheck, {
        operation: "edição",
        onConfirm: () => void updateEditedPrompt(true),
        onUnavailable: () => void updateEditedPrompt(false),
        returnFocus: editContentField,
      });
      return;
    }
    editFormError.textContent = error instanceof Error ? error.message : "Não foi possível atualizar o prompt.";
    editFormError.hidden = false;
    editFormError.focus({ preventScroll: true });
  } finally {
    setEditSubmitting(false);
  }
}

async function loadPrompts(reset = false): Promise<void> {
  const sequence = ++requestSequence;
  if (loading) {
    pendingReload = true;
    return;
  }
  loading = true;
  const query = searchInput.value.trim();
  const semanticSearch = query.length >= 3;
  const filters = activeFilters();
  const filterSuffix = describeFilters(filters);

  if (reset) {
    prompts = [];
    nextCursor = null;
    renderLoading();
  }
  promptList.setAttribute("aria-busy", "true");
  feedback.textContent = semanticSearch
    ? "Pesquisando por significado com Jev…"
    : reset
      ? "Carregando prompts…"
      : "Carregando mais prompts…";
  loadMoreButton.hidden = true;

  try {
    if (semanticSearch) {
      const result = await apiRequest<SmartSearchResult>("/api/prompts/search", {
        method: "POST",
        body: { query, ...filters },
      });
      if (sequence !== requestSequence) return;
      prompts = result.items;
      relevance = new Map(
        (result.matches ?? []).map((match) => [match.id, { score: match.score, source: match.source }]),
      );
      nextCursor = null;
      renderPrompts();
      feedback.textContent = result.mode === "semantic"
        ? `${prompts.length} prompt(s) relacionado(s) para “${query}”${filterSuffix}.`
        : `${prompts.length} resultado(s) textual(is) para “${query}”${filterSuffix}. Jev indisponível no momento.`;
      return;
    }

    const params = new URLSearchParams({ limit: "12" });
    if (query) params.set("q", query);
    if (filters.category) params.set("category", filters.category);
    if (filters.tag) params.set("tag", filters.tag);
    if (!reset && nextCursor) params.set("cursor", nextCursor);
    const result = await apiRequest<{ items: Prompt[]; nextCursor: string | null }>(
      `/api/prompts?${params.toString()}`,
    );
    if (sequence !== requestSequence) return;
    const previousIds = new Set(prompts.map((item) => item.id));
    const newItems = reset ? result.items : result.items.filter((item) => !previousIds.has(item.id));
    prompts = uniquePrompts(reset ? newItems : [...prompts, ...newItems]);
    relevance = new Map();
    nextCursor = result.nextCursor;
    renderPrompts();
    feedback.textContent = `${prompts.length} prompt(s) exibido(s)${query ? ` para “${query}”` : ""}${filterSuffix}.`;
    loadMoreButton.hidden = !nextCursor;
  } catch (error) {
    if (sequence !== requestSequence) return;
    promptList.replaceChildren();
    const state = element<HTMLElement>("div", "error-state");
    state.append(
      element<HTMLElement>("h3", undefined, "Não foi possível carregar"),
      element<HTMLElement>("p", undefined, error instanceof Error ? error.message : "Tente novamente."),
    );
    const retry = element<HTMLButtonElement>("button", "button button-secondary", "Tentar novamente");
    retry.type = "button";
    retry.addEventListener("click", async () => {
      await loadPrompts(true);
      feedback.focus({ preventScroll: true });
    });
    state.append(retry);
    promptList.append(state);
    feedback.textContent = "A biblioteca está indisponível no momento.";
    feedback.focus({ preventScroll: true });
  } finally {
    loading = false;
    promptList.setAttribute("aria-busy", "false");
    if (pendingReload) {
      pendingReload = false;
      void loadPrompts(true);
    }
  }
}

interface LibraryFilters {
  category?: string;
  tag?: string;
}

function activeFilters(): LibraryFilters {
  const filters: LibraryFilters = {};
  if (categoryFilter.value) filters.category = categoryFilter.value;
  if (tagFilter.value) filters.tag = tagFilter.value;
  return filters;
}

function describeFilters(filters: LibraryFilters): string {
  const parts: string[] = [];
  if (filters.category) parts.push(`categoria “${filters.category}”`);
  if (filters.tag) parts.push(`tag “${filters.tag}”`);
  return parts.length > 0 ? ` em ${parts.join(" e ")}` : "";
}

function fillFilterOptions(select: HTMLSelectElement, facets: PromptFacet[]): void {
  const selected = select.value;
  const options = [new Option("Todas", "")];
  facets.forEach((facet) => options.push(new Option(`${facet.name} (${facet.count})`, facet.name)));
  // Mantém a seleção atual mesmo que ela tenha saído do topo das facetas.
  if (selected && !facets.some((facet) => facet.name === selected)) {
    options.push(new Option(selected, selected));
  }
  select.replaceChildren(...options);
  select.value = selected;
}

function updateClearFiltersButton(): void {
  clearFiltersButton.hidden = !categoryFilter.value && !tagFilter.value;
}

async function loadFacets(): Promise<void> {
  try {
    const facets = await apiRequest<{ categories: PromptFacet[]; tags: PromptFacet[] }>("/api/prompts/facets");
    fillFilterOptions(categoryFilter, facets.categories);
    fillFilterOptions(tagFilter, facets.tags);
  } catch {
    // Sem facetas, os filtros ficam só com “Todas” e a biblioteca continua funcionando.
  }
}

async function loadSummary(): Promise<void> {
  try {
    const stats = await apiRequest<{ active: number; categories: number }>("/api/prompts/summary");
    queryElement<HTMLElement>("#total-prompts").textContent = String(stats.active);
    queryElement<HTMLElement>("#total-categories").textContent = String(stats.categories);
    queryElement<HTMLElement>("#library-status").textContent = "Conectado ao Turso";
  } catch {
    queryElement<HTMLElement>("#total-prompts").textContent = "—";
    queryElement<HTMLElement>("#total-categories").textContent = "—";
    queryElement<HTMLElement>("#library-status").textContent = "Banco indisponível";
  }
}

loadMoreButton.addEventListener("click", async () => {
  await loadPrompts(false);
  feedback.focus({ preventScroll: true });
});

for (const select of [categoryFilter, tagFilter]) {
  select.addEventListener("change", () => {
    updateClearFiltersButton();
    void loadPrompts(true);
  });
}

clearFiltersButton.addEventListener("click", () => {
  categoryFilter.value = "";
  tagFilter.value = "";
  updateClearFiltersButton();
  void loadPrompts(true);
  categoryFilter.focus();
});

let searchTimeout = 0;
searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimeout);
  searchTimeout = window.setTimeout(() => void loadPrompts(true), 400);
});

contentField.addEventListener("input", () => {
  queryElement<HTMLElement>("#content-count").textContent = String(contentField.value.length);
});

function promptPayload(): Record<string, unknown> {
  const data = new FormData(form);
  return {
    title: data.get("title"),
    description: data.get("description") ?? "",
    content: data.get("content"),
    category: data.get("category"),
  };
}

function setSubmitting(active: boolean, label = "Verificar e cadastrar"): void {
  submitButton.disabled = active;
  submitButton.textContent = active ? "Verificando…" : label;
}

function closeDuplicateDialog(): void {
  if (duplicateDialog.open) duplicateDialog.close();
}

function openDuplicateDialog(
  title: string,
  message: string,
  kind: string,
  returnFocus: HTMLElement = submitButton,
): void {
  duplicateDialogReturnFocus = returnFocus;
  duplicateDialogTitle.textContent = title;
  duplicateDialogMessage.textContent = message;
  duplicateDialog.dataset.kind = kind;
  duplicateDialogList.replaceChildren();
  duplicateDialogActions.replaceChildren();
  if (!duplicateDialog.open) duplicateDialog.showModal();
}

function duplicateCandidate(prompt: Prompt, probability: number | undefined, rank: number): HTMLElement {
  const percentage = (probability ?? 1) * 100;
  const percentageLabel = `${percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
  const row = element<HTMLElement>("div", "duplicate-candidate");
  row.dataset.level = probability === undefined || percentage >= 90 ? "high" : "medium";

  const main = element<HTMLElement>("div", "duplicate-candidate-main");
  const heading = element<HTMLElement>("div", "duplicate-candidate-heading");
  heading.append(
    element<HTMLSpanElement>("span", "duplicate-rank", String(rank)),
    element<HTMLElement>("strong", undefined, prompt.title),
  );

  const meta = element<HTMLElement>("div", "duplicate-candidate-meta");
  meta.append(
    element<HTMLSpanElement>("span", undefined, prompt.category),
    element<HTMLElement>("strong", undefined, percentageLabel),
  );

  const meter = element<HTMLDivElement>("div", "similarity-meter");
  meter.setAttribute("role", "progressbar");
  meter.setAttribute("aria-label", `Probabilidade de correspondência com ${prompt.title}`);
  meter.setAttribute("aria-valuemin", "0");
  meter.setAttribute("aria-valuemax", "100");
  meter.setAttribute("aria-valuenow", String(percentage));
  const fill = element<HTMLSpanElement>("span", "similarity-meter-fill");
  fill.style.width = `${percentage}%`;
  meter.append(fill);

  const caption = element<HTMLElement>(
    "span",
    "similarity-caption",
    probability === undefined ? "Correspondência exata no conteúdo" : "Probabilidade de correspondência",
  );
  main.append(heading, meta, meter, caption);

  const copy = element<HTMLButtonElement>("button", "action-button");
  copy.type = "button";
  copy.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
  copy.setAttribute("aria-label", `Copiar prompt existente ${prompt.title}`);
  copy.title = "Copiar prompt existente";
  copy.addEventListener("click", () => void copyPrompt(prompt, copy));
  row.append(main, copy);
  return row;
}

function duplicateCheckFromError(error: unknown): DuplicateCheckResult | null {
  if (!(error instanceof ApiRequestError)) return null;
  const duplicateCheck = error.payload.duplicateCheck;
  return isDuplicateCheckResult(duplicateCheck) && duplicateCheck.hasConflicts
    ? duplicateCheck
    : null;
}

function renderDuplicates(
  result: DuplicateCheckResult,
  options: {
    operation: "cadastro" | "edição";
    onConfirm: () => void;
    onUnavailable: () => void;
    returnFocus: HTMLElement;
  },
): void {
  const isEdit = options.operation === "edição";
  if (result.exact.length > 0) {
    const blockedMessage = isEdit ? "A edição foi bloqueada" : "O cadastro foi bloqueado";
    openDuplicateDialog(
      "Conteúdo já cadastrado",
      `Encontramos outro prompt com conteúdo equivalente após normalizar espaços e maiúsculas. ${blockedMessage}; se o prompt estiver na lixeira, restaure-o pelo painel.`,
      "exact",
      options.returnFocus,
    );
    result.exact.slice(0, 5).forEach((prompt, index) => {
      duplicateDialogList.append(duplicateCandidate(prompt, undefined, index + 1));
    });
    const close = element<HTMLButtonElement>("button", "button button-secondary", "Entendi");
    close.type = "button";
    close.addEventListener("click", closeDuplicateDialog);
    duplicateDialogActions.append(close);
    return;
  }

  if (!result.semantic.available) {
    openDuplicateDialog(
      "Jev temporariamente indisponível",
      `A checagem exata foi concluída, mas a comparação semântica não pôde ser realizada. Você pode ${isEdit ? "salvar a edição" : "cadastrar"} sem essa verificação ou tentar novamente.`,
      "unavailable",
      options.returnFocus,
    );
    const proceed = element<HTMLButtonElement>(
      "button",
      "button button-primary",
      isEdit ? "Salvar sem verificação semântica" : "Cadastrar sem verificação semântica",
    );
    proceed.type = "button";
    proceed.addEventListener("click", options.onUnavailable);
    const cancel = element<HTMLButtonElement>("button", "button button-quiet", "Voltar e revisar");
    cancel.type = "button";
    cancel.addEventListener("click", closeDuplicateDialog);
    duplicateDialogActions.append(proceed, cancel);
    return;
  }

  if (result.semantic.matches.length === 0) {
    closeDuplicateDialog();
    return;
  }

  const matches = [...result.semantic.matches]
    .sort((left, right) => right.probability - left.probability)
    .slice(0, 5);
  const thresholdPercent = (result.semantic.threshold * 100).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  });
  openDuplicateDialog(
    "Encontramos conteúdo semelhante",
    `O Jev encontrou ${matches.length} coincidência(s). As barras mostram a probabilidade de o prompt já existir no acervo. O alerta é exibido para probabilidades iguais ou superiores a ${thresholdPercent}%. Revise antes de ${isEdit ? "salvar a edição" : "cadastrar"}.`,
    "semantic",
    options.returnFocus,
  );
  matches.forEach((match, index) => {
    duplicateDialogList.append(duplicateCandidate(match.prompt, match.probability, index + 1));
  });

  const confirm = element<HTMLButtonElement>(
    "button",
    "button button-primary",
    isEdit ? "Salvar mesmo assim" : "Cadastrar mesmo assim",
  );
  confirm.type = "button";
  confirm.addEventListener("click", options.onConfirm);
  const cancel = element<HTMLButtonElement>("button", "button button-quiet", "Voltar e revisar");
  cancel.type = "button";
  cancel.addEventListener("click", closeDuplicateDialog);
  duplicateDialogActions.append(confirm, cancel);
}

async function createPrompt(confirmDuplicates: boolean): Promise<void> {
  closeDuplicateDialog();
  setSubmitting(true, "Cadastrando…");
  formError.hidden = true;
  try {
    const created = await apiRequest<{
      item: Prompt;
      duplicateCheck: DuplicateCheckResult;
      tagging: { tags: string[]; source: "deepseek" | "fallback" };
    }>("/api/prompts", {
      method: "POST",
      body: { ...promptPayload(), confirmDuplicates },
    });
    form.reset();
    queryElement<HTMLElement>("#content-count").textContent = "0";
    showToast(
      toast,
      created.tagging.source === "deepseek"
        ? `Prompt cadastrado com ${created.tagging.tags.length} tags automáticas.`
        : "Prompt cadastrado com tags de fallback.",
    );
    await Promise.all([loadPrompts(true), loadSummary(), loadFacets()]);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector("#biblioteca")?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
    });
    libraryTitle.focus({ preventScroll: true });
  } catch (error) {
    const duplicateCheck = duplicateCheckFromError(error);
    if (duplicateCheck) {
      formError.hidden = true;
      renderDuplicates(duplicateCheck, {
        operation: "cadastro",
        onConfirm: () => void createPrompt(true),
        onUnavailable: () => void createPrompt(false),
        returnFocus: contentField,
      });
      return;
    }
    formError.textContent = error instanceof Error ? error.message : "Não foi possível cadastrar.";
    formError.hidden = false;
    formError.focus({ preventScroll: true });
  } finally {
    setSubmitting(false);
  }
}

function validateRequiredFields(): boolean {
  let firstInvalid: HTMLInputElement | HTMLTextAreaElement | null = null;
  for (const field of requiredFields) {
    const invalid = !field.checkValidity();
    field.setAttribute("aria-invalid", String(invalid));
    if (invalid && !firstInvalid) firstInvalid = field;
  }
  if (firstInvalid) {
    formError.textContent = "Revise os campos obrigatórios destacados.";
    formError.hidden = false;
    firstInvalid.focus();
    return false;
  }
  return true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  formError.hidden = true;
  closeDuplicateDialog();
  const validRequiredFields = validateRequiredFields();
  if (!validRequiredFields || !form.reportValidity()) return;
  requiredFields.forEach((field) => field.setAttribute("aria-invalid", "false"));

  setSubmitting(true);
  try {
    const result = await apiRequest<DuplicateCheckResult>("/api/prompts/check-duplicate", {
      method: "POST",
      body: promptPayload(),
    });
    renderDuplicates(result, {
      operation: "cadastro",
      onConfirm: () => void createPrompt(true),
      onUnavailable: () => void createPrompt(false),
      returnFocus: contentField,
    });
    if (result.semantic.available && !result.hasConflicts) await createPrompt(false);
  } catch (error) {
    formError.textContent = error instanceof Error ? error.message : "Não foi possível verificar.";
    formError.hidden = false;
    formError.focus({ preventScroll: true });
  } finally {
    setSubmitting(false);
  }
});

form.addEventListener("input", (event) => {
  const field = event.target;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    field.setAttribute("aria-invalid", "false");
  }
  formError.hidden = true;
  closeDuplicateDialog();
});

editForm.addEventListener("input", (event) => {
  const field = event.target;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    field.setAttribute("aria-invalid", "false");
  }
  editFormError.hidden = true;
});

editContentField.addEventListener("input", () => {
  editContentCount.textContent = String(editContentField.value.length);
});

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const prompt = editingPrompt;
  if (!prompt) return;

  closeDuplicateDialog();
  editFormError.hidden = true;
  let firstInvalid: HTMLInputElement | HTMLTextAreaElement | null = null;
  for (const field of editRequiredFields) {
    const invalid = !field.checkValidity();
    field.setAttribute("aria-invalid", String(invalid));
    if (invalid && !firstInvalid) firstInvalid = field;
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }
  if (!editForm.reportValidity()) return;

  setEditSubmitting(true, "Verificando…");
  try {
    const result = await apiRequest<DuplicateCheckResult>("/api/prompts/check-duplicate", {
      method: "POST",
      body: { ...editPromptPayload(), excludePromptId: prompt.id },
    });
    renderDuplicates(result, {
      operation: "edição",
      onConfirm: () => void updateEditedPrompt(true),
      onUnavailable: () => void updateEditedPrompt(false),
      returnFocus: editContentField,
    });
    if (result.semantic.available && !result.hasConflicts) await updateEditedPrompt(false);
  } catch (error) {
    editFormError.textContent = error instanceof Error ? error.message : "Não foi possível verificar duplicidades.";
    editFormError.hidden = false;
    editFormError.focus({ preventScroll: true });
  } finally {
    setEditSubmitting(false);
  }
});

queryElement<HTMLButtonElement>("#close-duplicate-dialog").addEventListener("click", closeDuplicateDialog);
duplicateDialog.addEventListener("click", (event) => {
  if (event.target === duplicateDialog) closeDuplicateDialog();
});
duplicateDialog.addEventListener("close", () => {
  const target = duplicateDialogReturnFocus;
  duplicateDialogReturnFocus = null;
  if (target?.isConnected) target.focus({ preventScroll: true });
  else submitButton.focus({ preventScroll: true });
});

closeEditButton.addEventListener("click", closeEditDialog);
cancelEditButton.addEventListener("click", closeEditDialog);
editDialog.addEventListener("click", (event) => {
  if (event.target === editDialog && !saveEditButton.disabled) closeEditDialog();
});
editDialog.addEventListener("cancel", (event) => {
  if (saveEditButton.disabled) event.preventDefault();
});
editDialog.addEventListener("close", () => {
  const trigger = editTrigger;
  editTrigger = null;
  editingPrompt = null;
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  else libraryTitle.focus({ preventScroll: true });
});

queryElement<HTMLButtonElement>("#close-history-dialog").addEventListener("click", () => historyDialog.close());
historyDialog.addEventListener("click", (event) => {
  if (event.target === historyDialog) historyDialog.close();
});
historyDialog.addEventListener("close", () => {
  historySequence++;
  const trigger = historyTrigger;
  historyTrigger = null;
  historyPrompt = null;
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  else libraryTitle.focus({ preventScroll: true });
});

const viewDialog = queryElement<HTMLDialogElement>("#view-modal");
const closeViewButton = queryElement<HTMLButtonElement>("#close-view-modal");
const viewCopyButton = queryElement<HTMLButtonElement>("#view-copy-button");
const maximizeViewButton = queryElement<HTMLButtonElement>("#maximize-view-modal");

function setViewMaximized(maximized: boolean): void {
  viewDialog.classList.toggle("is-maximized", maximized);
  maximizeViewButton.setAttribute("aria-pressed", String(maximized));
  maximizeViewButton.setAttribute("aria-label", maximized ? "Restaurar tamanho" : "Maximizar");
}

maximizeViewButton.addEventListener("click", () => {
  setViewMaximized(!viewDialog.classList.contains("is-maximized"));
});
viewDialog.addEventListener("close", () => setViewMaximized(false));
closeViewButton.addEventListener("click", () => viewDialog.close());
viewDialog.addEventListener("click", (event) => {
  if (event.target === viewDialog) viewDialog.close();
});
viewCopyButton.addEventListener("click", async () => {
  const body = queryElement<HTMLElement>("#view-modal-body");
  const text = body.innerText;
  try {
    await navigator.clipboard.writeText(text);
    viewCopyButton.textContent = "Copiado";
    window.setTimeout(() => { viewCopyButton.textContent = "Copiar conteúdo"; }, 1_500);
  } catch {
    showToast(toast, "Não foi possível copiar o conteúdo.", "error");
  }
});

const menuButton = queryElement<HTMLButtonElement>("#menu-toggle");
const navigation = queryElement<HTMLElement>("#primary-navigation");
function setMenu(open: boolean): void {
  navigation.dataset.open = String(open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
}
menuButton.addEventListener("click", () => {
  const opening = navigation.dataset.open !== "true";
  setMenu(opening);
  if (opening) navigation.querySelector<HTMLAnchorElement>("a")?.focus();
  else menuButton.focus();
});
navigation.querySelectorAll<HTMLAnchorElement>("a").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      setMenu(false);
      return;
    }
    event.preventDefault();
    setMenu(false);
    const targetId = link.hash.slice(1);
    const section = targetId ? document.getElementById(targetId) : null;
    const heading = section?.querySelector<HTMLElement>("h1,h2") ?? section;
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      section?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
    if (link.hash) window.history.replaceState(null, "", link.hash);
  });
});

document.addEventListener("click", (event) => {
  const target = event.target;
  if (
    navigation.dataset.open === "true" &&
    target instanceof Node &&
    !navigation.contains(target) &&
    !menuButton.contains(target)
  ) {
    setMenu(false);
  }
});

document.addEventListener("keydown", (event) => {
  const firstLink = navigation.querySelector<HTMLAnchorElement>("a");
  if (
    event.key === "Tab" &&
    event.shiftKey &&
    navigation.dataset.open === "true" &&
    document.activeElement === firstLink
  ) {
    event.preventDefault();
    menuButton.focus();
  }
  if (event.key === "Escape" && navigation.dataset.open === "true") {
    setMenu(false);
    menuButton.focus();
  }
});
window.matchMedia("(min-width: 761px)").addEventListener("change", (event) => {
  if (event.matches) setMenu(false);
});

const siteHeader = queryElement<HTMLElement>(".site-header");
const backToTop = queryElement<HTMLButtonElement>("#back-to-top");
let lastScrollY = window.scrollY;
let scrollTicking = false;
window.addEventListener(
  "scroll",
  () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      const current = window.scrollY;
      const menuOpen = navigation.dataset.open === "true";
      if (menuOpen) {
        siteHeader.classList.remove("is-hidden");
      } else if (current <= 10) {
        siteHeader.classList.remove("is-hidden");
      } else if (current > lastScrollY && current > 80) {
        siteHeader.classList.add("is-hidden");
      } else if (current < lastScrollY) {
        siteHeader.classList.remove("is-hidden");
      }
      const showBackToTop = current > 400;
      if (showBackToTop) backToTop.hidden = false;
      backToTop.classList.toggle("is-visible", showBackToTop);
      if (!showBackToTop) backToTop.hidden = true;
      lastScrollY = current;
      scrollTicking = false;
    });
  },
  { passive: true },
);

backToTop.addEventListener("click", () => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
});

queryElement<HTMLElement>("#current-year").textContent = String(new Date().getFullYear());

setupColorControls();

void loadSummary();
void loadFacets();
void loadPrompts(true);

}
