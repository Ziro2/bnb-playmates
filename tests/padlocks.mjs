// Lock tiers in the Key app (0.30): you can only pick a tier you own, picking one sets its starting terms, and the plain lock stays free.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const click = (s) => A.pg.evaluate((x) => document.querySelector(x).click(), s);
  const body = () => A.pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  // 0.30: the lock tiers are bought in Playmate Locks, so buy a Chrono and a Cipher first
  await A.pg.evaluate(() => { Player.Money = 500; window.CharacterChangeMoney = (C, v) => { C.Money += v; }; });
  await A.pg.click("#pm-phone-btn"); await click('#pm-phone [data-app="store"]');
  await click('#pm-phone [data-st="get"][data-id="locks"]'); await A.pg.waitForTimeout(1900);
  await click('#pm-phone .ph-back[data-home]'); await click('#pm-phone [data-app="locks"]');
  for (const id of ["chrono", "cipher"]) { await click(`#pm-phone [data-lk="buy"][data-id="${id}"]`); await click(`#pm-phone [data-lk="buy"][data-id="${id}"]`); }
  await click('#pm-phone .ph-back[data-home]'); await click('#pm-phone [data-app="key"]');
  let t = await body();
  check(/Plain/.test(t) && /Role Latch/.test(t) && /Cipher Padlock/.test(t) && /Chrono Padlock/.test(t) && /Sole-Key Padlock/.test(t) && /Sovereign Vault/.test(t), "the Key app offers the plain lock and the five tiers", t.slice(0, 400));
  check(/Chrono Padlock ×1/.test(t) && /Cipher Padlock ×1/.test(t) && /Role Latch 🔒/.test(t) && /free basic lock/.test(t), "owned ones show how many, the others a 🔒, and the plain lock is the start", t.slice(0, 500));
  await click('#pm-phone [data-kl="pad"][data-id="chrono"]');
  t = await body();
  check(/Keyholder may hide the time: on/.test(t) && /Opens with a code too: off/.test(t) && /1 day/.test(t), "Chrono sets a day and hidden time", t.slice(0, 400));
  await click('#pm-phone [data-kl="pad"][data-id="cipher"]');
  t = await body();
  check(/Opens with a code too: on/.test(t) && /Keyholder may hide the time: off/.test(t), "Cipher turns on the code and turns hiding off");
  await click('#pm-phone [data-kl="pad"][data-id="vault"]');
  check(/don't own a Sovereign Vault/.test(await body()) , "a tier you don't own can't be picked");
  await click('#pm-phone [data-kl="pad"][data-id=""]');
  const dim = await A.pg.evaluate(() => [...document.querySelectorAll('#pm-phone [data-kl="pad"][data-id]:not([data-id=""])')].every((b) => b.classList.contains("dim")));
  check(dim && /free basic lock/.test(await body()), "back to the plain lock");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
