// Padlock types (0.28): one tap sets the lock terms, any term can still be changed, and the safeword is untouched.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const click = (s) => A.pg.evaluate((x) => document.querySelector(x).click(), s);
  const body = () => A.pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  // 0.29: padlocks other than Classic are bought in the Locks app, so buy Mystery and Code first
  await A.pg.evaluate(() => { Player.Money = 500; window.CharacterChangeMoney = (C, v) => { C.Money += v; }; });
  await A.pg.click("#pm-phone-btn"); await click('#pm-phone [data-app="store"]');
  await click('#pm-phone [data-st="get"][data-id="locks"]'); await A.pg.waitForTimeout(1900);
  await click('#pm-phone .ph-back[data-home]'); await click('#pm-phone [data-app="locks"]');
  for (const id of ["mystery", "code"]) { await click(`#pm-phone [data-lk="buy"][data-id="${id}"]`); await click(`#pm-phone [data-lk="buy"][data-id="${id}"]`); }
  await click('#pm-phone .ph-back[data-home]'); await click('#pm-phone [data-app="key"]');
  let t = await body();
  check(/Padlock/.test(t) && /Classic/.test(t) && /Mystery/.test(t) && /Code/.test(t) && /Long haul/.test(t) && /Trial/.test(t), "the Key app offers padlock types", t.slice(0, 300));
  check(/4 hours/.test(t), "Classic is the starting padlock");
  await click('#pm-phone [data-kl="pad"][data-id="mystery"]');
  t = await body();
  check(/Keyholder may hide the time: on/.test(t) && /Opens with a code too: off/.test(t) && /1 day/.test(t), "Mystery turns on hidden time", t.slice(0, 400));
  await click('#pm-phone [data-kl="pad"][data-id="code"]');
  t = await body();
  check(/Opens with a code too: on/.test(t) && /Keyholder may hide the time: off/.test(t), "Code turns on the code and turns hiding off");
  await click('#pm-phone [data-kl="pinon"]');
  const dim = await A.pg.evaluate(() => [...document.querySelectorAll('#pm-phone [data-kl="pad"]')].every((b) => b.classList.contains("dim")));
  check(dim && /Your own mix/.test(await body()), "changing a term by hand shows Custom");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
