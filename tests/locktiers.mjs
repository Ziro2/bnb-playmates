// Playmate Locks, data side (0.30): padlocks bought before the tiers turn into the nearest tier, junk is dropped, and the Keyring shows them.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { phoneLock: false, appsInit: true, appsOn: ["messages", "key", "locks"], locksOwned: { mystery: 2, code: 1, trial: 1, longhaul: 1, classic: 3, bogus: 5, vault: 200 } } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const click = (s) => A.pg.evaluate((x) => document.querySelector(x).click(), s);
  const body = () => A.pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  await A.pg.click("#pm-phone-btn"); await click('#pm-phone [data-app="locks"]'); await click('#pm-phone [data-lk="tab"][data-t="ring"]');
  const t = await body();
  check(/Chrono Padlock ×2/.test(t) && /Cipher Padlock ×1/.test(t) && /Role Latch ×1/.test(t), "old padlocks became tiers: Mystery → Chrono, Code → Cipher, Trial → Role Latch", t.slice(0, 400));
  check(/Sovereign Vault ×99/.test(t), "Long haul and a pile of Vaults add up and stop at 99 (Long haul + 200 → 99)", t.slice(0, 400));
  check(!/Classic|bogus/i.test(t) && !/Sole-Key Padlock ×/.test(t), "the free Classic and unknown ids are dropped, and what you don't own isn't listed");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
