import { mkdir, writeFile } from "node:fs/promises";
import { loadReport } from "./report-store.mjs";

function renderProject(project, index) {
  const useCases = (project.useCases || []).map((item) => `- ${item}`).join("\n");

  return [
    `## ${index}. ${project.name}`,
    "",
    `**项目类型：** ${project.projectType || "开源项目"}`,
    "",
    project.does,
    "",
    project.businessValue || "",
    "",
    project.detail || "",
    "",
    project.strong,
    "",
    "**适合拿来做什么：**",
    "",
    useCases || "- 先收藏观察，再判断是否能解决当前问题",
    "",
    `适合谁、什么时候用：${project.fit}`,
    "",
    `地址：${project.url}`,
    "",
    `难度：${project.difficulty}。${project.judgment}`,
    "",
    `落地前注意：${project.risk || "先看 README、license、最近提交和 issue，不要只看 Star。"}`
  ]
    .filter((line) => line !== "")
    .join("\n\n");
}

function renderMarkdown(report) {
  const projects = report.projects
    .map((project, index) => renderProject(project, index + 1))
    .join("\n\n");

  return [
    `# ${report.title}`,
    "",
    report.intro,
    "",
    "| 项目 | 类型 | Star 量级 | 难度 | 地址 |",
    "|---|---|---:|---|---|",
    ...report.projects.map(
      (project) =>
        `| ${project.name} | ${project.projectType || "开源项目"} | ${project.stars} | ${project.difficulty} | ${project.url} |`
    ),
    "",
    projects,
    "",
    "## 最后怎么选",
    "",
    report.closing,
    "",
    "## 来源",
    "",
    `- GitHub Trending: ${report.source}`,
    ...report.projects.map((project) => `- ${project.name}: ${project.url}`)
  ].join("\n");
}

const report = await loadReport();
const markdown = renderMarkdown(report);
await mkdir("output", { recursive: true });
await writeFile("output/weekly-report.md", markdown, "utf8");

console.log("Generated output/weekly-report.md");
