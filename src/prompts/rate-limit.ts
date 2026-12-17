import { createHash } from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { DEFAULT_TURSO_DATABASE_URL } from "./turso.js";

export type RateLimitAction = "create" | "update" | "delete" | "check-duplicate" | "search";

export interface RateLimitRule {
  /** Máximo de requisições por janela. */
  limit: number;
  /** Duração da janela em milissegundos. */
  windowMs: number;
}

export type RateLimitRules = Record<RateLimitAction, RateLimitRule>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Limites por IP. Valores conservadores para uma biblioteca pública sem login. */
export const DEFAULT_RATE_LIMITS: RateLimitRules = {
  create: { limit: 20, windowMs: HOUR },
  update: { limit: 30, windowMs: HOUR },
  delete: { limit: 20, windowMs: HOUR },
  "check-duplicate": { limit: 60, windowMs: 10 * MINUTE },
  search: { limit: 60, windowMs: 10 * MINUTE },
};

/** Janelas mais antigas que isto são apagadas pela limpeza. */
export const RATE_LIMIT_RETENTION_MS = 24 * HOUR;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(action: RateLimitAction, clientId: string, now: number): Promise<RateLimitResult>;
  cleanup(before: number): Promise<number>;
}

/**
 * Identifica o cliente pelo IP informado pela Vercel (`x-forwarded-for`/`x-real-ip`).
 * Sem cabeçalho (servidor local), todos os acessos contam como o mesmo cliente.
 */
export function clientIdFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip")?.trim() || "local";
  return createHash("sha256").update(ip).digest("hex");
}

export interface TursoRateLimiterOptions {
  url: string;
  authToken?: string | undefined;
  client?: Client;
  rules?: RateLimitRules;
  /** Chamado quando o banco falha; o limitador então libera a requisição. */
  onError?: (error: unknown) => void;
}

export function createTursoRateLimiter(options: TursoRateLimiterOptions): RateLimiter {
  const rules = options.rules ?? DEFAULT_RATE_LIMITS;
  let client: Client | undefined = options.client;

  function db(): Client {
    if (!client) {
      client = createClient({
        url: options.url,
        ...(options.authToken ? { authToken: options.authToken } : {}),
      });
    }
    return client;
  }

  return {
    async consume(action, clientId, now) {
      const rule = rules[action];
      const windowStart = Math.floor(now / rule.windowMs) * rule.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + rule.windowMs - now) / 1000));
      try {
        const result = await db().execute({
          sql: `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
                ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
                RETURNING count`,
          args: [`${action}:${clientId}`, windowStart],
        });
        const count = Number((result.rows[0] as unknown as { count: number } | undefined)?.count ?? 1);
        return {
          allowed: count <= rule.limit,
          limit: rule.limit,
          remaining: Math.max(0, rule.limit - count),
          retryAfterSeconds,
        };
      } catch (error) {
        // Falha aberta: sem a tabela (migration 004 pendente) ou com o banco instável,
        // o cadastro continua funcionando em vez de ficar bloqueado.
        options.onError?.(error);
        return { allowed: true, limit: rule.limit, remaining: rule.limit, retryAfterSeconds: 0 };
      }
    },

    async cleanup(before) {
      const result = await db().execute({
        sql: "DELETE FROM rate_limits WHERE window_start < ?",
        args: [before],
      });
      return result.rowsAffected;
    },
  };
}

export function createRateLimiterFromEnv(env: NodeJS.ProcessEnv = process.env): RateLimiter | undefined {
  if (env.RATE_LIMIT_DISABLED === "true") return undefined;
  const url = env.TURSO_DATABASE_URL?.trim() || DEFAULT_TURSO_DATABASE_URL;
  const authToken = env.TURSO_AUTH_TOKEN?.trim();
  return createTursoRateLimiter({
    url,
    authToken,
    onError: (error) => console.error("Rate limit indisponível; requisição liberada.", error),
  });
}
