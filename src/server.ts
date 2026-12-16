import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHandler } from "./app";
import { createApiHandler } from "./api";
import { createTursoRepositoryFromEnv } from "./prompts/turso.js";
import { createDuplicateCheckerFromEnv } from "./prompts/duplicates.js";
import { createTaggerFromEnv } from "./prompts/tagger.js";
import { createJevSearcherFromEnv, createSmartSearch } from "./prompts/search.js";
import { createRateLimiterFromEnv } from "./prompts/rate-limit.js";

const root = resolve(import.meta.dir, "..");
const outputDirectory = join(root, "dist");
const development = process.argv.includes("--dev") || !existsSync(join(outputDirectory, "index.html"));
const clientEntries = {
  main: join(root, "src", "client", "main.tsx"),
  admin: join(root, "src", "client", "admin.tsx"),
};
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT deve ser um número inteiro entre 1 e 65535.");
}

const repository = createTursoRepositoryFromEnv();
const apiHandler = createApiHandler({
  repository,
  duplicateChecker: createDuplicateCheckerFromEnv(repository),
  tagger: createTaggerFromEnv(),
  smartSearch: createSmartSearch({
    repository,
    searcher: createJevSearcherFromEnv(),
  }),
  adminKey: process.env.ADMIN_KEY,
  cronSecret: process.env.CRON_SECRET,
  rateLimiter: createRateLimiterFromEnv(),
});

const server = Bun.serve({
  port,
  hostname: "0.0.0.0",
  development,
  fetch: createHandler({
    staticDir: development ? join(root, "public") : outputDirectory,
    development,
    bundleClient: async (name) => {
      const entrypoint = clientEntries[name as keyof typeof clientEntries];
      if (!entrypoint) throw new Error("Cliente desconhecido.");
      const result = await Bun.build({ entrypoints: [entrypoint], target: "browser" });
      if (!result.success) throw new Error("Falha ao compilar o cliente.");
      const output = result.outputs.find((item) => item.path.endsWith(`/${name}.js`));
      if (!output) throw new Error("Bundle do cliente não encontrado.");
      return output.text();
    },
    apiHandler,
  }),
});

console.log(`Banco de Prompts disponível em http://localhost:${server.port}`);
console.log(`Modo: ${development ? "desenvolvimento" : "produção local"}`);
