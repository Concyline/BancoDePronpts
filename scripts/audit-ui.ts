import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium, type Browser, type Page } from "playwright";

const baseUrl = process.env.UI_AUDIT_URL ?? "https://banco-de-prompts-lime.vercel.app";
const adminKey = process.env.ADMIN_KEY ?? "";
const outputDir = join(
  process.env.TEMP ?? "C:\\Users\\concy\\AppData\\Local\\Temp",
  "opencode",
  "ui-audit",
);
await mkdir(outputDir, { recursive: true });

let browser: Browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
} catch {
  browser = await chromium.launch({ headless: true });
}

async function openPage(width = 1280, height = 900, theme: "dark" | "light" = "dark") {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: theme,
  });
  const page = await context.newPage();
  return { context, page };
}

interface ViewportResult {
  theme: string;
  viewport: string;
  overflow: boolean;
  bodyFontPx: number;
  minimumTextPx: number;
  focusFailures: string[];
  smallTargets: string[];
  axeViolations: Array<{ id: string; impact: string; help: string; nodes: number }>;
  screenshot: string;
}

const themes = ["dark", "light"] as const;
const viewports = [
  { width: 320, height: 800, label: "320x800" },
  { width: 768, height: 900, label: "768x900" },
  { width: 1280, height: 900, label: "1280x900" },
];

async function visibleFocusables(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector = 'a, button, input, textarea, select, [tabindex]:not([tabindex="-1"])';
    const failures: string[] = [];
    document.querySelectorAll<HTMLElement>(selector).forEach((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width === 0 || rect.height === 0 || style.visibility === "hidden" || element.hidden) return;
      const label = `${element.tagName.toLowerCase()}#${element.id || "-"}`.slice(0, 80);
      if (rect.width < 44 || rect.height < 44) failures.push(label);
    });
    return failures;
  });
}

async function minimumTextSize(page: Page): Promise<number> {
  return page.evaluate(() => {
    let minimum = Infinity;
    document.querySelectorAll<HTMLElement>("*").forEach((element) => {
      const hasText = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim().length > 0,
      );
      if (!hasText) return;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") return;
      minimum = Math.min(minimum, Number.parseFloat(style.fontSize));
    });
    return Number.isFinite(minimum) ? minimum : 16;
  });
}

async function keyboardFocusCheck(page: Page): Promise<string[]> {
  const failures: string[] = [];
  await page.evaluate(() => document.body.focus());
  for (let index = 0; index < 30; index++) {
    await page.keyboard.press("Tab");
    const result = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body) return null;
      const style = getComputedStyle(active);
      const outlineWidth = Number.parseFloat(style.outlineWidth);
      const hasFocusOutline = style.outlineStyle !== "none" && outlineWidth >= 2;
      const hasFocusShadow = style.boxShadow !== "none";
      const wrapper = active.closest<HTMLElement>(".search-field");
      const wrapperStyle = wrapper ? getComputedStyle(wrapper) : null;
      const hasWrapperFocus =
        wrapperStyle !== null && wrapperStyle.boxShadow !== "none";
      return {
        label: `${active.tagName.toLowerCase()}#${active.id || "-"}`.slice(0, 80),
        ok: hasFocusOutline || hasFocusShadow || hasWrapperFocus,
      };
    });
    if (result && !result.ok) failures.push(result.label);
  }
  return failures;
}

async function axeFor(page: Page) {
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag21aaa", "wcag22aa"])
    .analyze();
  return axe.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact ?? "unknown",
    help: violation.help,
    nodes: violation.nodes.length,
  }));
}

const results: ViewportResult[] = [];
for (const theme of themes) {
  for (const viewport of viewports) {
    const { context, page } = await openPage(viewport.width, viewport.height, theme);
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    const screenshot = join(outputDir, `home-${theme}-${viewport.label}.png`);
    await page.screenshot({ path: screenshot });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth > 1,
    );
    const bodyFontPx = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.body).fontSize));
    const minimumTextPx = await minimumTextSize(page);
    const smallTargets = await visibleFocusables(page);
    const focusFailures = await keyboardFocusCheck(page);
    const axeViolations = await axeFor(page);

    results.push({
      theme,
      viewport: viewport.label,
      overflow,
      bodyFontPx,
      minimumTextPx,
      focusFailures,
      smallTargets,
      axeViolations,
      screenshot,
    });
    await context.close();
  }
}

const zoom = await openPage(320, 800, "dark");
await zoom.page.goto(baseUrl, { waitUntil: "networkidle" });
await zoom.page.evaluate(() => {
  document.documentElement.style.fontSize = "200%";
});
const zoomOverflow = await zoom.page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth > 1,
);
await zoom.page.screenshot({ path: join(outputDir, "zoom-200-320.png") });
await zoom.context.close();

const reduced = await openPage(1280, 900, "dark");
await reduced.page.emulateMedia({ reducedMotion: "reduce" });
await reduced.page.goto(baseUrl, { waitUntil: "networkidle" });
const reducedScroll = await reduced.page.evaluate(
  () => getComputedStyle(document.documentElement).scrollBehavior,
);
await reduced.context.close();

const forced = await openPage(1280, 900, "dark");
await forced.page.emulateMedia({ forcedColors: "active" });
await forced.page.goto(baseUrl, { waitUntil: "networkidle" });
const forcedDotColors = await forced.page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>(".window-dots span")].map(
    (dot) => getComputedStyle(dot).backgroundColor,
  ),
);
await forced.page.screenshot({ path: join(outputDir, "forced-colors.png") });
await forced.context.close();

const skip = await openPage(1280, 900, "dark");
await skip.page.goto(baseUrl, { waitUntil: "networkidle" });
await skip.page.keyboard.press("Tab");
const skipLabel = await skip.page.evaluate(() => document.activeElement?.className ?? "");
await skip.page.keyboard.press("Enter");
const skipTarget = await skip.page.evaluate(() => document.activeElement?.id ?? "");
await skip.context.close();

const mobileMenu = await openPage(320, 800, "dark");
await mobileMenu.page.goto(baseUrl, { waitUntil: "networkidle" });
const mobileAdminLinkDisplay = await mobileMenu.page.evaluate(() => {
  const link = document.querySelector<HTMLElement>(".header-actions .admin-link");
  return link ? getComputedStyle(link).display : "missing";
});
await mobileMenu.page.click("#menu-toggle");
const menuFirstFocus = await mobileMenu.page.evaluate(
  () => document.activeElement?.textContent?.trim() ?? "",
);
await mobileMenu.page.keyboard.press("Tab");
const menuSecondFocus = await mobileMenu.page.evaluate(
  () => document.activeElement?.textContent?.trim() ?? "",
);
await mobileMenu.page.keyboard.press("Enter");
const menuAfterLinkFocus = await mobileMenu.page.evaluate(() => ({
  tag: document.activeElement?.tagName ?? "",
  id: document.activeElement?.id ?? "",
  isBody: document.activeElement === document.body,
}));
await mobileMenu.context.close();

const formControls = await openPage(1280, 900, "dark");
await formControls.page.goto(baseUrl, { waitUntil: "networkidle" });
const undersizedControls = await formControls.page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>("input,textarea,select")]
    .filter((control) => {
      const style = getComputedStyle(control);
      return style.display !== "none" && Number.parseFloat(style.fontSize) < 16;
    })
    .map((control) => `${control.tagName.toLowerCase()}#${control.id || "-"}`.slice(0, 80)),
);
const confirmFocus = await formControls.page.evaluate(async () => {
  const deleteButton = document.querySelector<HTMLButtonElement>(".action-danger");
  deleteButton?.click();
  await new Promise((resolve) => window.setTimeout(resolve, 80));
  const active = document.activeElement;
  const dialog = document.querySelector<HTMLDialogElement>("#app-confirm-dialog");
  const result = { activeId: active?.id ?? "", activeText: active?.textContent?.trim() ?? "" };
  dialog?.close();
  return result;
});
const invalidForm = await formControls.page.evaluate(async () => {
  const form = document.querySelector<HTMLFormElement>("#prompt-form");
  form?.requestSubmit();
  await new Promise((resolve) => window.setTimeout(resolve, 50));
  return {
    ariaInvalid: document.querySelector<HTMLElement>("#prompt-title")?.getAttribute("aria-invalid") ?? null,
    formErrorHidden: document.querySelector<HTMLElement>("#form-error")?.hidden ?? null,
    formErrorText: document.querySelector<HTMLElement>("#form-error")?.textContent?.trim() ?? "",
  };
});
const toastVisibility = await formControls.page.evaluate(() => {
  const toast = document.querySelector<HTMLElement>("#toast");
  if (!toast) return "missing";
  return getComputedStyle(toast).visibility;
});
await formControls.context.close();

async function authenticateAdmin(page: Page): Promise<void> {
  if (!adminKey) return;
  await page.evaluate((key) => {
    window.sessionStorage.setItem("banco-de-prompts:admin-session", key);
  }, adminKey);
  await page.reload({ waitUntil: "networkidle" });
}

async function adminState(page: Page) {
  return page.evaluate(() => ({
    gateHidden: document.querySelector<HTMLElement>("#admin-gate")?.hidden ?? null,
    contentHidden: document.querySelector<HTMLElement>("#admin-content")?.hidden ?? null,
    headingLevels: [...document.querySelectorAll<HTMLElement>("h1,h2,h3")]
      .filter((heading) => heading.getClientRects().length > 0)
      .map((heading) => ({ level: heading.tagName, text: heading.textContent?.trim().slice(0, 60) ?? "" })),
    activeTab: (() => {
      const active = document.querySelector<HTMLElement>(".admin-tab.is-active");
      if (!active) return null;
      const style = getComputedStyle(active);
      return {
        borderBottomWidth: Number.parseFloat(style.borderBottomWidth),
        textDecorationLine: style.textDecorationLine,
        ariaPressed: active.getAttribute("aria-pressed"),
        generatedMarker: getComputedStyle(active, "::after").content,
      };
    })(),
    colorControls: {
      hasWrapper: Boolean(document.querySelector(".color-controls[role='group']")),
      hasTextInput: Boolean(document.querySelector("#user-text-color")),
      hasBackgroundInput: Boolean(document.querySelector("#user-bg-color")),
      hasWarning: Boolean(document.querySelector("#color-contrast-warning")),
    },
  }));
}

const adminResults = [];
for (const theme of themes) {
  for (const viewport of viewports) {
    const admin = await openPage(viewport.width, viewport.height, theme);
    await admin.page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await authenticateAdmin(admin.page);
    const axeViolations = await axeFor(admin.page);
    const smallTargets = await visibleFocusables(admin.page);
    const state = await adminState(admin.page);
    adminResults.push({ theme, viewport: viewport.label, axeViolations, smallTargets, state });
    if (viewport.label === "1280x900" && theme === "dark") {
      await admin.page.screenshot({ path: join(outputDir, "admin.png") });
    }
    await admin.context.close();
  }
}
const primaryAdmin = adminResults[0] ?? null;

const customColors = await openPage(1280, 900, "dark");
await customColors.page.goto(baseUrl, { waitUntil: "networkidle" });
const customColorState = await customColors.page.evaluate(async () => {
  const contrastRatio = (foreground: string, background: string): number => {
    const rgb = (color: string) => {
      const match = color.match(/rgba?\(([^)]+)\)/);
      const channels = match?.[1]?.split(",").map((part) => Number(part.trim())) ?? [0, 0, 0];
      const luminance = channels.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (luminance[0] ?? 0) + 0.7152 * (luminance[1] ?? 0) + 0.0722 * (luminance[2] ?? 0);
    };
    const a = rgb(foreground);
    const b = rgb(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const text = document.querySelector<HTMLInputElement>("#user-text-color");
  const background = document.querySelector<HTMLInputElement>("#user-bg-color");
  if (!text || !background) {
    return {
      missing: true,
      text: "",
      background: "",
      focus: "",
      border: "",
      accentStrong: "",
      accentContrast: "",
      ctaContrast: null,
      warningHidden: null,
    };
  }
  text.value = "#000000";
  background.value = "#ffffff";
  text.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((resolve) => window.setTimeout(resolve, 300));
  const styles = getComputedStyle(document.documentElement);
  const cta = document.querySelector<HTMLElement>(".button-primary");
  const ctaStyle = cta ? getComputedStyle(cta) : null;
  const ctaContrast = ctaStyle
    ? Number(contrastRatio(ctaStyle.color, ctaStyle.backgroundColor).toFixed(2))
    : null;
  return {
    missing: false,
    text: styles.getPropertyValue("--text").trim(),
    background: styles.getPropertyValue("--background").trim(),
    focus: styles.getPropertyValue("--focus").trim(),
    border: styles.getPropertyValue("--border").trim(),
    accentStrong: styles.getPropertyValue("--accent-strong").trim(),
    accentContrast: styles.getPropertyValue("--accent-contrast").trim(),
    ctaContrast,
    warningHidden: document.querySelector<HTMLElement>("#color-contrast-warning")?.hidden ?? null,
  };
});
await customColors.context.close();

const textSpacing = await openPage(1280, 900, "dark");
await textSpacing.page.goto(baseUrl, { waitUntil: "networkidle" });
await textSpacing.page.locator(".prompt-card").first().waitFor({ state: "visible" }).catch(() => undefined);
const spacing = await textSpacing.page.evaluate(() => {
  const paragraph = document.querySelector<HTMLElement>(".hero-description");
  if (!paragraph) return null;
  const style = getComputedStyle(paragraph);
  const failures: Array<{ selector: string; ratio: number }> = [];
  document.querySelectorAll<HTMLElement>("p").forEach((node) => {
    if (!node.textContent?.trim() || node.getClientRects().length === 0) return;
    const next = node.nextElementSibling;
    if (!(next instanceof HTMLElement) || next.tagName !== "P") return;
    const nodeStyle = getComputedStyle(node);
    const nextStyle = getComputedStyle(next);
    const lineHeight = Math.max(
      Number.parseFloat(nodeStyle.lineHeight),
      Number.parseFloat(nextStyle.lineHeight),
    );
    const marginBottom = Number.parseFloat(nodeStyle.marginBottom);
    const ratio = lineHeight > 0 ? marginBottom / lineHeight : 0;
    if (ratio < 1.5) {
      failures.push({
        selector: `${node.className || node.tagName.toLowerCase()} > ${next.className || next.tagName.toLowerCase()}`,
        ratio: Number(ratio.toFixed(2)),
      });
    }
  });
  return {
    lineHeight: Number.parseFloat(style.lineHeight),
    marginBottom: Number.parseFloat(style.marginBottom),
    maxWidth: style.maxWidth,
    textAlign: style.textAlign,
    pairs: failures,
  };
});
await textSpacing.context.close();

const outsideMenu = await openPage(320, 800, "dark");
await outsideMenu.page.goto(baseUrl, { waitUntil: "networkidle" });
await outsideMenu.page.click("#menu-toggle");
await outsideMenu.page.mouse.click(10, 700);
const menuClosedAfterOutside = await outsideMenu.page.evaluate(
  () => document.querySelector<HTMLElement>("#primary-navigation")?.dataset.open === "false",
);
await outsideMenu.page.click("#menu-toggle");
const firstLink = outsideMenu.page.locator("#primary-navigation a").first();
await firstLink.focus();
await outsideMenu.page.keyboard.press("Shift+Tab");
const shiftTabTarget = await outsideMenu.page.evaluate(() => document.activeElement?.id ?? "");
await outsideMenu.page.keyboard.press("Control+Tab");
const modifierClickTarget = await outsideMenu.page.evaluate(() => document.activeElement?.id ?? "");
await outsideMenu.context.close();

const doubleLoad = await openPage(1280, 900, "dark");
await doubleLoad.page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
await authenticateAdmin(doubleLoad.page);
let loadCalls = 0;
const mockItems = Array.from({ length: 51 }, (_, index) => ({
  id: `mock-${index}`,
  title: `Prompt ${index}`,
  description: "",
  content: "Conteúdo de teste",
  category: "Teste",
  tags: [],
  createdAt: Date.now() - index,
  updatedAt: Date.now() - index,
  deletedAt: null,
}));
await doubleLoad.page.route("**/api/admin/prompts?*", async (route) => {
  loadCalls++;
  await new Promise((resolve) => setTimeout(resolve, 300));
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      items: mockItems.slice(0, 50),
      nextCursor: "mock-cursor",
    }),
  });
});
await doubleLoad.page.reload({ waitUntil: "networkidle" });
const loadMore = doubleLoad.page.locator("#admin-load-more");
await loadMore.waitFor({ state: "visible" });
loadCalls = 0;
await loadMore.click({ force: true }).catch(() => undefined);
await doubleLoad.page.waitForTimeout(80);
const loadMoreDisabledDuringRequest = await doubleLoad.page.evaluate(() => {
  const button = document.querySelector<HTMLButtonElement>("#admin-load-more");
  return button?.disabled ?? null;
});
await loadMore.click({ force: true }).catch(() => undefined);
await doubleLoad.page.waitForTimeout(600);
await doubleLoad.context.close();

await browser.close();

const report = {
  baseUrl,
  generatedAt: new Date().toISOString(),
  screenshots: outputDir,
  themes,
  viewports: results,
  zoom200At320: { overflow: zoomOverflow },
  reducedMotion: { htmlScrollBehavior: reducedScroll },
  forcedColors: { screenshot: join(outputDir, "forced-colors.png"), dotColors: forcedDotColors },
  skipLink: { firstTabClass: skipLabel, targetAfterEnter: skipTarget },
  mobileMenu: {
    adminLinkDisplay: mobileAdminLinkDisplay,
    firstFocus: menuFirstFocus,
    secondFocus: menuSecondFocus,
    afterLink: menuAfterLinkFocus,
  },
  formControls: { undersizedControls, confirmFocus, invalidForm, toastVisibility },
  customColors: customColorState,
  textSpacing: spacing,
  outsideMenu: {
    closedAfterOutside: menuClosedAfterOutside,
    shiftTabTarget,
    modifierClickTarget,
  },
  doubleLoad: { loadCalls, loadMoreDisabledDuringRequest },
  admin: {
    authenticated: Boolean(adminKey),
    combinations: adminResults,
    primary: primaryAdmin,
  },
  limitations: [
    "Zoom de viewport real 200/400% não é equivalente à simulação por font-size.",
    "Leitores de tela reais não são executados.",
    "Fluxos autenticados dependem de ADMIN_KEY no ambiente.",
    "Fluxos de escrita não são executados para preservar o acervo publicado.",
  ],
};

const reportPath = join(outputDir, "ui-audit-report.json");
await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");

const allViolations = [
  ...results.flatMap((result) => result.axeViolations),
  ...adminResults.flatMap((result) => result.axeViolations),
];
const notableViolations = allViolations.filter((violation) =>
  ["critical", "serious", "moderate", "minor"].includes(violation.impact),
);
const blockers = [
  ...results.filter((result) => result.overflow).map((result) => `overflow ${result.theme} ${result.viewport}`),
  ...results.filter((result) => result.minimumTextPx < 14).map((result) => `tiny text ${result.theme} ${result.viewport}`),
  ...results.flatMap((result) => result.smallTargets.map((label) => `small target ${result.theme} ${result.viewport}: ${label}`)),
  ...results.flatMap((result) => result.focusFailures.map((label) => `focus ${result.theme} ${result.viewport}: ${label}`)),
  ...(zoomOverflow ? ["zoom 200% overflow"] : []),
  ...(mobileAdminLinkDisplay !== "none" ? ["mobile admin link visible"] : []),
  ...(menuFirstFocus !== "Biblioteca" ? [`menu first focus: ${menuFirstFocus}`] : []),
  ...(menuSecondFocus !== "Cadastrar" ? [`menu second focus: ${menuSecondFocus}`] : []),
  ...(menuAfterLinkFocus.isBody ? ["menu link activation loses focus"] : []),
  ...undersizedControls.map((control) => `undersized control: ${control}`),
  ...adminResults.flatMap((result) =>
    result.smallTargets.map(
      (label) => `small target admin ${result.theme} ${result.viewport}: ${label}`,
    ),
  ),
  ...(confirmFocus.activeId !== "app-confirm-cancel" ? ["destructive dialog unsafe focus"] : []),
  ...(invalidForm.ariaInvalid !== "true" ? ["invalid form aria-invalid"] : []),
  ...(invalidForm.formErrorHidden !== false ? ["invalid form error hidden"] : []),
  ...(toastVisibility !== "visible" ? ["toast live region hidden"] : []),
  ...(primaryAdmin?.state.activeTab && primaryAdmin.state.activeTab.borderBottomWidth < 3
    ? ["admin active tab indicator"]
    : []),
  ...(primaryAdmin?.state.activeTab && !primaryAdmin.state.activeTab.textDecorationLine.includes("underline")
    ? ["admin active tab underline"]
    : []),
  ...(customColorState.missing ? ["custom color controls missing"] : []),
  ...(customColorState.warningHidden !== false ? ["custom color warning missing"] : []),
  ...(customColorState.accentContrast !== "#ffffff" ? ["custom accent-contrast"] : []),
  ...(customColorState.ctaContrast !== null && customColorState.ctaContrast < 7 ? ["custom CTA contrast"] : []),
  ...(spacing && spacing.marginBottom < spacing.lineHeight * 1.5 ? ["paragraph spacing 1.4.8"] : []),
  ...(!menuClosedAfterOutside ? ["menu outside click"] : []),
  ...(shiftTabTarget !== "menu-toggle" ? ["menu Shift+Tab target"] : []),
  ...(loadCalls !== 1 ? [`admin load more issued ${loadCalls} requests`] : []),
  ...(loadMoreDisabledDuringRequest !== true ? ["admin load more not disabled during request"] : []),
  ...(spacing?.pairs.length ? [`paragraph spacing 1.4.8: ${spacing.pairs.map((item) => item.selector).join(", ")}`] : []),
  ...forcedDotColors
    .filter((color) => !["rgb(0, 0, 0)", "rgb(255, 255, 255)", "ButtonText", "CanvasText"].includes(color))
    .map((color) => `forced-colors dot: ${color}`),
  ...notableViolations.map((violation) => `axe ${violation.id} (${violation.impact})`),
];

console.log(JSON.stringify({ reportPath, blockers, report }, null, 2));
if (blockers.length > 0) process.exit(1);
