# clawinbox

A WhatsApp assistant that replies on your behalf using your **career profile + resume**, powered by your choice of AI provider — **Gemini, Groq, or Anthropic Claude**.

It links to your WhatsApp via the official **WhatsApp Web** protocol (scan a QR code — no Meta Business API setup needed) and answers incoming messages in your voice, grounded in `config/career-profile.json` and `config/resume.md`.

> ⚠️ Runs your personal WhatsApp through an unofficial library (`whatsapp-web.js`). Fine for local testing; use a test number and don't ship it as-is to production.

## Quick start

```bash
# 1. Install deps (first run downloads a Chromium build for WhatsApp Web)
npm install

# 2. Configure
cp .env.example .env            # then add ONE provider's API key (see below)
cp config/career-profile.example.json config/career-profile.json
cp config/resume.example.md config/resume.md
# edit those two with your real details

# 3. Run
npm run dev
```

On first launch a QR code prints in the terminal. Open WhatsApp on your phone →
**Settings → Linked Devices → Link a Device** → scan it. The session is saved to
`.wwebjs_auth/`, so you only scan once.

Once you see `✅ clawinbox is live`, message the linked number from another phone
and it will reply.

## Choosing an AI provider

Switch providers just by setting that provider's API key in `.env`. If `LLM_PROVIDER`
is left blank, it auto-detects in the order **gemini → groq → anthropic**. Set
`LLM_PROVIDER` to force one explicitly.

| Provider    | Key variable        | Default model               | Get a key                                  |
| ----------- | ------------------- | --------------------------- | ------------------------------------------ |
| `gemini`    | `GEMINI_API_KEY`    | `gemini-2.5-flash`          | https://aistudio.google.com/apikey (free)  |
| `groq`      | `GROQ_API_KEY`      | `llama-3.3-70b-versatile`   | https://console.groq.com/keys (free)       |
| `anthropic` | `ANTHROPIC_API_KEY` | `claude-opus-4-8`           | https://console.anthropic.com/settings/keys (paid) |

Override any default model with `GEMINI_MODEL`, `GROQ_MODEL`, or `ANTHROPIC_MODEL`.

### Other settings (`.env`)

| Variable          | Description                                                                 |
| ----------------- | --------------------------------------------------------------------------- |
| `LLM_PROVIDER`    | Force a provider (`gemini`/`groq`/`anthropic`). Blank = auto-detect by key.  |
| `ALLOWED_NUMBERS` | Comma-separated digits-only numbers to auto-reply to. Blank = reply to all.  |
| `REPLY_PREFIX`    | Optional tag prepended to each reply (e.g. `🤖`) so bot replies stand out.   |

## How it works

- `src/providers.ts` — the provider registry (Gemini/Groq/Anthropic). Add a provider here and nothing else changes.
- `src/config.ts` — loads the career profile + resume (falls back to the `.example` files) and WhatsApp settings.
- `src/llm.ts` — builds a system prompt from your profile, resolves the active provider, keeps short per-chat history.
- `src/index.ts` — drives WhatsApp Web: QR login, message intake, typing indicator, reply.

## Scripts

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Run with file-watch (auto-restart). |
| `npm start`         | Run once.                           |
| `npm run typecheck` | Type-check without emitting.        |
