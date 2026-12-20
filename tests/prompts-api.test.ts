import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { createApiHandler } from "../src/api";
import { createTursoRepository } from "../src/prompts/turso";
import { createDuplicateChecker, duplicateThreshold } from "../src/prompts/duplicates";
import { JevUnavailableError, type JevClient } from "../src/prompts/jev";

const migrationsDirectory = join(resolve(import.meta.dir, ".."), "migrations");
const migrations = await Promise.all(
  (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFile(join(migrationsDirectory, file), "utf8")),
);

let database: Client;
let handler: (request: Request) => Promise<Response>;
let timestamp = 1_800_000_000_000;
let semanticProbabilities: Record<string, number>;
let jevAvailable: boolean;

const adminHeaders = { Authorization: "Bearer test-admin-key" };

beforeEach(async () => {
  database = createClient({ url: "file::memory:" });
  for (const migration of migrations) await database.executeMultiple(migration);
  semanticProbabilities = {};
  jevAvailable = true;
  const repository = createTursoRepository({ url: "file::memory:", client: database });
  const jev: JevClient = {
    async evaluateSimilarity(_input, candidates) {
      if (!jevAvailable) throw new JevUnavailableError("Jev indisponível no teste.");
      return {
        probabilities: Object.fromEntries(
          candidates.map((_candidate, index) => [
            `candidate_${index + 1}`,
            semanticProbabilities[`candidate_${index + 1}`] ?? 0,
          ]),
        ),
        confidence: {},
      };
    },
  };
  handler = createApiHandler({
    repository,
    // Simula uma configuração legada para garantir o piso de 90%.
    duplicateChecker: createDuplicateChecker({ repository, jev, threshold: 0.89 }),
    tagger: {
      async suggest() {
        return { tags: ["engenharia", "revisão"], source: "deepseek" };
      },
    },
    smartSearch: {
      async search() {
        return { items: [], relevance: {}, mode: "semantic" };
      },
    },
    adminKey: "test-admin-key",
    cronSecret: "test-cron-secret",
    now: () => timestamp++,
  });
});

afterEach(() => {
  database.close();
});

describe("limite de duplicidade semântica", () => {
  test("gera conflito com probabilidade igual ou superior a 90%", async () => {
    await createPrompt();
    const body = {
      title: "Revisão segura de código",
      description: "Análise de segurança",
      content: "Revise o código e aponte riscos de segurança e melhorias.",
      category: "Engenharia",
      tags: ["segurança"],
    };
    const checkDuplicate = () =>
      handler(
        new Request("http://localhost/api/prompts/check-duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );

    semanticProbabilities.candidate_1 = 0.899;
    const belowLimit = await checkDuplicate();
    expect(await belowLimit.json()).toMatchObject({
      semantic: { threshold: 0.9, matches: [] },
      hasConflicts: false,
    });

    semanticProbabilities.candidate_1 = 0.9;
    const atLimit = await checkDuplicate();
    expect(await atLimit.json()).toMatchObject({
      semantic: { threshold: 0.9, matches: [{ probability: 0.9 }] },
      hasConflicts: true,
    });

    semanticProbabilities.candidate_1 = 0.901;
    const aboveLimit = await checkDuplicate();
    expect(await aboveLimit.json()).toMatchObject({
      semantic: { threshold: 0.9, matches: [{ probability: 0.901 }] },
      hasConflicts: true,
    });
  });

  test("ignora configurações abaixo de 90%", () => {
    expect(duplicateThreshold(undefined)).toBe(0.9);
    expect(duplicateThreshold("0.89")).toBe(0.9);
    expect(duplicateThreshold("0.95")).toBe(0.95);
  });
});

async function createPrompt(overrides: Record<string, unknown> = {}) {
  const response = await handler(
    new Request("http://localhost/api/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Revisão de código",
        description: "Uma revisão objetiva",
        content: "Revise o código e aponte melhorias.",
        category: "Engenharia",
        tags: ["Java", "Código"],
        ...overrides,
      }),
    }),
  );
  return {
    response,
    payload: (await response.json()) as {
      item: {
        id: string;
        title: string;
        description: string;
        content: string;
        category: string;
        tags: string[];
        createdAt: number;
        updatedAt: number;
      };
      tagging?: { source: string };
      code?: string;
    },
  };
}

describe("API pública de prompts", () => {
  test("cadastra e lista um prompt ativo", async () => {
    const created = await createPrompt();
    expect(created.response.status).toBe(201);
    expect(created.payload.item.id).toBeTruthy();

    const response = await handler(new Request("http://localhost/api/prompts"));
    const payload = (await response.json()) as { items: Array<{ id: string; deletedAt: number | null }> };

    expect(response.status).toBe(200);
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0]?.id).toBe(created.payload.item.id);
    expect(payload.items[0]?.deletedAt).toBeNull();
  });

  test("aceita o caminho reescrito pela Vercel", async () => {
    const response = await handler(new Request("http://localhost/api/index?path=prompts"));
    expect(response.status).toBe(200);
    expect((await response.json()).items).toEqual([]);
  });

  test("substitui tags enviadas pelo cliente pelas tags automáticas", async () => {
    const created = await createPrompt({ tags: ["tag-manual"] });
    expect(created.response.status).toBe(201);
    expect(created.payload.item.tags).toEqual(["engenharia", "revisão"]);
    expect(created.payload.tagging?.source).toBe("deepseek");
  });

  test("rejeita cadastro inválido", async () => {
    const response = await handler(
      new Request("http://localhost/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "x", content: "", category: "", tags: [] }),
      }),
    );

    expect(response.status).toBe(400);
  });

  test("bloqueia duplicidade exata após normalização do conteúdo", async () => {
    await createPrompt();
    const duplicate = await createPrompt({
      title: "Outro título",
      content: "  REVISE   o código e aponte melhorias.  ",
    });

    expect(duplicate.response.status).toBe(409);
    expect(duplicate.payload).toMatchObject({ code: "EXACT_DUPLICATE" });
  });

  test("sugere duplicidade semântica e permite confirmação explícita", async () => {
    await createPrompt();
    semanticProbabilities.candidate_1 = 0.95;
    const body = {
      title: "Análise de qualidade",
      description: "Outra redação",
      content: "Analise a implementação e recomende melhorias de qualidade.",
      category: "Engenharia",
      tags: ["análise"],
    };
    const request = () =>
      new Request("http://localhost/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    const conflict = await handler(request());
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ code: "POSSIBLE_DUPLICATE" });

    const confirmed = await handler(
      new Request("http://localhost/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, confirmDuplicates: true }),
      }),
    );
    expect(confirmed.status).toBe(201);
  });

  test("edita um prompt ativo, ignora a si próprio na checagem e audita a alteração", async () => {
    const created = await createPrompt();
    const body = {
      title: "Revisão de código atualizada",
      description: "Revisão objetiva com foco em qualidade.",
      content: created.payload.item.content,
      category: created.payload.item.category,
      tags: [],
    };
    const check = await handler(
      new Request("http://localhost/api/prompts/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, excludePromptId: created.payload.item.id }),
      }),
    );
    expect(await check.json()).toMatchObject({ exact: [], hasConflicts: false });

    const response = await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    const updated = (await response.json()) as {
      item: typeof created.payload.item;
      tagging: { source: string };
    };

    expect(response.status).toBe(200);
    expect(updated.item).toMatchObject({
      id: created.payload.item.id,
      title: body.title,
      content: body.content,
      tags: ["engenharia", "revisão"],
      createdAt: created.payload.item.createdAt,
    });
    expect(updated.item.updatedAt).toBeGreaterThan(created.payload.item.updatedAt);
    expect(updated.tagging.source).toBe("deepseek");

    const auditResponse = await handler(
      new Request("http://localhost/api/admin/audit", { headers: adminHeaders }),
    );
    const auditPayload = (await auditResponse.json()) as {
      items: Array<{ promptId: string; action: string; actor: string }>;
    };
    expect(auditPayload.items).toContainEqual(
      expect.objectContaining({
        promptId: created.payload.item.id,
        action: "update",
        actor: "public",
      }),
    );
  });

  test("pede confirmação para editar quando encontra duplicidade semântica", async () => {
    const created = await createPrompt();
    await createPrompt({
      title: "Análise de implementação",
      content: "Analise a implementação e recomende melhorias de qualidade.",
    });
    semanticProbabilities.candidate_1 = 0.95;
    const body = {
      title: "Revisão com foco em segurança",
      description: "Analise os riscos.",
      content: "Inspecione o código e identifique riscos de qualidade.",
      category: "Engenharia",
      tags: [],
    };
    const request = (confirmDuplicates = false) =>
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, confirmDuplicates }),
      });

    const conflict = await handler(request());
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ code: "POSSIBLE_DUPLICATE" });

    const confirmed = await handler(request(true));
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({ item: { title: body.title } });
  });

  test("bloqueia edição quando outro prompt já tem conteúdo idêntico", async () => {
    const created = await createPrompt();
    const other = await createPrompt({
      title: "Planejamento semanal",
      content: "Organize as tarefas da semana.",
    });
    const response = await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Prompt atualizado",
          description: "Tentativa de duplicação",
          content: other.payload.item.content,
          category: other.payload.item.category,
          tags: [],
        }),
      }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "EXACT_DUPLICATE" });
  });

  test("não permite editar um prompt movido para a lixeira", async () => {
    const created = await createPrompt();
    await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }),
    );
    const response = await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Tentativa de edição",
          content: created.payload.item.content,
          category: created.payload.item.category,
        }),
      }),
    );

    expect(response.status).toBe(404);
  });

  test("mantém a checagem exata quando o Jev está indisponível", async () => {
    await createPrompt();
    jevAvailable = false;
    const created = await createPrompt({
      title: "Prompt diferente",
      content: "Crie um plano de estudos para uma certificação.",
    });

    expect(created.response.status).toBe(201);
    expect(created.payload).toMatchObject({
      duplicateCheck: { semantic: { available: false } },
    });
  });

  test("exclusão pública aplica soft delete e some da biblioteca", async () => {
    const created = await createPrompt();
    const deleted = await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }),
    );
    expect(deleted.status).toBe(200);
    expect((await deleted.json()).changed).toBe(true);

    const list = await handler(new Request("http://localhost/api/prompts"));
    expect((await list.json()).items).toEqual([]);

    const detail = await handler(new Request(`http://localhost/api/prompts/${created.payload.item.id}`));
    expect(detail.status).toBe(404);
  });

  test("exclusão pública é idempotente", async () => {
    const created = await createPrompt();
    const url = `http://localhost/api/prompts/${created.payload.item.id}`;
    await handler(new Request(url, { method: "DELETE" }));
    const repeated = await handler(new Request(url, { method: "DELETE" }));

    expect(repeated.status).toBe(200);
    expect((await repeated.json()).changed).toBe(false);
  });

  test("busca filtra pelo conteúdo", async () => {
    await createPrompt();
    await createPrompt({ title: "Planejamento", content: "Organize as tarefas." });
    const response = await handler(new Request("http://localhost/api/prompts?q=organize"));
    const payload = (await response.json()) as { items: Array<{ title: string }> };

    expect(payload.items.map((item) => item.title)).toEqual(["Planejamento"]);
  });

  test("resume apenas totais públicos do acervo", async () => {
    const first = await createPrompt();
    await createPrompt({
      title: "Planejamento",
      content: "Organize as tarefas em um plano semanal.",
      category: "Produtividade",
    });
    await handler(new Request(`http://localhost/api/prompts/${first.payload.item.id}`, { method: "DELETE" }));

    const response = await handler(new Request("http://localhost/api/prompts/summary"));
    expect(await response.json()).toEqual({ active: 1, categories: 1 });
  });
});

describe("painel administrativo", () => {
  test("bloqueia acesso sem a chave", async () => {
    const response = await handler(new Request("http://localhost/api/admin/prompts?status=trashed"));
    expect(response.status).toBe(401);
  });

  test("lista a lixeira e restaura um prompt", async () => {
    const created = await createPrompt();
    await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }),
    );

    const trash = await handler(
      new Request("http://localhost/api/admin/prompts?status=trashed", { headers: adminHeaders }),
    );
    const trashPayload = (await trash.json()) as { items: Array<{ id: string }> };
    expect(trashPayload.items).toHaveLength(1);

    const restored = await handler(
      new Request(`http://localhost/api/admin/prompts/${created.payload.item.id}/restore`, {
        method: "POST",
        headers: adminHeaders,
      }),
    );
    expect(restored.status).toBe(200);
    expect((await restored.json()).changed).toBe(true);

    const publicList = await handler(new Request("http://localhost/api/prompts"));
    expect((await publicList.json()).items).toHaveLength(1);
  });

  test("exclui definitivamente apenas prompts da lixeira", async () => {
    const created = await createPrompt();
    const activeDelete = await handler(
      new Request(`http://localhost/api/admin/prompts/${created.payload.item.id}`, {
        method: "DELETE",
        headers: adminHeaders,
      }),
    );
    expect(activeDelete.status).toBe(409);

    await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }),
    );
    const permanent = await handler(
      new Request(`http://localhost/api/admin/prompts/${created.payload.item.id}`, {
        method: "DELETE",
        headers: adminHeaders,
      }),
    );
    expect(permanent.status).toBe(200);

    const trash = await handler(
      new Request("http://localhost/api/admin/prompts?status=trashed", { headers: adminHeaders }),
    );
    expect((await trash.json()).items).toEqual([]);
  });

  test("registra a trilha de auditoria", async () => {
    const created = await createPrompt();
    await handler(
      new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }),
    );
    const response = await handler(
      new Request("http://localhost/api/admin/audit", { headers: adminHeaders }),
    );
    const payload = (await response.json()) as { items: Array<{ action: string; actor: string }> };

    expect(payload.items.map((item) => item.action)).toEqual(["soft_delete", "create"]);
    expect(payload.items[0]?.actor).toBe("public");
  });

  test("reaplica migrations sem perder o histórico de auditoria", async () => {
    const created = await createPrompt();
    for (const migration of migrations) await database.executeMultiple(migration);

    const response = await handler(
      new Request("http://localhost/api/admin/audit", { headers: adminHeaders }),
    );
    const payload = (await response.json()) as {
      items: Array<{ promptId: string; action: string; actor: string }>;
    };
    expect(payload.items).toContainEqual(
      expect.objectContaining({
        promptId: created.payload.item.id,
        action: "create",
        actor: "public",
      }),
    );
  });

  test("apaga automaticamente só os itens que completaram 30 dias na lixeira", async () => {
    const expired = await createPrompt();
    const expiredDeleteResponse = await handler(
      new Request(`http://localhost/api/prompts/${expired.payload.item.id}`, { method: "DELETE" }),
    );
    const expiredDelete = (await expiredDeleteResponse.json()) as {
      item: { deletedAt: number };
    };

    const recent = await createPrompt({
      title: "Prompt recente",
      content: "Planeje uma reunião semanal.",
    });
    await handler(
      new Request(`http://localhost/api/prompts/${recent.payload.item.id}`, { method: "DELETE" }),
    );
    const active = await createPrompt({
      title: "Prompt ativo",
      content: "Resuma a documentação técnica.",
    });

    const unauthorized = await handler(new Request("http://localhost/api/cron/purge-trash"));
    expect(unauthorized.status).toBe(401);

    const retentionMs = 30 * 24 * 60 * 60 * 1_000;
    timestamp = expiredDelete.item.deletedAt + retentionMs;
    const purged = await handler(
      new Request("http://localhost/api/cron/purge-trash", {
        headers: { Authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(purged.status).toBe(200);
    expect(await purged.json()).toEqual({ deleted: 1, retentionDays: 30 });

    const trash = await handler(
      new Request("http://localhost/api/admin/prompts?status=trashed", { headers: adminHeaders }),
    );
    const trashPayload = (await trash.json()) as { items: Array<{ id: string }> };
    expect(trashPayload.items.map((item) => item.id)).toEqual([recent.payload.item.id]);

    const activeList = await handler(new Request("http://localhost/api/prompts"));
    const activePayload = (await activeList.json()) as { items: Array<{ id: string }> };
    expect(activePayload.items.map((item) => item.id)).toContain(active.payload.item.id);

    const auditResponse = await handler(
      new Request("http://localhost/api/admin/audit", { headers: adminHeaders }),
    );
    const auditPayload = (await auditResponse.json()) as {
      items: Array<{
        promptId: string;
        action: string;
        actor: string;
        details: Record<string, unknown>;
      }>;
    };
    expect(auditPayload.items).toContainEqual(
      expect.objectContaining({
        promptId: expired.payload.item.id,
        action: "permanent_delete",
        actor: "system",
        details: expect.objectContaining({ reason: "retention_expired", retentionDays: 30 }),
      }),
    );

    const recreated = await createPrompt({
      title: "Prompt recriado após expiração",
      content: "Revise o código e aponte melhorias.",
    });
    expect(recreated.response.status).toBe(201);
  });

  test("retorna 503 quando o banco não está configurado", async () => {
    handler = createApiHandler({
      repository: createTursoRepository({
        url: "libsql://example.invalid",
        requireAuth: true,
      }),
      duplicateChecker: async () => ({
        exact: [],
        semantic: { available: false, threshold: 0.9, matches: [] },
        hasConflicts: false,
      }),
      tagger: { async suggest() { return { tags: [], source: "fallback" }; } },
      smartSearch: { async search() { return { items: [], relevance: {}, mode: "semantic" }; } },
      adminKey: "test-admin-key",
    });
    const response = await handler(new Request("http://localhost/api/prompts"));
    expect(response.status).toBe(503);
  });
});

describe("pesquisa inteligente na API", () => {
  test("devolve itens, modo e percentuais de aproximação", async () => {
    const item = {
      id: "prompt-java",
      title: "Revisão de Java",
      description: "Qualidade",
      content: "Revise classes Java.",
      category: "Engenharia",
      tags: ["java"],
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };
    handler = createApiHandler({
      repository: createTursoRepository({ url: "file::memory:", client: database }),
      duplicateChecker: async () => ({
        exact: [],
        semantic: { available: false, threshold: 0.9, matches: [] },
        hasConflicts: false,
      }),
      tagger: { async suggest() { return { tags: [], source: "fallback" }; } },
      smartSearch: {
        async search() {
          return {
            items: [item],
            relevance: {
              [item.id]: { id: item.id, score: 0.94, reason: "", source: "jev" },
            },
            mode: "semantic",
          };
        },
      },
      adminKey: "test-admin-key",
    });

    const response = await handler(
      new Request("http://localhost/api/prompts/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "revisar código java" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      items: [item],
      mode: "semantic",
      matches: [{ id: "prompt-java", score: 0.94, source: "jev" }],
    });
  });
});

describe("filtros da biblioteca", () => {
  const tagsByTitle: Record<string, string[]> = {
    "Revisão Java": ["java", "revisão"],
    "Revisão Python": ["python", "revisão"],
    "Plano semanal": ["planejamento"],
  };

  beforeEach(() => {
    const repository = createTursoRepository({ url: "file::memory:", client: database });
    handler = createApiHandler({
      repository,
      duplicateChecker: async () => ({
        exact: [],
        semantic: { available: false, threshold: 0.9, matches: [] },
        hasConflicts: false,
      }),
      tagger: {
        async suggest(input) {
          return { tags: tagsByTitle[input.title] ?? ["geral"], source: "deepseek" };
        },
      },
      smartSearch: {
        async search() {
          const { items } = await repository.list({ limit: 50, status: "active" });
          return {
            items,
            relevance: Object.fromEntries(
              items.map((item) => [item.id, { id: item.id, score: 0.9, reason: "", source: "jev" as const }]),
            ),
            mode: "semantic",
          };
        },
      },
      adminKey: "test-admin-key",
      now: () => timestamp++,
    });
  });

  async function seed() {
    await createPrompt({ title: "Revisão Java", content: "Revise o código Java.", category: "Engenharia" });
    await createPrompt({ title: "Revisão Python", content: "Revise o código Python.", category: "Engenharia" });
    const plan = await createPrompt({
      title: "Plano semanal",
      content: "Organize as tarefas da semana.",
      category: "Produtividade",
    });
    return plan.payload.item.id;
  }

  async function titles(query: string) {
    const response = await handler(new Request(`http://localhost/api/prompts?${query}`));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { items: Array<{ title: string }> };
    return payload.items.map((item) => item.title).sort();
  }

  test("filtra a listagem por categoria, sem diferenciar maiúsculas", async () => {
    await seed();
    expect(await titles("category=engenharia")).toEqual(["Revisão Java", "Revisão Python"]);
  });

  test("filtra a listagem por tag", async () => {
    await seed();
    expect(await titles("tag=revis%C3%A3o")).toEqual(["Revisão Java", "Revisão Python"]);
    expect(await titles("tag=Python")).toEqual(["Revisão Python"]);
  });

  test("combina categoria, tag e texto", async () => {
    await seed();
    expect(await titles("category=Engenharia&tag=revis%C3%A3o&q=java")).toEqual(["Revisão Java"]);
    expect(await titles("category=Produtividade&tag=java")).toEqual([]);
  });

  test("rejeita filtro longo demais", async () => {
    const response = await handler(new Request(`http://localhost/api/prompts?tag=${"a".repeat(25)}`));
    expect(response.status).toBe(400);
  });

  test("devolve facetas apenas do acervo ativo", async () => {
    const planId = await seed();
    await handler(new Request(`http://localhost/api/prompts/${planId}`, { method: "DELETE" }));

    const response = await handler(new Request("http://localhost/api/prompts/facets"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      categories: [{ name: "Engenharia", count: 2 }],
      tags: [
        { name: "revisão", count: 2 },
        { name: "java", count: 1 },
        { name: "python", count: 1 },
      ],
    });
  });

  test("aplica os filtros à pesquisa inteligente", async () => {
    await seed();
    const response = await handler(
      new Request("http://localhost/api/prompts/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "revisar código", category: "engenharia", tag: "java" }),
      }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      items: Array<{ id: string; title: string }>;
      matches: Array<{ id: string }>;
    };
    expect(payload.items.map((item) => item.title)).toEqual(["Revisão Java"]);
    expect(payload.matches.map((match) => match.id)).toEqual(payload.items.map((item) => item.id));
  });
});

describe("alerta de exclusão em massa", () => {
  async function createAndDelete(total: number) {
    const ids: string[] = [];
    for (let index = 0; index < total; index++) {
      const created = await createPrompt({
        title: `Prompt ${index}`,
        content: `Conteúdo exclusivo número ${index}.`,
      });
      ids.push(created.payload.item.id);
      await handler(new Request(`http://localhost/api/prompts/${created.payload.item.id}`, { method: "DELETE" }));
    }
    return ids;
  }

  async function alerts() {
    const response = await handler(new Request("http://localhost/api/admin/alerts", { headers: adminHeaders }));
    expect(response.status).toBe(200);
    return ((await response.json()) as {
      massDeletion: { triggered: boolean; count: number; threshold: number; windowMinutes: number };
    }).massDeletion;
  }

  test("exige a chave administrativa", async () => {
    const response = await handler(new Request("http://localhost/api/admin/alerts"));
    expect(response.status).toBe(401);
  });

  test("não alerta abaixo do limite", async () => {
    await createAndDelete(9);
    expect(await alerts()).toMatchObject({ triggered: false, count: 9, threshold: 10, windowMinutes: 60 });
  });

  test("alerta ao atingir 10 exclusões públicas na última hora", async () => {
    await createAndDelete(10);
    expect(await alerts()).toMatchObject({ triggered: true, count: 10 });
  });

  test("ignora exclusões com mais de uma hora", async () => {
    await createAndDelete(10);
    timestamp += 61 * 60_000;
    expect(await alerts()).toMatchObject({ triggered: false, count: 0 });
  });

  test("restaura em lote as exclusões recentes e registra na auditoria", async () => {
    const ids = await createAndDelete(10);
    const response = await handler(
      new Request("http://localhost/api/admin/alerts/mass-deletion/restore", {
        method: "POST",
        headers: adminHeaders,
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ restored: 10, remaining: 0 });
    expect(await alerts()).toMatchObject({ triggered: false, count: 0 });

    const list = await handler(new Request("http://localhost/api/prompts?limit=50"));
    const payload = (await list.json()) as { items: Array<{ id: string }> };
    expect(payload.items.map((item) => item.id).sort()).toEqual([...ids].sort());

    const audit = await handler(new Request("http://localhost/api/admin/audit?limit=100", { headers: adminHeaders }));
    const entries = ((await audit.json()) as { items: Array<{ action: string; actor: string }> }).items;
    expect(entries.filter((entry) => entry.action === "restore" && entry.actor === "admin")).toHaveLength(10);
  });

  test("não conta prompts já restaurados individualmente", async () => {
    const ids = await createAndDelete(10);
    await handler(
      new Request(`http://localhost/api/admin/prompts/${ids[0]}/restore`, { method: "POST", headers: adminHeaders }),
    );
    expect(await alerts()).toMatchObject({ triggered: false, count: 9 });
  });
});

describe("exportação e importação do acervo", () => {
  async function exportFile(query = "") {
    const response = await handler(new Request(`http://localhost/api/admin/export${query}`, { headers: adminHeaders }));
    return response;
  }

  async function importFile(body: unknown, dryRun = false) {
    const response = await handler(
      new Request(`http://localhost/api/admin/import${dryRun ? "?dryRun=true" : ""}`, {
        method: "POST",
        headers: { ...adminHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    return {
      status: response.status,
      payload: (await response.json()) as {
        dryRun: boolean;
        ready: number;
        created: number;
        skipped: Array<{ index: number; reason: string }>;
        invalid: Array<{ index: number; reason: string }>;
        error?: string;
      },
    };
  }

  test("exige a chave administrativa", async () => {
    expect((await handler(new Request("http://localhost/api/admin/export"))).status).toBe(401);
    expect(
      (await handler(new Request("http://localhost/api/admin/import", { method: "POST", body: "{}" }))).status,
    ).toBe(401);
  });

  test("exporta os ativos em JSON com cabeçalho de download", async () => {
    await createPrompt();
    const trashed = await createPrompt({ title: "Planejamento", content: "Organize as tarefas." });
    await handler(new Request(`http://localhost/api/prompts/${trashed.payload.item.id}`, { method: "DELETE" }));

    const response = await exportFile();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toMatch(/attachment; filename="banco-de-prompts-\d{4}-\d{2}-\d{2}\.json"/);
    const file = (await response.json()) as { format: string; version: number; count: number; items: Array<{ title: string }> };
    expect(file).toMatchObject({ format: "banco-de-prompts", version: 1, count: 1 });
    expect(file.items.map((item) => item.title)).toEqual(["Revisão de código"]);

    const all = (await (await exportFile("?status=all")).json()) as { count: number };
    expect(all.count).toBe(2);
  });

  test("exporta em Markdown sem quebrar blocos com crases", async () => {
    await createPrompt({ content: "Use ```ts\nconst a = 1;\n``` como exemplo." });
    const response = await exportFile("?format=markdown");
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    const markdown = await response.text();
    expect(markdown).toContain("## Revisão de código");
    expect(markdown).toContain("````\nUse ```ts");
  });

  test("rejeita formato desconhecido", async () => {
    expect((await exportFile("?format=csv")).status).toBe(400);
  });

  test("prévia não grava e a importação ignora duplicados e itens inválidos", async () => {
    await createPrompt();
    const exported = (await (await exportFile()).json()) as { items: unknown[] };
    const file = {
      format: "banco-de-prompts",
      version: 1,
      items: [
        ...exported.items,
        { title: "Plano semanal", content: "Organize a semana em blocos.", category: "Produtividade", tags: [] },
        { title: "Plano repetido", content: "organize   a semana em blocos.", category: "Produtividade" },
        { title: "x", content: "", category: "Teste" },
      ],
    };

    const preview = await importFile(file, true);
    expect(preview.status).toBe(200);
    expect(preview.payload).toMatchObject({ dryRun: true, ready: 1, created: 0 });
    expect(preview.payload.skipped.map((item) => item.index)).toEqual([0, 2]);
    expect(preview.payload.invalid.map((item) => item.index)).toEqual([3]);

    const listBefore = (await (await handler(new Request("http://localhost/api/prompts"))).json()) as { items: unknown[] };
    expect(listBefore.items).toHaveLength(1);

    const result = await importFile(file);
    expect(result.payload).toMatchObject({ dryRun: false, ready: 1, created: 1 });

    const list = (await (await handler(new Request("http://localhost/api/prompts?q=semana"))).json()) as {
      items: Array<{ title: string; tags: string[] }>;
    };
    expect(list.items.map((item) => item.title)).toEqual(["Plano semanal"]);
    expect(list.items[0]?.tags.length).toBeGreaterThan(0);

    const audit = (await (await handler(new Request("http://localhost/api/admin/audit", { headers: adminHeaders }))).json()) as {
      items: Array<{ action: string; actor: string; details: { source?: string } }>;
    };
    expect(audit.items[0]).toMatchObject({ action: "create", actor: "admin", details: { source: "import" } });

    const again = await importFile(file);
    expect(again.payload.created).toBe(0);
  });

  test("rejeita arquivo de outro formato ou grande demais", async () => {
    expect((await importFile({ items: [] })).status).toBe(400);
    const tooMany = {
      format: "banco-de-prompts",
      version: 1,
      items: Array.from({ length: 201 }, (_, index) => ({ title: `Item ${index}`, content: "x", category: "Teste" })),
    };
    const response = await importFile(tooMany);
    expect(response.status).toBe(400);
    expect(response.payload.error).toContain("200");
  });
});

describe("histórico de versões", () => {
  async function edit(id: string, overrides: Record<string, unknown>) {
    return handler(
      new Request(`http://localhost/api/prompts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Revisão de código",
          description: "Uma revisão objetiva",
          content: "Revise o código e aponte melhorias.",
          category: "Engenharia",
          ...overrides,
        }),
      }),
    );
  }

  async function versions(id: string) {
    const response = await handler(new Request(`http://localhost/api/prompts/${id}/versions`));
    expect(response.status).toBe(200);
    return ((await response.json()) as { items: Array<{ version: number; title: string }> }).items;
  }

  test("prompt sem edição não tem versões anteriores", async () => {
    const created = await createPrompt();
    expect(await versions(created.payload.item.id)).toEqual([]);
  });

  test("cada edição guarda a versão anterior, da mais recente para a mais antiga", async () => {
    const created = await createPrompt();
    const id = created.payload.item.id;
    expect((await edit(id, { title: "Revisão v2", content: "Conteúdo da segunda versão." })).status).toBe(200);
    expect((await edit(id, { title: "Revisão v3", content: "Conteúdo da terceira versão." })).status).toBe(200);

    expect((await versions(id)).map((item) => [item.version, item.title])).toEqual([
      [2, "Revisão v2"],
      [1, "Revisão de código"],
    ]);

    const response = await handler(new Request(`http://localhost/api/prompts/${id}/versions/1`));
    const payload = (await response.json()) as { item: { content: string; tags: string[] } };
    expect(payload.item.content).toBe("Revise o código e aponte melhorias.");
    expect(payload.item.tags).toEqual(["engenharia", "revisão"]);
  });

  test("restaura uma versão, guarda a atual e registra na auditoria", async () => {
    const created = await createPrompt();
    const id = created.payload.item.id;
    await edit(id, { title: "Revisão v2", content: "Conteúdo da segunda versão." });

    const response = await handler(
      new Request(`http://localhost/api/prompts/${id}/versions/1/restore`, { method: "POST" }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { item: { title: string; content: string }; restoredVersion: number };
    expect(payload.restoredVersion).toBe(1);
    expect(payload.item).toMatchObject({ title: "Revisão de código", content: "Revise o código e aponte melhorias." });

    expect((await versions(id)).map((item) => item.title)).toEqual(["Revisão v2", "Revisão de código"]);

    const audit = (await (await handler(new Request("http://localhost/api/admin/audit", { headers: adminHeaders }))).json()) as {
      items: Array<{ action: string; details: { restoredVersion?: number } }>;
    };
    expect(audit.items[0]).toMatchObject({ action: "update", details: { restoredVersion: 1 } });
  });

  test("bloqueia restauração quando outro prompt já tem aquele conteúdo", async () => {
    const created = await createPrompt();
    const id = created.payload.item.id;
    await edit(id, { content: "Conteúdo novo do primeiro prompt." });
    await createPrompt({ title: "Outro prompt", content: "Revise o código e aponte melhorias." });

    const response = await handler(
      new Request(`http://localhost/api/prompts/${id}/versions/1/restore`, { method: "POST" }),
    );
    expect(response.status).toBe(409);
  });

  test("responde 404 para versão inexistente ou prompt na lixeira e 400 para versão inválida", async () => {
    const created = await createPrompt();
    const id = created.payload.item.id;
    expect((await handler(new Request(`http://localhost/api/prompts/${id}/versions/9`))).status).toBe(404);
    expect((await handler(new Request(`http://localhost/api/prompts/${id}/versions/abc`))).status).toBe(400);
    await handler(new Request(`http://localhost/api/prompts/${id}`, { method: "DELETE" }));
    expect((await handler(new Request(`http://localhost/api/prompts/${id}/versions`))).status).toBe(404);
  });

  test("exclusão definitiva apaga também as versões", async () => {
    const created = await createPrompt();
    const id = created.payload.item.id;
    await edit(id, { content: "Segunda versão." });
    await handler(new Request(`http://localhost/api/prompts/${id}`, { method: "DELETE" }));
    await handler(new Request(`http://localhost/api/admin/prompts/${id}`, { method: "DELETE", headers: adminHeaders }));

    const remaining = await database.execute({
      sql: "SELECT COUNT(*) AS count FROM prompt_versions WHERE prompt_id = ?",
      args: [id],
    });
    expect(Number((remaining.rows[0] as unknown as { count: number }).count)).toBe(0);
  });
});
