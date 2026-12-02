import { describe, expect, test } from "bun:test";
import { createTagger, TAGGER_MODEL, TAGGER_URL } from "../src/prompts/tagger";
import type { CreatePromptInput } from "../src/prompts/types";

const input: CreatePromptInput = {
  title: "Criação de documentação",
  description: "Documentar projetos",
  content: "Crie documentação de projeto seguindo as especificações do OKF.",
  category: "Conteúdo",
  tags: [],
};

describe("tags automáticas com DeepSeek", () => {
  test("usa o modelo correto e normaliza as tags", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const fetchImpl = async (requestedUrl: RequestInfo | URL, requestedInit?: RequestInit) => {
      url = String(requestedUrl);
      init = requestedInit;
      return Response.json({
        choices: [{ message: { content: '{"tags":["Documentação de Projeto","OKF","documentação de projeto"]}' } }],
      });
    };
    const tagger = createTagger({ apiKey: "test-key", fetchImpl });

    const result = await tagger.suggest(input);

    expect(url).toBe(TAGGER_URL);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-key");
    expect(new Headers(init?.headers).get("x-opencode-session")).toStartWith("prompt-tagger-");
    const body = JSON.parse(String(init?.body)) as { model: string };
    expect(body.model).toBe(TAGGER_MODEL);
    expect(result).toEqual({
      tags: ["documentação de projeto", "okf"],
      source: "deepseek",
    });
  });

  test("usa fallback sem chave", async () => {
    const tagger = createTagger({});
    const result = await tagger.suggest(input);
    expect(result.source).toBe("fallback");
    expect(result.tags).toContain("conteúdo");
  });

  test("usa fallback em erro HTTP sem expor a chave", async () => {
    const tagger = createTagger({
      apiKey: "test-key",
      fetchImpl: async () => new Response("segredo", { status: 401 }),
    });
    const result = await tagger.suggest(input);
    expect(result.source).toBe("fallback");
    expect(JSON.stringify(result)).not.toContain("test-key");
  });

  test("usa fallback quando o JSON é inválido", async () => {
    const tagger = createTagger({
      apiKey: "test-key",
      fetchImpl: async () => Response.json({ choices: [{ message: { content: "não-json" } }] }),
    });
    const result = await tagger.suggest(input);
    expect(result.source).toBe("fallback");
  });
});
