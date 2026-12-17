// The auto-updating loader (1.2): reads the tested `release` branch (main only while no release branch exists), pins the
// download to the commit, reuses its kept copy while the commit is unchanged, refuses a broken download, falls back to the
// last copy that worked when a new one fails to start, and runs the kept copy when GitHub is unreachable.
import { readFileSync } from "node:fs";
import { chromium, check, failures } from "./harness.mjs";
import { fakeGame } from "./fake-game.mjs";

const LOADER = readFileSync(new URL("../dist/bnb-playmates.loader.user.js", import.meta.url), "utf8");
const SCRIPT = readFileSync(new URL("../dist/bnb-playmates.user.js", import.meta.url), "utf8");
const sha = (c) => c.repeat(40);
const versioned = (v) => SCRIPT.replace(/var VERSION = "[^"]*"/, 'var VERSION = "' + v + '"');
// what GitHub holds: branch -> sha, sha -> file body
const git = { branches: { main: sha("a") }, files: { [sha("a")]: versioned("1.0.0") } };
let apiOnline = true, rawOnline = true, downloads = [];
const browser = await chromium.launch();
const ctx = await browser.newContext();
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

await ctx.route("http://bc.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
await ctx.route("https://api.github.com/**", (r) => {
  if (!apiOnline) return r.abort();
  const b = r.request().url().split("/commits/")[1], s = git.branches[b];
  r.fulfill(s ? { status: 200, body: s, headers: cors } : { status: 404, body: "{}", headers: cors });
});
await ctx.route("https://raw.githubusercontent.com/**", (r) => {
  if (!rawOnline) return r.abort();
  const u = r.request().url(); downloads.push(u);
  const ref = u.split("/bnb-playmates/")[1].split("/")[0], body = git.files[git.branches[ref] || ref];
  r.fulfill(body ? { status: 200, body, headers: Object.assign({ "content-type": "text/plain" }, cors) } : { status: 404, body: "404", headers: cors });
});

async function boot(label) {
  const pg = await ctx.newPage(), errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.goto("http://bc.test/");
  await pg.addScriptTag({ content: fakeGame({}) });
  await pg.addScriptTag({ content: LOADER });
  const ok = await pg.waitForFunction(() => window.BnBPlaymates && window.BnBPlaymatesLoader, null, { timeout: 20000 }).then(() => true, () => false);
  const st = ok ? await pg.evaluate(() => ({ v: window.BnBPlaymates.version, from: window.BnBPlaymatesLoader.from })) : {};
  await pg.close();
  return Object.assign(st, { errors });
}

downloads = [];
let st = await boot("no release branch yet");
check(st.v === "1.0.0" && st.from === "GitHub main " + sha("a").slice(0, 7) && downloads.length === 1, "without a release branch it reads main, pinned to the commit", { st, downloads });

git.branches.release = sha("b"); git.files[sha("b")] = versioned("2.0.0");
git.branches.main = sha("c"); git.files[sha("c")] = versioned("3.0.0-untested");
downloads = [];
st = await boot("release");
check(st.v === "2.0.0" && /^GitHub release bbbbbbb/.test(st.from) && downloads.length === 1 && downloads[0].includes("/" + sha("b") + "/dist/"), "with a release branch it runs release, not the newer untested main", { st, downloads });

downloads = [];
st = await boot("same commit");
check(st.v === "2.0.0" && st.from.startsWith("saved copy of release") && downloads.length === 0, "same release commit: reuses the kept copy, no download", { st, downloads });

git.branches.release = sha("d"); git.files[sha("d")] = SCRIPT.slice(0, Math.floor(SCRIPT.length / 2));
st = await boot("broken download");
check(st.v === "2.0.0" && /GitHub download failed/.test(st.from), "a broken (cut off) download never runs: the last working copy does", st);

git.branches.release = sha("e"); git.files[sha("e")] = SCRIPT.replace("var VERSION =", 'throw new Error("boom"); var VERSION =');
st = await boot("fails to start");
check(st.v === "2.0.0" && /GitHub download failed/.test(st.from), "a copy that throws on start falls back to the last working copy", st);

git.branches.release = sha("f"); git.files[sha("f")] = versioned("4.0.0");
st = await boot("fixed release");
check(st.v === "4.0.0" && /^GitHub release fffffff/.test(st.from), "the next good release is picked up on the next load", st);

// When the API is unavailable, the loader tries uncached branch files. It prefers a release when one exists;
// if not, it may use a newer main bundle. A known release failure never falls through to main (tested above).
delete git.branches.release;
git.branches.main = sha("g"); git.files[sha("g")] = versioned("5.0.0");
apiOnline = false;
st = await boot("API unavailable, raw branch available");
check(st.v === "5.0.0" && st.from === "GitHub main (API fallback)", "API outage: uses a fresh main copy before the saved copy", st);

rawOnline = false;
st = await boot("offline");
check(st.v === "5.0.0" && /unreachable/.test(st.from), "offline: runs the kept copy after fresh downloads fail", st);

await browser.close();
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
