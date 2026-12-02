import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const files = [
  join(root, "README.md"),
  ...readdirSync(join(root, "docs"), { recursive: true })
    .filter((file) => String(file).endsWith(".md"))
    .map((file) => join(root, "docs", String(file))),
];

let checked = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (!text.startsWith("---\n")) throw new Error(`Frontmatter ausente: ${file}`);
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = (match[1] ?? "").split("#")[0];
    if (!target || /^[a-z]+:/i.test(target)) continue;
    checked++;
    if (!existsSync(join(dirname(file), target))) {
      throw new Error(`Link quebrado em ${file}: ${target}`);
    }
  }
}

console.log(`OK: ${files.length} documentos, ${checked} links locais verificados.`);
