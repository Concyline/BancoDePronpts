import { createHash } from "node:crypto";

export function normalizePromptContent(content: string): string {
  return content
    .normalize("NFKC")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

export function contentFingerprint(content: string): string {
  return createHash("sha256").update(normalizePromptContent(content), "utf8").digest("hex");
}
