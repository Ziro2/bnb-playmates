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
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const pg of [A.pg, B.pg]) { await pg.setViewportSize({ width: 1100, height: 760 }); await pg.evaluate(ASSETS); }
  await A.pg.waitForTimeout(7500);
  const body = (pg) => pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  const click = (pg, s) => pg.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error("no " + q); e.click(); }, s);
  const wait = (pg, ms) => pg.waitForTimeout(ms);
  const worn = () => A.pg.evaluate(() => { const i = InventoryGet(Player, "ItemPelvis"), c = InventoryGet(Player, "ItemPenis"); return { belt: i ? i.Asset.Name : null, cage: c ? c.Asset.Name : null, craft: i && i.Craft ? i.Craft.Name : "" }; });
  const q = (k, mn, extra) => `#pm-phone [data-kl="${k}"]${mn ? `[data-mn="${mn}"]` : ""}${extra || ""}`;
  const home = async (pg) => { await click(pg, "#pm-phone .ph-back[data-home]"); };

  await A.pg.click("#pm-phone-btn"); await click(A.pg, '#pm-phone [data-app="key"]');
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');
  await B.pg.evaluate(() => (SKEW += 60000));
  await click(A.pg, q("holder", 2)); await click(A.pg, '#pm-phone [data-kl="time"][data-ms="14400000"]'); await click(A.pg, q("ask"));
  check(/change which chastity you wear/.test(await body(A.pg)) && /locked/.test(await body(A.pg)), "the confirm tells Zoe what the keyholder will be able to do", (await body(A.pg)).slice(0, 400));
  await click(A.pg, q("yes")); await wait(A.pg, 300); await click(B.pg, q("accept", 1)); await wait(A.pg, 700);

  let t = await body(A.pg);
  check(/Your own toys: not allowed/.test(t) && /Key, remote and real-toy settings: locked/.test(t), "a new lock starts with own toys off and settings locked", t.slice(0, 500));
  check((await worn()).belt === "MetalChastityBelt", "the default belt goes on", await worn());

  // the keyholder sees only what fits her body
  await click(B.pg, q("more", 1)); await wait(B.pg, 200);
  t = await body(B.pg);
  check(/Chastity \(pussy\)/.test(t), "Bob sees her body type", t.slice(0, 600));
  const btns = await B.pg.evaluate(() => [...document.querySelectorAll('#pm-phone [data-kl="gearpick"]')].map((b) => b.dataset.a));
  check(btns.includes("LeatherChastityBelt") && btns.includes("MetalChastityBelt") && !btns.some((a) => /Cage/.test(a)), "belts are offered to a pussy, cages are not", btns);

  // picking one
  await click(B.pg, `#pm-phone [data-kl="gearpick"][data-a="LeatherChastityBelt"]`); await wait(A.pg, 700);
  const w = await worn();
  check(w.belt === "LeatherChastityBelt" && /Playmates lock/.test(w.craft) && !w.cage, "the picked belt replaces the old one, still marked as the lock", w);
  check(/Leather Chastity Belt/.test(await body(A.pg)), "Zoe's lock card names it", (await body(A.pg)).slice(0, 200));
  await wait(A.pg, 9000);
  check((await worn()).belt === "LeatherChastityBelt", "it stays on (the re-fit doesn't swap it back)");

  // own toys and settings
  await home(A.pg); await click(A.pg, '#pm-phone [data-app="lovense"]');
  await click(A.pg, '#pm-phone [data-irl="go"][data-n="25"]'); t = await body(A.pg);
  check(/doesn't let you play with your own toys/.test(t), "Try it on her own toy is refused while the rule is on", t.slice(0, 300));
  await click(A.pg, '#pm-phone [data-irl="tog"][data-k="irlOn"]'); t = await body(A.pg);
  check(/locked these settings/.test(t) && /Real toys: off/.test(t), "the real-toy switch is locked", t.slice(0, 300));

  // the keyholder opens it up
  await home(A.pg); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(B.pg, q("rule", 1, '[data-r="toys"]')); await click(B.pg, q("rule", 1, '[data-r="set"]')); await wait(A.pg, 700);
  t = await body(A.pg);
  check(/Your own toys: allowed/.test(t) && /settings: open/.test(t), "Zoe's card shows the new rules", t.slice(0, 500));
  await home(A.pg); await click(A.pg, '#pm-phone [data-app="lovense"]');
  await click(A.pg, '#pm-phone [data-irl="go"][data-n="25"]'); t = await body(A.pg);
  check(!/doesn't let you play/.test(t) && /Switch on/.test(t), "with the rule off she's past the keyholder check", t.slice(0, 300));
  await click(A.pg, '#pm-phone [data-irl="tog"][data-k="irlOn"]'); t = await body(A.pg);
  check(/Real toys: on/.test(t), "and she can change the setting", t.slice(0, 300));

  // closed again, then the safeword ends everything
  await home(A.pg); await click(A.pg, '#pm-phone [data-app="key"]');
  await click(B.pg, q("rule", 1, '[data-r="toys"]')); await wait(A.pg, 600);
  await home(A.pg); await click(A.pg, '#pm-phone [data-app="lovense"]');
  await click(A.pg, '#pm-phone [data-irl="go"][data-n="25"]');
  check(/doesn't let you play/.test(await body(A.pg)), "the keyholder can close it again");
  await A.pg.evaluate(() => BnBPlaymates.safeword()); await wait(A.pg, 500);
  await click(A.pg, '#pm-phone [data-irl="go"][data-n="25"]');
  check(!/doesn't let you play/.test(await body(A.pg)), "the safeword ends the rules");
  check((await worn()).belt === null, "and the belt is off", await worn());
} finally {
  await browser.close();
}
console.log(failures() ? "✗ " + failures() + " failed" : "✓ all checks passed");
process.exit(failures() ? 1 : 0);
