import { afterEach, describe, expect, test } from "bun:test";
import {
  ApiRequestError,
  apiRequest,
  isDuplicateCheckResult,
} from "../src/client/shared";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const duplicateCheck = {
  exact: [],
  semantic: {
    available: true,
    threshold: 0.9,
    matches: [
      {
        prompt: {
          id: "prompt-1",
          title: "Prompt existente",
          description: "",
          content: "Conteúdo existente.",
          category: "Engenharia",
          tags: [],
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
        },
        probability: 0.93,
      },
    ],
  },
  hasConflicts: true,
};

describe("cliente da API", () => {
  test("preserva o duplicateCheck quando a gravação é bloqueada", async () => {
    globalThis.fetch = (async () =>
      Response.json(
        { error: "Revise antes de cadastrar.", code: "POSSIBLE_DUPLICATE", duplicateCheck },
        { status: 409 },
      )) as unknown as typeof fetch;

    const error = await apiRequest("/api/prompts", {
      method: "POST",
      body: { title: "Teste" },
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiRequestError);
    if (!(error instanceof ApiRequestError)) throw error;
    expect(error.status).toBe(409);
    expect(error.message).toBe("Revise antes de cadastrar.");
    expect(error.payload.code).toBe("POSSIBLE_DUPLICATE");
    expect(isDuplicateCheckResult(error.payload.duplicateCheck)).toBe(true);
  });

  test("mantém respostas bem-sucedidas como dados da API", async () => {
    globalThis.fetch = (async () =>
      Response.json({ status: "ok" })) as unknown as typeof fetch;

    await expect(apiRequest<{ status: string }>("/api/health")).resolves.toEqual({ status: "ok" });
  });
});
