import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { createApiHandler } from "../src/api";
import { createTursoRepository } from "../src/prompts/turso";
import {
  clientIdFromRequest,
  createTursoRateLimiter,
  DEFAULT_RATE_LIMITS,
  type RateLimitRules,
} from "../src/prompts/rate-limit";

const migrationsDirectory = join(resolve(import.meta.dir, ".."), "migrations");
const migrations = await Promise.all(
  (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFile(join(migrationsDirectory, file), "utf8")),
);

const MINUTE = 60_000;
const rules: RateLimitRules = {
  ...DEFAULT_RATE_LIMITS,
  create: { limit: 2, windowMs: 60 * MINUTE },
  delete: { limit: 1, windowMs: 60 * MINUTE },
};

let database: Client;
let clock: number;
let handler: (request: Request) => Promise<Response>;

beforeEach(async () => {
  database = createClient({ url: "file::memory:" });
  for (const migration of migrations) await database.executeMultiple(migration);
  // Início exato de uma janela de 1 hora, para o Retry-After ser previsível.
  clock = 1_800_000_000_000 - (1_800_000_000_000 % (60 * MINUTE));
  const repository = createTursoRepository({ url: "file::memory:", client: database });
  handler = createApiHandler({
    repository,
    duplicateChecker: async () => ({
      exact: [],
      semantic: { available: false, threshold: 0.9, matches: [] },
      hasConflicts: false,
    }),
    tagger: { async suggest() { return { tags: ["teste"], source: "fallback" }; } },
    smartSearch: { async search() { return { items: [], relevance: {}, mode: "semantic" }; } },
    adminKey: "test-admin-key",
    cronSecret: "test-cron-secret",
    rateLimiter: createTursoRateLimiter({ url: "file::memory:", client: database, rules }),
    now: () => clock,
  });
});

afterEach(() => {
  database.close();
});

function create(content: string, ip = "203.0.113.10") {
  return handler(
    new Request("http://localhost/api/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": `${ip}, 10.0.0.1` },
      body: JSON.stringify({ title: "Prompt de teste", content, category: "Teste" }),
    }),
  );
}

describe("rate limit das rotas públicas", () => {
  test("bloqueia o cadastro acima do limite com 429 e Retry-After", async () => {
    expect((await create("Primeiro conteúdo")).status).toBe(201);
    expect((await create("Segundo conteúdo")).status).toBe(201);

    const blocked = await create("Terceiro conteúdo");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("3600");
    const payload = (await blocked.json()) as { code: string; error: string };
    expect(payload.code).toBe("RATE_LIMITED");
    expect(payload.error).toContain("60 minuto(s)");
  });

  test("conta cada IP separadamente", async () => {
    await create("Conteúdo A");
    await create("Conteúdo B");
    expect((await create("Conteúdo C")).status).toBe(429);
    expect((await create("Conteúdo C", "198.51.100.7")).status).toBe(201);
  });

  test("libera de novo quando a janela vira", async () => {
    await create("Conteúdo A");
    await create("Conteúdo B");
    expect((await create("Conteúdo C")).status).toBe(429);
    clock += 60 * MINUTE;
    expect((await create("Conteúdo C")).status).toBe(201);
  });

  test("limita a exclusão pública separadamente do cadastro", async () => {
    const first = (await (await create("Conteúdo A")).json()) as { item: { id: string } };
    const second = (await (await create("Conteúdo B")).json()) as { item: { id: string } };
    const remove = (id: string) =>
      handler(
        new Request(`http://localhost/api/prompts/${id}`, {
          method: "DELETE",
          headers: { "X-Forwarded-For": "203.0.113.10" },
        }),
      );
    expect((await remove(first.item.id)).status).toBe(200);
    expect((await remove(second.item.id)).status).toBe(429);
  });

  test("não limita a leitura da biblioteca", async () => {
    for (let index = 0; index < 5; index++) {
      const response = await handler(new Request("http://localhost/api/prompts"));
      expect(response.status).toBe(200);
    }
  });

  test("o cron apaga contadores com mais de 24 horas", async () => {
    await create("Conteúdo A");
    clock += 25 * 60 * MINUTE;
    const response = await handler(
      new Request("http://localhost/api/cron/purge-trash", {
        headers: { Authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(response.status).toBe(200);
    expect(((await response.json()) as { rateLimitsCleared: number }).rateLimitsCleared).toBe(1);
  });
});

describe("limitador Turso", () => {
  test("libera a requisição quando a tabela não existe (falha aberta)", async () => {
    const empty = createClient({ url: "file::memory:" });
    const errors: unknown[] = [];
    const limiter = createTursoRateLimiter({
      url: "file::memory:",
      client: empty,
      rules,
      onError: (error) => errors.push(error),
    });
    const result = await limiter.consume("create", "cliente", clock);
    expect(result.allowed).toBe(true);
    expect(errors).toHaveLength(1);
    empty.close();
  });

  test("usa o primeiro IP do X-Forwarded-For e não guarda o IP em texto", () => {
    const id = clientIdFromRequest(
      new Request("http://localhost", { headers: { "X-Forwarded-For": "203.0.113.10, 10.0.0.1" } }),
    );
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(id).not.toContain("203.0.113.10");
    expect(id).toBe(
      clientIdFromRequest(new Request("http://localhost", { headers: { "X-Real-IP": "203.0.113.10" } })),
    );
  });
});
