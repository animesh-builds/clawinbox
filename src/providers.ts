import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";

/** A single conversation turn, provider-agnostic. */
export type Turn = { role: "user" | "assistant"; content: string };

/** Given the system prompt and chat history, return the assistant's reply text. */
export type ChatFn = (systemPrompt: string, history: Turn[]) => Promise<string>;

/** Everything needed to wire up one AI provider. */
export interface ProviderSpec {
  label: string;
  apiKeyEnv: string;
  modelEnv: string;
  defaultModel: string;
  signupUrl: string;
  create(apiKey: string, model: string): ChatFn;
}

/**
 * The provider registry. To add a new provider, add one entry here — nothing
 * else in the app needs to change. Switching providers at runtime is just a
 * matter of which API key is present in the environment (or LLM_PROVIDER).
 */
export const PROVIDERS: Record<string, ProviderSpec> = {
  gemini: {
    label: "Google Gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-2.5-flash",
    signupUrl: "https://aistudio.google.com/apikey",
    create(apiKey, model) {
      const ai = new GoogleGenAI({ apiKey });
      return async (systemPrompt, history) => {
        const res = await ai.models.generateContent({
          model,
          config: { systemInstruction: systemPrompt },
          contents: history.map((t) => ({
            role: t.role === "assistant" ? "model" : "user",
            parts: [{ text: t.content }],
          })),
        });
        return (res.text ?? "").trim();
      };
    },
  },

  groq: {
    label: "Groq",
    apiKeyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    defaultModel: "llama-3.3-70b-versatile",
    signupUrl: "https://console.groq.com/keys",
    create(apiKey, model) {
      const groq = new Groq({ apiKey });
      return async (systemPrompt, history) => {
        const res = await groq.chat.completions.create({
          model,
          messages: [{ role: "system", content: systemPrompt }, ...history],
        });
        return (res.choices[0]?.message?.content ?? "").trim();
      };
    },
  },

  anthropic: {
    label: "Anthropic Claude",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    modelEnv: "ANTHROPIC_MODEL",
    defaultModel: "claude-opus-4-8",
    signupUrl: "https://console.anthropic.com/settings/keys",
    create(apiKey, model) {
      const client = new Anthropic({ apiKey });
      return async (systemPrompt, history) => {
        const res = await client.messages.create({
          model,
          max_tokens: 1024,
          system: systemPrompt,
          messages: history.map((t) => ({ role: t.role, content: t.content })),
        });
        return res.content
          .filter((b): b is Anthropic.TextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
      };
    },
  },
};

/** Order used for auto-detection when LLM_PROVIDER is not set. */
const AUTODETECT_ORDER = ["gemini", "groq", "anthropic"];

export interface ResolvedProvider {
  id: string;
  label: string;
  model: string;
  chat: ChatFn;
}

/**
 * Decide which provider to use:
 *  1. If LLM_PROVIDER is set, use it (and require its key).
 *  2. Otherwise pick the first provider in AUTODETECT_ORDER that has a key set.
 * Throws a friendly error if nothing usable is configured.
 */
export function resolveProvider(envSource: NodeJS.ProcessEnv = process.env): ResolvedProvider {
  const explicit = envSource.LLM_PROVIDER?.toLowerCase().trim();

  let id: string | undefined = explicit;
  if (id) {
    if (!PROVIDERS[id]) {
      throw new Error(`Unknown LLM_PROVIDER "${id}". Use one of: ${Object.keys(PROVIDERS).join(", ")}.`);
    }
  } else {
    id = AUTODETECT_ORDER.find((p) => envSource[PROVIDERS[p].apiKeyEnv]);
    if (!id) {
      const keys = Object.values(PROVIDERS).map((p) => p.apiKeyEnv).join(", ");
      throw new Error(`No AI provider key found. Set one of: ${keys} in .env`);
    }
  }

  const spec = PROVIDERS[id];
  const apiKey = envSource[spec.apiKeyEnv] ?? "";
  if (!apiKey) {
    throw new Error(`LLM_PROVIDER=${id} but ${spec.apiKeyEnv} is not set. Get a key at ${spec.signupUrl}`);
  }
  const model = envSource[spec.modelEnv] || spec.defaultModel;

  return { id, label: spec.label, model, chat: spec.create(apiKey, model) };
}
