// 0.34.34 Key lock guards: (1) the tamper seal — saved lock settings edited to weaken the lock get put back and the
// keyholder is told; (2) the keyholder silence note — a wearer who stops checking in for over 3 minutes gets one note;
// (3) the orphan probe — a lock craft still worn with no ST.klock means the saved data was wiped, so the wearer asks the
// keyholder to rebuild the lock (room message if he has said hello, friend beep if not), and he answers with kRestore.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireLog = [];
const wireFrom = (mn) => async (d) => { wireLog.push({ from: mn, s: JSON.stringify(d) }); const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const NAMES = { 1: "Zoe", 2: "Bob" };
try {
  console.log("Key lock guards: tamper seal, silence note, orphan kLost/kRestore");

  // ── 1. the tamper seal: a saved lock weakened in the data (penalty 0 instead of 30) is put back ──
  const T0 = Date.now() - 500;
  const lockSeed = (pen) => ({ id: 424242, holder: 2, holderName: "Bob", gear: "belt", group: "ItemPelvis", asset: "MetalChastityBelt",
    choice: { group: "ItemPelvis", asset: "MetalChastityBelt" }, start: T0, end: 0, pen, hideOk: false,
    rules: { toys: true, set: false }, deps: [], log: [], cmds: {}, lockId: "", out: false, tamper: 0 });
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, st: { klock: lockSeed(0), kseal: { id: 424242, core: lockSeed(30) } } });
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  await A.pg.waitForTimeout(7000);
  let t = (await zoe(() => roomText())).join("\n");
  check(/changed in the saved data and put back/.test(t) && /Bob has been told/.test(t), "editing the saved lock is caught and put back", t.slice(0, 300));
  const beeps = await zoe(() => SENT.filter(([x]) => x === "AccountBeep").map(([, d]) => d));
  check(beeps.some((d) => d.BeepType === "BnBPMKey" && /"t":"kEvt"/.test(d.Message) && /"e":"seal"/.test(d.Message)), "the keyholder is told as a friend beep", beeps);
  // seed the belt so the lock doesn't try (and fail) to re-equip every tick — the script couldn't find the item at startup
  await zoe(() => {
    window.Asset = [{ Name: "MetalChastityBelt", Group: { Name: "ItemPelvis" }, Effect: ["Chaste"] }];
    window.AssetGet = (f, g, n) => window.Asset.find((a) => a.Group.Name === g && a.Name === n) || null;
    Player.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "MetalChastityBelt" }, Craft: { Name: "Belt (Playmates lock)" } });
  });
  await A.pg.waitForTimeout(6000);
  t = (await zoe(() => roomText())).join("\n");
  check(!/changed in the saved data/.test(t) && !/came off|back on/.test(t), "and it stays put — no repeat, no re-equip noise", t.slice(0, 300));
  await A.pg.click("#pm-phone-btn");
  await zoe(() => document.querySelector('#pm-phone [data-app="key"]').click());
  t = await zoe(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  check(/Locked in/.test(t) && /adds 30 min/.test(t) && /tampered with and restored/.test(t) && /Only Bob can open it/.test(t), "the Key app shows the restored penalty and the log entry", t.slice(0, 400));
  check(A.errors.length === 0, "no page errors", A.errors);
  await A.pg.close();

  // ── 2. the silence note: Bob holds Zoe's key; her last check-in is over 3 minutes old ──
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true }, st: { kholds: { 1: { id: 77, name: "Zoe", gear: "belt", start: Date.now() - 360000, seen: Date.now() - 300000, end: 0, ok: true, role: "holder" } } } });
  const bob = (fn, a) => B.pg.evaluate(fn, a);
  await B.pg.waitForTimeout(7000);
  let t2 = (await bob(() => roomText())).join("\n");
  check(/Zoe hasn't checked in for a while/.test(t2), "a keyholder is told when a wearer stops checking in", t2.slice(0, 300));
  await B.pg.click("#pm-phone-btn");
  await bob(() => document.querySelector('#pm-phone [data-app="key"]').click());
  t2 = await bob(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  check(/Keys you hold/.test(t2) && /Zoe/.test(t2) && /no check-in for a while/.test(t2), "and her card says so in the Key app", t2.slice(0, 300));
  await B.pg.waitForTimeout(6000);
  t2 = (await bob(() => roomText())).join("\n");
  check(!/hasn't checked in/.test(t2), "the note is one-time", t2.slice(0, 200));
  check(B.errors.length === 0, "no page errors", B.errors);
  await B.pg.close();

  // ── 3. the orphan probe: Zoe wears the lock craft but her saved lock data is gone; Bob still holds her key ──
  const C = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true }, st: { kholds: { 1: { id: 555, name: "Zoe", gear: "belt", start: Date.now() - 60000, seen: Date.now() - 60000, end: 0, ok: true, role: "holder", pen: 0, hideOk: true, pinSalt: "ab12cd34", pinHash: "ef56gh78", tier: "", asset: "MetalChastityBelt", deps: [], log: [] } } } }, wireFrom(2));
  pages[2] = C.pg;
  await C.pg.setViewportSize({ width: 1100, height: 760 });
  await C.pg.waitForTimeout(6000);   // Bob's immediate hello goes out before Zoe loads; his delayed room-change hello may reach her — the probe check accepts either transport
  const D = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { keyHolder: 2 } }, wireFrom(1));
  pages[1] = D.pg;
  await D.pg.setViewportSize({ width: 1100, height: 760 });
  await D.pg.evaluate(() => {
    window.Asset = [{ Name: "MetalChastityBelt", Group: { Name: "ItemPelvis" }, Effect: ["Chaste"] }, { Name: "ChastityCage", Group: { Name: "ItemPenis" }, Effect: ["Chaste"] }];
    window.AssetGet = (f, g, n) => window.Asset.find((a) => a.Group.Name === g && a.Name === n) || null;
    window.InventoryWear = (Cc, n, g, c, d2, m, craft) => { Cc.Appearance = Cc.Appearance.filter((i) => i.Asset.Group.Name !== g); Cc.Appearance.push({ Asset: window.AssetGet("Female3DCG", g, n), Craft: craft }); };
    Player.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "MetalChastityBelt" }, Craft: { Name: "Belt (Playmates lock)" } });   // the orphan craft: worn, but no ST.klock
  });
  await D.pg.waitForTimeout(7500);   // Zoe's first tick: the craft is worn but her lock data is gone, so she probes Bob
  const zoe2 = (fn, a) => D.pg.evaluate(fn, a);
  const lostBeeps = await zoe2(() => SENT.filter(([x]) => x === "AccountBeep").map(([, d]) => d));
  const lostWire = wireLog.some((e) => e.from === 1 && /"t":"kLost"/.test(e.s));
  check(lostWire || lostBeeps.some((d) => /"t":"kLost"/.test(d.Message)), "the worn-but-unlocked craft makes Zoe ask Bob to rebuild it (room message or friend beep)", { lostWire, beeps: lostBeeps.length });
  for (const d of lostBeeps) if (/"t":"kLost"/.test(d.Message)) await C.pg.evaluate(([dd, name]) => ServerSocket.emit("AccountBeep", { MemberNumber: 1, MemberName: name, BeepType: dd.BeepType, Message: dd.Message }), [d, NAMES[1]]);
  await D.pg.waitForTimeout(800);
  const restoreBeeps = await C.pg.evaluate(() => SENT.filter(([x]) => x === "AccountBeep").map(([, d]) => d));
  for (const d of restoreBeeps) if (/"t":"kRestore"/.test(d.Message)) await D.pg.evaluate(([dd, name]) => ServerSocket.emit("AccountBeep", { MemberNumber: 2, MemberName: name, BeepType: dd.BeepType, Message: dd.Message }), [d, NAMES[2]]);
  await D.pg.waitForTimeout(500);
  check(wireLog.some((e) => e.from === 2 && /"t":"kRestore"/.test(e.s)) || restoreBeeps.some((d) => /"t":"kRestore"/.test(d.Message)), "Bob answers with the key he still holds", { wire: wireLog.length, beeps: restoreBeeps.length });
  let t3 = (await zoe2(() => roomText())).join("\n");
  check(/put back from Bob/.test(t3) && /safeword always opens it/.test(t3), "Zoe is told her lock was put back", t3.slice(0, 300));
  const belt = await zoe2(() => { const i = InventoryGet(Player, "ItemPelvis"); return i ? { asset: i.Asset.Name, craft: (i.Craft || {}).Name || "" } : null; });
  check(belt && belt.asset === "MetalChastityBelt" && /Playmates lock/.test(belt.craft), "the belt is back on as a crafted item", belt);
  await D.pg.click("#pm-phone-btn");
  await zoe2(() => document.querySelector('#pm-phone [data-app="key"]').click());
  t3 = await zoe2(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  check(/Locked in/.test(t3) && /Only Bob can open it/.test(t3), "Zoe's Key app shows the rebuilt lock", t3.slice(0, 300));
  await C.pg.click("#pm-phone-btn");
  await C.pg.evaluate(() => document.querySelector('#pm-phone [data-app="key"]').click());
  t3 = await C.pg.evaluate(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  check(/Keys you hold/.test(t3) && /Zoe/.test(t3), "and Bob still lists her key", t3.slice(0, 300));
  await D.pg.waitForTimeout(6000);
  t3 = (await zoe2(() => roomText())).join("\n");
  check(!/put back from Bob/.test(t3), "the rebuild happens once", t3.slice(0, 200));
  check(C.errors.length === 0 && D.errors.length === 0, "no page errors", [C.errors, D.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);