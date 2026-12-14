// A Playmates lock on you shows on other Playmates players' screens (0.31.2): Zoe locks herself with a Role Latch from the game's menu, Bob sees it on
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
  await B.pg.evaluate((b) => { const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1); z.Appearance = [b]; window.REFRESHED = 0; }, belt());
  await A.pg.evaluate((b) => { b.Property = { LockedBy: "BnbRoleLatch", LockMemberNumber: 1 }; Player.Appearance.push(b); }, belt());
  await A.pg.waitForTimeout(4500);
  let got = await B.pg.evaluate(() => { const it = ChatRoomCharacter.find((c) => c.MemberNumber === 1).Appearance[0]; return { by: it.Property && it.Property.LockedBy, mn: it.Property && it.Property.LockMemberNumber, r: window.REFRESHED }; });
  check(got.by === "BnbRoleLatch" && got.mn === 1 && got.r >= 1, "Bob sees Zoe's item locked with the Role Latch, placed by her", got);
  await A.pg.evaluate(() => { Player.Appearance = Player.Appearance.filter((i) => !(i.Property && i.Property.LockedBy)); });
  await A.pg.waitForTimeout(4500);
  got = await B.pg.evaluate(() => { const it = ChatRoomCharacter.find((c) => c.MemberNumber === 1).Appearance[0]; return it.Property && it.Property.LockedBy; });
  check(!got, "and when she opens it, it's gone from his screen too", got);
  // Bob placed a lock on Zoe: he can change its settings and ask her game to open it; she's the one who decides
  await A.pg.evaluate((b) => { b.Property = { LockedBy: "BnbCipherPadlock", LockMemberNumber: 2 }; Player.Appearance.push(b); window.__UN = []; window.InventoryUnlock = (C, it) => { window.__UN.push(it.Asset.Group.Name); it.Property.LockedBy = null; }; }, belt());
  await B.pg.evaluate(() => { const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1); z.Appearance[0].Property = {}; });
  await A.pg.waitForTimeout(4500);
  await B.pg.evaluate(() => { window.CurrentCharacter = ChatRoomCharacter.find((c) => c.MemberNumber === 1); CurrentCharacter.FocusGroup = { Name: "ItemPelvis" }; window.DialogFocusItem = CurrentCharacter.Appearance[0]; });
  await B.pg.waitForTimeout(900);
  check(await B.pg.evaluate(() => !!document.getElementById("lb-note")), "Bob placed it, so he gets the settings on Zoe's lock");
  await B.pg.evaluate(() => { document.getElementById("lb-note").value = "Mine"; document.getElementById("lb-hrs").value = "4"; document.querySelector('#pm-lockbox [data-lb="save"]').click(); });
  await A.pg.waitForTimeout(1500);
  await A.pg.evaluate(() => { window.CurrentCharacter = Player; Player.FocusGroup = { Name: "ItemPelvis" }; window.DialogFocusItem = Player.Appearance.find((i) => i.Property && i.Property.LockedBy); });
  await A.pg.waitForTimeout(900);
  check(await A.pg.evaluate(() => /Mine/.test(document.getElementById("pm-lockbox").innerText) && /left/.test(document.getElementById("pm-lockbox").innerText)), "Zoe's lock screen shows Bob's note and the timer");
  await A.pg.evaluate(() => { window.DialogFocusItem = null; window.CurrentCharacter = null; });
  await B.pg.evaluate(() => { document.querySelector('#pm-lockbox [data-lb="open"]').click(); document.querySelector('#pm-lockbox [data-lb="open"]').click(); });
  await A.pg.waitForTimeout(1500);
  check(await A.pg.evaluate(() => __UN.length === 1 && __UN[0] === "ItemPelvis"), "Bob asks, and Zoe's own game opens it", await A.pg.evaluate(() => __UN));
  // an outsider can't make her game open it
  await A.pg.evaluate((b) => { b.Property = { LockedBy: "BnbRoleLatch", LockMemberNumber: 9 }; Player.Appearance.push(b); window.__UN = []; }, belt());
  await A.pg.waitForTimeout(500);
  await B.pg.evaluate(() => ServerSend("ChatRoomChat", { Content: "BnBPMMsg", Type: "Hidden", Dictionary: [{ BnBPM: { v: 1, t: "plopen", g: "ItemPelvis" } }] }));
  await A.pg.waitForTimeout(1200);
  check(await A.pg.evaluate(() => __UN.length === 0), "someone who didn't place it can't open it");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
