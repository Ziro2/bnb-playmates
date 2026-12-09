// The Key lock (0.18): a real chastity item that goes on when you lock yourself in, stays on until the time runs out or your
// keyholder gives you the key, with a confirm, an accept from the keyholder, "no time set", and the safeword always working.
// Zoe (#1) wears the lock and Bob (#2) holds the key. The fake game has no chastity items, so the test adds a belt and a cage to its Asset list.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const NAMES = { 1: "Zoe", 2: "Bob" };
const HOUR = 3600000;
try {
  console.log("Key lock: Zoe locks herself in, Bob holds the key");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const pg of [A.pg, B.pg]) await pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.evaluate(() => {
    window.Asset = [{ Name: "MetalChastityBelt", Group: { Name: "ItemPelvis" }, Effect: ["Chaste"] }, { Name: "ChastityCage", Group: { Name: "ItemPenis" }, Effect: ["Chaste"] }];
    window.AssetGet = (f, g, n) => window.Asset.find((a) => a.Group.Name === g && a.Name === n) || null;
    window.InventoryWear = (C, n, g, c, d, m, craft) => { C.Appearance = C.Appearance.filter((i) => i.Asset.Group.Name !== g); C.Appearance.push({ Asset: window.AssetGet("Female3DG".replace("3DG", "3DCG"), g, n), Craft: craft }); };
  });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const pgOf = { 1: A.pg, 2: B.pg };
  const body = (pg) => pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  const click = (pg, sel) => pg.evaluate((s) => document.querySelector(s).click(), sel);
  const belt = () => zoe(() => { const i = InventoryGet(Player, "ItemPelvis"); return i ? { asset: i.Asset.Name, craft: (i.Craft || {}).Name || "" } : null; });
  const wait = (pg, ms) => pg.waitForTimeout(ms);
  const relay = async (from, to) => {
    const out = await pgOf[from].evaluate(() => { const o = SENT.filter(([t]) => t === "AccountBeep").map(([, d]) => d); SENT.length = 0; return o; });
    for (const d of out) await pgOf[to].evaluate(([d, mn, name]) => ServerSocket.emit("AccountBeep", { MemberNumber: mn, MemberName: name, BeepType: d.BeepType, Message: d.Message }), [d, from, NAMES[from]]);
    await pgOf[to].waitForTimeout(200); return out;
  };
  const lockUp = async (timeSel) => {   // Zoe asks Bob (with the confirm), Bob accepts
    await bob(() => (SKEW += 60000));   // a request every 20 seconds at most
    await click(A.pg, '#pm-phone [data-kl="holder"][data-mn="2"]'); await click(A.pg, timeSel); await click(A.pg, '#pm-phone [data-kl="ask"]');
    await click(A.pg, '#pm-phone [data-kl="yes"]'); await wait(A.pg, 300);
    await click(B.pg, '#pm-phone [data-kl="accept"]'); await wait(A.pg, 400);
  };
  await A.pg.click("#pm-phone-btn"); await click(A.pg, '#pm-phone [data-app="key"]');
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');

  // 1. the lock-up form
  let t = await body(A.pg);
  check(/Lock yourself in/.test(t) && /chastity belt/.test(t) && /No time/.test(t), "the Key app offers a belt, times and No time", t.slice(0, 200));
  const form = t.split("Timer")[0];
  check(/Bob/.test(form) && !/Amy/.test(form), "only people here who run Playmates can be the keyholder", form);
  check((await belt()) === null, "nothing is worn yet");

  // 2. the confirm, and cancel
  await click(A.pg, '#pm-phone [data-kl="holder"][data-mn="2"]'); await click(A.pg, '#pm-phone [data-kl="time"][data-ms="0"]'); await click(A.pg, '#pm-phone [data-kl="ask"]');
  t = await body(A.pg);
  check(/Lock yourself in\?/.test(t) && /no time set/.test(t) && /safeword always opens it/.test(t), "clicking Lock me in asks you to confirm, and says what it means", t.slice(0, 300));
  check((await belt()) === null && !/asks you to hold/.test(await body(B.pg)), "and nothing happens before you confirm");
  await click(A.pg, '#pm-phone [data-kl="cancel"]');
  check(/Lock yourself in/.test(await body(A.pg)) && !/\?/.test((await body(A.pg)).split("\n")[0]), "cancel goes back to the form");

  // 3. ask, and the keyholder has to accept
  await click(A.pg, '#pm-phone [data-kl="ask"]'); await click(A.pg, '#pm-phone [data-kl="yes"]'); await wait(A.pg, 400);
  check(/Waiting for Bob/.test(await body(A.pg)) && (await belt()) === null, "after you confirm it waits for the keyholder, nothing locked yet");
  check(/Zoe asks you to hold their key/.test(await body(B.pg)), "Bob sees the request in his Key app");
  await click(B.pg, '#pm-phone [data-kl="accept"]'); await wait(A.pg, 500);
  const b1 = await belt();
  check(b1 && b1.asset === "MetalChastityBelt" && /Playmates lock/.test(b1.craft), "once Bob accepts, the belt appears as a crafted item", b1);
  t = await body(A.pg);
  check(/Locked in/.test(t) && /No time set/.test(t) && /Only Bob can open it/.test(t) && !/Lock me in/.test(t), "Zoe's app shows the lock with no time", t.slice(0, 260));
  t = await body(B.pg);
  check(/Keys you hold/.test(t) && /Zoe/.test(t) && /no time set/.test(t), "Bob's app lists the key he holds", t.slice(0, 260));

  // 4. it stays on
  await zoe(() => InventoryRemove(Player, "ItemPelvis"));
  await wait(A.pg, 6200);
  check((await belt()) !== null, "if it's taken off any other way it goes back on");
  check(/lock held/.test((await zoe(() => roomText())).join(" ")), "and she's told");
  await zoe(() => { for (const [s, id] of [[2, 1], [3, 1]]) ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: s, Dictionary: [{ BnBPM: { v: 1, t: "kOpen", id } }] }); });
  await wait(A.pg, 300);
  check((await belt()) !== null, "a key command with the wrong number, or from someone else, does nothing");

  // 5. the keyholder sets a time, the time runs out
  await click(B.pg, '#pm-phone [data-kl="add"][data-ms="3600000"]'); await wait(A.pg, 400);
  t = await body(A.pg);
  check(/(59 min|1 h 0 min|1 h) left/.test(t), "Bob adds time and Zoe now has about an hour left", t.slice(0, 200));
  await zoe((ms) => (SKEW += ms), 2 * HOUR); await bob((ms) => (SKEW += ms), 2 * HOUR); await wait(A.pg, 8500);   // both clocks move, so each side sees the other's hello as fresh
  check((await belt()) === null && /Lock yourself in/.test(await body(A.pg)), "when the time is up the belt comes off");
  check(/time is up/.test((await zoe(() => roomText())).join(" ")) && !/Keys you hold/.test(await body(B.pg)), "she's told, and Bob's list is clear");

  // 6. the keyholder gives the key
  await lockUp('#pm-phone [data-kl="time"][data-ms="14400000"]');
  check((await belt()) !== null && /(3 h 59 min|4 h|3 h)/.test(await body(A.pg)), "a 4 hour lock");
  await click(B.pg, '#pm-phone [data-kl="give"]');
  check((await belt()) !== null && /Tap again/.test(await body(B.pg)), "giving the key takes a second tap");
  await click(B.pg, '#pm-phone [data-kl="give"]'); await wait(A.pg, 500);
  check((await belt()) === null && /gave you the key/.test((await zoe(() => roomText())).join(" ")), "Bob gives the key and the belt comes off");

  // 7. a no from the keyholder
  await bob(() => (SKEW += 60000));
  await click(A.pg, '#pm-phone [data-kl="holder"][data-mn="2"]'); await click(A.pg, '#pm-phone [data-kl="ask"]'); await click(A.pg, '#pm-phone [data-kl="yes"]'); await wait(A.pg, 300);
  await click(B.pg, '#pm-phone [data-kl="decline"]'); await wait(A.pg, 400);
  check((await belt()) === null && /said no/.test((await zoe(() => roomText())).join(" ")), "if Bob says no nothing is locked");

  // 8. the safeword always opens it
  await lockUp('#pm-phone [data-kl="time"][data-ms="0"]');
  check((await belt()) !== null, "locked again, no time");
  await click(A.pg, '#pm-phone [data-kl="safeword"]'); await click(A.pg, '#pm-phone [data-kl="safeword"]'); await wait(A.pg, 300);
  check((await belt()) === null && /Lock yourself in/.test(await body(A.pg)), "the safeword in the Key app opens it");
  await wait(B.pg, 300); check(!/Keys you hold/.test(await body(B.pg)), "and Bob's list is cleared");
  await lockUp('#pm-phone [data-kl="time"][data-ms="0"]');
  await zoe(() => cmd("safeword")); await wait(A.pg, 300);
  check((await belt()) === null, "so does /pm safeword");

  // 9. the keyholder in another room: the key travels as a friend beep
  await lockUp('#pm-phone [data-kl="time"][data-ms="0"]');
  await bob(() => { ChatRoomCharacter = ChatRoomCharacter.filter((c) => c.MemberNumber !== 1); });
  await click(B.pg, '#pm-phone [data-kl="give"]'); await click(B.pg, '#pm-phone [data-kl="give"]');
  const beeps = await relay(2, 1); await wait(A.pg, 400);
  check(beeps.some((d) => d.BeepType === "BnBPMKey" && /^BnBPMKey:\{/.test(d.Message)), "from another room the key goes as a friend beep", beeps);
  check((await belt()) === null, "and it still opens the lock");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
