// The Overview's Farm Dispensary card (0.34.32): active doses and parasites read live from the Dispensary through
// the bridge, hidden entirely when there is no Dispensary. The fake game's Dispensary (player.dispensary: true)
// serves window.__DOSES / window.__PARAS, which the tests fill in.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Farm Dispensary card: doses and parasites from the bridge, hidden without a Dispensary");
  const A = await load(browser, { player: { mn: 1, name: "Zoe", dispensary: true } });
  const pg = A.pg;
  const overview = (p) => p.evaluate(() => {
    BnBPlaymates.openPage();
    const t = document.querySelector("#pm-body").innerText.replace(/\s+/g, " ");
    document.querySelector('[data-do="close"]').click();
    return t;
  });

  // nothing dosed yet: the card is there and says so
  let t = await overview(pg);
  check(/Farm Dispensary/.test(t), "the card is on the Overview when a Dispensary is present", t.slice(0, 200));
  check(/Nothing dosed right now/.test(t) && /No parasites in you/.test(t), "an empty Dispensary shows both empty states", t.slice(0, 300));

  // a Fill-Out (belly) dose, a Let-Down, and a Milk moss parasite Bob put in an hour ago-ish
  await pg.evaluate(() => {
    window.__DOSES = [{ id: "fillout", left: 754000, p: "belly" }, { id: "letdown", left: 60000 }];
    window.__PARAS = [{ kind: "moss", label: "Milk moss", by: 2, until: Date.now() + 3600000 }];
  });
  t = await overview(pg);
  check(/Fill-Out \(belly\) · 13 min left/.test(t), "a dose shows its label, part and time left", t.slice(0, 400));
  check(/Let-Down · 1 min left/.test(t), "a second dose shows too", t.slice(0, 400));
  check(/Milk moss · from Bob · 1 h left/.test(t), "a parasite shows its label, who put it in and time left", t.slice(0, 400));

  // a dose id this build has never seen must prettify, not crash
  await pg.evaluate(() => { window.__DOSES = [{ id: "fizzwiggle_2", left: 120000 }]; window.__PARAS = []; });
  t = await overview(pg);
  check(/Fizzwiggle 2 · 2 min left/.test(t), "an unknown dose id shows prettified", t.slice(0, 300));
  check(/Nothing dosed right now|Fizzwiggle/.test(t) && /No parasites in you/.test(t), "the empty parasite side returns", t.slice(0, 300));

  // a broken Dispensary (methods throwing) must not take the page down — re-take the slot the way a bad addon would
  await pg.evaluate(() => { window.FarmhandDispensary = { version: "0.40.0", doses: () => { throw new Error("boom"); }, parasites: () => { throw new Error("boom"); } }; });
  t = await overview(pg);
  check(/Farm Dispensary/.test(t) && /Nothing dosed right now/.test(t), "a throwing doses() degrades to the empty state, no crash", t.slice(0, 300));
  check(!A.errors.length, "no page errors", A.errors);

  // no Dispensary at all: no card
  const B = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const t2 = await overview(B.pg);
  check(!/Farm Dispensary/.test(t2), "no card when there is no Dispensary", t2.slice(0, 200));
  check(!B.errors.length, "no page errors (no dispensary)", B.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;