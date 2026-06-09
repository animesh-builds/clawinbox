import "dotenv/config";
import qrcode from "qrcode-terminal";
import QRImage from "qrcode";
import pkg from "whatsapp-web.js";
const { Client, LocalAuth } = pkg;

import { env } from "./config.js";
import { createLlm, type Llm } from "./llm.js";

let llm: Llm;
try {
  llm = createLlm();
} catch (err) {
  console.error(`✗ ${(err as Error).message}`);
  console.error("  Copy .env.example to .env and set an API key for one provider.");
  process.exit(1);
}
console.log(`🧠 LLM provider: ${llm.providerLabel} (${llm.model})`);

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: ".wwebjs_auth" }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  },
});

client.on("qr", (qr: string) => {
  console.log("\n📱 Scan this QR code with WhatsApp (Settings → Linked Devices → Link a Device):\n");
  qrcode.generate(qr, { small: true });
  // Also save a scannable PNG (refreshed each time WhatsApp issues a new code).
  QRImage.toFile("whatsapp-qr.png", qr, { width: 512, margin: 2 })
    .then(() => console.log("🖼  QR also saved to whatsapp-qr.png"))
    .catch((e) => console.error("Could not write QR png:", e));
});

client.on("authenticated", () => console.log("✓ Authenticated — session saved to .wwebjs_auth/"));
client.on("auth_failure", (msg) => console.error("✗ Auth failure:", msg));
client.on("disconnected", (reason) => console.warn("⚠ Disconnected:", reason));

client.on("ready", () => {
  console.log(`\n✅ clawinbox is live as ${llm.ownerName}.`);
  if (env.allowedNumbers.length) {
    console.log(`   Auto-replying only to: ${env.allowedNumbers.join(", ")}`);
  } else {
    console.log("   Auto-replying to ALL incoming chats. Set ALLOWED_NUMBERS in .env to restrict.");
  }
  console.log("   Press Ctrl+C to stop.\n");
});

client.on("message", async (message) => {
  // Ignore status broadcasts and group chats.
  if (message.from === "status@broadcast" || message.from.endsWith("@g.us")) return;

  const fromId = message.from.replace(/\D/g, "");
  const allow = env.allowedNumbers;

  // Allowlist-first: only allowlisted senders are tracked at all — logged, replied
  // to, and remembered. Everyone else is dropped here, before any work, logging, or
  // memory. (An empty allowlist means open to all.)
  const isAllowed = allow.length === 0 || allow.includes(fromId);
  if (!isAllowed) {
    if (env.logIgnored) console.log(`[ignored] ${message.from}`);
    return;
  }

  if (!message.body?.trim()) return;

  console.log(`← [${fromId}] ${message.body}`);
  try {
    const chat = await message.getChat();
    await chat.sendStateTyping();
    const reply = await llm.generateReply(message.from, message.body);
    const out = env.replyPrefix ? `${env.replyPrefix} ${reply}` : reply;
    await message.reply(out);
    console.log(`→ [${fromId}] ${reply}`);
  } catch (err) {
    console.error("✗ Failed to handle message:", err);
    await message.reply("Sorry — I hit an error processing that. Try again in a moment.").catch(() => {});
  }
});

console.log("Starting clawinbox… (first launch downloads a Chromium build, please wait)");
client.initialize();
