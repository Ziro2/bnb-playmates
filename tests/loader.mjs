// The auto-updating loader: downloads the newest copy pinned to the latest commit, reuses its saved copy while the commit
// is unchanged, takes a new commit on the next load, and falls back to the saved copy when GitHub is unreachable.
import { readFileSync } from "node:fs";
import { chromium, check, failures } from "./harness.mjs";
import { fakeGame } from "./fake-game.mjs";

const LOADER = readFileSync(new URL("../dist/bnb-playmates.loader.user.js", import.meta.url), "utf8");
const SCRIPT = readFileSync(new URL("../dist/bnb-playmates.user.js", import.meta.url), "utf8");
const SHA1 = "a".repeat(40), SHA2 = "b".repeat(40);
const browser = await chromium.launch();
const ctx = await browser.newContext();
let sha = SHA1, online = true, downloads = [];

await ctx.route("http://bc.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
await ctx.route("https://api.github.com/**", (r) => online
  ? r.fulfill({ status: 200, body: sha, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } }) : r.abort());
await ctx.route("https://raw.githubusercontent.com/**", (r) => {
  if (!online) return r.abort();
  downloads.push(r.request().url());
  const v = r.request().url().includes(SHA2) ? "0.99.0" : null;
  const body = v ? SCRIPT.replace(/var VERSION = "[^"]*"/, 'var VERSION = "' + v + '"') : SCRIPT;
  r.fulfill({ status: 200, body, headers: { "content-type": "text/plain", "access-control-allow-origin": "*" } });
});

async function boot(label) {
  const pg = await ctx.newPage(), errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.goto("http://bc.test/");
  await pg.addScriptTag({ content: fakeGame({}) });
  await pg.evaluate(() => { try { localStorage.setItem("BnBPlaymates:1", JSON.stringify({ s: { phoneLock: false } })); } catch (e) { /* fine */ } });
  await pg.addScriptTag({ content: LOADER });
  const ok = await pg.waitForFunction(() => window.BnBPlaymates && window.BnBPlaymatesLoader, null, { timeout: 20000 }).then(() => true, () => false);
  const st = ok ? await pg.evaluate(() => ({ v: window.BnBPlaymates.version, from: window.BnBPlaymatesLoader.from })) : null;
  check(ok && !errors.length, label + ": Playmates started with no page errors", { st, errors });
  await pg.close();
  return st || {};
}

let st = await boot("first load");
check(st.from === "GitHub " + SHA1.slice(0, 7) && downloads.length === 1 && downloads[0].includes("/" + SHA1 + "/dist/"), "first load downloads the copy pinned to the newest commit", { st, downloads });

downloads = [];
st = await boot("same commit");
check(st.from.startsWith("saved copy of") && downloads.length === 0, "same commit: reuses the saved copy, no download", { st, downloads });

sha = SHA2; downloads = [];
st = await boot("new commit");
check(st.v === "0.99.0" && downloads.length === 1, "a new commit is picked up on the very next load", { st, downloads });

online = false;
st = await boot("offline");
check(st.v === "0.99.0" && /offline/.test(st.from), "offline: runs the last saved copy", st);

await browser.close();
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
