// What's new app (0.20): the last few changelogs are kept so you can reread them; a red dot for a version you haven't seen; works offline.
// GitHub is faked (as in tests/update.mjs).
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("What's new app");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const state = { ver: "0.99.0", fail: false };
  const CHANGELOG = `# Changelog

## 0.99.0 — 2030-01-01

A very new thing.

- **Shiny feature:** it does a thing.
- **Other tweak** and some more words.
- developer note: must never show up on the phone.

**NOTES 0.99.0**

- This developer note must never show up.

## 0.98.0 — 2029-12-01

Older news.

- **Old feature:** something.
`;
  await A.pg.route("https://raw.githubusercontent.com/**", (r) => {
    const u = r.request().url(), h = { "access-control-allow-origin": "*" };
    if (state.fail) return r.abort();
    if (u.endsWith("package.json")) return r.fulfill({ status: 200, headers: h, contentType: "application/json", body: JSON.stringify({ name: "x", version: state.ver }) });
    return r.fulfill({ status: 200, headers: h, contentType: "text/plain", body: CHANGELOG });
  });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const body = () => zoe(() => document.querySelector("#pm-phone .ph-body").innerText);

  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="news"]')), "the home screen has a What's new app");
  await A.pg.click('#pm-phone [data-app="news"]');
  const b0 = await body();
  check(/Nothing saved yet/.test(b0) && /Check for updates/.test(b0), "before any check there's nothing saved and a button to check", b0);

  await A.pg.click('#pm-phone [data-nw="check"]');
  await A.pg.waitForTimeout(1500);
  const b1 = await body();
  check(/0\.99\.0/.test(b1) && /A very new thing/.test(b1) && /Shiny feature/.test(b1) && /0\.98\.0/.test(b1) && /Old feature/.test(b1), "checking saves and shows the last changelogs", b1);
  check(/newer than yours/.test(b1) && !/developer note/.test(b1), "a newer version is marked, developer notes never show", b1);

  // saved with your settings, and still there when GitHub can't be reached
  await A.pg.waitForTimeout(2000);
  check(await zoe(() => /Shiny feature/.test(localStorage.getItem("BnBPlaymates:1") || "")), "the list is saved with your settings");
  state.fail = true;
  await A.pg.click('#pm-phone [data-nw="check"]'); await A.pg.waitForTimeout(1500);
  const b2 = await body();
  check(/Shiny feature/.test(b2) && /Couldn't reach GitHub/.test(b2), "offline, the saved changelogs are still shown and it says GitHub can't be reached", b2);

  // red dot for an unseen version: go home, a still newer version arrives
  state.fail = false; state.ver = "0.99.1";
  await zoe(() => { document.querySelector("#pm-phone [data-home]").click(); });
  check(await zoe(() => !document.querySelector('#pm-phone [data-app="news"] .ph-bd')), "after reading, no red dot");
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
