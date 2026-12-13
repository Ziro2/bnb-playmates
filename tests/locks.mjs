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
    window.Asset.push({ Name: "MetalPadlock", Description: "Metal Padlock", Group: { Name: "ItemMisc" }, Effect: [] }, { Name: "ExclusivePadlock", Description: "Exclusive Padlock", Group: { Name: "ItemMisc" }, Effect: [] });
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
  check(/Playmate Locks/.test(await body(A.pg)), "the Store lists the Playmate Locks app", (await body(A.pg)).slice(0, 300));
  await click(A.pg, '#pm-phone [data-st="get"][data-id="locks"]'); await wait(A.pg, 1900);
  await click(A.pg, '#pm-phone .ph-back[data-home]'); await click(A.pg, '#pm-phone [data-app="locks"]');
  let t = await body(A.pg);
  check(/\$120/.test(t) && /Role Latch/.test(t) && /Cipher Padlock/.test(t) && /Chrono Padlock/.test(t) && /Sole-Key Padlock/.test(t) && /Sovereign Vault/.test(t) && /Exclusive Padlock/.test(t), "the Lockshop shows your money, the five locks and what they go on as", t.slice(0, 500));
  check(/Countdown timer/.test(t) && /Penalty time/.test(t) && /5-minute setup window/.test(t), "each lock lists the options it has");

  // buying takes two taps
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="chrono"]');
  check(await money() === 120 && /Pay \$40/.test(await body(A.pg)), "the first tap only asks");
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="chrono"]');
  t = await body(A.pg);
  check(await money() === 80 && /Chrono Padlock · you have 1/.test(t) && /Bought a Chrono Padlock/.test(t), "the second tap pays and hands over the padlock", t.slice(0, 400));
  const dis = await A.pg.evaluate(() => document.querySelector('#pm-phone [data-lk="buy"][data-id="vault"]').disabled);
  check(dis, "what you can't afford can't be bought (Sovereign Vault $150 with $80)");

  // the game doesn't take payment: nothing is given
  await A.pg.evaluate(() => { window.__pay = window.CharacterChangeMoney; window.CharacterChangeMoney = () => {}; });
  await click(A.pg, '#pm-phone [data-lk="buy"][data-id="role"]'); await click(A.pg, '#pm-phone [data-lk="buy"][data-id="role"]');
  check(/didn't take the payment/.test(await body(A.pg)) && !/Role Latch · you have 1/.test(await body(A.pg)), "if the game doesn't take the money, no padlock is given");
  await A.pg.evaluate(() => { window.CharacterChangeMoney = window.__pay; });

  // the Keyring tab
  await click(A.pg, '#pm-phone [data-lk="tab"][data-t="ring"]');
  t = await body(A.pg);
  check(/Chrono Padlock ×1/.test(t) && /You aren't locked in/.test(t) && /You hold no keys/.test(t), "the Keyring lists what you own, that you're free, and the keys you hold", t.slice(0, 400));
  await click(A.pg, '#pm-phone [data-lk="tab"][data-t="shop"]');

  // the Key app: owned ones can be picked, others can't
  await home(); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="cipher"]');
  check(/don't own a Cipher Padlock/.test(await body(A.pg)), "an unowned padlock can't be picked");
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="chrono"]');
  check(/Chrono Padlock ×1/.test(await body(A.pg)) && /Keyholder may hide the time: on/.test(await body(A.pg)), "an owned padlock can, and shows how many you have");

  // lock yourself in with it
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');
  await B.pg.evaluate(() => (SKEW += 60000));
  await click(A.pg, q("holder", 2)); await click(A.pg, q("ask")); await click(A.pg, q("yes")); await wait(A.pg, 300); await click(B.pg, q("accept", 1)); await wait(A.pg, 900);
  check(/Locked in/.test(await body(A.pg)), "the lock goes on", (await body(A.pg)).slice(0, 200));
  await home(); await click(A.pg, '#pm-phone [data-app="locks"]'); await click(A.pg, '#pm-phone [data-lk="tab"][data-t="ring"]');
  t = await body(A.pg);
  check(/Chrono Padlock on you, key held by Bob/.test(t), "while locked, Zoe's Keyring says which lock is on her and who holds the key", t.slice(0, 400));
  await click(B.pg, '#pm-phone .ph-back[data-home]'); await click(B.pg, '#pm-phone [data-app="store"]');
  await click(B.pg, '#pm-phone [data-st="get"][data-id="locks"]'); await wait(B.pg, 1900);
  await click(B.pg, '#pm-phone .ph-back[data-home]'); await click(B.pg, '#pm-phone [data-app="locks"]'); await click(B.pg, '#pm-phone [data-lk="tab"][data-t="ring"]');
  t = await body(B.pg);
  check(/Zoe/.test(t) && /Chrono Padlock/.test(t) && /left/.test(t), "and Bob's Keyring lists the key he holds, with the lock type", t.slice(0, 400));
  await home(); await click(A.pg, '#pm-phone [data-app="key"]');
  const used = await A.pg.evaluate(() => ({ locked: window.__locked, own: JSON.parse(localStorage.getItem("BnBPlaymates:1") || "{}").s }));
  check(used.locked.includes("ExclusivePadlock"), "it goes on as the real Exclusive Padlock", used.locked);
  await A.pg.waitForTimeout(2400);
  const saved = await A.pg.evaluate(() => (JSON.parse(localStorage.getItem("BnBPlaymates:1")).s.locksOwned || {}));
  check(!saved.chrono, "and the padlock is used up (saved too)", saved);

  // safeword opens it, then the free Classic still works
  await A.pg.evaluate(() => BnBPlaymates.safeword()); await wait(A.pg, 500);
  await home(); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id="chrono"]');
  check(/don't own a Chrono Padlock/.test(await body(A.pg)), "a used-up padlock has to be bought again");
  await click(A.pg, '#pm-phone [data-kl="pad"][data-id=""]');
  check(!/don't own/.test(await body(A.pg)) && /free basic lock/.test(await body(A.pg)), "the plain lock is always yours");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally {
  await browser.close();
}
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
