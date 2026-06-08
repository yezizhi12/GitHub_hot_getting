import { mkdir, writeFile } from "node:fs/promises";
import { buildWeeklyTitle, loadReport, REPORT_DATA_PATH } from "./report-store.mjs";
import { initEnv } from "./env-utils.mjs";

const TRENDING_URL = "https://github.com/trending?since=weekly";
const PROJECT_LIMIT = Number(process.env.PROJECT_LIMIT || 5);
const CANDIDATE_LIMIT = Number(process.env.CANDIDATE_LIMIT || 20);
const ENV = await initEnv();
const GITHUB_TOKEN = ENV.GITHUB_TOKEN;
const REUSE_FIXED_IMAGE_NAMES = ENV.REPORT_IMAGE_REUSE_FIXED_NAMES === "true";

function stripTags(value) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeNumber(value) {
  const cleaned = value.replace(/,/g, "").trim();
  return Number.parseInt(cleaned, 10) || 0;
}

function formatStars(value) {
  if (!value) return "未知";
  if (value >= 100000) return `${Math.round(value / 1000)}k+`;
  if (value >= 10000) return `${Math.round(value / 1000)}k+`;
  return value.toLocaleString("en-US");
}

function weekId(date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNumber).padStart(2, "0")}`;
}

function timestampId(date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function slugify(value, fallback = "project") {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return slug || fallback;
}

function imageRunId({ issue, now }) {
  return `${issue}-${timestampId(now)}`;
}

function coverImagePath(runId) {
  if (REUSE_FIXED_IMAGE_NAMES) return "assets/images/weekly-cover.png";
  return `assets/images/${runId}-cover.png`;
}

function projectImagePath(runId, project, index) {
  if (REUSE_FIXED_IMAGE_NAMES) {
    return `assets/images/weekly-project-${index + 1}.png`;
  }

  const projectSlug = slugify(project.name || project.repo, `project-${index + 1}`);
  return `assets/images/${runId}-project-${index + 1}-${projectSlug}.png`;
}

function inferDifficulty({ description, language }) {
  const text = `${description} ${language || ""}`.toLowerCase();

  if (/kernel|compiler|runtime|database|inference|distributed|kubernetes|rust|c\+\+|c\b/.test(text)) {
    return "中高";
  }

  if (/framework|agent|workflow|platform|llm|ai|rag|server|python|go/.test(text)) {
    return "中";
  }

  return "低到中";
}

function compactText(value, maxLength = 360) {
  const text = (value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[[^\]]+]\([^)]*\)/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#>*_\-|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).replace(/[，。,.、\s]+$/g, "")}...`;
}

function pickReadmeSummary(readme) {
  const lines = (readme || "")
    .split(/\r?\n/)
    .map((line) => compactText(line, 260))
    .filter((line) => line.length >= 30)
    .filter((line) => !/^https?:\/\//i.test(line))
    .filter((line) => !/badge|shields\.io|table of contents|^license$|^install$|^usage$/i.test(line));

  return compactText(lines.slice(0, 2).join(" "), 420);
}

function hasRiskyDefaultTopic(project) {
  const text = [
    project.name,
    project.repo,
    project.description,
    project.readmeSummary
  ].join(" ").toLowerCase();

  return /bypass|crack|破解|0 元|免费订阅|tokenization payment|payment chain|credential|stealth|bot detection|exploit|keygen|activator|pre-activated|license key|loader mod|full version latest|pirate|盗版/.test(text);
}

function hasEnoughExplanation(project) {
  const text = `${project.description || ""} ${project.readmeSummary || ""}`.trim();
  return text.length >= 40;
}

function shouldRecommend(project) {
  if (!hasEnoughExplanation(project)) return false;
  if (hasRiskyDefaultTopic(project)) return false;
  return true;
}

function inferProjectType({ name, description, readmeSummary, topics = [] }) {
  const text = `${name} ${description} ${readmeSummary} ${topics.join(" ")}`.toLowerCase();

  if (/browser|web browser|extension|chrome|firefox/.test(text)) return "浏览器或网页工具";
  if (/desktop|native app|cross platform|cross-platform|webkit|webview|raycast/.test(text)) return "客户端或桌面应用工具";
  if (/research|paper|academic|arxiv|citation|literature|cvpr|checkpoint/.test(text)) return "科研或知识管理工具";
  if (/runtime|javascript|typescript|bun|node|package manager|compiler/.test(text)) return "开发运行时或工程工具";
  if (/ui|react|vue|css|component|frontend/.test(text)) return "前端或 UI 工具";
  if (/agent|agents|memory|workflow|automation/.test(text)) return "AI Agent 或自动化工具";
  if (/llm|ai|model|prompt|rag|chatbot|copilot/.test(text)) return "AI 应用或模型工具";
  if (/security|vulnerability|bypass|encrypt|privacy/.test(text)) return "安全或隐私工具";
  if (/database|storage|vector|sql|cache/.test(text)) return "数据或存储工具";

  return "开源工具";
}

function inferUseCases(projectType) {
  const map = {
    "浏览器或网页工具": [
      "做内部安全浏览、隐私浏览、浏览器自动化或特定网页工作台",
      "评估是否能替代现有插件组合，减少员工端工具碎片化"
    ],
    "客户端或桌面应用工具": [
      "设计或评估跨平台桌面应用的架构、交互和体验一致性",
      "给研发团队做客户端技术选型、质量检查和发布前审计"
    ],
    "AI Agent 或自动化工具": [
      "做 Agent 记忆、任务规划、自动执行或研发协作流程原型",
      "评估能否接入内部知识库、工单、代码仓库或运营流程"
    ],
    "AI 应用或模型工具": [
      "搭建 AI 助手、知识库问答、内容生成或模型调用层",
      "验证模型效果、响应速度、成本和私有化部署可行性"
    ],
    "开发运行时或工程工具": [
      "提升本地开发、构建、测试、包管理或服务启动效率",
      "评估是否能降低 CI 时间、研发等待时间和工程复杂度"
    ],
    "科研或知识管理工具": [
      "整理论文、研究资料、方法论或团队学习资料",
      "适合研发、产品、战略团队做专题调研和知识沉淀"
    ],
    "安全或隐私工具": [
      "做安全研究、风险复现、漏洞理解或防护方案评估",
      "适合安全团队和技术负责人判断系统暴露面"
    ],
    "前端或 UI 工具": [
      "提升界面开发、组件复用、原型验证或交互实现效率",
      "适合前端团队评估设计系统和工程效率"
    ],
    "数据或存储工具": [
      "处理数据存储、查询、缓存、向量检索或数据基础设施问题",
      "适合后端和平台团队做性能、成本、运维复杂度评估"
    ],
    "开源工具": [
      "解决某个具体研发或业务流程问题",
      "适合作为备选方案先收藏，再看 README 和 Demo"
    ]
  };

  return map[projectType] || map["开源工具"];
}

function inferAudience(projectType) {
  const map = {
    "AI Agent 或自动化工具": "适合 AI 应用团队、自动化团队、技术负责人、独立开发者。",
    "AI 应用或模型工具": "适合 AI 产品团队、后端研发、企业内部工具团队。",
    "开发运行时或工程工具": "适合前端、后端、工程效率团队和技术负责人。",
    "科研或知识管理工具": "适合研究人员、产品经理、技术战略和知识管理团队。",
    "安全或隐私工具": "适合安全团队、架构师、技术负责人，不建议非专业团队直接用于生产。",
    "浏览器或网页工具": "适合重度网页工作流用户、安全团队、效率工具团队。",
    "客户端或桌面应用工具": "适合客户端研发、前端团队、产品经理和技术负责人。",
    "前端或 UI 工具": "适合前端团队、设计工程团队和需要快速做界面的产品团队。",
    "数据或存储工具": "适合后端、数据平台、基础架构团队。"
  };

  return map[projectType] || "适合开发者、技术负责人、独立开发者先做调研。";
}

function buildRiskNotes({ projectType, licenseName, pushedAt }) {
  const notes = [];

  if (!licenseName) notes.push("license 不清楚，商业使用前要先确认授权。");
  if (pushedAt) notes.push(`最近更新：${pushedAt.slice(0, 10)}，可以继续看提交频率和 issue 响应。`);

  if (projectType === "安全或隐私工具") {
    notes.push("这类项目要特别注意合规边界，只建议用于授权测试和防护评估。");
  }

  if (projectType.includes("AI")) {
    notes.push("AI 类项目要额外评估模型成本、数据安全、权限控制和失败兜底。");
  }

  if (projectType === "开发运行时或工程工具") {
    notes.push("工程工具接入前要先小范围验证兼容性，避免影响现有构建和发布链路。");
  }

  if (!notes.length) {
    notes.push("落地前先看 README、license、最近提交和 issue，不要只看 Star。");
  }

  return notes;
}

function inferTopics(projects) {
  const text = projects.map((project) => `${project.name} ${project.description}`).join(" ").toLowerCase();
  const topics = ["开源项目"];

  if (/ai|llm|agent|rag|model|chat|inference|copilot/.test(text)) topics.unshift("AI 开发");
  if (/frontend|react|vue|css|ui|web/.test(text)) topics.push("前端");
  if (/agent|workflow|automation/.test(text)) topics.push("Agent");

  return [...new Set(topics)].slice(0, 4);
}

function buildCopy({
  name,
  description,
  language,
  weeklyStars,
  readmeSummary = "",
  topics = [],
  licenseName = "",
  pushedAt = ""
}) {
  const desc = description || readmeSummary || "这个项目在本周 GitHub Trending 上升很快，值得先收藏观察。";
  const langText = language ? `主要用 ${language} 做。` : "";
  const heatText = weeklyStars ? `本周新增约 ${weeklyStars.toLocaleString("en-US")} stars。` : "本周热度比较靠前。";
  const projectType = inferProjectType({ name, description: desc, readmeSummary, topics });
  const useCases = inferUseCases(projectType);
  const riskNotes = buildRiskNotes({ projectType, licenseName, pushedAt });

  return {
    projectType,
    does: `${name} 属于 ${projectType}。简单说，它要解决的问题是：${compactText(desc, 220)}${langText ? ` ${langText}` : ""}`,
    businessValue: `放到业务场景里，可以先把它理解成：${useCases[0]}。`,
    detail: readmeSummary
      ? `从 README 看，它更像是在解决这个问题：${readmeSummary}`
      : "仓库公开描述较短，建议先看 README、示例和 issue，再判断是否值得投入试用。",
    strong: `厉害的地方是本周增长快，说明这个方向短期关注度很高。${heatText}`,
    useCases,
    fit: `${inferAudience(projectType)}什么时候用：当你的团队正好遇到类似问题，或者需要找一个开源方案做原型验证时。`,
    risk: riskNotes.join(" "),
    judgment:
      "建议先收藏，再用 30 分钟看 README、license、最近提交、issue 和 Demo。能跑通最小样例后，再考虑接进真实业务。"
  };
}

function oneWeekAgoDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

function buildProject({
  repo,
  name,
  description,
  language,
  stars,
  weeklyStars,
  index,
  readmeSummary = "",
  topics = [],
  licenseName = "",
  pushedAt = ""
}) {
  const difficulty = inferDifficulty({ description, language });
  const copy = buildCopy({
    name,
    description,
    language,
    weeklyStars,
    readmeSummary,
    topics,
    licenseName,
    pushedAt
  });

  return {
    name,
    repo,
    url: `https://github.com/${repo}`,
    description,
    language,
    stars: formatStars(stars),
    weeklyStars,
    difficulty,
    topics,
    license: licenseName,
    updatedAt: pushedAt,
    readmeSummary,
    image: `https://opengraph.githubassets.com/github-hot-projects-weekly/${repo}`,
    imagePath: `assets/images/weekly-project-${index + 1}.png`,
    imagePrompt:
      `A clean editorial tech illustration for the open source project ${name}. Show abstract developer tools, code panels, workflow nodes, and product interface elements inspired by this description: ${description || name}. 16:9, no readable text, no logos, no watermarks.`,
    ...copy
  };
}

function parseTrending(html) {
  const articles = html.match(/<article[\s\S]*?<\/article>/g) || [];

  return articles
    .map((article) => {
      const repoMatch = article.match(/<h2[\s\S]*?<a[^>]+href="\/([^"]+)"[\s\S]*?<\/a>/);
      if (!repoMatch) return null;

      const repo = repoMatch[1].replace(/\s/g, "");
      const name = repo.split("/").pop();
      const descriptionMatch = article.match(/<p[^>]*class="[^"]*col-9[^"]*"[^>]*>([\s\S]*?)<\/p>/);
      const languageMatch = article.match(/<span[^>]*itemprop="programmingLanguage"[^>]*>([\s\S]*?)<\/span>/);
      const starMatches = [...article.matchAll(/<a[^>]+href="\/[^"]+\/stargazers"[^>]*>([\s\S]*?)<\/a>/g)];
      const weeklyMatch = article.match(/([\d,]+)\s+stars?\s+this\s+week/i);

      const description = descriptionMatch ? stripTags(descriptionMatch[1]) : "";
      const language = languageMatch ? stripTags(languageMatch[1]) : "";
      const stars = starMatches[0] ? normalizeNumber(stripTags(starMatches[0][1])) : 0;
      const weeklyStars = weeklyMatch ? normalizeNumber(weeklyMatch[1]) : 0;
      return buildProject({
        repo,
        name,
        description,
        language,
        stars,
        weeklyStars,
        index: 0
      });
    })
    .filter(Boolean)
    .slice(0, CANDIDATE_LIMIT)
    .map((project, index) => ({
      ...project,
      imagePath: `assets/images/weekly-project-${index + 1}.png`
    }));
}

async function fetchTrendingHtml() {
  const response = await fetch(TRENDING_URL, {
    headers: {
      "User-Agent": "github-hot-projects-notion/0.1",
      Accept: "text/html"
    }
  });

  if (!response.ok) {
    throw new Error(`GitHub Trending request failed: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const projects = parseTrending(html);

  if (projects.length < PROJECT_LIMIT) {
    throw new Error(`Only parsed ${projects.length} projects from GitHub Trending`);
  }

  return projects;
}

async function fetchGithubJson(url) {
  const headers = {
    "User-Agent": "github-hot-projects-notion/0.1",
    Accept: "application/vnd.github+json"
  };

  if (GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
  }

  const response = await fetch(url, {
    headers
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function fetchReadmeSummary(repo) {
  try {
    const data = await fetchGithubJson(`https://api.github.com/repos/${repo}/readme`);
    if (!data.content) return "";

    const readme = Buffer.from(data.content, data.encoding || "base64").toString("utf8");
    return pickReadmeSummary(readme);
  } catch (error) {
    console.error(`README fetch failed for ${repo}: ${error.message}`);
    return "";
  }
}

async function enrichProject(project, index) {
  try {
    const data = await fetchGithubJson(`https://api.github.com/repos/${project.repo}`);
    const readmeSummary = await fetchReadmeSummary(project.repo);

    return buildProject({
      repo: project.repo,
      name: data.name || project.name,
      description: data.description || project.description || "",
      language: data.language || project.language || "",
      stars: data.stargazers_count || 0,
      weeklyStars: project.weeklyStars || 0,
      index,
      readmeSummary,
      topics: data.topics || [],
      licenseName: data.license?.spdx_id || data.license?.name || "",
      pushedAt: data.pushed_at || ""
    });
  } catch (error) {
    console.error(`Repo detail fetch failed for ${project.repo}: ${error.message}`);
    return {
      ...buildProject({
        repo: project.repo,
        name: project.name,
        description: project.description,
        language: project.language,
        stars: Number.parseInt(String(project.stars).replace(/[^\d]/g, ""), 10) || 0,
        weeklyStars: project.weeklyStars,
        index
      }),
      imagePath: `assets/images/weekly-project-${index + 1}.png`
    };
  }
}

async function fetchTrendingFromSearchApi() {
  const created = oneWeekAgoDate();
  const searchUrl = new URL("https://api.github.com/search/repositories");
  searchUrl.searchParams.set("q", `created:>=${created}`);
  searchUrl.searchParams.set("sort", "stars");
  searchUrl.searchParams.set("order", "desc");
  searchUrl.searchParams.set("per_page", String(CANDIDATE_LIMIT));

  const response = await fetch(searchUrl, {
    headers: {
      "User-Agent": "github-hot-projects-notion/0.1",
      Accept: "application/vnd.github+json"
    }
  });

  if (!response.ok) {
    throw new Error(`GitHub Search API request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const items = data.items || [];

  if (items.length < PROJECT_LIMIT) {
    throw new Error(`Only fetched ${items.length} projects from GitHub Search API`);
  }

  return items.slice(0, CANDIDATE_LIMIT).map((item, index) =>
    buildProject({
      repo: item.full_name,
      name: item.name,
      description: item.description || "",
      language: item.language || "",
      stars: item.stargazers_count || 0,
      weeklyStars: item.stargazers_count || 0,
      index
    })
  );
}

async function fetchProjects() {
  let projects;

  try {
    projects = await fetchTrendingHtml();
  } catch (error) {
    console.error(`GitHub Trending page fetch failed: ${error.message}`);
    if (error.cause) {
      console.error(`Cause: ${error.cause.code || error.cause.message || error.cause}`);
    }
    console.error("Falling back to GitHub Search API.");
    projects = await fetchTrendingFromSearchApi();
  }

  const enrichedProjects = [];
  for (let index = 0; index < projects.length; index += 1) {
    enrichedProjects.push(await enrichProject(projects[index], index));
  }

  const recommended = enrichedProjects.filter(shouldRecommend).slice(0, PROJECT_LIMIT);

  if (recommended.length >= PROJECT_LIMIT) {
    return recommended.map((project, index) => ({
      ...project,
      imagePath: `assets/images/weekly-project-${index + 1}.png`
    }));
  }

  console.error(
    `Only ${recommended.length} projects passed quality filters; using top ${PROJECT_LIMIT} enriched candidates instead.`
  );

  return enrichedProjects.slice(0, PROJECT_LIMIT).map((project, index) => ({
    ...project,
    imagePath: `assets/images/weekly-project-${index + 1}.png`
  }));
}

async function fetchTrending() {
  const projects = await fetchProjects();
  const now = new Date();
  const issue = weekId(now);
  const date = now.toISOString().slice(0, 10);
  const runId = imageRunId({ issue, now });
  const projectsWithImagePaths = projects.map((project, index) => ({
    ...project,
    imagePath: projectImagePath(runId, project, index)
  }));

  return {
    title: buildWeeklyTitle({
      issue,
      projectCount: projectsWithImagePaths.length,
      title: `本周 GitHub 热门项目推荐：${PROJECT_LIMIT} 个值得收藏的开源项目`
    }),
    issue,
    date,
    imageRunId: runId,
    projectCount: projectsWithImagePaths.length,
    source: TRENDING_URL,
    topics: inferTopics(projectsWithImagePaths),
    audience: ["开发者", "技术负责人", "独立开发者"],
    channels: ["Notion"],
    coverImage: projectsWithImagePaths[0].image,
    coverImagePath: coverImagePath(runId),
    intro:
      `本期从 GitHub Trending 周榜里选 ${projectsWithImagePaths.length} 个项目。重点看它们能干什么、厉害在哪、谁适合用、上手难不难。`,
    projects: projectsWithImagePaths,
    closing:
      "我的建议：先收藏，再挑 1 个和你当前业务最接近的项目跑 Demo。不要只看 Star，真正要用还要看 license、最近提交、issue 响应、部署成本和数据安全。"
  };
}

try {
  let report;

  try {
    report = await fetchTrending();
  } catch (error) {
    console.error(`Live GitHub fetch failed: ${error.message}`);
    if (error.cause) {
      console.error(`Cause: ${error.cause.code || error.cause.message || error.cause}`);
    }

    if (process.env.ALLOW_STALE_FALLBACK === "true") {
      console.error("Using existing report data because ALLOW_STALE_FALLBACK=true.");
      report = await loadReport();
    } else {
      throw new Error(
        "Stopped because live GitHub data could not be fetched. Set ALLOW_STALE_FALLBACK=true only if you intentionally want to reuse old data."
      );
    }
  }

  await mkdir("output", { recursive: true });
  await writeFile(REPORT_DATA_PATH, JSON.stringify(report, null, 2), "utf8");

  console.log(`Fetched ${report.projects.length} GitHub Trending projects`);
  console.log(`Wrote ${REPORT_DATA_PATH}`);
  for (const project of report.projects) {
    console.log(`- ${project.repo} (${project.stars}, +${project.weeklyStars || "?"} this week)`);
  }
} catch (error) {
  console.error(error.message);
  if (error.cause) {
    console.error(`Cause: ${error.cause.code || error.cause.message || error.cause}`);
  }
  process.exit(1);
}
