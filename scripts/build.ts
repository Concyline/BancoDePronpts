import { cp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const publicDirectory = join(root, "public");
const outputDirectory = join(root, "dist");

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });
await cp(publicDirectory, outputDirectory, { recursive: true });

const result = await Bun.build({
  entrypoints: [
    join(root, "src", "client", "main.tsx"),
    join(root, "src", "client", "admin.tsx"),
  ],
  outdir: outputDirectory,
  naming: "[name].js",
  minify: true,
  sourcemap: "external",
  target: "browser",
});

if (!result.success) {
  console.error("Falha ao compilar o cliente.");
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

console.log(`Build concluído em ${outputDirectory}`);
