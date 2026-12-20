import { contentFingerprint } from "./fingerprint.js";
import type { CreatePromptInput } from "./types.js";

export const TAGGER_MODEL = "deepseek-v4.1-flash";
export const TAGGER_URL = "https://opencode.ai/inference/go/openai/v1/chat/completions";

export interface TagResult {
  tags: string[];
  source: "deepseek" | "fallback";
}

export interface PromptTagger {
  suggest(input: CreatePromptInput, signal?: AbortSignal): Promise<TagResult>;
}

const stopwords = new Set([
  "com", "para", "sobre", "como", "uma", "dos", "das", "que", "não", "sim",
  "seu", "sua", "por", "sem", "mais", "mas", "das", "aos", "the", "and",
]);

function normalizeTag(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();
}

export function fallbackTags(input: CreatePromptInput): string[] {
  const category = normalizeTag(input.category);
  const words = normalizeTag(input.title)
    .split(" ")
    .filter((word) => word.length >= 4 && !stopwords.has(word));
  return [...new Set([category, ...words])].slice(0, 5);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTags(content: string): string[] {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const payload: unknown = JSON.parse(cleaned);
  if (!isRecord(payload) || !Array.isArray(payload.tags)) return [];
  const tags = payload.tags
    .filter((tag): tag is string => typeof tag === "string")
    .map(normalizeTag)
    .filter((tag) => tag.length >= 2 && tag.length <= 24);
  return [...new Set(tags)].slice(0, 8);
}

export function createTagger(options: {
  apiKey?: string | undefined;
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}): PromptTagger {
  return {
    async suggest(input, signal) {
      if (!options.apiKey) return { tags: fallbackTags(input), source: "fallback" };

      const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? 10_000);
      const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const fetchImpl = options.fetchImpl ?? fetch;

      try {
        const response = await fetchImpl(TAGGER_URL, {
          method: "POST",
          signal: requestSignal,
          headers: {
            Authorization: `Bearer ${options.apiKey}`,
            "Content-Type": "application/json",
            "x-opencode-session": `prompt-tagger-${contentFingerprint(input.content).slice(0, 24)}`,
          },
          body: JSON.stringify({
            model: TAGGER_MODEL,
            messages: [
              {
                role: "system",
                content:
                  "Gere de 3 a 6 tags curtas, específicas e em português para classificar o prompt. " +
                  "Use palavras-chave que ajudem a encontrar e relacionar prompts semelhantes. " +
                  "Responda somente um objeto JSON com a propriedade tags, sem markdown.",
              },
              {
                role: "user",
                content: JSON.stringify({
                  title: input.title,
                  description: input.description,
                  category: input.category,
                  content: input.content.slice(0, 8_000),
                }),
              },
            ],
            temperature: 0.2,
            max_tokens: 600,
            response_format: { type: "json_object" },
          }),
        });

        if (!response.ok) return { tags: fallbackTags(input), source: "fallback" };
        const payload: unknown = await response.json();
        if (!isRecord(payload) || !Array.isArray(payload.choices)) {
          return { tags: fallbackTags(input), source: "fallback" };
        }
        const choice = payload.choices[0];
        if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.message.content !== "string") {
          return { tags: fallbackTags(input), source: "fallback" };
        }
        const tags = parseTags(choice.message.content);
        return tags.length >= 2
          ? { tags, source: "deepseek" }
          : { tags: fallbackTags(input), source: "fallback" };
      } catch {
        return { tags: fallbackTags(input), source: "fallback" };
      }
    },
  };
}

export function createTaggerFromEnv(env: NodeJS.ProcessEnv = process.env): PromptTagger {
  return createTagger({ apiKey: env.OPENCODE_API_KEY?.trim() || undefined });
}
