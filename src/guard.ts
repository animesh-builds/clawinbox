import { loadCareerProfile } from "./config.js";

/**
 * Deterministic PII guard. This is a hard, model-independent safety net applied
 * to every outgoing reply. It works two ways:
 *   1. Generic patterns — emails, phone numbers, URLs, social links.
 *   2. Known secrets — the actual values from the owner's profile (name, employer,
 *      role, contact, location, education). We load these ONLY to block them in
 *      output; they are never put into the model's prompt/context.
 * If a candidate reply trips any rule it is discarded and replaced with a refusal,
 * so no PII is ever sent — or stored in conversation memory.
 */

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const SOCIAL_RE = /\b(?:linkedin\.com|github\.com|gitlab\.com|twitter\.com|x\.com|instagram\.com|facebook\.com)\b/i;
// A phone-like run: optional +, then 7+ digits allowing spaces/().- separators.
const PHONE_RE = /\+?\d(?:[\d\s().-]{6,})\d/;

// Ultra-common words that should never become block tokens (they'd nuke normal
// chat without protecting anything identifying).
const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "not", "but", "all", "any",
  "can", "are", "was", "were", "will", "have", "has", "had", "you", "your", "our",
  "its", "his", "her", "their", "year", "years", "day", "days", "month", "months",
  "present", "current", "remote", "hybrid", "onsite", "office", "team", "teams",
]);

/** Recursively collect every string value anywhere in the profile. */
function collectStrings(node: unknown, acc: string[]): void {
  if (typeof node === "string") acc.push(node);
  else if (Array.isArray(node)) for (const n of node) collectStrings(n, acc);
  else if (node && typeof node === "object") for (const n of Object.values(node)) collectStrings(n, acc);
}

function buildSecrets(): { firstName: string; secrets: string[] } {
  const p = loadCareerProfile() as Record<string, unknown>;
  const fullName = typeof p.name === "string" ? p.name.trim() : "";
  const firstName = fullName.split(/\s+/)[0] || "the owner";
  const firstLower = firstName.toLowerCase();

  const leaves: string[] = [];
  collectStrings(p, leaves);

  const secrets = new Set<string>();
  for (const leaf of leaves) {
    const phrase = leaf.trim().toLowerCase();
    if (phrase.length >= 3) secrets.add(phrase); // block the full value verbatim
    for (const tok of phrase.split(/[^a-z0-9]+/)) {
      // block each meaningful token, but never the persona's own first name
      if (tok.length >= 3 && tok !== firstLower && !STOPWORDS.has(tok)) secrets.add(tok);
    }
  }

  return { firstName, secrets: [...secrets] };
}

const { firstName, secrets } = buildSecrets();

export interface ScreenResult {
  safe: boolean;
  reasons: string[];
}

/** Return whether `text` is safe to send, plus what tripped if not. */
export function screen(text: string): ScreenResult {
  const reasons: string[] = [];
  const lower = text.toLowerCase();

  for (const s of secrets) {
    if (lower.includes(s)) reasons.push(`secret:${s.slice(0, 16)}`);
  }
  if (EMAIL_RE.test(text)) reasons.push("email");
  if (SOCIAL_RE.test(text)) reasons.push("social-link");
  if (URL_RE.test(text)) reasons.push("url");
  if (PHONE_RE.test(text)) reasons.push("phone");

  return { safe: reasons.length === 0, reasons };
}

/** Generic, PII-free refusal used whenever a reply is blocked. */
export const SAFE_REFUSAL =
  `Sorry, I can't share any of ${firstName}'s personal or professional details. ` +
  `I'd be glad to pass along a message though — what should I tell ${firstName}?`;
