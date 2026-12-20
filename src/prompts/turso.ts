import { randomUUID } from "node:crypto";
import { createClient, type Client, type ResultSet } from "@libsql/client";
import { contentFingerprint } from "./fingerprint.js";
import type {
  AuditRecord,
  CreateOrigin,
  CreatePromptInput,
  PromptListOptions,
  PromptListResult,
  PromptFacet,
  PromptFacets,
  PromptRecord,
  PromptRepository,
  PromptStats,
  PromptVersion,
  PromptVersionSummary,
  RecentPublicDeletions,
} from "./types.js";

const RETENTION_PURGE_BATCH_SIZE = 100;
const FACET_CATEGORY_LIMIT = 50;
const FACET_TAG_LIMIT = 30;
/** Versões anteriores guardadas por prompt; as mais antigas são descartadas. */
export const MAX_PROMPT_VERSIONS = 50;

export const DEFAULT_TURSO_DATABASE_URL =
  "libsql://banco-de-prompts-concyline.aws-sa-east-1.turso.io";

interface PromptRow {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

function parseTags(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((tag): tag is string => typeof tag === "string")
      : [];
  } catch {
    return [];
  }
}

function mapPrompt(row: PromptRow): PromptRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    content: row.content,
    category: row.category,
    tags: parseTags(row.tags),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function rowsOf(result: ResultSet): PromptRow[] {
  return result.rows as unknown as PromptRow[];
}

export interface TursoRepositoryOptions {
  url: string;
  authToken?: string | undefined;
  requireAuth?: boolean;
  client?: Client;
}

export function createTursoRepository(options: TursoRepositoryOptions): PromptRepository {
  let client: Client | undefined = options.client;

  function db(): Client {
    if (options.requireAuth && !options.authToken) {
      throw new Error("TURSO_AUTH_TOKEN não configurado.");
    }
    if (!client) {
      client = createClient({
        url: options.url,
        ...(options.authToken ? { authToken: options.authToken } : {}),
      });
    }
    return client;
  }

  function audit(
    database: Client,
    promptId: string,
    action: AuditRecord["action"],
    actor: AuditRecord["actor"],
    createdAt: number,
    details: Record<string, unknown> = {},
  ): Promise<unknown> {
    return database.execute({
      sql: `INSERT INTO prompt_audit (prompt_id, action, actor, created_at, details)
            VALUES (?, ?, ?, ?, ?)`,
      args: [promptId, action, actor, createdAt, JSON.stringify(details)],
    });
  }

  return {
    async list(options: PromptListOptions): Promise<PromptListResult> {
      const conditions: string[] = [];
      const args: Array<string | number> = [];

      if (options.status === "active") conditions.push("deleted_at IS NULL");
      if (options.status === "trashed") conditions.push("deleted_at IS NOT NULL");

      if (options.query) {
        conditions.push(
          "(instr(lower(title), lower(?)) > 0 OR instr(lower(description), lower(?)) > 0 OR instr(lower(content), lower(?)) > 0 OR instr(lower(tags), lower(?)) > 0)",
        );
        args.push(options.query, options.query, options.query, options.query);
      }
      if (options.category) {
        conditions.push("lower(category) = lower(?)");
        args.push(options.category);
      }
      if (options.tag) {
        conditions.push(
          "EXISTS (SELECT 1 FROM json_each(prompts.tags) WHERE lower(json_each.value) = lower(?))",
        );
        args.push(options.tag);
      }
      if (options.cursor) {
        const [createdAt, id] = options.cursor.split("|");
        if (!createdAt || !id || !Number.isSafeInteger(Number(createdAt))) {
          throw new Error("Cursor inválido.");
        }
        conditions.push("(created_at < ? OR (created_at = ? AND id < ?))");
        args.push(Number(createdAt), Number(createdAt), id);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const result = await db().execute({
        sql: `SELECT * FROM prompts ${where}
              ORDER BY created_at DESC, id DESC
              LIMIT ?`,
        args: [...args, options.limit + 1],
      });
      const rows = rowsOf(result);
      const page = rows.slice(0, options.limit).map(mapPrompt);
      const last = page.at(-1);

      return {
        items: page,
        nextCursor: rows.length > options.limit && last ? `${last.createdAt}|${last.id}` : null,
      };
    },

    async facets(): Promise<PromptFacets> {
      const categories = await db().execute({
        sql: `SELECT MIN(category) AS name, COUNT(*) AS count
              FROM prompts
              WHERE deleted_at IS NULL
              GROUP BY lower(category)
              ORDER BY count DESC, name ASC
              LIMIT ?`,
        args: [FACET_CATEGORY_LIMIT],
      });
      const tags = await db().execute({
        sql: `SELECT lower(json_each.value) AS name, COUNT(*) AS count
              FROM prompts, json_each(prompts.tags)
              WHERE prompts.deleted_at IS NULL
              GROUP BY lower(json_each.value)
              ORDER BY count DESC, name ASC
              LIMIT ?`,
        args: [FACET_TAG_LIMIT],
      });
      const toFacets = (rows: unknown[]): PromptFacet[] =>
        (rows as Array<{ name: unknown; count: unknown }>).map((row) => ({
          name: String(row.name),
          count: Number(row.count),
        }));
      return { categories: toFacets(categories.rows), tags: toFacets(tags.rows) };
    },

    async stats(): Promise<PromptStats> {
      const result = await db().execute({
        sql: `SELECT
                COUNT(CASE WHEN deleted_at IS NULL THEN 1 END) AS active,
                COUNT(CASE WHEN deleted_at IS NOT NULL THEN 1 END) AS trashed,
                COUNT(DISTINCT CASE WHEN deleted_at IS NULL THEN category END) AS categories
              FROM prompts`,
      });
      const auditResult = await db().execute({
        sql: "SELECT created_at FROM prompt_audit ORDER BY created_at DESC, id DESC LIMIT 1",
      });
      const row = result.rows[0] as unknown as
        | { active: number; trashed: number; categories: number }
        | undefined;
      const lastAction = auditResult.rows[0] as unknown as { created_at: number } | undefined;
      return {
        active: row?.active ?? 0,
        trashed: row?.trashed ?? 0,
        categories: row?.categories ?? 0,
        lastActionAt: lastAction?.created_at ?? null,
      };
    },

    async get(id: string): Promise<PromptRecord | null> {
      const result = await db().execute({ sql: "SELECT * FROM prompts WHERE id = ?", args: [id] });
      const row = result.rows[0] as unknown as PromptRow | undefined;
      return row ? mapPrompt(row) : null;
    },

    async findByFingerprint(fingerprint: string, excludePromptId?: string): Promise<PromptRecord[]> {
      const result = await db().execute({
        sql: `SELECT p.* FROM prompts p
              INNER JOIN prompt_fingerprints f ON f.prompt_id = p.id
              WHERE f.fingerprint = ?${excludePromptId ? " AND p.id <> ?" : ""}`,
        args: excludePromptId ? [fingerprint, excludePromptId] : [fingerprint],
      });
      return rowsOf(result).map(mapPrompt);
    },

    async semanticCandidates(
      input: CreatePromptInput,
      limit: number,
      excludePromptId?: string,
    ): Promise<PromptRecord[]> {
      const exclusion = excludePromptId ? " AND id <> ?" : "";
      const candidateArgs: Array<string | number> = [
        input.category,
        input.title.slice(0, 80),
        input.content.slice(0, 120),
      ];
      if (excludePromptId) candidateArgs.push(excludePromptId);
      candidateArgs.push(limit);
      const result = await db().execute({
        sql: `SELECT * FROM prompts
              WHERE deleted_at IS NULL
                AND (
                  lower(category) = lower(?)
                  OR instr(lower(title), lower(?)) > 0
                  OR instr(lower(content), lower(?)) > 0
                )
                ${exclusion}
              ORDER BY created_at DESC, id DESC
              LIMIT ?`,
        args: candidateArgs,
      });
      const rows = rowsOf(result);
      if (rows.length > 0) return rows.map(mapPrompt);

      const fallback = await db().execute({
        sql: `SELECT * FROM prompts
              WHERE deleted_at IS NULL${exclusion}
              ORDER BY created_at DESC, id DESC
              LIMIT ?`,
        args: excludePromptId ? [excludePromptId, limit] : [limit],
      });
      return rowsOf(fallback).map(mapPrompt);
    },

    async create(
      input: CreatePromptInput,
      createdAt: number,
      origin: CreateOrigin = { actor: "public" },
    ): Promise<PromptRecord> {
      const prompt: PromptRecord = {
        id: randomUUID(),
        ...input,
        createdAt,
        updatedAt: createdAt,
        deletedAt: null,
      };
      const database = db();
      await database.batch(
        [
          {
            sql: `INSERT INTO prompts
                  (id, title, description, content, category, tags, created_at, updated_at, deleted_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
            args: [
              prompt.id,
              prompt.title,
              prompt.description,
              prompt.content,
              prompt.category,
              JSON.stringify(prompt.tags),
              prompt.createdAt,
              prompt.updatedAt,
            ],
          },
          {
            sql: "INSERT INTO prompt_fingerprints (prompt_id, fingerprint) VALUES (?, ?)",
            args: [prompt.id, contentFingerprint(prompt.content)],
          },
          {
            sql: `INSERT INTO prompt_audit (prompt_id, action, actor, created_at, details)
                  VALUES (?, 'create', ?, ?, ?)`,
            args: [
              prompt.id,
              origin.actor,
              createdAt,
              JSON.stringify({ title: prompt.title, ...(origin.source ? { source: origin.source } : {}) }),
            ],
          },
        ],
        "write",
      );
      return prompt;
    },

    async update(
      id: string,
      input: CreatePromptInput,
      updatedAt: number,
      auditDetails: Record<string, unknown> = {},
    ): Promise<PromptRecord | null> {
      const database = db();
      const transaction = await database.transaction("write");

      try {
        const existingResult = await transaction.execute({
          sql: "SELECT * FROM prompts WHERE id = ? AND deleted_at IS NULL",
          args: [id],
        });
        const existingRow = existingResult.rows[0] as unknown as PromptRow | undefined;
        if (!existingRow) {
          await transaction.rollback();
          return null;
        }

        const existing = mapPrompt(existingRow);
        const updated: PromptRecord = {
          ...existing,
          ...input,
          updatedAt,
        };
        await transaction.batch([
          {
            // Guarda o estado anterior como nova versão antes de sobrescrever.
            sql: `INSERT INTO prompt_versions
                    (prompt_id, version, title, description, content, category, tags, created_at, replaced_at)
                  SELECT ?, COALESCE(MAX(version), 0) + 1, ?, ?, ?, ?, ?, ?, ?
                  FROM prompt_versions WHERE prompt_id = ?`,
            args: [
              id,
              existing.title,
              existing.description,
              existing.content,
              existing.category,
              JSON.stringify(existing.tags),
              existing.updatedAt,
              updatedAt,
              id,
            ],
          },
          {
            sql: `DELETE FROM prompt_versions
                  WHERE prompt_id = ?
                    AND version <= (SELECT MAX(version) FROM prompt_versions WHERE prompt_id = ?) - ?`,
            args: [id, id, MAX_PROMPT_VERSIONS],
          },
          {
            sql: "DELETE FROM prompt_fingerprints WHERE prompt_id = ?",
            args: [id],
          },
          {
            sql: `UPDATE prompts
                  SET title = ?, description = ?, content = ?, category = ?, tags = ?, updated_at = ?
                  WHERE id = ? AND deleted_at IS NULL`,
            args: [
              updated.title,
              updated.description,
              updated.content,
              updated.category,
              JSON.stringify(updated.tags),
              updatedAt,
              id,
            ],
          },
          {
            sql: "INSERT INTO prompt_fingerprints (prompt_id, fingerprint) VALUES (?, ?)",
            args: [id, contentFingerprint(updated.content)],
          },
          {
            sql: `INSERT INTO prompt_audit (prompt_id, action, actor, created_at, details)
                  VALUES (?, 'update', 'public', ?, ?)`,
            args: [
              id,
              updatedAt,
              JSON.stringify({
                title: updated.title,
                category: updated.category,
                previousTitle: existing.title,
                ...auditDetails,
              }),
            ],
          },
        ]);
        await transaction.commit();
        return updated;
      } catch (error) {
        if (!transaction.closed) await transaction.rollback();
        throw error;
      } finally {
        transaction.close();
      }
    },

    async softDelete(id: string, deletedAt: number) {
      const database = db();
      const result = await database.execute({
        sql: "UPDATE prompts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
        args: [deletedAt, deletedAt, id],
      });
      const prompt = await this.get(id);
      if (!prompt) return null;
      if (result.rowsAffected > 0) {
        await audit(database, id, "soft_delete", "public", deletedAt, { title: prompt.title });
        prompt.deletedAt = deletedAt;
        prompt.updatedAt = deletedAt;
      }
      return { prompt, changed: result.rowsAffected > 0 };
    },

    async restore(id: string, restoredAt: number) {
      const database = db();
      const result = await database.execute({
        sql: "UPDATE prompts SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL",
        args: [restoredAt, id],
      });
      const prompt = await this.get(id);
      if (!prompt) return null;
      if (result.rowsAffected > 0) {
        await audit(database, id, "restore", "admin", restoredAt, { title: prompt.title });
        prompt.deletedAt = null;
        prompt.updatedAt = restoredAt;
      }
      return { prompt, changed: result.rowsAffected > 0 };
    },

    async permanentDelete(id: string, deletedAt: number): Promise<PromptRecord | null> {
      const database = db();
      const prompt = await this.get(id);
      if (!prompt || prompt.deletedAt === null) return null;
      await database.batch(
        [
          { sql: "DELETE FROM prompt_fingerprints WHERE prompt_id = ?", args: [id] },
          { sql: "DELETE FROM prompt_versions WHERE prompt_id = ?", args: [id] },
          { sql: "DELETE FROM prompts WHERE id = ? AND deleted_at IS NOT NULL", args: [id] },
          {
            sql: `INSERT INTO prompt_audit (prompt_id, action, actor, created_at, details)
                  VALUES (?, 'permanent_delete', 'admin', ?, ?)`,
            args: [id, deletedAt, JSON.stringify({ title: prompt.title, category: prompt.category })],
          },
        ],
        "write",
      );
      return prompt;
    },

    async purgeExpiredTrash(cutoff: number, purgedAt: number, retentionDays: number): Promise<number> {
      const database = db();
      const transaction = await database.transaction("write");
      const expiredPromptIds = `SELECT id FROM prompts
                                WHERE deleted_at IS NOT NULL AND deleted_at <= ?
                                ORDER BY deleted_at ASC, id ASC
                                LIMIT ?`;

      try {
        const results = await transaction.batch([
          {
            sql: `INSERT INTO prompt_audit (prompt_id, action, actor, created_at, details)
                  SELECT id, 'permanent_delete', 'system', ?,
                         json_object(
                           'title', title,
                           'category', category,
                           'reason', 'retention_expired',
                           'retentionDays', ?
                         )
                  FROM prompts
                  WHERE id IN (${expiredPromptIds})`,
            args: [purgedAt, retentionDays, cutoff, RETENTION_PURGE_BATCH_SIZE],
          },
          {
            sql: `DELETE FROM prompt_fingerprints
                  WHERE prompt_id IN (${expiredPromptIds})`,
            args: [cutoff, RETENTION_PURGE_BATCH_SIZE],
          },
          {
            sql: `DELETE FROM prompt_versions
                  WHERE prompt_id IN (${expiredPromptIds})`,
            args: [cutoff, RETENTION_PURGE_BATCH_SIZE],
          },
          {
            sql: `DELETE FROM prompts
                  WHERE id IN (${expiredPromptIds})
                    AND deleted_at IS NOT NULL
                    AND deleted_at <= ?`,
            args: [cutoff, RETENTION_PURGE_BATCH_SIZE, cutoff],
          },
        ]);
        await transaction.commit();
        return results[3]?.rowsAffected ?? 0;
      } catch (error) {
        if (!transaction.closed) await transaction.rollback();
        throw error;
      } finally {
        transaction.close();
      }
    },

    async listVersions(promptId: string): Promise<PromptVersionSummary[]> {
      const result = await db().execute({
        sql: `SELECT version, title, category, created_at, replaced_at
              FROM prompt_versions WHERE prompt_id = ?
              ORDER BY version DESC`,
        args: [promptId],
      });
      return (result.rows as unknown as Array<Record<string, unknown>>).map((row) => ({
        version: Number(row.version),
        title: String(row.title),
        category: String(row.category),
        createdAt: Number(row.created_at),
        replacedAt: Number(row.replaced_at),
      }));
    },

    async getVersion(promptId: string, version: number): Promise<PromptVersion | null> {
      const result = await db().execute({
        sql: "SELECT * FROM prompt_versions WHERE prompt_id = ? AND version = ?",
        args: [promptId, version],
      });
      const row = result.rows[0] as unknown as Record<string, unknown> | undefined;
      if (!row) return null;
      return {
        promptId,
        version: Number(row.version),
        title: String(row.title),
        description: String(row.description),
        content: String(row.content),
        category: String(row.category),
        tags: parseTags(String(row.tags)),
        createdAt: Number(row.created_at),
        replacedAt: Number(row.replaced_at),
      };
    },

    async recentPublicDeletions(since: number, limit: number): Promise<RecentPublicDeletions> {
      // Conta só prompts que continuam na lixeira: os já restaurados ou apagados não pedem ação.
      const filter = `FROM prompt_audit AS a
              JOIN prompts AS p ON p.id = a.prompt_id
              WHERE a.action = 'soft_delete'
                AND a.actor = 'public'
                AND a.created_at >= ?
                AND p.deleted_at IS NOT NULL`;
      const total = await db().execute({
        sql: `SELECT COUNT(DISTINCT a.prompt_id) AS count ${filter}`,
        args: [since],
      });
      const ids = await db().execute({
        sql: `SELECT a.prompt_id AS id, MAX(a.created_at) AS last_at ${filter}
              GROUP BY a.prompt_id
              ORDER BY last_at DESC
              LIMIT ?`,
        args: [since, limit],
      });
      return {
        count: Number((total.rows[0] as unknown as { count: number } | undefined)?.count ?? 0),
        promptIds: (ids.rows as unknown as Array<{ id: string }>).map((row) => String(row.id)),
      };
    },

    async listAudit(limit: number): Promise<AuditRecord[]> {
      const result = await db().execute({
        sql: "SELECT * FROM prompt_audit ORDER BY created_at DESC, id DESC LIMIT ?",
        args: [limit],
      });
      return result.rows.map((row) => {
        const item = row as unknown as {
          id: number;
          prompt_id: string;
          action: AuditRecord["action"];
          actor: AuditRecord["actor"];
          created_at: number;
          details: string;
        };
        let details: Record<string, unknown> = {};
        try {
          const parsed: unknown = JSON.parse(item.details);
          if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
            details = parsed as Record<string, unknown>;
          }
        } catch {
          // Mantém detalhes vazios se um registro antigo estiver inválido.
        }
        return {
          id: item.id,
          promptId: item.prompt_id,
          action: item.action,
          actor: item.actor,
          createdAt: item.created_at,
          details,
        };
      });
    },
  } satisfies PromptRepository;
}

export function createTursoRepositoryFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): PromptRepository {
  const url = env.TURSO_DATABASE_URL?.trim() || DEFAULT_TURSO_DATABASE_URL;
  const authToken = env.TURSO_AUTH_TOKEN?.trim();
  return createTursoRepository({ url, authToken, requireAuth: !url.startsWith("file:") });
}
