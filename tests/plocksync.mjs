// Playmates locks between two players (0.31.2, 0.33): a lock on you shows on other Playmates players' screens, the one who placed it edits its settings
// from the lock screen, and the wearer's own game decides who may open it (placer, role, code and penalty).
// First part (0.31.2): Zoe locks herself with a Role Latch from the game's menu, Bob sees it on
// his copy of her item, and it goes away again when she opens it.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); for (const k of Object.keys(pages)) if (Number(k) !== mn) await deliver(Number(k), msg); };
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob" } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.waitForTimeout(7500);
  const belt = () => ({ Asset: { Group: { Name: "ItemPelvis" }, Name: "X" }, Property: {} });
  await B.pg.evaluate((b) => { const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1); b.Property = { LockedBy: "MetalPadlock", LockMemberNumber: 77, Effect: ["Lock", "Sticky"] }; z.Appearance = [b]; window.REFRESHED = 0; }, belt());
  await A.pg.evaluate(() => {
    const original = ServerSend; window.__plockFail = true;
    window.ServerSend = (type, data) => {
      const m = data && data.Dictionary && data.Dictionary[0] && data.Dictionary[0].BnBPM;
      if (window.__plockFail && m && m.t === "plock") { window.__plockFail = false; throw new Error("simulated one-time send failure"); }
      return original(type, data);
    };
  });
  await A.pg.evaluate((b) => { b.Property = { LockedBy: "BnbRoleLatch", LockMemberNumber: 1 }; Player.Appearance.push(b); }, belt());
  await A.pg.waitForTimeout(4500);
  let got = await B.pg.evaluate(() => { const it = ChatRoomCharacter.find((c) => c.MemberNumber === 1).Appearance[0]; return { by: it.Property && it.Property.LockedBy, mn: it.Property && it.Property.LockMemberNumber, r: window.REFRESHED, eff: !!(it.Property && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) }; });
  check(got.by === "BnbRoleLatch" && got.mn === 1 && got.r >= 1 && got.eff, "Bob sees Zoe's item locked with the Role Latch, placed by her", got);
  check(await A.pg.evaluate(() => !window.__plockFail), "a failed lock-list send is retried on the next sync tick");
  await A.pg.evaluate(() => { Player.Appearance = Player.Appearance.filter((i) => !(i.Property && i.Property.LockedBy)); });
  await A.pg.waitForTimeout(4500);
  got = await B.pg.evaluate(() => { const it = ChatRoomCharacter.find((c) => c.MemberNumber === 1).Appearance[0]; return { by: it.Property && it.Property.LockedBy, mn: it.Property && it.Property.LockMemberNumber, eff: it.Property && it.Property.Effect }; });
  check(got.by === "MetalPadlock" && got.mn === 77 && got.eff.includes("Lock") && got.eff.includes("Sticky"), "removing the room-side lock restores the prior game lock and effects", got);
  const txt = (pg) => pg.evaluate(() => (document.getElementById("pm-lockbox") || { innerText: "" }).innerText);
  const btn = (pg, q) => pg.evaluate((x) => { const b = document.querySelector("#pm-lockbox " + x); if (b) b.click(); return !!b; }, q);
  const setv = (pg, q, v, ev) => pg.evaluate(([x, val, e]) => { const n = document.querySelector("#pm-lockbox " + x); n.value = val; n.dispatchEvent(new Event(e || "input", { bubbles: true })); }, [q, v, ev]);
  // the "Inspect the lock" button on Zoe's item, as Zoe (`me`) or as Bob looking at her
  const inspect = (pg, me, g, lock) => pg.evaluate(([isMe, grp, name]) => { const C = isMe ? Player : ChatRoomCharacter.find((c) => c.MemberNumber === 1); window.CurrentCharacter = C; C.FocusGroup = { Name: grp }; DialogExtendItem({ Asset: { Name: name, IsLock: true } }, InventoryGet(C, grp)); }, [me, g, lock]);
  const cage = () => ({ Asset: { Group: { Name: "ItemPenis" }, Name: "Y" }, Property: {} });
  const lockZ = async (g, name, by) => {   // Zoe wears a locked item; Bob's copy of her has the item too
    await A.pg.evaluate(([grp, n, b]) => { window.__UN = window.__UN || []; window.InventoryUnlock = (C, it) => { window.__UN.push(it.Asset.Group.Name); it.Property.LockedBy = null; };
      Player.Appearance = Player.Appearance.filter((i) => i.Asset.Group.Name !== grp); Player.Appearance.push({ Asset: { Group: { Name: grp }, Name: "Z" }, Property: { LockedBy: n, LockMemberNumber: b } }); }, [g, name, by]);
    await B.pg.evaluate((grp) => { const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1); z.Appearance = (z.Appearance || []).filter((i) => i.Asset.Group.Name !== grp); z.Appearance.push({ Asset: { Group: { Name: grp }, Name: "Z" }, Property: {} }); }, g);
    await A.pg.waitForTimeout(4500);
  };

  // Bob placed a Cipher Padlock on Zoe: he edits it, Zoe sees it, and he can open it
  await lockZ("ItemPelvis", "BnbCipherPadlock", 2);
  await inspect(B.pg, false, "ItemPelvis", "BnbCipherPadlock");
  check(/Code/.test(await txt(B.pg)) && /Note/.test(await txt(B.pg)), "Bob placed it, so his lock screen has the Cipher Padlock's pages");
  await btn(B.pg, '[data-lb="tab"][data-t="note"]'); await setv(B.pg, '[data-d="note"]', "Mine");
  await btn(B.pg, '[data-lb="tab"][data-t="code"]'); await setv(B.pg, '[data-d="newCode"]', "482913"); await setv(B.pg, '[data-d="pen"]', "15", "change");
  await btn(B.pg, '[data-lb="save"]');
  check(/Current code:\s*482913/.test(await txt(B.pg)), "Bob sets a code and sees it");
  await A.pg.waitForTimeout(1500);
  await inspect(A.pg, true, "ItemPelvis", "BnbCipherPadlock");
  let t = await txt(A.pg);
  check(/Mine/.test(t) && /6-digit PIN/.test(t) && /locks them out for 15 min/.test(t), "Zoe's lock screen shows Bob's note and that it has a PIN and a penalty", t);
  check(!/482913/.test(t), "and not the code itself");
  await btn(A.pg, '[data-lb="close"]');
  await btn(B.pg, '[data-lb="tab"][data-t="overview"]'); await btn(B.pg, '[data-lb="open"]'); await btn(B.pg, '[data-lb="open"]');
  await A.pg.waitForTimeout(1500);
  check(await A.pg.evaluate(() => __UN.length === 1 && __UN[0] === "ItemPelvis"), "Bob asks, and Zoe's own game opens it (he placed it)", await A.pg.evaluate(() => __UN));
  await btn(B.pg, '[data-lb="close"]');

  // Zoe placed one on herself with a code and a 15-minute penalty: Bob needs the code, and a wrong try locks him out
  await A.pg.evaluate(() => { window.__UN = []; });
  await lockZ("ItemPelvis", "BnbCipherPadlock", 1);
  await inspect(A.pg, true, "ItemPelvis", "BnbCipherPadlock");
  await btn(A.pg, '[data-lb="tab"][data-t="code"]'); await setv(A.pg, '[data-d="newCode"]', "246810"); await setv(A.pg, '[data-d="pen"]', "15", "change"); await btn(A.pg, '[data-lb="save"]'); await btn(A.pg, '[data-lb="close"]');
  await A.pg.waitForTimeout(3500);
  await inspect(B.pg, false, "ItemPelvis", "BnbCipherPadlock");
  t = await txt(B.pg);
  check(/Unlock with the code/.test(t) && !/Ask to unlock/.test(t) && /can't open this|hold the key/.test(t) === false, "Bob isn't a keyholder, but sees where to type the code", t);
  await setv(B.pg, "#lb-code", "000000"); await btn(B.pg, '[data-lb="opencode"]');
  await B.pg.waitForTimeout(1300);
  check(/Wrong code/.test(await txt(B.pg)) && /15 min/.test(await txt(B.pg)), "a wrong code is refused and he's told about the lockout", await txt(B.pg));
  await setv(B.pg, "#lb-code", "246810"); await btn(B.pg, '[data-lb="opencode"]');
  await B.pg.waitForTimeout(1300);
  check(/wait/i.test(await txt(B.pg)) && await A.pg.evaluate(() => __UN.length === 0), "even the right code is refused while he's locked out", await txt(B.pg));
  await btn(B.pg, '[data-lb="close"]');

  // a Role Latch: friends and closer. Bob isn't Zoe's friend yet, then he is
  await A.pg.evaluate(() => { Player.FriendList = []; });
  await lockZ("ItemPenis", "BnbRoleLatch", 1);
  await inspect(A.pg, true, "ItemPenis", "BnbRoleLatch");
  await btn(A.pg, '[data-lb="tab"][data-t="access"]'); await setv(A.pg, '[data-d="roleMin"]', "friend", "change"); await btn(A.pg, '[data-lb="save"]'); await btn(A.pg, '[data-lb="close"]');
  await A.pg.waitForTimeout(3500);
  await inspect(B.pg, false, "ItemPenis", "BnbRoleLatch");
  check(/Ask to unlock/.test(await txt(B.pg)), "Bob is offered to ask (her game decides if he's close enough)", await txt(B.pg));
  await btn(B.pg, '[data-lb="open"]'); await btn(B.pg, '[data-lb="open"]');
  await B.pg.waitForTimeout(1300);
  check(/hold the key/.test(await txt(B.pg)) && await A.pg.evaluate(() => __UN.length === 0), "not her friend: refused", await txt(B.pg));
  await A.pg.evaluate(() => { Player.FriendList = [2]; });
  await btn(B.pg, '[data-lb="open"]'); await btn(B.pg, '[data-lb="open"]');
  await A.pg.waitForTimeout(1300);
  check(await A.pg.evaluate(() => __UN.length === 1 && __UN[0] === "ItemPenis"), "once he's her friend, her game opens it for him", await A.pg.evaluate(() => __UN));
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
