import { access, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { loadReport } from "./report-store.mjs";
import { initEnv } from "./env-utils.mjs";

const DEFAULT_IMAGE_SKILL_DIR =
  "/Users/yee/Documents/image2生图/.codex/skills/gpt-image-2";
const TRUE_VALUES = new Set(["1", "true", "yes", "on"]);

function parseCli(argv) {
  const cfg = {
    force: false,
    dryRun: false,
    coverOnly: false,
    projectsOnly: false
  };

  for (const arg of argv) {
    if (arg === "--force") {
      cfg.force = true;
    } else if (arg === "--dry-run") {
      cfg.dryRun = true;
    } else if (arg === "--cover-only") {
      cfg.coverOnly = true;
    } else if (arg === "--projects-only") {
      cfg.projectsOnly = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (cfg.coverOnly && cfg.projectsOnly) {
    throw new Error("Use either --cover-only or --projects-only, not both.");
  }

  return cfg;
}

async function ensureFile(filePath, label) {
  try {
    await access(filePath);
  } catch {
    throw new Error(`${label} not found: ${filePath}`);
  }
}

function isEnabled(value) {
  return TRUE_VALUES.has(String(value || "").trim().toLowerCase());
}

function buildCoverPrompt(report) {
  if (report.coverImagePrompt) return report.coverImagePrompt;

  const projectNames = (report.projects || [])
    .map((project) => project.name)
    .filter(Boolean)
    .slice(0, 5)
    .join(", ");

  return [
    "A polished editorial cover image for a Chinese GitHub trending weekly report.",
    `Theme: AI open-source projects, developer productivity, practical engineering adoption.`,
    projectNames ? `Featured projects: ${projectNames}.` : "",
    "Visual direction: modern technical publication cover, clean composition, open-source developer tools, dashboards, workflow nodes, terminal windows, model blocks, tasteful contrast.",
    "No readable text, no logos, no fake UI labels, no watermark."
  ]
    .filter(Boolean)
    .join(" ");
}

function buildProjectPrompt(project) {
  if (project.imagePrompt) return project.imagePrompt;

  return [
    `Create a clean technical editorial illustration for the open-source project ${project.name}.`,
    project.does ? `What it does: ${project.does}` : "",
    project.strong ? `Core strength: ${project.strong}` : "",
    project.fit ? `Target users and scenario: ${project.fit}` : "",
    "Style: practical developer newsletter, modern product illustration, suitable for a Notion article image.",
    "No readable text, no logos, no watermark."
  ]
    .filter(Boolean)
    .join(" ");
}

function buildJobs(report, cfg) {
  const jobs = [];

  if (!cfg.projectsOnly && report.coverImagePath) {
    jobs.push({
      label: "cover",
      outputPath: report.coverImagePath,
      prompt: buildCoverPrompt(report)
    });
  }

  if (!cfg.coverOnly) {
    for (const project of report.projects || []) {
      if (!project.imagePath) continue;
      jobs.push({
        label: project.name,
        outputPath: project.imagePath,
        prompt: buildProjectPrompt(project)
      });
    }
  }

  return jobs;
}

function runNodeScript(scriptPath, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd: process.cwd(),
      env,
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
        return;
      }

      reject(
        new Error(
          [
            `Image generation failed with exit code ${code}.`,
            stderr.trim(),
            stdout.trim()
          ]
            .filter(Boolean)
            .join("\n")
        )
      );
    });
  });
}

async function generateImage(job, options) {
  const { generateScript, env, imageSize, imageQuality } = options;
  await mkdir(path.dirname(job.outputPath), { recursive: true });

  const args = [
    "--prompt",
    job.prompt,
    "--image",
    job.outputPath,
    "--quality",
    imageQuality
  ];

  if (imageSize) {
    args.push("--size", imageSize);
  }

  const result = await runNodeScript(generateScript, args, env);
  return result.stdout || job.outputPath;
}

async function main() {
  const cfg = parseCli(process.argv.slice(2));
  const report = await loadReport();
  const env = await initEnv();
  const imageSkillDir = env.IMAGE2_SKILL_DIR || DEFAULT_IMAGE_SKILL_DIR;
  const generateScript = path.join(imageSkillDir, "scripts/generate.js");
  const imageSize = env.REPORT_IMAGE_SIZE || "";
  const imageQuality = env.REPORT_IMAGE_QUALITY || "high";
  const childEnv = { ...process.env, ...env };

  await ensureFile(generateScript, "gpt-image-2 generate script");

  if (!cfg.dryRun && !isEnabled(env.ENABLE_GARDEN_IMAGEGEN)) {
    throw new Error(
      [
        "Image generation is not enabled.",
        "Set ENABLE_GARDEN_IMAGEGEN=1 in .env before running this script."
      ].join("\n")
    );
  }

  if (!cfg.dryRun && !env.OPENAI_API_KEY) {
    throw new Error(
      "Missing OPENAI_API_KEY. Put it in .env; do not paste it into chat."
    );
  }

  const jobs = buildJobs(report, cfg);

  if (jobs.length === 0) {
    console.log("No image jobs found. Add coverImagePath or project.imagePath.");
    return;
  }

  for (const job of jobs) {
    const imageExists = existsSync(job.outputPath);

    if (cfg.dryRun) {
      const action = !cfg.force && imageExists ? "skip existing" : "generate";
      console.log(`[dry-run:${action}] ${job.label}: ${job.outputPath}`);
      console.log(job.prompt);
      continue;
    }

    if (!cfg.force && imageExists) {
      console.log(`Skip existing image: ${job.outputPath}`);
      continue;
    }

    console.log(`Generating image: ${job.label} -> ${job.outputPath}`);
    const savedPath = await generateImage(job, {
      generateScript,
      env: childEnv,
      imageSize,
      imageQuality
    });
    console.log(`Saved: ${savedPath}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
