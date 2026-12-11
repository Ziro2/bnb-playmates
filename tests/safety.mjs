// Safety (0.25): pause, check-in, selftest, settings backup. Built on the Key lock scaffolding (0.18): a real chastity item that goes on when you lock yourself in, stays on until the time runs out or your
// keyholder gives you the key, with a confirm, an accept from the keyholder, "no time set", and the safeword always working.
// Zoe (#1) wears the lock and Bob (#2) holds the key. The fake game has no chastity items, so the test adds a belt and a cage to its Asset list.
import os from "node:os";
import path from "node:path";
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
  const both = async (min) => { await zoe((m) => (SKEW += m * 60000), min); await bob((m) => (SKEW += m * 60000), min); await wait(A.pg, 1500); };   // both clocks, so the other player is still "here" for Zoe
  const say = (pg, cmd) => pg.evaluate((c) => CMD.Action(c), cmd);
  let seen = "";   // roomText() empties the game's message buffer, so keep everything we have read
  const text = async () => (seen += " " + (await zoe(() => roomText())).join(" "));
  await A.pg.click("#pm-phone-btn"); await click(A.pg, '#pm-phone [data-app="key"]');
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="key"]');

  // 1. selftest
  await say(A.pg, "selftest"); await wait(A.pg, 300);
  let t = await text();
  check(/self-test/.test(t) && /needed game functions|Missing and needed/.test(t), "/pm selftest prints a report", t.slice(-300));
  await zoe(() => { delete window.InventoryLock; });
  await say(A.pg, "selftest"); await wait(A.pg, 300);
  check(/Missing, one feature each:[^✓]*InventoryLock \(Key lock\)/.test(await text()), "and names a missing function and the feature it breaks");
  await zoe(() => { window.__w = window.InventoryWear; delete window.InventoryWear; });
  await say(A.pg, "selftest"); await wait(A.pg, 300);
  t = await text();
  check(/Missing and needed: [^✓]*InventoryWear/.test(t) && /misbehave/.test(t), "a missing needed function is flagged as breaking", t.slice(-500));
  await zoe(() => { window.InventoryWear = window.__w; });

  // 2. pause with nothing active, then with a lock
  await say(A.pg, "ok"); await wait(A.pg, 200);
  check(/Nothing was waiting/.test(await text()), "/pm ok with nothing waiting says so");
  await say(A.pg, "pause"); await wait(A.pg, 300);
  check(/Paused for an hour/.test(await text()) && !/keyholder was told/.test(await text()), "/pm pause pauses, and has nobody to tell without a lock");
  await click(A.pg, '#pm-phone [data-app="remote"]').catch(() => {});

  // lock in with Bob as keyholder
  await bob(() => (SKEW += 60000));
  await click(A.pg, '#pm-phone [data-kl="holder"][data-mn="2"]'); await click(A.pg, '#pm-phone [data-kl="time"][data-ms="14400000"]');
  await click(A.pg, '#pm-phone [data-kl="ask"]'); await click(A.pg, '#pm-phone [data-kl="yes"]'); await wait(A.pg, 300);
  await click(B.pg, '#pm-phone [data-kl="accept"][data-mn="1"]'); await wait(A.pg, 600);
  check(/Locked in/.test(await body(A.pg)), "locked in with Bob holding the key");
  await say(A.pg, "pause"); await wait(A.pg, 500);
  t = await text();
  check(/Paused for an hour/.test(t) && /keyholder was told/.test(t), "a pause while locked tells the keyholder", t.slice(-400));
  check(/Locked in/.test(await body(A.pg)), "and the lock stays on (only the safeword opens it)");
  await click(B.pg, '#pm-phone [data-kl="more"][data-mn="1"]'); await wait(B.pg, 200);
  check(/paused everything for an hour/.test(await body(B.pg)), "Bob's log shows the pause", (await body(B.pg)).slice(0, 300));
  check(/Zoe paused everything for an hour/.test((await bob(() => roomText())).join(" ")), "and Bob got a message");

  // 3. the check-in (switch it on in the settings page)
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="safety"]').click(); });
  check(await zoe(() => !!document.querySelector('#pm-body [data-k="ckOn"]') && !!document.querySelector('#pm-body [data-do="skPause"]')), "the Safety page has the check-in switch and the pause button");
  await zoe(() => { const c = document.querySelector('#pm-body [data-k="ckOn"]'); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await wait(A.pg, 1500);
  check(!/Safety check-in: are you OK/.test(await text()), "nothing is asked straight away");
  await both(61); await wait(A.pg, 2500);
  check(/Safety check-in: are you OK/.test(await text()), "after an hour (lock active) it asks");
  await say(A.pg, "ok"); await wait(A.pg, 300);
  check(/Thanks\. Next check-in/.test(await text()), "/pm ok answers it");
  const asks = () => (text().then((x) => (x.match(/Safety check-in: are you OK/g) || []).length));
  const n0 = await asks();
  await both(61);
  for (let i = 0; i < 20 && (await asks()) === n0; i++) await wait(A.pg, 500);
  await both(6);
  for (let i = 0; i < 20 && !/No answer to the check-in/.test(await text()); i++) await wait(A.pg, 500);
  t = await text();
  check(/No answer to the check-in/.test(t), "no answer in time pauses everything", t.slice(-500));
  await wait(B.pg, 500);
  const bl = await body(B.pg);
  check(/didn't answer a safety check-in/.test(bl), "and tells Bob (in his log)", bl.slice(bl.indexOf("Keys you hold")));
  check(/Locked in/.test(await body(A.pg)), "the lock is still on");
  await say(A.pg, "safeword"); await wait(A.pg, 300);

  // 4. backup: a shared setup never carries consent or safety settings
  const [dl] = await Promise.all([A.pg.waitForEvent("download"), say(A.pg, "export")]);
  const fs = await import("node:fs"); const p = await dl.path(); const f = JSON.parse(fs.readFileSync(p, "utf8"));
  check(f.app === "bnb-playmates" && f.kind === "setup" && f.s.ambient !== undefined, "/pm export gives a setup file with taste settings", Object.keys(f.s).length);
  check(!("allowToys" in f.s) && !("blacklist" in f.s) && !("remoteWho" in f.s) && !("irlOn" in f.s) && !("ckOn" in f.s) && !("keyHolder" in f.s) && !("on" in f.s), "and none of the consent, remote, real toy, key or check-in settings");
  const [dl2] = await Promise.all([A.pg.waitForEvent("download"), say(A.pg, "export backup")]);
  const f2 = JSON.parse(fs.readFileSync(await dl2.path(), "utf8"));
  check(f2.kind === "backup" && f2.mn === 1 && "allowToys" in f2.s && "ckOn" in f2.s && !("irlXtId" in f2.s), "a backup also has your own consent settings, but not the toy-app ids");

  // 5. loading a file: someone else's setup changes taste only
  const evil = { app: "bnb-playmates", kind: "setup", mn: 9, s: { ambient: false, ambientEvery: 33, allowToys: false, irlOn: true, remoteWho: "everyone", ckOn: false, blacklist: [5], consentMode: "everyone", narrate: 5, nope: 1 } };
  const evilFile = path.join(os.tmpdir(), "evil-setup.json"); fs.writeFileSync(evilFile, JSON.stringify(evil));
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="safety"]').click(); });
  const [ch] = await Promise.all([A.pg.waitForEvent("filechooser"), zoe(() => document.querySelector('#pm-body [data-do="bkLoad"]').click())]);
  await ch.setFiles(evilFile); await wait(A.pg, 1200);
  t = await text();
  check(/Took in 2 settings \(\d+ left out\)\. Consent, remote control, key and safety settings are never taken from a shared file/.test(t), "loading a shared setup takes the taste settings and says what it left out", t.slice(-300));
  await wait(A.pg, 2200);
  const saved = await zoe(() => JSON.parse(localStorage.getItem("BnBPlaymates:1")).s);
  check(saved.ambient === false && saved.ambientEvery === 33, "the taste settings changed");
  check(saved.allowToys === true && saved.irlOn === false && saved.remoteWho !== "everyone" && saved.consentMode !== "everyone" && !(saved.blacklist || []).includes(5) && saved.narrate === "room", "but consent, real toys, remote control, the block list and wrong-typed values did not");
  await ch.page().evaluate(() => 0);
  const junk = path.join(os.tmpdir(), "junk.json"); fs.writeFileSync(junk, "not json");
  const [ch2] = await Promise.all([A.pg.waitForEvent("filechooser"), zoe(() => document.querySelector('#pm-body [data-do="bkLoad"]').click())]);
  await ch2.setFiles(junk); await wait(A.pg, 600);
  check(/isn't a Playmates file/.test(await text()), "a file that isn't a Playmates file is refused");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
