import { describe, expect, test } from "bun:test";
import { createJevClient, JEV_GO_URL, JevUnavailableError } from "../src/prompts/jev";
import type { CreatePromptInput, PromptRecord } from "../src/prompts/types";

const input: CreatePromptInput = {
  title: "Revisão de código",
  description: "Revisão objetiva",
  content: "Revise o código e aponte melhorias.",
  category: "Engenharia",
  tags: ["código"],
};

const candidate: PromptRecord = {
  id: "candidate-id",
  title: "Análise de implementação",
  description: "Qualidade",
  content: "Analise a implementação e sugira melhorias.",
  category: "Engenharia",
  tags: ["qualidade"],
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

describe("cliente Jev para duplicidade", () => {
  test("exige OPENCODE_API_KEY", async () => {
    const client = createJevClient({});
    await expect(client.evaluateSimilarity(input, [candidate])).rejects.toBeInstanceOf(
      JevUnavailableError,
    );
  });

  test("envia perguntas tipadas e normaliza probabilidades", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const fetchImpl = async (requestedUrl: RequestInfo | URL, requestedInit?: RequestInit) => {
      url = String(requestedUrl);
      init = requestedInit;
      return Response.json({
        answers: {
          candidate_1: { type: "noul", noul: 0.91, confidence: 0.87 },
        },
      });
    };
    const client = createJevClient({ apiKey: "test-key", fetchImpl });

    const result = await client.evaluateSimilarity(input, [candidate]);

    expect(url).toBe(JEV_GO_URL);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-key");
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      questions: Record<string, { type: string; instructions: string }>;
    };
    expect(body.model).toBe("jev-1.14");
    expect(body.questions.candidate_1?.type).toBe("noul");
    expect(body.questions.candidate_1?.instructions).toContain("[candidate_1]");
    expect(body.questions.candidate_1?.instructions).toContain("Análise de implementação");
    expect(result.probabilities.candidate_1).toBe(0.91);
    expect(result.confidence.candidate_1).toBe(0.87);
  });

  test("não expõe a chave em erro HTTP", async () => {
    const client = createJevClient({
      apiKey: "test-key",
      fetchImpl: async () => new Response("segredo", { status: 401 }),
    });

    const error = await client.evaluateSimilarity(input, [candidate]).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(JevUnavailableError);
    expect((error as Error).message).toContain("401");
    expect((error as Error).message).not.toContain("test-key");
    expect((error as Error).message).not.toContain("segredo");
  });

  test("rejeita resposta incompleta", async () => {
    const client = createJevClient({
      apiKey: "test-key",
      fetchImpl: async () => Response.json({ answers: {} }),
    });

    await expect(client.evaluateSimilarity(input, [candidate])).rejects.toThrow("Resposta ausente");
  });
});
