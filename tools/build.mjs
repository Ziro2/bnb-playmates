// Builds dist/bnb-playmates.user.js from src/. No dependencies: plain Node 18+.
//
// How the source is laid out: every file in src/parts/ is a piece of ONE shared scope. The build joins them in
// file-name order inside a single (function () { "use strict"; ... })(), so a function in 02-game-helpers.js can be
// used from 14-page.js without imports. Name new files with a number so they sort into place.
//   node tools/build.mjs           build once
//   node tools/build.mjs --watch   rebuild whenever something in src/ changes
import { readFileSync, writeFileSync, readdirSync, mkdirSync, watch } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist", "bnb-playmates.user.js");

function build() {
  const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const header = readFileSync(join(ROOT, "src", "header.txt"), "utf8");
  const dir = join(ROOT, "src", "parts");
  const parts = readdirSync(dir).filter((f) => f.endsWith(".js")).sort();
  const body = parts.map((f) => readFileSync(join(dir, f), "utf8").replace(/\s+$/, "") + "\n").join("\n");
  const out = (header.replace(/__VERSION__/g, version).replace(/\s+$/, "") + "\n\n(function () {\n  \"use strict\";\n" + body.replace(/__VERSION__/g, version) + "})();\n");
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, out);
  try { execFileSync(process.execPath, ["--check", OUT], { stdio: "pipe" }); }
  catch (e) { console.error("✗ the built file has a syntax error:\n" + String(e.stderr || e.message)); process.exitCode = 1; return false; }
  console.log("✓ built dist/bnb-playmates.user.js v" + version + " from " + parts.length + " parts (" + Math.round(out.length / 1024) + " KB)");
  return true;
}

build();
if (process.argv.includes("--watch")) {
  let t = null;
  watch(join(ROOT, "src"), { recursive: true }, () => { clearTimeout(t); t = setTimeout(build, 150); });
  console.log("watching src/ …");
}
