// Part two (a body with a cock gets cages, not belts). Part one is keyrules.mjs.
// Keyholder powers (0.26): while locked, the main keyholder picks the chastity item (only ones that fit the wearer's body), decides whether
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
  const A = await load(browser, { player: { mn: 1, name: "Zoe", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const pg of [A.pg, B.pg]) { await pg.setViewportSize({ width: 1100, height: 760 }); await pg.evaluate(ASSETS); }
  await A.pg.waitForTimeout(7500);
  const body = (pg) => pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  const click = (pg, s) => pg.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error("no " + q); e.click(); }, s);
  const wait = (pg, ms) => pg.waitForTimeout(ms);
  const worn = () => A.pg.evaluate(() => { const i = InventoryGet(Player, "ItemPelvis"), c = InventoryGet(Player, "ItemPenis"); return { belt: i ? i.Asset.Name : null, cage: c ? c.Asset.Name : null }; });
  const q = (k, mn, extra) => `#pm-phone [data-kl="${k}"]${mn ? `[data-mn="${mn}"]` : ""}${extra || ""}`;
  await A.pg.click("#pm-phone-btn"); await click(A.pg, '#pm-phone [data-app="key"]');
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');
  await B.pg.evaluate(() => (SKEW += 60000));
  await click(A.pg, q("holder", 2)); await click(A.pg, '#pm-phone [data-kl="time"][data-ms="14400000"]'); await click(A.pg, q("ask"));
  await click(A.pg, q("yes")); await wait(A.pg, 300); await click(B.pg, q("accept", 1)); await wait(A.pg, 700);
  check((await worn()).cage === "ChastityCage" && !(await worn()).belt, "a cock gets the cage by default", await worn());
  await click(B.pg, q("more", 1)); await wait(B.pg, 200);
  const t = await body(B.pg);
  const btns = await B.pg.evaluate(() => [...document.querySelectorAll('#pm-phone [data-kl="gearpick"]')].map((b) => b.dataset.a));
  check(/Chastity \(cock\)/.test(t) && btns.includes("MetalChastityCage") && !btns.some((a) => /Belt/.test(a)), "cages are offered to a cock, belts are not", { btns, t: t.slice(0, 400) });
  await click(B.pg, `#pm-phone [data-kl="gearpick"][data-a="MetalChastityCage"]`); await wait(A.pg, 700);
  check((await worn()).cage === "MetalChastityCage" && !(await worn()).belt, "the picked cage goes on", await worn());
  await wait(A.pg, 9000);
  check((await worn()).cage === "MetalChastityCage", "and stays on");
} finally {
  await browser.close();
}
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
