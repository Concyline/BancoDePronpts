import { describe, expect, test } from "bun:test";
import {
  createJevSearcher,
  createSmartSearch,
  JEV_SEARCH_URL,
  SEARCH_MIN_SCORE,
} from "../src/prompts/search";
import type { PromptRecord, PromptRepository } from "../src/prompts/types";

const candidates: PromptRecord[] = [
  {
    id: "java",
    title: "Revisão de Java",
    description: "Qualidade",
    content: "Revise classes Java.",
    category: "Engenharia",
    tags: ["java", "revisão"],
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: "docs",
    title: "Documentação OKF",
    description: "Documentar",
    content: "Crie documentação OKF.",
    category: "Conteúdo",
    tags: ["okf", "documentação"],
    createdAt: 2,
    updatedAt: 2,
    deletedAt: null,
  },
];

describe("pesquisa inteligente com Jev", () => {
  test("consulta o Jev e ordena pela probabilidade", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const fetchImpl = async (requestedUrl: RequestInfo | URL, requestedInit?: RequestInit) => {
      url = String(requestedUrl);
      init = requestedInit;
      return Response.json({
        answers: {
          candidate_1: { type: "noul", noul: 0.96 },
          candidate_2: { type: "noul", noul: 0.22 },
        },
      });
    };
    const searcher = createJevSearcher({ apiKey: "test-key", fetchImpl });

    const result = await searcher.search("revisar código java", candidates);

    expect(url).toBe(JEV_SEARCH_URL);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-key");
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      state: string;
      questions: Record<string, { type: string; instructions: string }>;
    };
    expect(body.model).toBe("jev-1.14");
    expect(body.state).toContain("revisar código java");
    expect(body.state).toContain("java, revisão");
    expect(body.questions.candidate_1?.type).toBe("noul");
    expect(result).toEqual([{ id: "java", score: 0.96, reason: "", source: "jev" }]);
  });

  test("identifica o candidato e a consulta em cada pergunta", async () => {
    let init: RequestInit | undefined;
    const fetchImpl = async (_requestedUrl: RequestInfo | URL, requestedInit?: RequestInit) => {
      init = requestedInit;
      return Response.json({ answers: {} });
    };
    const searcher = createJevSearcher({ apiKey: "test-key", fetchImpl });

    await searcher.search("revisar código java", candidates);

    const body = JSON.parse(String(init?.body)) as {
      questions: Record<string, { instructions: string }>;
    };
    expect(body.questions.candidate_1?.instructions).toContain("[candidate_1]");
    expect(body.questions.candidate_1?.instructions).toContain("Revisão de Java");
    expect(body.questions.candidate_1?.instructions).toContain("revisar código java");
    expect(body.questions.candidate_2?.instructions).toContain("Documentação OKF");
  });

  test("não usa fallback quando o Jev responde sem matches", async () => {
    const searcher = createJevSearcher({
      apiKey: "test-key",
      fetchImpl: async () => Response.json({
        answers: {
          candidate_1: { type: "noul", noul: 0.2 },
          candidate_2: { type: "noul", noul: 0.3 },
        },
      }),
    });
    expect(await searcher.search("assunto inexistente", candidates)).toEqual([]);
  });

  test("mantém correspondência direta de título ou tag mesmo sem aprovação do Jev", async () => {
    const repository = {
      async list(options: { query?: string }) {
        return {
          items: options.query ? [candidates[0]] : [candidates[1]],
          nextCursor: null,
        };
      },
    } as unknown as PromptRepository;
    const smartSearch = createSmartSearch({
      repository,
      searcher: { async search() { return []; } },
    });

    const result = await smartSearch.search("java");

    expect(result.mode).toBe("semantic");
    expect(result.items).toEqual([candidates[0]!]);
    expect(result.relevance.java?.score).toBe(SEARCH_MIN_SCORE);
    expect(result.relevance.java?.source).toBe("lexical");
  });

  test("extrai palavras significativas da frase de busca", async () => {
    const queries: string[] = [];
    const repository = {
      async list(options: { query?: string }) {
        if (options.query) queries.push(options.query);
        return {
          items: options.query?.includes("java") ? [candidates[0]!] : [],
          nextCursor: null,
        };
      },
    } as unknown as PromptRepository;
    const smartSearch = createSmartSearch({
      repository,
      searcher: { async search() { return []; } },
    });

    const result = await smartSearch.search("preciso de um prompt para java");

    expect(queries).toContain("java");
    expect(result.items.map((item) => item.title)).toEqual(["Revisão de Java"]);
  });
});
