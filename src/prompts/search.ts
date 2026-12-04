import type { PromptRecord, PromptRepository } from "./types.js";

export const JEV_SEARCH_URL = "https://opencode.ai/inference/go/systemone/v1/systemone";
export const SEARCH_MIN_SCORE = 0.72;

export type SearchMatchSource = "jev" | "lexical";

export interface SearchMatch {
  id: string;
  score: number;
  reason: string;
  source: SearchMatchSource;
}

export interface SmartSearchResult {
  items: PromptRecord[];
  relevance: Record<string, SearchMatch>;
  mode: "semantic" | "fallback";
}

export interface JevSearcher {
  search(query: string, candidates: PromptRecord[], signal?: AbortSignal): Promise<SearchMatch[]>;
}

export interface SmartSearch {
  search(query: string): Promise<SmartSearchResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeCandidate(candidate: PromptRecord): string {
  return [
    `Título: ${candidate.title}`,
    `Descrição: ${candidate.description || "—"}`,
    `Categoria: ${candidate.category}`,
    `Tags: ${candidate.tags.join(", ") || "—"}`,
    `Conteúdo: ${candidate.content.slice(0, 800)}`,
  ].join("\n");
}

function parseMatches(payload: unknown, candidates: PromptRecord[]): SearchMatch[] {
  if (!isRecord(payload) || !isRecord(payload.answers)) return [];
  const answers = payload.answers;
  const matches: SearchMatch[] = [];
  candidates.forEach((candidate, index) => {
    const answer = answers[`candidate_${index + 1}`];
    if (!isRecord(answer) || answer.type !== "noul") return;
    const score = answer.noul;
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) return;
    if (score < SEARCH_MIN_SCORE) return;
    matches.push({ id: candidate.id, score, reason: "", source: "jev" });
  });
  return matches.sort((left, right) => right.score - left.score).slice(0, 20);
}

export function createJevSearcher(options: {
  apiKey?: string | undefined;
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}): JevSearcher {
  return {
    async search(query, candidates, signal) {
      if (!options.apiKey || candidates.length === 0) throw new Error("Jev não configurado.");
      // Cada pergunta precisa identificar o candidato e a consulta. Sem isso o Jev avalia
      // o estado como um todo e devolve a mesma nota para todos os candidatos.
      const questions = Object.fromEntries(
        candidates.map((candidate, index) => [
          `candidate_${index + 1}`,
          {
            type: "noul",
            instructions:
              `O candidato [candidate_${index + 1}] ("${candidate.title}") é relevante para a consulta "${query}"?`,
            criteria: {
              true: "Sim, esse candidato ajuda diretamente.",
              false: "Não, esse candidato trata de outro assunto.",
            },
          },
        ]),
      );
      const state = [
        `CONSULTA: ${query}`,
        "",
        "CANDIDATOS",
        ...candidates.flatMap((candidate, index) => [
          `[candidate_${index + 1}]`,
          describeCandidate(candidate),
          "",
        ]),
      ].join("\n");

      const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? 12_000);
      const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const fetchImpl = options.fetchImpl ?? fetch;
      const response = await fetchImpl(JEV_SEARCH_URL, {
        method: "POST",
        signal: requestSignal,
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
          "x-opencode-session": "prompt-search",
        },
        body: JSON.stringify({ model: "jev-1.14", state, questions }),
      });
      if (!response.ok) throw new Error(`Jev respondeu ${response.status}.`);
      return parseMatches(await response.json(), candidates);
    },
  };
}

export function createJevSearcherFromEnv(env: NodeJS.ProcessEnv = process.env): JevSearcher {
  return createJevSearcher({ apiKey: env.OPENCODE_API_KEY?.trim() || undefined });
}

const searchStopwords = new Set([
  "preciso", "quero", "procuro", "encontre", "encontrar", "busco", "buscar",
  "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das", "para", "pra",
  "por", "com", "sem", "sobre", "que", "como", "me", "prompt", "prompts",
]);

function isStrongLexicalMatch(prompt: PromptRecord, terms: string[]): boolean {
  if (terms.length === 0) return false;
  const searchable = [prompt.title, prompt.description, prompt.category, ...prompt.tags]
    .join(" ")
    .toLocaleLowerCase("pt-BR");
  return terms.some((term) => searchable.includes(term));
}

function searchTerms(query: string): string[] {
  return [...new Set(
    query
      .normalize("NFKC")
      .toLocaleLowerCase("pt-BR")
      .split(/[^\p{L}\p{N}-]+/u)
      .map((term) => term.trim())
      .filter((term) => term.length >= 3 && !searchStopwords.has(term)),
  )].slice(0, 6);
}

export function createSmartSearch(options: {
  repository: PromptRepository;
  searcher: JevSearcher;
}): SmartSearch {
  return {
    async search(query) {
      const normalized = query.trim();
      const terms = searchTerms(normalized);
      const lexicalQueries = [...new Set([normalized, ...terms])];
      const [lexicalLists, recent] = await Promise.all([
        Promise.all(
          lexicalQueries.map((term) =>
            options.repository.list({ query: term, limit: 20, status: "active" }),
          ),
        ),
        options.repository.list({ limit: 20, status: "active" }),
      ]);
      const lexicalItems = [
        ...new Map(lexicalLists.flatMap((list) => list.items).map((item) => [item.id, item])).values(),
      ];
      const strongLexicalItems = lexicalItems.filter((item) => isStrongLexicalMatch(item, terms));
      const candidates = [
        ...new Map([...lexicalItems, ...recent.items].map((item) => [item.id, item])).values(),
      ].slice(0, 30);

      if (candidates.length === 0) return { items: [], relevance: {}, mode: "semantic" };

      try {
        const matches = await options.searcher.search(normalized, candidates);
        const combined = new Map<string, SearchMatch>();

        // Correspondências diretas de título, descrição, conteúdo ou tag sempre entram.
        for (const item of strongLexicalItems) {
          combined.set(item.id, { id: item.id, score: SEARCH_MIN_SCORE, reason: "", source: "lexical" });
        }
        // O Jev acrescenta relações semânticas e assume a ordenação quando há score maior.
        for (const match of matches) combined.set(match.id, match);

        const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
        const relevance: Record<string, SearchMatch> = Object.create(null) as Record<string, SearchMatch>;
        const items: PromptRecord[] = [];
        for (const match of [...combined.values()].sort((left, right) => right.score - left.score)) {
          const prompt = byId.get(match.id);
          if (!prompt) continue;
          relevance[match.id] = match;
          items.push(prompt);
          if (items.length === 20) break;
        }
        return { items, relevance, mode: "semantic" };
      } catch {
        return { items: lexicalItems, relevance: {}, mode: "fallback" };
      }
    },
  };
}
