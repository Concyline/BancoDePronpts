import { timingSafeEqual } from "node:crypto";
import type { AuditRecord, PromptRecord, PromptRepository, PromptStatusFilter } from "./prompts/types.js";
import { isValidPromptId, validatePromptInput, ValidationError } from "./prompts/validation.js";
import type { DuplicateChecker, DuplicateCheckResult } from "./prompts/duplicates.js";
import type { PromptTagger, TagResult } from "./prompts/tagger.js";
import type { SmartSearch } from "./prompts/search.js";
import { contentFingerprint } from "./prompts/fingerprint.js";
import { TRASH_RETENTION_DAYS, TRASH_RETENTION_MS } from "./prompts/retention.js";
import {
  collectPrompts,
  IMPORT_MAX_BYTES,
  planImport,
  toExportFile,
  toMarkdown,
} from "./prompts/portability.js";
import {
  MASS_DELETION_WINDOW_MS,
  MASS_RESTORE_LIMIT,
  massDeletionAlert,
} from "./prompts/alerts.js";
import {
  clientIdFromRequest,
  RATE_LIMIT_RETENTION_MS,
  type RateLimitAction,
  type RateLimiter,
} from "./prompts/rate-limit.js";

export interface ApiOptions {
  repository: PromptRepository;
  duplicateChecker: DuplicateChecker;
  tagger: PromptTagger;
  smartSearch: SmartSearch;
  adminKey?: string | undefined;
  cronSecret?: string | undefined;
  /** Opcional: sem limitador, as rotas públicas não têm rate limit (ex.: testes). */
  rateLimiter?: RateLimiter | undefined;
  now?: () => number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly headers: HeadersInit = {},
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  const responseHeaders = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  new Headers(headers).forEach((value, key) => responseHeaders.set(key, value));
  return Response.json(data, { status, headers: responseHeaders });
}

function safeEqual(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function requireAdmin(request: Request, configuredKey: string | undefined): void {
  if (!configuredKey) {
    throw new ApiError("Painel administrativo não configurado.", 503);
  }
  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!safeEqual(provided, configuredKey)) {
    throw new ApiError("Chave administrativa inválida.", 401, {
      "WWW-Authenticate": "Bearer",
    });
  }
}

function requireCron(request: Request, configuredSecret: string | undefined): void {
  const expected = configuredSecret?.trim();
  if (!expected) {
    throw new ApiError("Limpeza automática da lixeira não configurada.", 503);
  }
  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!safeEqual(provided, expected)) {
    throw new ApiError("Autorização da limpeza automática inválida.", 401, {
      "WWW-Authenticate": "Bearer",
    });
  }
}

async function readJson(request: Request, maxLength = 30_000): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxLength) {
    throw new ApiError("Corpo da requisição muito grande.", 413);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError("JSON inválido.", 400);
  }
}

function parseLimit(value: string | null, fallback: number, max: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new ApiError(`Limite deve ser um número entre 1 e ${max}.`, 400);
  }
  return parsed;
}

interface LibraryFilters {
  category?: string | undefined;
  tag?: string | undefined;
}

function parseFilterValue(value: unknown, label: string, maxLength: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new ValidationError(`${label} inválida.`);
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${label} deve ter no máximo ${maxLength} caracteres.`);
  }
  return trimmed;
}

function parseLibraryFilters(category: unknown, tag: unknown): LibraryFilters {
  return {
    category: parseFilterValue(category, "Categoria", 40),
    // As tags são gravadas em minúsculas; o SQLite só converte letras ASCII em lower().
    tag: parseFilterValue(tag, "Tag", 24)?.toLocaleLowerCase("pt-BR"),
  };
}

function matchesLibraryFilters(item: PromptRecord, filters: LibraryFilters): boolean {
  const locale = "pt-BR";
  if (filters.category && item.category.toLocaleLowerCase(locale) !== filters.category.toLocaleLowerCase(locale)) {
    return false;
  }
  if (filters.tag) {
    const tag = filters.tag.toLocaleLowerCase(locale);
    if (!item.tags.some((value) => value.toLocaleLowerCase(locale) === tag)) return false;
  }
  return true;
}

function parseStatus(value: string | null): PromptStatusFilter {
  if (value === null || value === "active") return "active";
  if (value === "trashed" || value === "all") return value;
  throw new ApiError("Status inválido.", 400);
}

function methodNotAllowed(methods: string[]): Response {
  return json({ error: "Método não permitido." }, 405, { Allow: methods.join(", ") });
}

function publicPrompt(prompt: { deletedAt: number | null }) {
  return prompt;
}

export function createApiHandler(options: ApiOptions): (request: Request) => Promise<Response> {
  const now = options.now ?? Date.now;

  async function enforceRateLimit(request: Request, action: RateLimitAction): Promise<void> {
    if (!options.rateLimiter) return;
    const result = await options.rateLimiter.consume(action, clientIdFromRequest(request), now());
    if (result.allowed) return;
    const minutes = Math.ceil(result.retryAfterSeconds / 60);
    throw new ApiError(
      `Muitas requisições em pouco tempo. Tente novamente em ${minutes} minuto(s).`,
      429,
      { "Retry-After": String(result.retryAfterSeconds) },
      { code: "RATE_LIMITED", retryAfterSeconds: result.retryAfterSeconds },
    );
  }

  return async (request: Request): Promise<Response> => {
    try {
      const url = new URL(request.url);
      const routedPath = url.searchParams.get("path");
      const path = url.pathname === "/api/index" && routedPath !== null
        ? `/api/${routedPath}`
        : url.pathname;
      const method = request.method.toUpperCase();

      if (path === "/api/health" && method === "GET") {
        return json({ status: "ok", timestamp: new Date(now()).toISOString() });
      }

      if (path === "/api/cron/purge-trash") {
        if (method !== "GET") return methodNotAllowed(["GET"]);
        requireCron(request, options.cronSecret);
        const purgedAt = now();
        const deleted = await options.repository.purgeExpiredTrash(
          purgedAt - TRASH_RETENTION_MS,
          purgedAt,
          TRASH_RETENTION_DAYS,
        );
        if (!options.rateLimiter) return json({ deleted, retentionDays: TRASH_RETENTION_DAYS });
        const rateLimitsCleared = await options.rateLimiter.cleanup(purgedAt - RATE_LIMIT_RETENTION_MS);
        return json({ deleted, retentionDays: TRASH_RETENTION_DAYS, rateLimitsCleared });
      }

      if (path === "/api/prompts/summary" && method === "GET") {
        const stats = await options.repository.stats();
        return json({ active: stats.active, categories: stats.categories });
      }

      if (path === "/api/prompts/facets" && method === "GET") {
        return json(await options.repository.facets());
      }

      if (path === "/api/prompts/search") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        await enforceRateLimit(request, "search");
        const body = await readJson(request);
        if (typeof body !== "object" || body === null || Array.isArray(body)) {
          throw new ValidationError("Informe a consulta de busca.");
        }
        const fields = body as Record<string, unknown>;
        const query = fields.query;
        if (typeof query !== "string" || query.trim().length < 3 || query.trim().length > 120) {
          throw new ValidationError("A consulta deve ter entre 3 e 120 caracteres.");
        }
        const filters = parseLibraryFilters(fields.category, fields.tag);
        const result = await options.smartSearch.search(query);
        const items = result.items.filter((item) => matchesLibraryFilters(item, filters));
        const visible = new Set(items.map((item) => item.id));
        return json({
          items,
          mode: result.mode,
          matches: Object.values(result.relevance)
            .filter((match) => visible.has(match.id))
            .map((match) => ({
              id: match.id,
              score: match.score,
              source: match.source,
            })),
        });
      }

      if (path === "/api/prompts/check-duplicate") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        await enforceRateLimit(request, "check-duplicate");
        const body = await readJson(request);
        const input = validatePromptInput(body);
        let excludePromptId: string | undefined;
        if (typeof body === "object" && body !== null && !Array.isArray(body)) {
          const value = (body as Record<string, unknown>).excludePromptId;
          if (value !== undefined) {
            if (typeof value !== "string" || !isValidPromptId(value)) {
              throw new ValidationError("ID do prompt editado inválido.");
            }
            const excluded = await options.repository.get(value);
            if (!excluded || excluded.deletedAt !== null) {
              throw new ApiError("Prompt não encontrado.", 404);
            }
            excludePromptId = value;
          }
        }
        return json(await options.duplicateChecker(input, excludePromptId));
      }

      if (path === "/api/prompts") {
        if (method === "GET") {
          const filters = parseLibraryFilters(
            url.searchParams.get("category") ?? undefined,
            url.searchParams.get("tag") ?? undefined,
          );
          const result = await options.repository.list({
            query: url.searchParams.get("q")?.trim() || undefined,
            ...filters,
            cursor: url.searchParams.get("cursor") || undefined,
            limit: parseLimit(url.searchParams.get("limit"), 20, 50),
            status: "active",
          });
          return json({ items: result.items, nextCursor: result.nextCursor });
        }
        if (method === "POST") {
          await enforceRateLimit(request, "create");
          const body = await readJson(request);
          const input = validatePromptInput(body);
          const confirmDuplicates =
            typeof body === "object" && body !== null &&
            (body as Record<string, unknown>).confirmDuplicates === true;
          const duplicateCheck: DuplicateCheckResult = await options.duplicateChecker(input);

          if (duplicateCheck.exact.length > 0) {
            throw new ApiError("Já existe um prompt com conteúdo equivalente.", 409, {}, {
              code: "EXACT_DUPLICATE",
              duplicateCheck,
            });
          }
          if (duplicateCheck.semantic.matches.length > 0 && !confirmDuplicates) {
            throw new ApiError("O Jev encontrou possíveis duplicidades. Revise antes de cadastrar.", 409, {}, {
              code: "POSSIBLE_DUPLICATE",
              duplicateCheck,
            });
          }

          try {
            const tagging: TagResult = await options.tagger.suggest(input);
            const prompt = await options.repository.create({ ...input, tags: tagging.tags }, now());
            return json({ item: publicPrompt(prompt), duplicateCheck, tagging }, 201);
          } catch (error) {
            if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
              throw new ApiError("Já existe um prompt com conteúdo equivalente.", 409, {}, {
                code: "EXACT_DUPLICATE",
              });
            }
            throw error;
          }
        }
        return methodNotAllowed(["GET", "POST"]);
      }

      const versionsMatch = path.match(/^\/api\/prompts\/([^/]+)\/versions(?:\/([^/]+))?(\/restore)?$/);
      if (versionsMatch) {
        const id = versionsMatch[1];
        const versionParam = versionsMatch[2];
        const restore = versionsMatch[3] !== undefined;
        if (!id || !isValidPromptId(id)) throw new ApiError("ID inválido.", 400);
        if (restore && versionParam === undefined) throw new ApiError("Rota não encontrada.", 404);
        const version = versionParam === undefined ? undefined : Number(versionParam);
        if (version !== undefined && (!Number.isSafeInteger(version) || version < 1)) {
          throw new ApiError("Versão inválida.", 400);
        }

        if (restore) {
          if (method !== "POST") return methodNotAllowed(["POST"]);
          await enforceRateLimit(request, "update");
        } else if (method !== "GET") {
          return methodNotAllowed(["GET"]);
        }

        const prompt = await options.repository.get(id);
        if (!prompt || prompt.deletedAt !== null) throw new ApiError("Prompt não encontrado.", 404);

        if (version === undefined) {
          return json({ items: await options.repository.listVersions(id) });
        }
        const stored = await options.repository.getVersion(id, version);
        if (!stored) throw new ApiError("Versão não encontrada.", 404);
        if (!restore) return json({ item: stored });

        const input = validatePromptInput({
          title: stored.title,
          description: stored.description,
          content: stored.content,
          category: stored.category,
          tags: stored.tags,
        });
        // Só a checagem exata: a versão já foi aceita antes e a checagem semântica teria custo.
        const exact = await options.repository.findByFingerprint(contentFingerprint(input.content), id);
        if (exact.length > 0) {
          throw new ApiError("Outro prompt já tem o conteúdo desta versão.", 409, {}, { code: "EXACT_DUPLICATE" });
        }
        try {
          const updated = await options.repository.update(id, input, now(), { restoredVersion: version });
          if (!updated) throw new ApiError("Prompt não encontrado.", 404);
          return json({ item: updated, restoredVersion: version });
        } catch (error) {
          if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
            throw new ApiError("Outro prompt já tem o conteúdo desta versão.", 409, {}, { code: "EXACT_DUPLICATE" });
          }
          throw error;
        }
      }

      const publicMatch = path.match(/^\/api\/prompts\/([^/]+)$/);
      if (publicMatch) {
        const id = publicMatch[1];
        if (!id || !isValidPromptId(id)) throw new ApiError("ID inválido.", 400);
        if (method === "GET") {
          const prompt = await options.repository.get(id);
          if (!prompt || prompt.deletedAt !== null) throw new ApiError("Prompt não encontrado.", 404);
          return json({ item: prompt });
        }
        if (method === "PATCH") {
          await enforceRateLimit(request, "update");
          const existing = await options.repository.get(id);
          if (!existing || existing.deletedAt !== null) throw new ApiError("Prompt não encontrado.", 404);
          const body = await readJson(request);
          const input = validatePromptInput(body);
          const confirmDuplicates =
            typeof body === "object" && body !== null &&
            (body as Record<string, unknown>).confirmDuplicates === true;
          const duplicateCheck: DuplicateCheckResult = await options.duplicateChecker(input, id);

          if (duplicateCheck.exact.length > 0) {
            throw new ApiError("Já existe outro prompt com conteúdo equivalente.", 409, {}, {
              code: "EXACT_DUPLICATE",
              duplicateCheck,
            });
          }
          if (duplicateCheck.semantic.matches.length > 0 && !confirmDuplicates) {
            throw new ApiError("O Jev encontrou possíveis duplicidades. Revise antes de atualizar.", 409, {}, {
              code: "POSSIBLE_DUPLICATE",
              duplicateCheck,
            });
          }

          try {
            const tagging: TagResult = await options.tagger.suggest(input);
            const prompt = await options.repository.update(
              id,
              { ...input, tags: tagging.tags },
              now(),
            );
            if (!prompt) throw new ApiError("Prompt não encontrado.", 404);
            return json({ item: prompt, duplicateCheck, tagging });
          } catch (error) {
            if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
              throw new ApiError("Já existe outro prompt com conteúdo equivalente.", 409, {}, {
                code: "EXACT_DUPLICATE",
              });
            }
            throw error;
          }
        }
        if (method === "DELETE") {
          await enforceRateLimit(request, "delete");
          const result = await options.repository.softDelete(id, now());
          if (!result) throw new ApiError("Prompt não encontrado.", 404);
          return json({ item: result.prompt, changed: result.changed });
        }
        return methodNotAllowed(["GET", "PATCH", "DELETE"]);
      }

      if (path.startsWith("/api/admin/")) {
        requireAdmin(request, options.adminKey);

        if (path === "/api/admin/summary" && method === "GET") {
          return json(await options.repository.stats());
        }

        if (path === "/api/admin/prompts" && method === "GET") {
          const result = await options.repository.list({
            query: url.searchParams.get("q")?.trim() || undefined,
            category: url.searchParams.get("category")?.trim() || undefined,
            cursor: url.searchParams.get("cursor") || undefined,
            limit: parseLimit(url.searchParams.get("limit"), 30, 100),
            status: parseStatus(url.searchParams.get("status")),
          });
          return json({ items: result.items, nextCursor: result.nextCursor });
        }

        const restoreMatch = path.match(/^\/api\/admin\/prompts\/([^/]+)\/restore$/);
        if (restoreMatch) {
          const id = restoreMatch[1];
          if (!id || !isValidPromptId(id)) throw new ApiError("ID inválido.", 400);
          if (method !== "POST") return methodNotAllowed(["POST"]);
          const result = await options.repository.restore(id, now());
          if (!result) throw new ApiError("Prompt não encontrado.", 404);
          return json({ item: result.prompt, changed: result.changed });
        }

        const adminMatch = path.match(/^\/api\/admin\/prompts\/([^/]+)$/);
        if (adminMatch) {
          const id = adminMatch[1];
          if (!id || !isValidPromptId(id)) throw new ApiError("ID inválido.", 400);
          if (method !== "DELETE") return methodNotAllowed(["DELETE"]);
          const prompt = await options.repository.permanentDelete(id, now());
          if (!prompt) {
            const existing = await options.repository.get(id);
            throw new ApiError(
              existing ? "Mova o prompt para a lixeira antes da exclusão definitiva." : "Prompt não encontrado.",
              existing ? 409 : 404,
            );
          }
          return json({ item: prompt });
        }

        if (path === "/api/admin/audit" && method === "GET") {
          const entries: AuditRecord[] = await options.repository.listAudit(
            parseLimit(url.searchParams.get("limit"), 20, 100),
          );
          return json({ items: entries });
        }
        if (path === "/api/admin/audit") return methodNotAllowed(["GET"]);

        if (path === "/api/admin/export") {
          if (method !== "GET") return methodNotAllowed(["GET"]);
          const status = parseStatus(url.searchParams.get("status"));
          const format = url.searchParams.get("format") ?? "json";
          if (format !== "json" && format !== "markdown") {
            throw new ApiError("Formato inválido. Use json ou markdown.", 400);
          }
          const exportedAt = now();
          const prompts = await collectPrompts(options.repository, status);
          const date = new Date(exportedAt).toISOString().slice(0, 10);
          const extension = format === "json" ? "json" : "md";
          const headers = {
            "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8",
            "Content-Disposition": `attachment; filename="banco-de-prompts-${date}.${extension}"`,
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          };
          const body = format === "json"
            ? JSON.stringify(toExportFile(prompts, status, exportedAt), null, 2)
            : toMarkdown(prompts, exportedAt);
          return new Response(body, { status: 200, headers });
        }

        if (path === "/api/admin/import") {
          if (method !== "POST") return methodNotAllowed(["POST"]);
          const dryRun = url.searchParams.get("dryRun") === "true";
          const plan = await planImport(options.repository, await readJson(request, IMPORT_MAX_BYTES));
          let created = 0;
          if (!dryRun) {
            const importedAt = now();
            for (const item of plan.ready) {
              try {
                await options.repository.create(item.input, importedAt, { actor: "admin", source: "import" });
                created++;
              } catch (error) {
                if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
                  plan.skipped.push({ index: item.index, title: item.input.title, reason: "Já existe no acervo." });
                  continue;
                }
                throw error;
              }
            }
          }
          return json({
            dryRun,
            ready: plan.ready.length,
            created,
            skipped: plan.skipped,
            invalid: plan.invalid,
          });
        }

        if (path === "/api/admin/alerts") {
          if (method !== "GET") return methodNotAllowed(["GET"]);
          const since = now() - MASS_DELETION_WINDOW_MS;
          const deletions = await options.repository.recentPublicDeletions(since, 0);
          return json({ massDeletion: massDeletionAlert(deletions.count, since) });
        }

        if (path === "/api/admin/alerts/mass-deletion/restore") {
          if (method !== "POST") return methodNotAllowed(["POST"]);
          const restoredAt = now();
          const since = restoredAt - MASS_DELETION_WINDOW_MS;
          const deletions = await options.repository.recentPublicDeletions(since, MASS_RESTORE_LIMIT);
          let restored = 0;
          for (const id of deletions.promptIds) {
            const result = await options.repository.restore(id, restoredAt);
            if (result?.changed) restored++;
          }
          return json({ restored, remaining: Math.max(0, deletions.count - restored) });
        }

        throw new ApiError("Rota administrativa não encontrada.", 404);
      }

      throw new ApiError("Rota não encontrada.", 404);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: error.message, ...error.details }, error.status, error.headers);
      }
      if (error instanceof ValidationError) {
        return json({ error: error.message }, 400);
      }
      if (error instanceof Error && error.message === "TURSO_AUTH_TOKEN não configurado.") {
        return json({ error: "Banco de dados não configurado no servidor." }, 503);
      }
      return json({ error: "Não foi possível concluir a operação." }, 503);
    }
  };
}
