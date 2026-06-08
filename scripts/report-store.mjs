import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { report as fallbackReport } from "./projects-data.mjs";

const REPORT_DATA_PATH = "output/report-data.json";

function extractWeekNumber(issue) {
  const match = String(issue || "").match(/-W(\d{1,2})$/i);
  if (!match) return "";
  return String(Number(match[1]));
}

function extractTitleSuffix(title) {
  const text = String(title || "").trim();
  if (!text) return "";

  const colonIndex = text.indexOf("：");
  if (colonIndex >= 0) {
    return text.slice(colonIndex + 1).trim();
  }

  return text
    .replace(/^本周\s*GitHub\s*热门项目推荐[:：]?\s*/i, "")
    .replace(/^第\d+周\s*GitHub\s*热门项目推荐[:：]?\s*/i, "")
    .trim();
}

export function buildWeeklyTitle({ issue, title, projectCount }) {
  const weekNumber = extractWeekNumber(issue);
  if (!weekNumber) return title;

  const suffix = extractTitleSuffix(title) || `${projectCount || 5} 个值得收藏的开源项目`;
  return `第${weekNumber}周GitHub热门项目推荐：${suffix}`;
}

export function normalizeReport(report) {
  return {
    ...report,
    title: buildWeeklyTitle(report)
  };
}

export async function loadReport() {
  if (!existsSync(REPORT_DATA_PATH)) {
    return normalizeReport(fallbackReport);
  }

  const raw = await readFile(REPORT_DATA_PATH, "utf8");
  return normalizeReport(JSON.parse(raw));
}

export { REPORT_DATA_PATH };
