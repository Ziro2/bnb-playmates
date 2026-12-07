// Remote control: Bob works Zoe's crafted toy through the Remote window, only as far as Zoe allows.
// Zoe (#1) wears the toy and Bob (#2) is on her friend list. Covers: default access, switched-off actions, asking for access,
// locks (normal and hardcore with its 7-day wait, and the ways out), and the safeword pause.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const txt = (a) => (a || []).join(" | ");
const DAY = 86400000;
try {
  console.log("Remote control: Zoe (wears the toy) and Bob (works it)");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.evaluate(() => { Player.Appearance.push({ Asset: { Name: "Egg", Description: "Egg", Group: { Name: "ItemVulva" }, Effect: [] }, Craft: { Name: "Buzz egg", Description: "vibrates and can inflate, orgasm trigger", MemberNumber: 3 } }); SKEW += 5000; });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  await zoe(() => roomText()); await bob(() => roomText());
  const openBob = () => bob(() => { CMD.Action("remote"); return document.querySelector("#pm-remote").innerText; });
  const zoeSet = (tab, k, v) => zoe(([t, k, v]) => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="' + t + '"]').click(); const r = document.querySelector('[data-k="' + k + '"][value="' + v + '"]'); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }, [tab, k, v]);
  const bobUse = async (act) => { await B.pg.waitForTimeout(1100); return bob(async (act) => { const b = document.querySelector('#pm-remote [data-do="rcUse"][data-act="' + act + '"]'); if (!b) return "no button"; b.click(); await wait(250); return "clicked"; }, act); };

  // 1. defaults: friends may use it, forced orgasm isn't offered
  const panel = await openBob();
  check(/Buzz egg/.test(panel) && /Vibrate/.test(panel), "Bob's remote lists Zoe's toy with Vibrate", panel.slice(0, 300));
  check(!/Forced orgasm/.test(panel), "forced orgasm isn't offered by default");
  await bobUse("buzz");
  const z1 = txt(await zoe(() => roomText()));
  check(/egg/i.test(z1) && !/not allowed|switched off/.test(z1), "a friend can vibrate the toy by default", z1);

  // 2. Zoe switches vibrate off: a stale button is refused
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="remote"]').click(); document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); });
  await bobUse("buzz");
  const b2 = txt(await bob(() => roomText()));
  check(/switched off/.test(b2), "with Vibrate switched off, Bob is told so", b2);

  // 3. nobody allowed: asking, then a 30 minute grant
  await zoe(() => { document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); });
  await zoeSet("remote", "remoteWho", "none");
  await bobUse("buzz");
  check(/don't allow/.test(txt(await bob(() => roomText()))), "with Who = Nobody, Bob is refused");
  await bob(() => { document.querySelector('#pm-remote [data-do="rcAsk"]').click(); });
  await bob(() => wait(200));
  const askNote = txt(await zoe(() => roomText()));
  check(/asks to work your toys/.test(askNote), "Zoe is told Bob is asking", askNote);
  await zoe(() => { CMD.Action("remote"); document.querySelector('#pm-remote [data-do="rcAllow"][data-min="30"]').click(); });
  await bob(() => wait(200));
  check(/lets you work their toys for 30 min/.test(txt(await bob(() => roomText()))), "Bob is told he has 30 minutes");
  await bobUse("buzz");
  check(/egg/i.test(txt(await zoe(() => roomText()))), "with the grant Bob can use the toy");
  await zoe(() => SKEW += 31 * 60000);
  await bobUse("buzz");
  check(/don't allow/.test(txt(await bob(() => roomText()))), "after 30 minutes the grant is gone");
  await zoeSet("remote", "remoteWho", "friends");

  // 4. locks: only people the setting allows, and only with Zoe's OK
  await bob(() => { document.querySelector('#pm-remote [data-do="rcLockReq"][data-mode="normal"]').click(); });
  await bob(() => wait(200));
  check(/didn't accept the lock/.test(txt(await bob(() => roomText()))), "a friend who isn't owner/lover/whitelist can't even ask for a lock");
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="consent"]').click(); const i = document.querySelector('[data-k="whitelist"]'); i.value = "2"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  await zoeSet("remote", "remoteLockFrom", "whitelist");
  await bob(() => { document.querySelector('#pm-remote [data-do="rcLockReq"][data-mode="normal"]').click(); });
  await bob(() => wait(200));
  const pend = await zoe(() => { CMD.Action("remote"); return document.querySelector("#pm-remote").innerText; });
  check(/asks to lock your remote settings \(normal\)/.test(pend), "a whitelisted Bob's request waits for Zoe to accept", pend.slice(0, 200));
  await zoe(() => { document.querySelector('#pm-remote [data-do="rcAccept"]').click(); });
  await bob(() => wait(200));
  check(/You now control their remote settings \(normal\)/.test(txt(await bob(() => roomText()))), "Bob is told the lock was accepted");
  // Zoe can't change the settings while locked
  const locked = await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="remote"]').click(); const r = document.querySelector('[data-k="remoteWho"][value="everyone"]'); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); return document.querySelector("#pm-body").innerText + (document.querySelector('[data-k="remoteWho"][value="everyone"]').checked ? " CHANGED" : ""); });
  check(/locked/i.test(locked) && !/CHANGED/.test(locked), "while locked Zoe can't change who may use her toys", locked.slice(0, 160));
  // Bob changes them for her
  await bob(() => { document.querySelector('#pm-remote [data-do="rcPreset"][data-id="look"]').click(); });
  await bob(() => wait(200));
  const afterPreset = await zoe(() => { document.querySelector('#pm-nav button[data-tab="remote"]').click(); return document.querySelector("#pm-body").innerText; });
  check(/Vibrate \(off\)/.test(afterPreset) && /Inflate \(off\)/.test(afterPreset), "Bob's \"Look only\" preset switched Zoe's actions off", afterPreset.slice(0, 300));
  // Bob also sets who may use her toys and switches forced orgasm on
  await bob(() => { document.querySelector('#pm-remote [data-do="rcWho"][data-v="owner"]').click(); });
  await bob(() => wait(150));
  await bob(() => { document.querySelector('#pm-remote [data-do="rcClimax"]').click(); });
  await bob(() => wait(200));
  const afterWho = await zoe(() => { document.querySelector('#pm-nav button[data-tab="remote"]').click(); const t = document.querySelector("#pm-body").innerText; return { who: (document.querySelector('[data-k="remoteWho"]:checked') || {}).value, climax: /Forced orgasm(?! \(off\))/.test(t), t: t.slice(0, 300) }; });
  check(afterWho.who === "owner" && afterWho.climax, "Bob's \"who\" and \"forced orgasm\" buttons change Zoe's settings while he holds the lock", afterWho);
  await bob(() => { document.querySelector('#pm-remote [data-do="rcWho"][data-v="friends"]').click(); });
  await bob(() => wait(150));
  await bob(() => { document.querySelector('#pm-remote [data-do="rcClimax"]').click(); });
  await bob(() => wait(200));
  await zoe(() => { document.querySelector('[data-do="rcTakeBack"]').click(); });
  await bob(() => wait(200));
  check(/took control of their remote settings back/.test(txt(await bob(() => roomText()))), "in normal mode Zoe takes control back whenever she likes");

  // 5. hardcore: starts after 7 days, then Zoe can't undo it unless Bob lets her
  await bob(() => { document.querySelector('#pm-remote [data-do="rcLockReq"][data-mode="hardcore"]').click(); });
  await bob(() => wait(200));
  await zoe(() => { CMD.Action("remote"); document.querySelector('#pm-remote [data-do="rcAccept"]').click(); });
  const wait7 = await zoe(() => document.querySelector("#pm-remote").innerText);
  check(/starts in 7 days/.test(wait7), "hardcore shows its 7-day wait", wait7.slice(0, 260));
  await zoe(() => SKEW += 8 * 86400000);
  await zoe(() => { CMD.Action("remote"); });
  await zoe(() => { document.querySelector('#pm-remote [data-do="rcTakeBack"]').click(); });
  const stillLocked = await zoe(() => document.querySelector("#pm-remote").innerText);
  check(/Hardcore mode is on/.test(stillLocked), "after 7 days Zoe can't take control back herself", stillLocked.slice(0, 260));
  await bob(() => { document.querySelector('#pm-remote [data-do="rcResetOk"]').click(); });
  await bob(() => wait(200));
  await zoe(() => { document.querySelector('#pm-remote [data-do="rcTakeBack"]').click(); });
  check(!/Your settings are locked/.test(await zoe(() => document.querySelector("#pm-remote").innerText)), "with Bob's permission she can reset");
  // release by the controller
  await bob(() => { document.querySelector('#pm-remote [data-do="rcLockReq"][data-mode="hardcore"]').click(); });
  await bob(() => wait(200));
  await zoe(() => { CMD.Action("remote"); document.querySelector('#pm-remote [data-do="rcAccept"]').click(); });
  await zoe(() => SKEW += 8 * 86400000);
  await bob(() => wait(100));
  await bob(() => { document.querySelector('#pm-remote [data-do="rcRelease"]').click(); });
  await zoe(() => wait(200));
  check(!/Your settings are locked/.test(await zoe(() => { CMD.Action("remote"); return document.querySelector("#pm-remote").innerText; })), "Bob can release her any time");

  // 6. messages from someone who isn't the lock holder (here: nobody holds a lock) change nothing
  await zoeSet("remote", "remoteWho", "friends");
  await zoe(() => { for (const m of [{ t: "rcSet", patch: { who: "everyone", acts: ["climax"] } }, { t: "rcRelease" }, { t: "rcResetOk", hours: 100 }]) ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: 2, Dictionary: [{ BnBPM: Object.assign({ v: 1 }, m) }] }); });
  const forged = await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="remote"]').click(); return { friends: document.querySelector('[data-k="remoteWho"][value="friends"]').checked, climaxOff: document.body.innerText.includes("Forced orgasm (off)") }; });
  check(forged.friends && forged.climaxOff, "a forged rcSet from someone who holds no lock changes nothing", forged);
  // 7. the safeword always works
  await zoeSet("remote", "remoteWho", "friends");
  await zoe(() => { document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); });
  await zoe(() => cmd("safeword"));
  await bobUse("buzz");
  const paused = txt(await bob(() => roomText()));
  check(/paused/.test(paused), "after the safeword remote control is paused", paused);
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
