import { join } from "node:path";

const reportPath = join(
  process.env.TEMP ?? "C:\\Users\\concy\\AppData\\Local\\Temp",
  "opencode",
  "ui-audit",
  "ui-audit-report.json",
);
const report = JSON.parse(await Bun.file(reportPath).text()) as {
  generatedAt: string;
  themes: string[];
  viewports: Array<{ theme: string; viewport: string; axeViolations: unknown[]; focusFailures: unknown[]; smallTargets: unknown[] }>;
  customColors: { warningHidden?: boolean; focus?: string; border?: string };
  textSpacing: { lineHeight?: number; marginBottom?: number };
  outsideMenu: { closedAfterOutside?: boolean; shiftTabTarget?: string };
  admin: { authenticated: boolean; combinations: Array<{ axeViolations: unknown[]; smallTargets: unknown[] }> };
  limitations: string[];
};

const violations = [
  ...report.viewports.flatMap((item) => item.axeViolations),
  ...report.admin.combinations.flatMap((item) => item.axeViolations),
];

console.log(
  JSON.stringify(
    {
      generatedAt: report.generatedAt,
      themes: report.themes,
      viewportChecks: report.viewports.length,
      focusFailures: report.viewports.reduce((sum, item) => sum + item.focusFailures.length, 0),
      smallTargets: report.viewports.reduce((sum, item) => sum + item.smallTargets.length, 0),
      axeViolations: violations.length,
      adminAuthenticated: report.admin.authenticated,
      customColorWarningVisible: report.customColors.warningHidden === false,
      paragraphSpacingRatio:
        report.textSpacing.marginBottom && report.textSpacing.lineHeight
          ? Number((report.textSpacing.marginBottom / report.textSpacing.lineHeight).toFixed(2))
          : null,
      menuClosedAfterOutside: report.outsideMenu.closedAfterOutside,
      limitations: report.limitations.length,
    },
    null,
    2,
  ),
);
