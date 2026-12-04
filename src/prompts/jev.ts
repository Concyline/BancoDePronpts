import type { CreatePromptInput, PromptRecord } from "./types.js";

export const JEV_GO_URL = "https://opencode.ai/inference/go/systemone/v1/systemone";

export interface JevSimilarityResult {
  probabilities: Record<string, number>;
  confidence: Record<string, number>;
}

export interface JevClient {
  evaluateSimilarity(
    input: CreatePromptInput,
    candidates: PromptRecord[],
    signal?: AbortSignal,
  ): Promise<JevSimilarityResult>;
}

export class JevUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JevUnavailableError";
  }
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}…`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function probability(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new JevUnavailableError("O Jev retornou uma probabilidade inválida.");
  }
  return value;
}

export function createJevClient(options: {
  apiKey?: string | undefined;
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}): JevClient {
  return {
    async evaluateSimilarity(input, candidates, signal) {
      if (!options.apiKey) {
        throw new JevUnavailableError("OPENCODE_API_KEY não configurada.");
      }
      if (candidates.length === 0) return { probabilities: {}, confidence: {} };

      // A pergunta identifica o candidato e o prompt proposto. Sem isso o Jev avalia
      // o estado como um todo e devolve a mesma probabilidade para todos os candidatos.
      const questionEntries = candidates.map((candidate, index) => [
        `candidate_${index + 1}`,
        {
          type: "noul",
          instructions:
            `O candidato [candidate_${index + 1}] ("${candidate.title}") é duplicata ou variação do PROMPT PROPOSTO, ` +
            "mesmo que usem nomes de projetos, caminhos, links, palavras, ordem ou exemplos específicos diferentes?",
          criteria: {
            true: "Sim, o candidato segue substancialmente o mesmo roteiro do prompt proposto.",
            false: "Não, o candidato tem objetivo, etapas ou formato de resultado diferentes do prompt proposto.",
          },
        },
      ] as const);

      const state = [
        "PROMPT PROPOSTO",
        `Título: ${input.title}`,
        `Categoria: ${input.category}`,
        `Descrição: ${input.description || "—"}`,
        `Conteúdo: ${truncate(input.content, 6_000)}`,
        "",
        "CANDIDATOS DO ACERVO",
        ...candidates.flatMap((candidate, index) => [
          `[candidate_${index + 1}]`,
          `Título: ${candidate.title}`,
          `Categoria: ${candidate.category}`,
          `Conteúdo: ${truncate(candidate.content, 3_000)}`,
          "",
        ]),
      ].join("\n");

      const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? 8_000);
      const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const fetchImpl = options.fetchImpl ?? fetch;
      const response = await fetchImpl(JEV_GO_URL, {
        method: "POST",
        signal: requestSignal,
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "jev-1.14",
          state,
          questions: Object.fromEntries(questionEntries),
        }),
      });

      if (!response.ok) {
        throw new JevUnavailableError(`O Jev respondeu ${response.status}.`);
      }

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isRecord(payload.answers)) {
        throw new JevUnavailableError("O Jev retornou um formato inesperado.");
      }

      const answers = payload.answers;
      const probabilities: Record<string, number> = Object.create(null) as Record<string, number>;
      const confidence: Record<string, number> = Object.create(null) as Record<string, number>;
      candidates.forEach((_candidate, index) => {
        const key = `candidate_${index + 1}`;
        const answer = answers[key];
        if (!isRecord(answer) || answer.type !== "noul") {
          throw new JevUnavailableError(`Resposta ausente para ${key}.`);
        }
        probabilities[key] = probability(answer.noul);
        if (answer.confidence !== undefined) confidence[key] = probability(answer.confidence);
      });

      return { probabilities, confidence };
    },
  };
}

export function createJevClientFromEnv(env: NodeJS.ProcessEnv = process.env): JevClient {
  return createJevClient({ apiKey: env.OPENCODE_API_KEY?.trim() || undefined });
}
