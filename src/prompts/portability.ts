import { contentFingerprint } from "./fingerprint.js";
import { fallbackTags } from "./tagger.js";
import type { CreatePromptInput, PromptRecord, PromptRepository, PromptStatusFilter } from "./types.js";
import { validatePromptInput, ValidationError } from "./validation.js";

export const EXPORT_FORMAT = "banco-de-prompts";
export const EXPORT_VERSION = 1;
/** Teto de segurança da exportação; acima disso, o arquivo deve ser dividido por filtro. */
export const EXPORT_MAX_ITEMS = 5_000;
export const IMPORT_MAX_ITEMS = 200;
export const IMPORT_MAX_BYTES = 2_000_000;

export interface ExportedPrompt {
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  status: PromptStatusFilter;
  count: number;
  items: ExportedPrompt[];
}

export async function collectPrompts(
  repository: PromptRepository,
  status: PromptStatusFilter,
): Promise<PromptRecord[]> {
  const items: PromptRecord[] = [];
  let cursor: string | undefined;
  do {
    const page = await repository.list({ status, limit: 100, cursor });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && items.length < EXPORT_MAX_ITEMS);
  return items.slice(0, EXPORT_MAX_ITEMS);
}

export function toExportFile(prompts: PromptRecord[], status: PromptStatusFilter, now: number): ExportFile {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date(now).toISOString(),
    status,
    count: prompts.length,
    items: prompts.map((prompt) => ({
      title: prompt.title,
      description: prompt.description,
      content: prompt.content,
      category: prompt.category,
      tags: prompt.tags,
      createdAt: prompt.createdAt,
      updatedAt: prompt.updatedAt,
      deletedAt: prompt.deletedAt,
    })),
  };
}

function longestBacktickRun(text: string): number {
  return Math.max(0, ...[...text.matchAll(/`+/g)].map((match) => match[0].length));
}

export function toMarkdown(prompts: PromptRecord[], now: number): string {
  const lines = [
    "# Banco de Prompts — exportação",
    "",
    `Gerado em ${new Date(now).toISOString()} · ${prompts.length} prompt(s).`,
    "",
  ];
  for (const prompt of prompts) {
    // A cerca do bloco é maior que qualquer sequência de crases do conteúdo, para não quebrá-lo.
    const fence = "`".repeat(Math.max(3, longestBacktickRun(prompt.content) + 1));
    lines.push(
      `## ${prompt.title}`,
      "",
      `- **Categoria:** ${prompt.category}`,
      `- **Tags:** ${prompt.tags.length > 0 ? prompt.tags.join(", ") : "—"}`,
      ...(prompt.description ? [`- **Descrição:** ${prompt.description}`] : []),
      ...(prompt.deletedAt !== null ? ["- **Situação:** na lixeira"] : []),
      "",
      fence,
      prompt.content,
      fence,
      "",
    );
  }
  return lines.join("\n");
}

export interface ImportIssue {
  index: number;
  title: string;
  reason: string;
}

export interface ImportPlan {
  ready: Array<{ index: number; input: CreatePromptInput }>;
  skipped: ImportIssue[];
  invalid: ImportIssue[];
}

function itemTitle(value: unknown): string {
  if (typeof value === "object" && value !== null && "title" in value) {
    const title = (value as { title: unknown }).title;
    if (typeof title === "string") return title.slice(0, 120);
  }
  return "(sem título)";
}

/** Valida o arquivo e separa o que pode ser cadastrado do que é duplicado ou inválido. */
export async function planImport(repository: PromptRepository, body: unknown): Promise<ImportPlan> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidationError("Envie o arquivo de exportação do Banco de Prompts.");
  }
  const file = body as Record<string, unknown>;
  if (file.format !== EXPORT_FORMAT || file.version !== EXPORT_VERSION) {
    throw new ValidationError(`Formato não reconhecido. Use um arquivo "${EXPORT_FORMAT}" versão ${EXPORT_VERSION}.`);
  }
  if (!Array.isArray(file.items)) throw new ValidationError("O arquivo não tem a lista de prompts.");
  if (file.items.length === 0) throw new ValidationError("O arquivo não tem prompts.");
  if (file.items.length > IMPORT_MAX_ITEMS) {
    throw new ValidationError(`Importe no máximo ${IMPORT_MAX_ITEMS} prompts por vez.`);
  }

  const plan: ImportPlan = { ready: [], skipped: [], invalid: [] };
  const seen = new Set<string>();
  for (const [index, raw] of file.items.entries()) {
    const title = itemTitle(raw);
    let input: CreatePromptInput;
    try {
      input = validatePromptInput(raw);
    } catch (error) {
      plan.invalid.push({ index, title, reason: error instanceof Error ? error.message : "Item inválido." });
      continue;
    }
    const fingerprint = contentFingerprint(input.content);
    if (seen.has(fingerprint)) {
      plan.skipped.push({ index, title, reason: "Conteúdo repetido dentro do próprio arquivo." });
      continue;
    }
    seen.add(fingerprint);
    const existing = await repository.findByFingerprint(fingerprint);
    if (existing.length > 0) {
      const where = existing[0]?.deletedAt !== null ? " (na lixeira)" : "";
      plan.skipped.push({ index, title, reason: `Já existe no acervo${where}.` });
      continue;
    }
    plan.ready.push({ index, input: { ...input, tags: input.tags.length > 0 ? input.tags : fallbackTags(input) } });
  }
  return plan;
}
