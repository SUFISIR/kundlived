#!/usr/bin/env node
/**
 * indexnow.mjs — submit changed URLs to IndexNow (Bing, DuckDuckGo,
 * Yandex, Naver, Seznam). Google does NOT participate in IndexNow.
 *
 * Usage:
 *   node tools/gen-pages/indexnow.mjs <url> [<url> ...]
 *   node tools/gen-pages/indexnow.mjs --from-git <rev-range>
 *       (maps the files changed in the range under site/ to URLs)
 *
 * The key is read from tools/gen-pages/indexnow-key.txt; the deployed
 * key file at https://kundlived.pages.dev/<key>.txt contains exactly
 * the key (the generator writes it). Manual one-liner for the owner
 * is documented in INDEXNOW.md at the repo root.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const HOST = "kundlived.pages.dev";
const SITE = `https://${HOST}`;
const key = fs.readFileSync(path.join(ROOT, "tools/gen-pages/indexnow-key.txt"), "utf8").trim();

function fileToUrl(rel) {
  if (rel.endsWith("/index.html")) return SITE + "/" + rel.slice(0, -"index.html".length);
  if (rel === "index.html") return SITE + "/";
  if (rel.endsWith(".html")) return SITE + "/" + rel.slice(0, -".html".length);
  return SITE + "/" + rel;
}

let urls = [];
const args = process.argv.slice(2);
if (args[0] === "--from-git") {
  const range = args[1] || "HEAD~1..HEAD";
  const out = execFileSync("git", ["diff", "--name-only", range, "--", "site"], { cwd: ROOT, encoding: "utf8" });
  urls = out.split("\n").filter(Boolean)
    .filter((f) => /\.(html|xml|json|txt|ics)$/.test(f) && !f.includes("/tests/"))
    .map((f) => fileToUrl(f.replace(/^site\//, "")));
} else {
  urls = args;
}
urls = [...new Set(urls)].slice(0, 10000);
if (!urls.length) { console.log("IndexNow: no URLs to submit."); process.exit(0); }

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE}/${key}.txt`, urlList: urls }),
});
console.log(`IndexNow: submitted ${urls.length} URLs → HTTP ${res.status} ${res.statusText}`);
if (res.status !== 200 && res.status !== 202) process.exit(1);
