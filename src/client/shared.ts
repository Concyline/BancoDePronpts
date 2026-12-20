export interface Prompt {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface PromptFacet {
  name: string;
  count: number;
}

export interface AuditEntry {
  id: number;
  promptId: string;
  action: "create" | "update" | "soft_delete" | "restore" | "permanent_delete";
  actor: "public" | "admin" | "system";
  createdAt: number;
  details: Record<string, unknown>;
}

export interface PromptStats {
  active: number;
  trashed: number;
  categories: number;
  lastActionAt: number | null;
}

export interface MassDeletionAlert {
  triggered: boolean;
  count: number;
  threshold: number;
  windowMinutes: number;
  since: number;
}

export interface DuplicateCheckResult {
  exact: Prompt[];
  semantic: {
    available: boolean;
    threshold: number;
    matches: Array<{ prompt: Prompt; probability: number; confidence?: number }>;
    message?: string;
  };
  hasConflicts: boolean;
}

export interface SmartSearchResult {
  items: Prompt[];
  mode: "semantic" | "fallback";
  matches: Array<{ id: string; score: number; source: "jev" | "lexical" }>;
}

export type ApiErrorPayload = {
  error?: string;
  code?: string;
  duplicateCheck?: unknown;
  [key: string]: unknown;
};

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly payload: ApiErrorPayload,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function isDuplicateCheckResult(value: unknown): value is DuplicateCheckResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const semantic = candidate.semantic;
  return Array.isArray(candidate.exact) &&
    typeof candidate.hasConflicts === "boolean" &&
    typeof semantic === "object" &&
    semantic !== null &&
    !Array.isArray(semantic) &&
    typeof (semantic as Record<string, unknown>).available === "boolean" &&
    typeof (semantic as Record<string, unknown>).threshold === "number" &&
    Array.isArray((semantic as Record<string, unknown>).matches);
}

export function queryElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Elemento obrigatório não encontrado: ${selector}`);
  return element;
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; adminKey?: string } = {},
): Promise<T> {
  const headers = new Headers();
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.adminKey) headers.set("Authorization", `Bearer ${options.adminKey}`);

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const details = typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? payload as ApiErrorPayload
      : {};
    throw new ApiRequestError(
      typeof details.error === "string" ? details.error : `Falha na requisição (${response.status}).`,
      response.status,
      details,
    );
  }
  return payload as T;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requireText?: string;
  tone?: "danger" | "default";
}

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const dialog = queryElement<HTMLDialogElement>("#app-confirm-dialog");
  const title = queryElement<HTMLElement>("#app-confirm-title");
  const message = queryElement<HTMLElement>("#app-confirm-message");
  const confirm = queryElement<HTMLButtonElement>("#app-confirm-submit");
  const cancel = queryElement<HTMLButtonElement>("#app-confirm-cancel");
  const close = queryElement<HTMLButtonElement>("#app-confirm-close");
  const textWrapper = queryElement<HTMLElement>("#app-confirm-text-wrapper");
  const phrase = queryElement<HTMLElement>("#app-confirm-phrase");
  const input = queryElement<HTMLInputElement>("#app-confirm-input");
  const inputError = queryElement<HTMLElement>("#app-confirm-input-error");

  title.textContent = options.title;
  message.textContent = options.message;
  confirm.textContent = options.confirmLabel ?? "Confirmar";
  cancel.textContent = options.cancelLabel ?? "Cancelar";
  dialog.dataset.tone = options.tone ?? "default";
  textWrapper.hidden = !options.requireText;
  phrase.textContent = options.requireText ?? "";
  input.value = "";
  inputError.hidden = true;
  confirm.disabled = Boolean(options.requireText);

  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  return new Promise((resolve) => {
    let settled = false;

    function finish(value: boolean): void {
      if (settled) return;
      settled = true;
      confirm.removeEventListener("click", handleConfirm);
      cancel.removeEventListener("click", handleCancel);
      close.removeEventListener("click", handleCancel);
      input.removeEventListener("input", handleInput);
      dialog.removeEventListener("cancel", handleCancelEvent);
      dialog.removeEventListener("click", handleBackdrop);
      if (dialog.open) dialog.close();
      if (trigger?.isConnected && !trigger.hasAttribute("disabled")) trigger.focus();
      resolve(value);
    }

    function handleConfirm(): void {
      if (options.requireText && input.value.trim() !== options.requireText) {
        inputError.hidden = false;
        input.focus();
        return;
      }
      finish(true);
    }

    function handleCancel(): void {
      finish(false);
    }

    function handleCancelEvent(event: Event): void {
      event.preventDefault();
      finish(false);
    }

    function handleBackdrop(event: MouseEvent): void {
      if (event.target === dialog) finish(false);
    }

    function handleInput(): void {
      inputError.hidden = true;
      confirm.disabled = Boolean(options.requireText) && input.value.trim() !== options.requireText;
    }

    confirm.addEventListener("click", handleConfirm);
    cancel.addEventListener("click", handleCancel);
    close.addEventListener("click", handleCancel);
    input.addEventListener("input", handleInput);
    dialog.addEventListener("cancel", handleCancelEvent);
    dialog.addEventListener("click", handleBackdrop);
    dialog.showModal();
    window.setTimeout(() => {
      if (options.requireText) input.focus();
      else cancel.focus();
    }, 0);
  });
}

export function showToast(element: HTMLElement, message: string, tone: "success" | "error" = "success"): void {
  window.clearTimeout(Number(element.dataset.timeout ?? 0));
  element.textContent = "";
  element.dataset.tone = tone;
  element.classList.add("is-visible");
  element.textContent = message;
  const timeout = window.setTimeout(() => {
    element.classList.remove("is-visible");
  }, 4_000);
  element.dataset.timeout = String(timeout);
}

export function setupTheme(button: HTMLButtonElement, storageKey: string): void {
  type Theme = "dark" | "light";
  const root = document.documentElement;
  let currentTheme: Theme = "dark";

  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === "dark" || stored === "light") currentTheme = stored;
    else if (window.matchMedia("(prefers-color-scheme: light)").matches) currentTheme = "light";
  } catch {
    // A preferência continua válida na sessão atual.
  }

  function apply(theme: Theme, persist = false): void {
    currentTheme = theme;
    root.dataset.theme = theme;
    button.setAttribute("aria-pressed", String(theme === "light"));
    button.setAttribute("aria-label", "Tema claro");
    document
      .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#070b18" : "#f8f9fd");
    if (persist) {
      try {
        window.localStorage.setItem(storageKey, theme);
      } catch {
        // Sem persistência local, o tema ainda funciona na sessão.
      }
    }
  }

  apply(currentTheme);
  button.addEventListener("click", () => apply(currentTheme === "dark" ? "light" : "dark", true));
}

const COLOR_STORAGE_KEY = "banco-de-prompts:cores-personalizadas";

function rgbFromHex(hex: string): [number, number, number] {
  const normalized = hex.replace("#", "");
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [red, green, blue] = rgbFromHex(hex);
  return (
    0.2126 * channelLuminance(red) +
    0.7152 * channelLuminance(green) +
    0.0722 * channelLuminance(blue)
  );
}

function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function mix(foreground: string, background: string, amount: number): string {
  const a = rgbFromHex(foreground);
  const b = rgbFromHex(background);
  return toHex([
    Math.round(a[0] * amount + b[0] * (1 - amount)),
    Math.round(a[1] * amount + b[1] * (1 - amount)),
    Math.round(a[2] * amount + b[2] * (1 - amount)),
  ]);
}

function safeTextColor(preferred: string, background: string): string {
  if (contrastRatio(preferred, background) >= 7) return preferred;
  const black = "#000000";
  const white = "#ffffff";
  return contrastRatio(black, background) >= contrastRatio(white, background) ? black : white;
}

function safeBackgroundForText(text: string, background: string): string {
  if (contrastRatio(text, background) >= 7) return background;
  for (let amount = 0.05; amount <= 1; amount += 0.05) {
    const darker = mix(background, "#000000", amount);
    const lighter = mix(background, "#ffffff", amount);
    if (contrastRatio(text, darker) >= 7) return darker;
    if (contrastRatio(text, lighter) >= 7) return lighter;
  }
  return contrastRatio(text, "#000000") >= 7 ? "#000000" : "#ffffff";
}

function safeAccentColor(text: string, background: string): string {
  if (contrastRatio(text, background) >= 3) return text;
  const black = "#000000";
  const white = "#ffffff";
  return contrastRatio(black, background) >= contrastRatio(white, background) ? black : white;
}

function cssColorToHex(value: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  const rgba = trimmed.match(/rgba?\(([^)]+)\)/i);
  if (rgba?.[1]) {
    const channels = rgba[1].split(",").map((part) => Number(part.trim()));
    if (channels.length >= 3 && channels.slice(0, 3).every(Number.isFinite)) {
      return toHex([channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0]);
    }
  }
  return "#101626";
}

export function setupColorControls(): void {
  const textInput = document.querySelector<HTMLInputElement>("#user-text-color");
  const backgroundInput = document.querySelector<HTMLInputElement>("#user-bg-color");
  const resetButton = document.querySelector<HTMLButtonElement>("#reset-colors");
  const warning = document.querySelector<HTMLElement>("#color-contrast-warning");
  if (!textInput || !backgroundInput || !resetButton) return;
  const textControl = textInput;
  const backgroundControl = backgroundInput;
  const root = document.documentElement;
  const textTokens = ["--text", "--text-muted", "--text-subtle"];
  const backgroundTokens = [
    "--background",
    "--background-soft",
    "--surface",
    "--surface-solid",
    "--surface-hover",
    "--header",
  ];
  const accentTokens = [
    "--accent",
    "--accent-strong",
    "--cyan",
    "--green",
    "--danger-text",
    "--warning-text",
    "--success-text",
  ];

  function syncInputs(): void {
    const styles = getComputedStyle(root);
    textControl.value = cssColorToHex(styles.getPropertyValue("--text"));
    backgroundControl.value = cssColorToHex(styles.getPropertyValue("--background"));
  }

  function apply(text: string, background: string, persist = false): void {
    const safeText = safeTextColor(text, background);
    const safeBackground = safeBackgroundForText(safeText, background);
    const accent = safeAccentColor(safeText, safeBackground);
    const accentForeground = safeTextColor(safeBackground, accent);
    const dangerBackground = accent;
    const dangerHover = mix(accent, safeBackground, 0.85);
    const dangerForeground = safeTextColor(safeBackground, dangerHover);
    const adjusted = safeText !== text.toLowerCase() || safeBackground !== background.toLowerCase();

    textTokens.forEach((token) => root.style.setProperty(token, safeText));
    backgroundTokens.forEach((token) => root.style.setProperty(token, safeBackground));
    accentTokens.forEach((token) => root.style.setProperty(token, accent));
    root.style.setProperty("--accent-contrast", accentForeground);
    root.style.setProperty("--focus", accent);
    root.style.setProperty("--border", mix(accent, safeBackground, 0.6));
    root.style.setProperty("--border-strong", mix(accent, safeBackground, 0.85));
    root.style.setProperty("--danger-border", mix(accent, safeBackground, 0.75));
    root.style.setProperty("--danger-soft", mix(accent, safeBackground, 0.08));
    root.style.setProperty("--warning-soft", mix(accent, safeBackground, 0.08));
    root.style.setProperty("--success-soft", mix(accent, safeBackground, 0.08));
    root.style.setProperty("--danger-button", dangerBackground);
    root.style.setProperty("--danger-button-hover", dangerHover);
    root.style.setProperty("--on-danger", dangerForeground);
    root.style.setProperty(
      "--danger-gradient",
      `linear-gradient(90deg, ${mix(accent, safeBackground, 0.9)}, ${mix(accent, safeBackground, 0.7)})`,
    );
    root.style.setProperty(
      "--warning-gradient",
      `linear-gradient(90deg, ${mix(accent, safeBackground, 0.75)}, ${mix(accent, safeBackground, 0.55)})`,
    );
    root.style.setProperty(
      "--success-gradient",
      `linear-gradient(90deg, ${mix(accent, safeBackground, 0.85)}, ${mix(accent, safeBackground, 0.65)})`,
    );
    textControl.value = safeText;
    backgroundControl.value = safeBackground;
    if (warning) {
      warning.hidden = false;
      warning.textContent = adjusted
        ? "A combinação foi ajustada para manter contraste de texto de pelo menos 7:1."
        : "Cores personalizadas aplicadas.";
    }
    if (persist) {
      try {
        window.localStorage.setItem(
          COLOR_STORAGE_KEY,
          JSON.stringify({ text: safeText, background: safeBackground }),
        );
      } catch {
        // A preferência permanece válida apenas nesta sessão.
      }
    }
  }

  function reset(): void {
    [
      ...textTokens,
      ...backgroundTokens,
      ...accentTokens,
      "--accent-contrast",
      "--focus",
      "--border",
      "--border-strong",
      "--danger-border",
      "--danger-soft",
      "--warning-soft",
      "--success-soft",
      "--danger-button",
      "--danger-button-hover",
      "--on-danger",
      "--danger-gradient",
      "--warning-gradient",
      "--success-gradient",
    ].forEach((token) => root.style.removeProperty(token));
    try {
      window.localStorage.removeItem(COLOR_STORAGE_KEY);
    } catch {
      // Sem persistência local, apenas remove os estilos da sessão.
    }
    if (warning) {
      warning.hidden = false;
      warning.textContent = "";
    }
    syncInputs();
  }

  textInput.addEventListener("input", () => apply(textControl.value, backgroundControl.value, true));
  backgroundInput.addEventListener("input", () => apply(textControl.value, backgroundControl.value, true));
  resetButton.addEventListener("click", reset);

  new MutationObserver(syncInputs).observe(root, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  try {
    const stored = window.localStorage.getItem(COLOR_STORAGE_KEY);
    if (stored) {
      const colors = JSON.parse(stored) as { text?: unknown; background?: unknown };
      if (
        typeof colors.text === "string" &&
        typeof colors.background === "string" &&
        /^#[0-9a-f]{6}$/i.test(colors.text) &&
        /^#[0-9a-f]{6}$/i.test(colors.background)
      ) {
        apply(colors.text, colors.background);
      } else {
        syncInputs();
      }
    } else {
      syncInputs();
    }
  } catch {
    syncInputs();
  }
}

export function setupReveal(): void {
  document.documentElement.classList.add("js");
  const elements = document.querySelectorAll<HTMLElement>("[data-reveal]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || !("IntersectionObserver" in window)) {
    elements.forEach((element) => element.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px" },
  );
  elements.forEach((element) => observer.observe(element));
}
