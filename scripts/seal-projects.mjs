import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const privateDir = join(root, ".private-cases");
const pages = [
  "work.html",
  "projects/ai-conversation-data-visualization.html",
  "projects/end-to-end-product-workflow.html",
  "projects/design-system.html",
  "projects/healthcare-fintech-branding.html",
];
const main = /<main id="projects-content" hidden>([\s\S]*?)<\/main>/;
const payload = /(<main id="projects-content" hidden>\s*<script type="application\/octet-stream" id="project-payload">)[^<]*(<\/script>\s*<\/main>)/;
const iterations = 600_000;
const initialize = process.argv.includes("--init");
const rotate = process.argv.includes("--rotate");
const configPath = join(root, "projects-crypto.js");

async function readPasscode() {
  const input = process.stdin;
  if (!input.isTTY) {
    const chunks = [];
    for await (const chunk of input) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
  }
  process.stdout.write("Passcode (hidden): ");
  input.setRawMode(true);
  input.setEncoding("utf8");
  let passcode = "";
  try {
    for await (const chunk of input) {
      for (const char of chunk) {
        if (char === "\u0003" || char === "\u0004") throw new Error("Canceled");
        if (char === "\r" || char === "\n") return passcode;
        if (char === "\u007f") passcode = passcode.slice(0, -1);
        else passcode += char;
      }
    }
    return passcode;
  } finally {
    input.setRawMode(false);
    process.stdout.write("\n");
  }
}

const passcode = (await readPasscode()).trim().toUpperCase();
if (!passcode) throw new Error("A passcode is required.");
const existing = existsSync(configPath)
  ? JSON.parse(readFileSync(configPath, "utf8").trim().replace(/^window\.TingyuProjectsCrypto = |;$/g, ""))
  : null;
const salt = existing && !rotate ? Buffer.from(existing.salt, "base64") : randomBytes(16);
const key = pbkdf2Sync(passcode, salt, iterations, 32, "sha256");

function seal(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]).toString("base64");
}

if (existing && !rotate) {
  const { createDecipheriv } = await import("node:crypto");
  const proof = Buffer.from(existing.proof, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key, proof.subarray(0, 12));
  cipher.setAuthTag(proof.subarray(-16));
  try {
    cipher.update(proof.subarray(12, -16));
    cipher.final();
  } catch {
    throw new Error("The passcode does not match the current build. Use --rotate to change it.");
  }
}

const outputs = pages.map((name) => {
  const path = join(root, name);
  const fragmentName = name === "work.html" ? "projects.html" : basename(name);
  const source = join(privateDir, !initialize && fragmentName === "design-system.html"
    ? "healthcare-fintech-branding.html"
    : fragmentName);
  const html = readFileSync(path, "utf8");
  if (initialize) {
    const match = html.match(main);
    if (!match || payload.test(html) || existsSync(source)) {
      throw new Error(`Cannot initialize ${name}: expected a plaintext page without a saved fragment.`);
    }
    return { path, source, fragment: match[1], html: html.replace(main, () =>
      `<main id="projects-content" hidden>\n  <script type="application/octet-stream" id="project-payload">${seal(match[1])}</script>\n</main>`) };
  }
  if (!payload.test(html)) throw new Error(`Missing encrypted payload in ${name}.`);
  const fragment = readFileSync(source, "utf8");
  return { path, html: html.replace(payload, (_, before, after) => before + seal(fragment) + after) };
});

if (initialize) {
  mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  for (const { source, fragment } of outputs) writeFileSync(source, fragment, { flag: "wx", mode: 0o600 });
}
for (const { path, html } of outputs) writeFileSync(path, html);
const config = existing && !rotate ? existing : { salt: salt.toString("base64"), iterations, proof: seal("portfolio-access") };
writeFileSync(configPath, `window.TingyuProjectsCrypto = ${JSON.stringify(config)};\n`);
console.log(`Encrypted ${outputs.length} portfolio pages.`);
