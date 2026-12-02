import { contentFingerprint } from "./fingerprint.js";
import { createJevClientFromEnv, type JevClient } from "./jev.js";
import type { CreatePromptInput, PromptRecord, PromptRepository } from "./types.js";

export interface SemanticDuplicateMatch {
  prompt: PromptRecord;
  probability: number;
  confidence?: number;
}

export interface DuplicateCheckResult {
  exact: PromptRecord[];
  semantic: {
    available: boolean;
    threshold: number;
    matches: SemanticDuplicateMatch[];
    message?: string;
  };
  hasConflicts: boolean;
}

export type DuplicateChecker = (
  input: CreatePromptInput,
  excludePromptId?: string,
) => Promise<DuplicateCheckResult>;

const DEFAULT_DUPLICATE_THRESHOLD = 0.9;
const MIN_DUPLICATE_THRESHOLD = 0.9;
const MAX_DUPLICATE_THRESHOLD = 0.99;

function isValidDuplicateThreshold(value: number): boolean {
  return Number.isFinite(value) &&
    value >= MIN_DUPLICATE_THRESHOLD &&
    value <= MAX_DUPLICATE_THRESHOLD;
}

export function duplicateThreshold(value: string | undefined): number {
  const parsed = Number(value ?? String(DEFAULT_DUPLICATE_THRESHOLD));
  return isValidDuplicateThreshold(parsed) ? parsed : DEFAULT_DUPLICATE_THRESHOLD;
}

export function createDuplicateChecker(options: {
  repository: PromptRepository;
  jev: JevClient;
  threshold?: number;
}): DuplicateChecker {
  const configuredThreshold = options.threshold ?? DEFAULT_DUPLICATE_THRESHOLD;
  const threshold = isValidDuplicateThreshold(configuredThreshold)
    ? configuredThreshold
    : DEFAULT_DUPLICATE_THRESHOLD;

  return async (input, excludePromptId) => {
    const fingerprint = contentFingerprint(input.content);
    const exact = await options.repository.findByFingerprint(fingerprint, excludePromptId);
    if (exact.length > 0) {
      return {
        exact,
        semantic: { available: true, threshold, matches: [] },
        hasConflicts: true,
      };
    }

    const candidates = await options.repository.semanticCandidates(input, 8, excludePromptId);
    if (candidates.length === 0) {
      return {
        exact: [],
        semantic: { available: true, threshold, matches: [] },
        hasConflicts: false,
      };
    }

    try {
      const result = await options.jev.evaluateSimilarity(input, candidates);
      const matches = candidates
        .map((prompt, index) => {
          const key = `candidate_${index + 1}`;
          const semanticProbability = result.probabilities[key];
          if (semanticProbability === undefined) return null;
          const semanticConfidence = result.confidence[key];
          return {
            prompt,
            probability: semanticProbability,
            ...(semanticConfidence !== undefined ? { confidence: semanticConfidence } : {}),
          };
        })
        .filter((match): match is SemanticDuplicateMatch => Boolean(match && match.probability >= threshold))
        .sort((left, right) => right.probability - left.probability);

      return {
        exact: [],
        semantic: { available: true, threshold, matches },
        hasConflicts: matches.length > 0,
      };
    } catch (error) {
      return {
        exact: [],
        semantic: {
          available: false,
          threshold,
          matches: [],
          message: error instanceof Error ? error.message : "Validação semântica indisponível.",
        },
        hasConflicts: false,
      };
    }
  };
}

export function createDuplicateCheckerFromEnv(
  repository: PromptRepository,
  env: NodeJS.ProcessEnv = process.env,
): DuplicateChecker {
  return createDuplicateChecker({
    repository,
    jev: createJevClientFromEnv(env),
    threshold: duplicateThreshold(env.JEV_DUPLICATE_THRESHOLD),
  });
}
