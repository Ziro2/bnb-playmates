// Custom locks (0.23) on top of the Key lock (0.18): a real chastity item that goes on when you lock yourself in, stays on until the time runs out or your
// keyholder gives you the key, with a confirm, an accept from the keyholder, "no time set", and the safeword always working.
// Zoe (#1) wears the lock and Bob (#2) holds the key. The fake game has no chastity items, so the test adds a belt and a cage to its Asset list.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
let lockId = 0;
let dropWearerState = false;
const seenOps = new Set(); let repeatedCommand = false;
const wireFrom = (mn) => async (d) => {
  const b = d.Dictionary && d.Dictionary[0] && d.Dictionary[0].BnBPM;
  if (b && b.t === "kReq" && mn === 1) lockId = b.id;
  if (b && b.t === "kSub" && mn === 2 && b.op) { if (seenOps.has(b.op)) repeatedCommand = true; else seenOps.add(b.op); }
  if (b && b.t === "kState" && b.state === "on" && mn === 1 && dropWearerState) { dropWearerState = false; return; }
  const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg);
};
const NAMES = { 1: "Zoe", 2: "Bob", 3: "Amy" };
const HOUR = 3600000;
try {
  console.log("Key lock: Zoe locks herself in, Bob holds the key");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  const C = await load(browser, { player: { mn: 3, name: "Amy" } }, wireFrom(3));
  pages[1] = A.pg; pages[2] = B.pg; pages[3] = C.pg;
  for (const pg of [A.pg, B.pg, C.pg]) await pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.evaluate(() => {
    window.Asset = [{ Name: "MetalChastityBelt", Group: { Name: "ItemPelvis" }, Effect: ["Chaste"] }, { Name: "ChastityCage", Group: { Name: "ItemPenis" }, Effect: ["Chaste"] }];
    window.AssetGet = (f, g, n) => window.Asset.find((a) => a.Group.Name === g && a.Name === n) || null;
    window.InventoryWear = (C, n, g, c, d, m, craft) => { C.Appearance = C.Appearance.filter((i) => i.Asset.Group.Name !== g); C.Appearance.push({ Asset: window.AssetGet("Female3DG".replace("3DG", "3DCG"), g, n), Craft: craft }); };
  });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const pgOf = { 1: A.pg, 2: B.pg, 3: C.pg };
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
  await C.pg.click("#pm-phone-btn"); await click(C.pg, '#pm-phone [data-app="key"]');
  const mins = (txt) => { const m = /(?:(\d+) days? )?(?:(\d+) h)? ?(?:(\d+) min)? left/.exec(txt); return m ? (Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : null; };
  const holdRow = async () => (await body(B.pg)).split("Keys you hold")[1] || "";
  const sel = (g, k, v) => `#pm-phone [data-kl="${k}"]${v === undefined ? "" : `[data-${g}="${v}"]`}`;

  // 1. the wearer picks the terms; the keyholder sees them before accepting
  await bob(() => (SKEW += 60000));
  await click(A.pg, sel("mn", "holder", 2)); await click(A.pg, sel("ms", "time", 14400000)); await click(A.pg, sel("m", "pen", 30));
  await click(A.pg, sel("", "hideok")); await click(A.pg, sel("", "pinon"));
  let t = await body(A.pg);
  check(/Time added each time/.test(t) && /Keyholder may hide the time: on/.test(t) && /Opens with a code too: on/.test(t), "the form has the penalty, hide and code choices", t.slice(0, 400));
  await click(A.pg, sel("", "ask"));
  check(/adds 30 min/.test(await body(A.pg)) && /may hide the time/.test(await body(A.pg)) && /code only Bob has/.test(await body(A.pg)), "the confirm spells the terms out");
  await click(A.pg, sel("", "yes")); await wait(A.pg, 400);
  t = await body(B.pg);
  check(/adds 30 min/.test(t) && /hide the time/.test(t) && /code you'll get/.test(t), "Bob sees the terms in the request", t.slice(0, 300));
  await click(B.pg, sel("mn", "accept", 1)); await wait(A.pg, 600);
  t = await body(A.pg);
  check(/Locked in/.test(t) && /A removal or wrong code adds 30 min/.test(t) && /six-digit code Bob holds/.test(t), "Zoe's lock card shows the penalty and the code box", t.slice(0, 500));

  // 2. the code stays with the keyholder
  await click(B.pg, sel("mn", "more", 1));
  check(/Penalty: 30 min/.test(await body(B.pg)) && /Hide their time/.test(await body(B.pg)), "Bob's More shows the penalty and the hide button");
  check(!/\b\d{6}\b/.test((await body(B.pg)).split("Keys you hold")[1] || ""), "the code is hidden until he asks");
  await click(B.pg, sel("mn", "showpin", 1));
  const code = /\b(\d{6})\b/.exec((await body(B.pg)).split("Keys you hold")[1] || "");
  check(!!code, "Bob can show the code", await holdRow());
  check(!/\b\d{6}\b/.test(await body(A.pg)) && !(await zoe(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(""))).includes(code ? code[1] : "xxxxxx"), "Zoe's side never holds the code itself");

  // 3. hide the time
  const m0 = mins(await holdRow());
  await click(B.pg, sel("mn", "hide", 1)); await wait(A.pg, 500);
  t = await body(A.pg);
  check(/time is hidden by Bob/.test(t) && !/\d+ min left|\d h \d+ min left/.test(t), "Bob hides the time and Zoe's card says so", t.slice(0, 300));
  await click(A.pg, "#pm-phone .ph-back[data-home]");
  check(/Locked, time hidden/.test(await zoe(() => document.querySelector("#pm-phone").innerText)), "the home screen line hides it too");
  await click(A.pg, '#pm-phone [data-app="key"]');
  check(/Show their time/.test(await body(B.pg)), "Bob can show it again");
  // 4. take time off
  const endBeforeSub = mins(await holdRow());
  dropWearerState = true;
  await click(B.pg, sel("ms", "sub", 3600000)); await wait(A.pg, 500);
  const endAfterFirstSub = mins(await holdRow());
  await bob(() => (SKEW += 31000)); await wait(B.pg, 6500);   // force the keyholder to retry the same operation id
  const endAfterRetry = mins(await holdRow());
  check(repeatedCommand && endBeforeSub === endAfterFirstSub && endBeforeSub - endAfterRetry >= 59 && endBeforeSub - endAfterRetry <= 61, "a retried time change reuses its operation id and is applied only once", [endBeforeSub, endAfterFirstSub, endAfterRetry, repeatedCommand]);
  await bob(() => (SKEW -= 31000));
  await wait(B.pg, 300);
  const m1 = mins(await holdRow());
  check(m0 && m1 && m0 - m1 >= 59 && m0 - m1 <= 61, "Bob takes an hour off", [m0, m1]);

  // 5. a removal costs 30 minutes, and Bob is told
  await zoe(() => (SKEW += 40000)); await bob(() => (SKEW += 40000));
  await zoe(() => InventoryRemove(Player, "ItemPelvis")); await wait(A.pg, 6500);
  check((await belt()) !== null, "the belt goes back on");
  const m2 = mins(await holdRow());
  check(m1 && m2 && m2 - m1 >= 29 && m2 - m1 <= 31, "and 30 minutes were added", [m1, m2]);
  check(/took it off, and it went back on \(\+30 min\)/.test(await holdRow()), "Bob's log shows it", (await holdRow()).slice(0, 300));
  check(/Bob holds the key\. A removal or wrong code adds 30 min \(\+30 so far\)/.test(await body(A.pg)) && /It came off: \+30 min/.test(await body(A.pg)), "Zoe's log and card show it");

  // 6. wrong codes cost time, then lock her out for a while
  const codeIn = async (v) => { await zoe((v) => { document.querySelector("#pm-kl-pin").value = v; }, v); await click(A.pg, sel("", "code")); await wait(A.pg, 300); };
  await codeIn("000001");
  check(/Wrong code\. \+30 min/.test(await body(A.pg)), "a wrong code adds 30 minutes");
  await codeIn("000002"); await codeIn("000003");
  check(/Locked out for 5 minutes/.test(await body(A.pg)), "three wrong codes lock the code box for 5 minutes");
  await codeIn(code ? code[1] : "123456");
  check((await belt()) !== null && /Locked out of the code/.test(await body(A.pg)), "even the right code waits out the lock-out");
  check(/tried a wrong code/.test(await holdRow()), "Bob's log shows the wrong codes", await holdRow());
  await zoe(() => (SKEW += 6 * 60000)); await bob(() => (SKEW += 6 * 60000)); await wait(A.pg, 3500);
  await codeIn("12345");
  check(/six digits/.test(await body(A.pg)), "a short code is refused without a penalty");
  await codeIn(code ? code[1] : "123456"); await wait(A.pg, 500);
  check((await belt()) === null && /code opened it/.test((await zoe(() => roomText())).join(" ")), "the right code opens the lock");
  check(!/Keys you hold/.test(await body(B.pg)), "and Bob's list clears");

  // 7. a second keyholder: Bob adds Amy, Amy accepts, and Amy can open it
  await bob(() => (SKEW += 60000));
  await click(A.pg, sel("mn", "holder", 2)); await click(A.pg, sel("ms", "time", 14400000)); await click(A.pg, sel("m", "pen", 0));
  await click(A.pg, sel("", "hideok")); await click(A.pg, sel("", "pinon"));   // both off again
  await click(A.pg, sel("", "ask")); await click(A.pg, sel("", "yes")); await wait(A.pg, 300);
  await click(B.pg, sel("mn", "accept", 1)); await wait(A.pg, 500);
  check(!/six-digit code/.test(await body(A.pg)) && !/Hide their time/.test(await body(B.pg)), "with the extras off there is no code box and no hide button");
  await zoe((id) => ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: 3, Dictionary: [{ BnBPM: { v: 1, t: "kOpen", id } }] }), lockId); await wait(A.pg, 300);
  check((await belt()) !== null, "Amy can't open it before she's added");
  await zoe((id) => ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: 2, Dictionary: [{ BnBPM: { v: 1, t: "kHide", id, on: true } }] }), lockId); await wait(A.pg, 300);
  check(!/time is hidden/.test(await body(A.pg)), "hiding is refused when the wearer didn't allow it");
  await click(B.pg, sel("mn", "more", 1));
  await click(B.pg, '#pm-phone [data-kl="dep"][data-who="3"][data-on="1"]'); await wait(A.pg, 400);
  check(/asks you to be able to open their lock too/.test(await body(C.pg)), "Amy gets a request to be able to open it too", (await body(C.pg)).slice(0, 200));
  await click(C.pg, sel("mn", "accept", 1)); await wait(A.pg, 600);
  check(/Bob, Amy hold the key/.test(await body(A.pg)), "Zoe's card lists both keyholders", (await body(A.pg)).slice(0, 400));
  check(/Zoe/.test(await body(C.pg)) && /you can open it too/.test(await body(C.pg)) && !/Hide their time/.test(await body(C.pg)), "Amy's app shows Zoe with limited buttons");
  await click(C.pg, sel("mn", "add", 1)); await wait(A.pg, 500);
  check(/Amy set your time/.test((await zoe(() => roomText())).join(" ")), "Amy can add time");
  await click(C.pg, sel("mn", "give", 1)); await click(C.pg, sel("mn", "give", 1)); await wait(A.pg, 600);
  check((await belt()) === null && /Amy gave you the key/.test((await zoe(() => roomText())).join(" ")), "and Amy can give the key");
  await wait(B.pg, 300);
  check(!/Keys you hold/.test(await body(B.pg)) && !/Keys you hold/.test(await body(C.pg)), "both keyholders' lists clear");
  check(A.errors.length === 0 && B.errors.length === 0 && C.errors.length === 0, "no page errors", [A.errors, B.errors, C.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
