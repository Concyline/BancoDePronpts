export const JEV_PROVIDER = "opencode-go";
export const JEV_MODEL = "jev-1.14";
export const JEV_MODEL_REF = `${JEV_PROVIDER}/${JEV_MODEL}`;

export interface NoulQuestion {
  type: "noul";
  instructions: string;
  criteria?: { true: string; false: string };
}

export interface ChoiceQuestion {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
}

export interface ScoreQuestion {
  type: "score";
  instructions: string;
  criteria: string[];
}

export type DecisionQuestion = NoulQuestion | ChoiceQuestion | ScoreQuestion;

export interface DecisionInput {
  state: string;
  questions: Record<string, DecisionQuestion>;
}

export interface DecisionAnswer {
  type: "noul" | "choice" | "score" | "refusal";
  noul?: number;
  choice?: string;
  score?: number;
  confidence?: number;
  probabilities?: Record<string, number>;
}

export interface DecisionUsage {
  input_tokens: number;
  output_tokens: number;
  cost: number;
}

export interface DecisionResult {
  status: "answered" | "partial" | "refused";
  requiresHumanReview: boolean;
  model: string;
  provider: string;
  answers: Record<string, DecisionAnswer>;
  unanswered: string[];
  usage: DecisionUsage;
  usageReported: boolean;
}

interface GoPredicateQuestion {
  type: "predicate";
  name: string;
  instructions: string;
  criteria?: { true: string; false: string };
}

interface GoChoiceQuestion {
  type: "choice";
  name: string;
  instructions: string;
  choices: Array<{ value: string; description: string }>;
}

interface GoScoreQuestion {
  type: "score";
  name: string;
  instructions: string;
  levels: Array<{ label: string }>;
}

export type GoDecisionQuestion = GoPredicateQuestion | GoChoiceQuestion | GoScoreQuestion;

export interface GoDecisionRequest {
  model: { providerID: typeof JEV_PROVIDER; id: typeof JEV_MODEL };
  input: Array<{ type: "text"; text: string }>;
  questions: GoDecisionQuestion[];
}

export interface GoDecisionResponse {
  answers: unknown[];
  cost?: number;
  tokens?: {
    input?: number;
    output?: number;
  };
}

export type GoDecisionGenerator = (
  request: GoDecisionRequest,
  signal: AbortSignal,
) => Promise<GoDecisionResponse>;

const questionKeyPattern = /^[A-Za-z0-9_-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function requireText(value: unknown, label: string, maxLength: number): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`${label} deve ser um texto não vazio de até ${maxLength} caracteres.`);
  }
}

function requireProbability(value: unknown, label: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${label} deve ser um número finito entre 0 e 1.`);
  }
}

function validateQuestion(key: string, value: unknown): asserts value is DecisionQuestion {
  if (!questionKeyPattern.test(key)) {
    throw new Error(`Chave de pergunta inválida: ${key}.`);
  }
  if (!isRecord(value)) {
    throw new Error(`A pergunta ${key} deve ser um objeto.`);
  }

  requireText(value.instructions, `Instruções de ${key}`, 4_000);

  if (value.type === "noul") {
    if (value.criteria === undefined) return;
    if (!isRecord(value.criteria)) {
      throw new Error(`Critérios de ${key} devem conter true e false.`);
    }
    requireText(value.criteria.true, `Critério true de ${key}`, 2_000);
    requireText(value.criteria.false, `Critério false de ${key}`, 2_000);
    return;
  }

  if (value.type === "choice") {
    if (!isRecord(value.criteria)) {
      throw new Error(`Critérios de ${key} devem ser um objeto de opções.`);
    }
    const entries = Object.entries(value.criteria);
    if (entries.length < 2 || entries.length > 20) {
      throw new Error(`A pergunta ${key} deve ter entre 2 e 20 opções.`);
    }
    for (const [option, description] of entries) {
      if (!questionKeyPattern.test(option)) {
        throw new Error(`Opção inválida na pergunta ${key}: ${option}.`);
      }
      requireText(description, `Descrição da opção ${option}`, 2_000);
    }
    return;
  }

  if (value.type === "score") {
    if (!Array.isArray(value.criteria) || value.criteria.length < 2 || value.criteria.length > 10) {
      throw new Error(`A pergunta ${key} deve ter entre 2 e 10 níveis ordenados.`);
    }
    value.criteria.forEach((criterion, index) => {
      requireText(criterion, `Nível ${index} de ${key}`, 2_000);
    });
    return;
  }

  throw new Error(`Tipo de pergunta não suportado em ${key}. Use noul, choice ou score.`);
}

function validateInput(input: DecisionInput): void {
  requireText(input.state, "State", 100_000);
  if (!isRecord(input.questions)) {
    throw new Error("Questions deve ser um objeto não vazio.");
  }

  const entries = Object.entries(input.questions);
  if (entries.length < 1 || entries.length > 20) {
    throw new Error("Informe entre 1 e 20 perguntas.");
  }
  entries.forEach(([key, question]) => validateQuestion(key, question));
}

function validateAnswer(question: DecisionQuestion, key: string, value: DecisionAnswer): void {
  if (value.type === "refusal") return;
  if (value.type !== question.type) {
    throw new Error(`Tipo inesperado na resposta ${key}.`);
  }

  if (value.confidence !== undefined) {
    requireProbability(value.confidence, `Confiança de ${key}`);
  }
  if (value.probabilities !== undefined) {
    Object.values(value.probabilities).forEach((probability) =>
      requireProbability(probability, `Probabilidades de ${key}`),
    );
  }

  if (question.type === "noul") {
    requireProbability(value.noul, `Resultado noul de ${key}`);
    return;
  }

  if (question.type === "choice") {
    if (typeof value.choice !== "string" || !hasOwn(question.criteria, value.choice)) {
      throw new Error(`Escolha inválida na resposta ${key}.`);
    }
    return;
  }

  if (
    typeof value.score !== "number" ||
    !Number.isFinite(value.score) ||
    value.score < 0 ||
    value.score > question.criteria.length - 1
  ) {
    throw new Error(`Pontuação inválida na resposta ${key}.`);
  }
}

function buildRequest(input: DecisionInput): GoDecisionRequest {
  const questions = Object.entries(input.questions).map(([name, question]): GoDecisionQuestion => {
    if (question.type === "noul") {
      return {
        type: "predicate",
        name,
        instructions: question.instructions,
        ...(question.criteria ? { criteria: question.criteria } : {}),
      };
    }
    if (question.type === "choice") {
      return {
        type: "choice",
        name,
        instructions: question.instructions,
        choices: Object.entries(question.criteria).map(([value, description]) => ({
          value,
          description,
        })),
      };
    }
    return {
      type: "score",
      name,
      instructions: question.instructions,
      levels: question.criteria.map((label) => ({ label })),
    };
  });

  return {
    model: { providerID: JEV_PROVIDER, id: JEV_MODEL },
    input: [{ type: "text", text: input.state }],
    questions,
  };
}

function normalizeAnswer(question: DecisionQuestion, key: string, value: unknown): DecisionAnswer {
  if (!isRecord(value)) {
    throw new Error(`Resposta inválida para ${key}.`);
  }

  if (question.type === "noul") {
    if (value.type !== "predicate") {
      throw new Error(`Tipo inesperado na resposta ${key}.`);
    }
    return { type: "noul", noul: value.probability as number };
  }

  if (question.type === "choice") {
    if (value.type !== "choice" || !Array.isArray(value.probabilities)) {
      throw new Error(`Formato inesperado na resposta ${key}.`);
    }
    const probabilities: Record<string, number> = Object.create(null) as Record<string, number>;
    for (const item of value.probabilities) {
      if (!isRecord(item) || typeof item.value !== "string" || !hasOwn(question.criteria, item.value)) {
        throw new Error(`Probabilidade inválida na resposta ${key}.`);
      }
      if (hasOwn(probabilities, item.value)) {
        throw new Error(`Probabilidade duplicada na resposta ${key}.`);
      }
      probabilities[item.value] = item.probability as number;
    }
    return {
      type: "choice",
      choice: value.choice as string,
      confidence: value.confidence as number,
      probabilities,
    };
  }

  if (value.type !== "score" || !Array.isArray(value.probabilities)) {
    throw new Error(`Formato inesperado na resposta ${key}.`);
  }
  const probabilities: Record<string, number> = Object.create(null) as Record<string, number>;
  for (const item of value.probabilities) {
    if (!isRecord(item) || !Number.isInteger(item.value)) {
      throw new Error(`Probabilidade inválida na resposta ${key}.`);
    }
    const index = item.value as number;
    if (index < 0 || index >= question.criteria.length || hasOwn(probabilities, String(index))) {
      throw new Error(`Nível inválido na resposta ${key}.`);
    }
    probabilities[String(index)] = item.probability as number;
  }
  return {
    type: "score",
    score: value.score as number,
    confidence: value.confidence as number,
    probabilities,
  };
}

function optionalUsage(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("Campo de consumo inválido.");
  }
  return value;
}

function parseResult(payload: unknown, questions: Record<string, DecisionQuestion>): DecisionResult {
  if (!isRecord(payload) || !Array.isArray(payload.answers)) {
    throw new Error("O OpenCode Go retornou um formato inesperado.");
  }

  const answersByName = new Map<string, unknown>();
  for (const answer of payload.answers) {
    if (!isRecord(answer) || typeof answer.name !== "string") {
      throw new Error("Resposta inválida do OpenCode Go.");
    }
    if (answersByName.has(answer.name)) {
      throw new Error(`Resposta duplicada para ${answer.name}.`);
    }
    answersByName.set(answer.name, answer);
  }

  const answers: Record<string, DecisionAnswer> = Object.create(null) as Record<string, DecisionAnswer>;
  const unanswered: string[] = [];
  let answeredCount = 0;

  for (const [key, question] of Object.entries(questions)) {
    const raw = answersByName.get(key);
    if (!raw || (isRecord(raw) && raw.type === "error")) {
      unanswered.push(key);
      continue;
    }
    const answer = normalizeAnswer(question, key, raw);
    validateAnswer(question, key, answer);
    answers[key] = answer;
    answeredCount++;
  }

  const tokens = isRecord(payload.tokens) ? payload.tokens : undefined;
  return {
    status: answeredCount === 0 ? "refused" : unanswered.length > 0 ? "partial" : "answered",
    requiresHumanReview: unanswered.length > 0,
    model: JEV_MODEL_REF,
    provider: "OpenCode Go",
    answers,
    unanswered,
    usage: {
      input_tokens: optionalUsage(tokens?.input),
      output_tokens: optionalUsage(tokens?.output),
      cost: optionalUsage(payload.cost),
    },
    usageReported: payload.cost !== undefined || tokens !== undefined,
  };
}

export async function decideWithGo(
  input: DecisionInput,
  generate: GoDecisionGenerator,
  signal: AbortSignal,
): Promise<DecisionResult> {
  validateInput(input);
  const response = await generate(buildRequest(input), signal);
  return parseResult(response, input.questions);
}
