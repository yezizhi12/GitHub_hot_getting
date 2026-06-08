import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";

export async function loadEnvFile(path = ".env") {
  if (!existsSync(path)) {
    return {};
  }

  const raw = await readFile(path, "utf8");
  const env = {};

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const equalIndex = trimmed.indexOf("=");
    if (equalIndex === -1) continue;

    const key = trimmed.slice(0, equalIndex).trim();
    const value = trimmed
      .slice(equalIndex + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    env[key] = value;
  }

  return env;
}

export async function initEnv(path = ".env") {
  return { ...(await loadEnvFile(path)), ...process.env };
}
