// The Locks app (0.29): buy padlocks with game money, pick them in the Key app, and they go on as real padlocks and are used up.
// (Wiring copied from keyrules.mjs.) Keyholder powers (0.26): while locked, the main keyholder picks the chastity item (only ones that fit the wearer's body), decides whether
// the wearer may play with her own toys, and her key / remote / real-toy settings are locked. The safeword ends all of it.
// Zoe (#1, pussy) wears the lock, Bob (#2) holds the key. The fake game has no chastity items, so the test adds belts and cages.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const ASSETS = () => {
  const mk = (g, n, d) => ({ Name: n, Description: d, Group: { Name: g }, Effect: ["Chaste"] });
  window.Asset = [mk("ItemPelvis", "MetalChastityBelt", "Metal Chastity Belt"), mk("ItemPelvis", "LeatherChastityBelt", "Leather Chastity Belt"), mk("ItemPenis", "ChastityCage", "Chastity Cage"), mk("ItemPenis", "MetalChastityCage", "Metal Cage")];
  window.AssetGet = (f, g, n) => window.Asset.find((a) => a.Group.Name === g && a.Name === n) || null;
  window.InventoryWear = (C, n, g, c, d, m, craft) => { C.Appearance = C.Appearance.filter((i) => i.Asset.Group.Name !== g); C.Appearance.push({ Asset: window.AssetGet("Female3DCG", g, n), Craft: craft }); };
};
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const pg of [A.pg, B.pg]) { await pg.setViewportSize({ width: 1100, height: 760 }); await pg.evaluate(ASSETS); }
  await A.pg.evaluate(() => {
    Player.Money = 120; window.__locked = [];
    window.CharacterChangeMoney = (C, v) => { C.Money += v; };
    window.InventoryLock = (C, it, name) => { window.__locked.push(name); };
    window.Asset.push({ Name: "MetalPadlock", Description: "Metal Padlock", Group: { Name: "ItemMisc" }, Effect: [] }, { Name: "IntricatePadlock", Description: "Intricate Padlock", Group: { Name: "ItemMisc" }, Effect: [] });
  });
  await A.pg.waitForTimeout(7500);
  const body = (pg) => pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  const click = (pg, s) => pg.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error("no " + q); e.click(); }, s);
  const wait = (pg, ms) => pg.waitForTimeout(ms);
  const money = () => A.pg.evaluate(() => Player.Money);
  const home = async () => { await click(A.pg, "#pm-phone .ph-back[data-home]"); };
  const q = (k, mn, extra) => `#pm-phone [data-kl="${k}"]${mn ? `[data-mn="${mn}"]` : ""}${extra || ""}`;

  await A.pg.click("#pm-phone-btn");
  await click(A.pg, '#pm-phone [data-app="store"]');
  check(/Locks/.test(await body(A.pg)), "the Store lists the Locks app", (await body(A.pg)).slice(0, 300));
  await click(A.pg, '#pm-phone [data-st="get"][data-id="locks"]'); await wait(A.pg, 1900);
  await click(A.pg, '#pm-phone .ph-back[data-home]'); await click(A.pg, '#pm-phone [data-app="locks"]');
  let t = await body(A.pg);
  check(/\$120/.test(t) && /Mystery/.test(t) && /Always yours/.test(t) && /Intricate Padlock/.test(t), "the shop shows your money, the padlocks and what they go on as", t.slice(0, 500));

  // buying takes two taps
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="mystery"]');
  check(await money() === 120 && /Pay \$40/.test(await body(A.pg)), "the first tap only asks");
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="mystery"]');
  t = await body(A.pg);
  check(await money() === 80 && /Mystery · you have 1/.test(t) && /Bought a Mystery/.test(t), "the second tap pays and hands over the padlock", t.slice(0, 400));
  const dis = await A.pg.evaluate(() => document.querySelector('#pm-phone [data-lk="buy"][data-id="longhaul"]').disabled);
  check(dis, "what you can't afford can't be bought (Long haul $100 with $80)");

  // the game doesn't take payment: nothing is given
  await A.pg.evaluate(() => { window.__pay = window.CharacterChangeMoney; window.CharacterChangeMoney = () => {}; });
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="trial"]'); await click(A.pg, '#pm-phone [data-lk="buy"][data-id="trial"]');
  check(/didn't take the payment/.test(await body(A.pg)) && !/Trial · you have 1/.test(await body(A.pg)), "if the game doesn't take the money, no padlock is given");
  await A.pg.evaluate(() => { window.CharacterChangeMoney = window.__pay; });

  // the Key app: owned ones can be picked, others can't
  await home(); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="code"]');
  check(/don't own a Code padlock/.test(await body(A.pg)), "an unowned padlock can't be picked");
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="mystery"]');
  check(/Mystery ×1/.test(await body(A.pg)) && /Keyholder may hide the time: on/.test(await body(A.pg)), "an owned padlock can, and shows how many you have");

  // lock yourself in with it
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');
  await B.pg.evaluate(() => (SKEW += 60000));
  await click(A.pg, q("holder", 2)); await click(A.pg, q("ask")); await click(A.pg, q("yes")); await wait(A.pg, 300); await click(B.pg, q("accept", 1)); await wait(A.pg, 900);
  check(/Locked in/.test(await body(A.pg)), "the lock goes on", (await body(A.pg)).slice(0, 200));
  const used = await A.pg.evaluate(() => ({ locked: window.__locked, own: JSON.parse(localStorage.getItem("BnBPlaymates:1") || "{}").s }));
  check(used.locked.includes("IntricatePadlock"), "it goes on as the real Intricate Padlock", used.locked);
  await A.pg.waitForTimeout(2400);
  const saved = await A.pg.evaluate(() => (JSON.parse(localStorage.getItem("BnBPlaymates:1")).s.locksOwned || {}));
  check(!saved.mystery, "and the padlock is used up (saved too)", saved);

  // safeword opens it, then the free Classic still works
  await A.pg.evaluate(() => BnBPlaymates.safeword()); await wait(A.pg, 500);
  await home(); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="mystery"]');
  check(/don't own a Mystery padlock/.test(await body(A.pg)), "a used-up padlock has to be bought again");
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="classic"]');
  check(!/don't own a Classic/.test(await body(A.pg)), "Classic is always yours");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally {
  await browser.close();
}
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
