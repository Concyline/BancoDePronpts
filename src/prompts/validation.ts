import type { CreatePromptInput } from "./types.js";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function text(value: unknown, label: string, maxLength: number, minLength = 1): string {
  if (typeof value !== "string") {
    throw new ValidationError(`${label} é obrigatório.`);
  }
  const normalized = value.trim();
  if (normalized.length < minLength) {
    throw new ValidationError(`${label} deve ter pelo menos ${minLength} caractere(s).`);
  }
  if (normalized.length > maxLength) {
    throw new ValidationError(`${label} deve ter no máximo ${maxLength} caracteres.`);
  }
  return normalized;
}

export function validatePromptInput(value: unknown): CreatePromptInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ValidationError("Envie um objeto JSON com os campos do prompt.");
  }
  const input = value as Record<string, unknown>;

  const rawTags = input.tags ?? [];
  if (!Array.isArray(rawTags) || rawTags.length > 8) {
    throw new ValidationError("Tags deve ser uma lista com no máximo 8 itens.");
  }
  const tags = [...new Set(rawTags.map((tag) => text(tag, "Tag", 24).toLocaleLowerCase("pt-BR")))];

  return {
    title: text(input.title, "Título", 120, 3),
    description:
      input.description === undefined || input.description === null || input.description === ""
        ? ""
        : text(input.description, "Descrição", 280),
    content: text(input.content, "Conteúdo", 20_000),
    category: text(input.category, "Categoria", 40, 2),
    tags,
  };
}

export function isValidPromptId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
