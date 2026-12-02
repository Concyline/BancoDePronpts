import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const cssPath = join(resolve(import.meta.dir, ".."), "public", "styles.css");
const css = await readFile(cssPath, "utf8");

function variablesFromBlock(selector: string): Map<string, string> {
  const pattern = new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\n\\}`, "m");
  const block = css.match(pattern)?.[1];
  if (!block) throw new Error(`Bloco CSS não encontrado: ${selector}`);
  const variables = new Map<string, string>();
  for (const match of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    variables.set(match[1] ?? "", (match[2] ?? "").trim());
  }
  return variables;
}

const themes = {
  dark: variablesFromBlock(":root"),
  light: variablesFromBlock('\\[data-theme="light"\\]'),
};

function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) throw new Error(`Cor hexadecimal inválida: ${hex}`);
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function composite(color: string, background: string): [number, number, number] {
  if (color.startsWith("#")) return hexToRgb(color);
  const rgb = color.match(/rgb\(([^)]+)\)/);
  if (rgb?.[1]) {
    const channels = rgb[1].split(",").map((part) => Number(part.trim()));
    if (channels.length === 3 && channels.every((channel) => Number.isFinite(channel))) {
      return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0];
    }
  }
  const rgba = color.match(/rgba\(([^)]+)\)/);
  if (!rgba?.[1]) throw new Error(`Cor não suportada: ${color}`);
  const parts = rgba[1].split(",").map((part) => Number(part.trim()));
  const [red, green, blue, alpha = 1] = parts;
  const bg = hexToRgb(background);
  if (red === undefined || green === undefined || blue === undefined) {
    throw new Error(`Cor rgba inválida: ${color}`);
  }
  return [0, 1, 2].map((index) => {
    const foreground = [red, green, blue][index] ?? 0;
    return Math.round(foreground * alpha + (bg[index] ?? 0) * (1 - alpha));
  }) as [number, number, number];
}

function luminance(rgb: [number, number, number]): number {
  const channels = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function ratio(foreground: string, background: string): number {
  const rgb = composite(foreground, background);
  const bg = hexToRgb(background);
  const a = luminance(rgb);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function value(theme: Map<string, string>, name: string): string {
  const result = theme.get(name);
  if (!result) throw new Error(`Variável não encontrada: ${name}`);
  return result;
}

const textTokens = [
  "text",
  "text-muted",
  "text-subtle",
  "accent",
  "accent-strong",
  "cyan",
  "green",
  "danger-text",
  "warning-text",
  "success-text",
];
const backgrounds = ["background", "background-soft", "surface", "surface-hover"];

let failures = 0;
for (const [name, theme] of Object.entries(themes)) {
  console.log(`\nTema ${name}`);
  for (const token of textTokens) {
    for (const background of backgrounds) {
      const measured = ratio(value(theme, token), value(theme, background));
      if (measured < 7) {
        failures++;
        console.error(`FAIL ${token} sobre ${background}: ${measured.toFixed(2)}:1`);
      }
    }
  }

  const buttonChecks: Array<[string, string, string, number]> = [
    ["accent-contrast", "accent", "texto em botão primário", 7],
    ["accent-contrast", "accent-strong", "texto em botão primário hover", 7],
    ["on-danger", "danger-button", "texto em botão destrutivo", 7],
    ["on-danger", "danger-button-hover", "texto em botão destrutivo hover", 7],
  ];
  for (const [foreground, background, label, minimum] of buttonChecks) {
    const measured = ratio(value(theme, foreground), value(theme, background));
    if (measured < minimum) {
      failures++;
      console.error(`FAIL ${label}: ${measured.toFixed(2)}:1`);
    }
  }

  for (const background of backgrounds) {
    const measured = ratio(value(theme, "focus"), value(theme, background));
    if (measured < 3) {
      failures++;
      console.error(`FAIL focus sobre ${background}: ${measured.toFixed(2)}:1`);
    }
  }

  for (const borderToken of ["border", "border-strong", "danger-border"]) {
    for (const background of backgrounds) {
      const border = value(theme, borderToken);
      const rgb = composite(border, value(theme, background));
      const measured = ratio(`rgb(${rgb.join(",")})`, value(theme, background));
      if (measured < 3) {
        failures++;
        console.error(`FAIL ${borderToken} sobre ${background}: ${measured.toFixed(2)}:1`);
      }
    }
  }
}

if (failures > 0) {
  console.error(`\n${failures} violação(ões) de contraste encontrada(s).`);
  process.exit(1);
}
console.log("\nContraste aprovado: texto >= 7:1 e elementos de interface >= 3:1.");
