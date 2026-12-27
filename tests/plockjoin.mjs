// 0.34.28: a player who joins the room AFTER a lock is on someone sees it right away. The wearers re-announce
// their lock lists when a hello arrives (plockPeer), instead of the joiner waiting out the 60-second signature
// window for the next periodic send. Zoe locks herself, Bob is already in the room, Amy joins last.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); for (const k of Object.keys(pages)) if (Number(k) !== mn) await deliver(Number(k), msg); };
const itemOn = (pg) => pg.evaluate(() => {
  const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1);
  const it = (z.Appearance || []).find((i) => i.Asset && i.Asset.Group && i.Asset.Group.Name === "ItemPelvis");
  return { by: it && it.Property && it.Property.LockedBy, eff: !!(it && it.Property && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) };
});
try {
  console.log("Lock join sync: Zoe is locked, Bob is already there, Amy joins afterwards");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob" } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.waitForTimeout(7500);
  // Bob's copy of Zoe wears the item the lock will go on (the shadow needs the item to patch; the game
  // syncs worn items, but not their custom lock property)
  const giveBelt = (pg) => pg.evaluate(() => {
    const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1);
    z.Appearance = (z.Appearance || []).filter((i) => !(i.Asset && i.Asset.Group && i.Asset.Group.Name === "ItemPelvis"));
    z.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "Z" }, Property: {} });
  });
  await giveBelt(B.pg);
  // Zoe locks herself with a Cipher Padlock (in the game the lock UI puts the property on the item; here we place it)
  await A.pg.evaluate(() => { Player.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "Z" }, Property: { LockedBy: "BnbCipherPadlock", LockMemberNumber: 1 } }); });
  await A.pg.waitForTimeout(4500);
  const seenB = await itemOn(B.pg);
  check(seenB.by === "BnbCipherPadlock" && seenB.eff, "Bob, already in the room, sees Zoe's lock", seenB);

  // Amy joins now: her copy of Zoe has the item but no lock property (the game didn't carry it across)
  const C = await load(browser, { player: { mn: 3, name: "Amy" } }, wireFrom(3));
  pages[3] = C.pg;
  await C.pg.evaluate(() => {
    const z = ChatRoomCharacter.find((c) => c.MemberNumber === 1);
    z.Appearance = (z.Appearance || []).filter((i) => !(i.Asset && i.Asset.Group && i.Asset.Group.Name === "ItemPelvis"));
    z.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "Z" }, Property: {} });
  });
  // Well inside the 60-second window the joiner would otherwise wait out: the hello must have triggered the re-announce
  await C.pg.waitForTimeout(9000);
  const seenC = await itemOn(C.pg);
  check(seenC.by === "BnbCipherPadlock" && seenC.eff, "Amy, joining after the lock, sees it within seconds (a hello re-announces the lock lists)", seenC);
  check(A.errors.length === 0 && B.errors.length === 0 && C.errors.length === 0, "no page errors", [A.errors, B.errors, C.errors]);
} finally { await browser.close(); }
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exit(failures() ? 1 : 0);