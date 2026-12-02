import { describe, expect, test } from "bun:test";
import {
  decideWithGo,
  JEV_MODEL_REF,
  type DecisionInput,
  type GoDecisionGenerator,
} from "../.opencode/plugins/jev/decision";

const input: DecisionInput = {
  state: "Proposta: publicar uma migração de banco sem backup em produção.",
  questions: {
    risco: {
      type: "score",
      instructions: "Avalie o risco operacional da proposta.",
      criteria: ["Baixo", "Moderado", "Alto", "Crítico"],
    },
    prosseguir: {
      type: "noul",
      instructions: "A proposta atende aos critérios mínimos de segurança?",
    },
    destino: {
      type: "choice",
      instructions: "Qual é o próximo destino adequado?",
      criteria: {
        revisar: "Exige revisão técnica adicional.",
        homologar: "Pode seguir para homologação.",
        bloquear: "Não deve ser executado.",
      },
    },
  },
};

const validResponse = {
  answers: [
    {
      name: "risco",
      type: "score",
      score: 3,
      confidence: 0.96,
      probabilities: [
        { value: 0, label: "Baixo", probability: 0 },
        { value: 1, label: "Moderado", probability: 0 },
        { value: 2, label: "Alto", probability: 0.01 },
        { value: 3, label: "Crítico", probability: 0.99 },
      ],
    },
    { name: "prosseguir", type: "predicate", probability: 0.02 },
    {
      name: "destino",
      type: "choice",
      choice: "bloquear",
      confidence: 0.9,
      probabilities: [
        { value: "revisar", probability: 0.08 },
        { value: "homologar", probability: 0.02 },
        { value: "bloquear", probability: 0.9 },
      ],
    },
  ],
  tokens: { input: 120, output: 0 },
  cost: 0.000005,
};

function generatorReturning(response: unknown): GoDecisionGenerator {
  return async () => response as Awaited<ReturnType<GoDecisionGenerator>>;
}

describe("integração Jev via OpenCode Go", () => {
  test("converte as perguntas para o formato nativo do Go", async () => {
    let capturedRequest: Parameters<GoDecisionGenerator>[0] | undefined;
    let capturedSignal: AbortSignal | undefined;
    const generate: GoDecisionGenerator = async (request, signal) => {
      capturedRequest = request;
      capturedSignal = signal;
      return validResponse;
    };
    const controller = new AbortController();

    const result = await decideWithGo(input, generate, controller.signal);

    expect(capturedRequest?.model).toEqual({ providerID: "opencode-go", id: "jev-1.14" });
    expect(capturedRequest?.input).toEqual([{ type: "text", text: input.state }]);
    expect(capturedRequest?.questions[0]).toEqual({
      type: "score",
      name: "risco",
      instructions: "Avalie o risco operacional da proposta.",
      levels: [{ label: "Baixo" }, { label: "Moderado" }, { label: "Alto" }, { label: "Crítico" }],
    });
    expect(capturedRequest?.questions[1]?.type).toBe("predicate");
    expect(capturedRequest?.questions[2]).toMatchObject({
      type: "choice",
      choices: [
        { value: "revisar", description: "Exige revisão técnica adicional." },
        { value: "homologar", description: "Pode seguir para homologação." },
        { value: "bloquear", description: "Não deve ser executado." },
      ],
    });
    expect(capturedSignal).toBe(controller.signal);
    expect(result.model).toBe(JEV_MODEL_REF);
    expect(result.provider).toBe("OpenCode Go");
  });

  test("normaliza respostas válidas e o consumo", async () => {
    const result = await decideWithGo(
      input,
      generatorReturning(validResponse),
      new AbortController().signal,
    );

    expect(result.status).toBe("answered");
    expect(result.requiresHumanReview).toBe(false);
    expect(result.answers.risco?.score).toBe(3);
    expect(result.answers.prosseguir?.noul).toBe(0.02);
    expect(result.answers.destino?.choice).toBe("bloquear");
    expect(result.answers.destino?.probabilities?.bloquear).toBe(0.9);
    expect(result.usage).toEqual({ input_tokens: 120, output_tokens: 0, cost: 0.000005 });
    expect(result.usageReported).toBe(true);
  });

  test("marca erros e respostas ausentes para revisão humana", async () => {
    const result = await decideWithGo(
      input,
      generatorReturning({
        ...validResponse,
        answers: [validResponse.answers[0], { name: "prosseguir", type: "error", reason: "refusal" }],
      }),
      new AbortController().signal,
    );

    expect(result.status).toBe("partial");
    expect(result.requiresHumanReview).toBe(true);
    expect(result.unanswered).toEqual(["prosseguir", "destino"]);
  });

  test("retorna refused quando nenhuma pergunta é respondida", async () => {
    const result = await decideWithGo(
      input,
      generatorReturning({
        answers: [
          { name: "risco", type: "error", reason: "refusal" },
          { name: "prosseguir", type: "error", reason: "refusal" },
          { name: "destino", type: "error", reason: "refusal" },
        ],
      }),
      new AbortController().signal,
    );

    expect(result.status).toBe("refused");
    expect(result.requiresHumanReview).toBe(true);
    expect(result.usageReported).toBe(false);
  });

  test("rejeita escolha fora dos critérios", async () => {
    const response = {
      ...validResponse,
      answers: validResponse.answers.map((answer) =>
        answer.name === "destino" ? { ...answer, choice: "inexistente" } : answer,
      ),
    };

    await expect(
      decideWithGo(input, generatorReturning(response), new AbortController().signal),
    ).rejects.toThrow("Escolha inválida");
  });

  test("rejeita probabilidade inválida", async () => {
    const response = {
      ...validResponse,
      answers: validResponse.answers.map((answer) => {
        if (answer.name !== "destino" || !("probabilities" in answer)) return answer;
        return {
          ...answer,
          probabilities: answer.probabilities.map((item, index) =>
            index === 0 ? { ...item, probability: 2 } : item,
          ),
        };
      }),
    };

    await expect(
      decideWithGo(input, generatorReturning(response), new AbortController().signal),
    ).rejects.toThrow("Probabilidades de destino");
  });

  test("valida perguntas antes de consultar o Go", async () => {
    let called = false;
    const generate: GoDecisionGenerator = async () => {
      called = true;
      return validResponse;
    };
    const invalidInput: DecisionInput = {
      state: "Contexto",
      questions: {
        urgencia: {
          type: "score",
          instructions: "Avalie",
          criteria: ["Único nível"],
        },
      },
    };

    await expect(decideWithGo(invalidInput, generate, new AbortController().signal)).rejects.toThrow(
      "entre 2 e 10 níveis",
    );
    expect(called).toBe(false);
  });
});
