// Update notices (0.15): GitHub is faked. A newer version beeps once with a short change list and leaves a longer note in chat;
// /pm update checks right now; being up to date and GitHub being unreachable both say so; the developer notes are never shown.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Update notices");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const state = { ver: "0.99.0", fail: false, hits: [] };
  const CHANGELOG = `# Changelog

Every version.

## 0.99.0 — 2030-01-01

A very new thing.

- **Shiny feature:** it does a thing with a long description that must not appear in the beep.
- **Other tweak** and some more words.
- developer note: internals that must never show up in the beep or the chat note.
- **Evil​ thing**\u0007 with control characters.

**NOTES 0.99.0**

- This developer note must never show up.

## 0.98.0 — 2029-12-01

Older news.

- **Old feature:** something.
`;
  await A.pg.route("https://raw.githubusercontent.com/**", (r) => {
    const u = r.request().url(); state.hits.push(u.split("bnb-playmates/")[1]);   // e.g. "beta/package.json" — proves which channel was read
    if (state.fail) return r.abort();
    const h = { "access-control-allow-origin": "*" };
    if (u.endsWith("package.json")) return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ name: "x", version: state.ver }) });
    return r.fulfill({ status: 200, headers: h, contentType: "text/plain", body: CHANGELOG });
  });
  await A.pg.evaluate(() => { window.__beeps = []; window.ServerAccountBeep = (d) => window.__beeps.push(d); });
  const chat = () => A.pg.evaluate(() => document.querySelector("#chat").innerText);
  const ver = await A.pg.evaluate(() => BnBPlaymates.version);

  // 1. the automatic check about 20 seconds after the game starts
  await A.pg.waitForFunction(() => window.__beeps.length > 0, null, { timeout: 40000 });
  let b = await A.pg.evaluate(() => window.__beeps.slice());
  check(b.length === 1 && /0\.99\.0 is out/.test(b[0].Message) && new RegExp("you have " + ver.replace(/\./g, "\\.")).test(b[0].Message), "a newer version beeps by itself, saying which", b);
  check(/A very new thing/.test(b[0].Message) && /Shiny feature/.test(b[0].Message) && /Other tweak/.test(b[0].Message), "the beep has the headline and the feature titles", b[0].Message);
  check(!/long description/.test(b[0].Message) && !/developer note/.test(b[0].Message) && !/[\u0007​]/.test(b[0].Message), "no long descriptions, developer notes or control characters in it", b[0].Message);
  check(b[0].MemberNumber === 1 && b[0].BeepType === "", "it is an ordinary beep (no hidden type)", b[0]);
  await A.pg.waitForTimeout(16000);
  let t = await chat();
  check(/0\.99\.0: A very new thing/.test(t) && /• Shiny feature/.test(t) && /Violentmonkey/.test(t) && /CHANGELOG\.md/.test(t) && !/developer note/i.test(t), "a longer note in chat lists the news and how to update, and no developer-note bullet", t.slice(-500));
  check(/0\.98\.0: Older news/.test(t), "versions in between are listed too", t.slice(-500));
  check(state.hits.includes("beta/package.json") && state.hits.includes("beta/CHANGELOG.md") && state.hits.length === 2, "it read only the two small files, from its own channel (beta), not main", state.hits);

  // 2. the same version doesn't beep again on its own; /pm update checks right now
  await A.pg.evaluate(() => CMD.Action("update"));
  await A.pg.waitForTimeout(600);
  t = await chat(); b = await A.pg.evaluate(() => window.__beeps.length);
  check(/Version 0\.99\.0 is out; you have/.test(t) && b === 2, "/pm update checks at once, beeps, and says what it found", { b, t: t.slice(-300) });

  // 3. up to date
  state.ver = ver;
  await A.pg.evaluate(() => CMD.Action("update"));
  await A.pg.waitForTimeout(600);
  t = await chat(); b = await A.pg.evaluate(() => window.__beeps.length);
  check(/You're up to date/.test(t) && b === 2, "when you have the newest version it just says so", t.slice(-200));

  // 4. GitHub unreachable
  state.fail = true;
  await A.pg.evaluate(() => CMD.Action("update"));
  await A.pg.waitForTimeout(600);
  t = await chat();
  check(/Couldn't reach GitHub/.test(t), "when GitHub can't be reached it says so", t.slice(-200));
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
