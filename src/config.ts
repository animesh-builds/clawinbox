import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const configDir = resolve(__dirname, "..", "config");

/** Read a file, falling back to its `.example` sibling if the real one is absent. */
function readWithExampleFallback(realName: string, exampleName: string): string {
  const realPath = resolve(configDir, realName);
  const examplePath = resolve(configDir, exampleName);
  if (existsSync(realPath)) return readFileSync(realPath, "utf-8");
  if (existsSync(examplePath)) {
    console.warn(`[config] ${realName} not found — using ${exampleName}. Copy and edit it for real data.`);
    return readFileSync(examplePath, "utf-8");
  }
  throw new Error(`[config] Neither config/${realName} nor config/${exampleName} exists.`);
}

export interface CareerProfile {
  name?: string;
  title?: string;
  email?: string;
  summary?: string;
  [key: string]: unknown;
}

export function loadCareerProfile(): CareerProfile {
  const raw = readWithExampleFallback("career-profile.json", "career-profile.example.json");
  return JSON.parse(raw) as CareerProfile;
}

export function loadResume(): string {
  return readWithExampleFallback("resume.md", "resume.example.md");
}

// WhatsApp behaviour settings. AI provider config lives in providers.ts.
export const env = {
  allowedNumbers: (process.env.ALLOWED_NUMBERS ?? "")
    .split(",")
    .map((n) => n.replace(/\D/g, ""))
    .filter(Boolean),
  replyPrefix: process.env.REPLY_PREFIX ?? "",
  // When true, log a single line for ignored (non-allowlisted) senders so you can
  // discover their id to add them. Off by default — ignored senders aren't tracked.
  logIgnored: /^(1|true|yes)$/i.test(process.env.LOG_IGNORED ?? ""),
};
