import { describe, expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { createHandler } from "../src/app";

const root = resolve(import.meta.dir, "..");
const publicDirectory = join(root, "public");
const handler = createHandler({
  staticDir: publicDirectory,
  development: true,
  // Mesmo empacotamento usado por src/server.ts: o main.tsx importa o main-legacy.ts.
  bundleClient: async (name) => {
    const entrypoint = join(root, "src", "client", `${name}.tsx`);
    const result = await Bun.build({ entrypoints: [entrypoint], target: "browser" });
    if (!result.success) throw new Error("Falha ao compilar o cliente.");
    const output = result.outputs.find((item) => item.path.endsWith(`${name}.js`));
    if (!output) throw new Error("Bundle do cliente não encontrado.");
    return output.text();
  },
});

describe("aplicação", () => {
  test("responde ao health check", async () => {
    const response = await handler(new Request("http://localhost/api/health"));
    const payload = (await response.json()) as { status: string; environment: string };

    expect(response.status).toBe(200);
    expect(payload.status).toBe("ok");
    expect(payload.environment).toBe("development");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  test("serve a página inicial", async () => {
    const response = await handler(new Request("http://localhost/"));
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(html).toContain("Banco de Prompts");
  });

  test("empacota o cliente React em desenvolvimento", async () => {
    const response = await handler(new Request("http://localhost/main.js"));
    const javascript = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/javascript");
    expect(javascript).toContain("setupTheme");
    expect(javascript).not.toContain("type Theme");
  });

  test("bloqueia travessia de diretório", async () => {
    const response = await handler(new Request("http://localhost/..%2Fpackage.json"));

    expect(response.status).toBe(404);
  });

  test("retorna 404 para recurso inexistente", async () => {
    const response = await handler(new Request("http://localhost/inexistente.css"));

    expect(response.status).toBe(404);
  });

  test("rejeita métodos não permitidos", async () => {
    const response = await handler(new Request("http://localhost/", { method: "POST" }));

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });

  test("responde a HEAD sem corpo", async () => {
    const response = await handler(new Request("http://localhost/", { method: "HEAD" }));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  test("serve o painel administrativo em /admin", async () => {
    const response = await handler(new Request("http://localhost/admin"));
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Painel administrativo");
  });

  test("delega rotas de API ao handler configurado", async () => {
    const withApi = createHandler({
      staticDir: publicDirectory,
      apiHandler: async () => Response.json({ status: "ok" }),
    });
    const response = await withApi(new Request("http://localhost/api/prompts"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
