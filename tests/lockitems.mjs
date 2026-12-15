// Lock items (0.31): the Cipher Padlock and the Role Latch are real items in the game's Misc group with their own pictures. You have one in your item
// menu for each lock of that tier you own, and the game's picture requests for them are answered by the script.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
{ // the emergency switch: with the padlock items off nothing of them is registered, hooked or sent
  const Z = await load(browser, { player: { mn: 7, name: "Off" }, settings: { lockItemsOn: false, locksOwned: { cipher: 1 } } });
  await Z.pg.waitForTimeout(6500);
  check(await Z.pg.evaluate(() => !AssetGet("Female3DCG", "ItemMisc", "BnbCipherPadlock") && !Player.Inventory.some((i) => /^Bnb(Cipher|Role|Chrono|Sole)/.test(i.Name))), "with /pm item locks off there are no padlock items");
  check(Z.errors.length === 0, "and no errors", Z.errors);
}
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { locksOwned: { cipher: 1 } } });
  await A.pg.waitForTimeout(7000);
  const z = (f, a) => A.pg.evaluate(f, a);
  check(await z(() => { const a = AssetGet("Female3DCG", "ItemMisc", "BnbCipherPadlock"), b = AssetGet("Female3DCG", "ItemMisc", "BnbRoleLatch"); return !!a && !!b && a.IsLock === true && a.Description === "Cipher Padlock" && b.Description === "Role Latch"; }), "both are registered as padlocks in the Misc group, with names");
  check(await z(() => ["BnbChronoPadlock", "BnbSolePadlock"].every((n) => { const a = AssetGet("Female3DCG", "ItemMisc", n); return !!a && a.IsLock === true; }) && AssetGet("Female3DCG", "ItemMisc", "BnbSolePadlock").Description === "Sole-Key Padlock"), "the Chrono and Sole-Key padlocks are items too");
  check(await z(() => Player.Inventory.some((i) => i.Name === "BnbCipherPadlock") && !Player.Inventory.some((i) => i.Name === "BnbRoleLatch")), "only the one you own is in your item menu");
  check(await z(() => __INV.every(([n, g, push]) => push === false || !/^Bnb(Cipher|Role)/.test(n))), "and it's added locally, never pushed to your account");
  const pic = await z(() => new Promise((res) => { const i = new Image(); i.onload = () => res([i.src.slice(0, 22), i.naturalWidth]); i.onerror = () => res(["err", 0]); i.src = "Assets/Female3DCG/ItemMisc/Preview/BnbCipherPadlock.png"; }));
  check(pic[0] === "data:image/png;base64," && pic[1] === 128, "the menu icon is our picture", pic);
  const drawn = await z(() => { __DRAWN.length = 0; DrawAssetPreview(100, 200, { Name: "BnbChronoPadlock" }); DrawAssetPreview(400, 200, { Name: "PlainThing" }); return __DRAWN.slice(); });
  check(drawn.length === 1 && drawn[0][0] === "data:image" && drawn[0][3] > 150, "if the game never asks for our picture, we draw it into the item square ourselves (only for our items)", drawn);
  const viaGame = await z(() => new Promise((res) => { DrawGetImage("Assets/Female3DCG/ItemMisc/Preview/BnbSolePadlock.png"); setTimeout(() => { const i = DrawGetImage("Assets/Female3DCG/ItemMisc/Preview/BnbSolePadlock.png"); res([i.src.slice(0, 22), i.naturalWidth]); }, 400); }));
  check(viaGame[0] === "data:image/png;base64," && viaGame[1] === 128, "the game's own picture loader gets our picture too, with the background cut out", viaGame);
  const worn = await z(() => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(-1); i.src = "Assets/Female3DCG/ItemMisc/BnbRoleLatch_Chain.png"; }));
  check(worn === 1, "any other picture the game asks for is a clear 1×1, so nothing breaks", worn);

  // the lock screen opens from the game's "Inspect the lock" button (DialogExtendItem), with only the pages the lock's tier has
  await z(() => {
    window.__UN = []; window.InventoryUnlock = (C, it) => { window.__UN.push(it.Asset.Group.Name); it.Property.LockedBy = null; };
    window.__it = { Asset: { Group: { Name: "ItemPenis" }, Name: "X", Description: "Chastity Cage" }, Property: { LockedBy: "BnbRoleLatch", LockMemberNumber: 2 } };
    Player.Appearance = [window.__it]; Player.FocusGroup = { Name: "ItemPenis" }; window.CurrentCharacter = Player;
    window.EXT_LAST = null; window.DialogExtendItem({ Asset: { Name: "BnbRoleLatch", IsLock: true } }, window.__it);
  });
  const txt = () => z(() => (document.getElementById("pm-lockbox") || { innerText: "" }).innerText);
  const btn = (q) => z((x) => { const b = document.querySelector("#pm-lockbox " + x); if (b) b.click(); return !!b; }, q);
  let t = await txt();
  check(/Role Latch/.test(t) && /placed by/i.test(t) && /Status/i.test(t) && /Chastity Cage/.test(t), "the Inspect-the-lock button opens our big lock screen", t);
  check(await z(() => window.EXT_LAST === null), "and the game's own (blank) screen for the lock is not used");
  check(/Keyholders/.test(t) && /Note/.test(t) && !/Code/.test(t) && !/Timer/.test(t), "a Role Latch has Keyholders and Note pages, no Code or Timer", t);
  check(await z(() => document.querySelector('#pm-lockbox [data-lb="open"]') === null) && /can't open this yourself/.test(t), "someone else placed it, so there's no Unlock for you", t);
  await btn('[data-lb="tab"][data-t="access"]');
  check(await z(() => !document.querySelector('#pm-lockbox [data-d="roleMin"]')), "and no settings to change");
  await btn('[data-lb="close"]');
  check(await z(() => !document.getElementById("pm-lockbox")), "Close hides the lock screen");
  await z(() => { window.EXT_LAST = null; window.DialogExtendItem({ Asset: { Name: "MetalPadlock" } }, { Asset: { Group: { Name: "ItemPelvis" } }, Property: { LockedBy: "MetalPadlock" } }); });
  check(await z(() => !!window.EXT_LAST && !document.getElementById("pm-lockbox")), "other padlocks still get the game's own screen");

  // you placed it: the settings are there, and saving keeps them
  await z(() => { window.__it.Property.LockMemberNumber = 1; window.DialogExtendItem({ Asset: { Name: "BnbRoleLatch", IsLock: true } }, window.__it); });
  await btn('[data-lb="tab"][data-t="access"]');
  check(await z(() => !!document.querySelector('#pm-lockbox [data-d="roleMin"]') && !!document.querySelector('#pm-lockbox [data-d="nums"]')), "you placed it: the roles and member numbers are there");
  await z(() => { const r = document.querySelector('#pm-lockbox [data-d="roleMin"]'); r.value = "friend"; r.dispatchEvent(new Event("change", { bubbles: true })); const n = document.querySelector('#pm-lockbox [data-d="nums"]'); n.value = "55, 66, 55"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  await btn('[data-lb="tab"][data-t="note"]');
  await z(() => { const n = document.querySelector('#pm-lockbox [data-d="note"]'); n.value = "Be good"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  await btn('[data-lb="save"]'); await btn('[data-lb="tab"][data-t="overview"]');
  t = await txt();
  check(/Be good/.test(t) && /friends/i.test(t) && /#55, #66/.test(t), "saved: the note, the role and the member numbers (no duplicates) show", t);
  await btn('[data-lb="open"]');
  check(await z(() => __UN.length === 0) && /Tap again/.test(await txt()), "Unlock asks you to tap again");
  await btn('[data-lb="open"]');
  check(await z(() => __UN.length === 1 && __UN[0] === "ItemPenis"), "and then opens your own lock");
  await btn('[data-lb="close"]');

  // a Cipher Padlock: Access (member numbers only), Code and Note, no roles and no timer
  await z(() => { window.__UN = []; window.__it = { Asset: { Group: { Name: "ItemPelvis" }, Name: "X", Description: "Chastity Belt" }, Property: { LockedBy: "BnbCipherPadlock", LockMemberNumber: 1 } }; Player.Appearance = [window.__it]; Player.FocusGroup = { Name: "ItemPelvis" }; window.DialogExtendItem({ Asset: { Name: "BnbCipherPadlock", IsLock: true } }, window.__it); });
  t = await txt();
  check(/Keyholders/.test(t) && /Code/.test(t) && /Note/.test(t) && !/Timer/.test(t), "a Cipher Padlock has Keyholders, Code and Note pages, no Timer", t);
  await btn('[data-lb="tab"][data-t="access"]');
  check(await z(() => !document.querySelector('#pm-lockbox [data-d="roleMin"]') && !!document.querySelector('#pm-lockbox [data-d="nums"]')), "its Access page has member numbers but no roles");
  await btn('[data-lb="tab"][data-t="code"]');
  await z(() => { const n = document.querySelector('#pm-lockbox [data-d="newCode"]'); n.value = "12345"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  await btn('[data-lb="save"]');
  check(/exactly 6 digits/.test(await txt()), "a PIN that isn't 6 digits is refused");
  await z(() => { const n = document.querySelector('#pm-lockbox [data-d="newCode"]'); n.value = "482913"; n.dispatchEvent(new Event("input", { bubbles: true })); const p = document.querySelector('#pm-lockbox [data-d="pen"]'); p.value = "15"; p.dispatchEvent(new Event("change", { bubbles: true })); });
  await btn('[data-lb="save"]');
  t = await txt();
  check(/Current code:\s*482913/.test(t), "a 6-digit PIN is accepted and you can see it", t);
  await btn('[data-lb="close"]');
  // the fallback: the game's own screen for our lock is up
  await z(() => { window.DialogFocusItem = window.__it; });
  await A.pg.waitForTimeout(1000);
  check(await z(() => !!document.getElementById("pm-lockbox")), "if the game's own screen is the one up, our lock screen opens over it");
  await btn('[data-lb="close"]');
  await z(() => { window.DialogFocusItem = null; });
  // the Chrono and Sole-Key padlocks get the pages of their own tier
  const pages = (name) => z((n) => { window.__it = { Asset: { Group: { Name: "ItemPelvis" }, Name: "X", Description: "Chastity Belt" }, Property: { LockedBy: n, LockMemberNumber: 1 } }; Player.Appearance = [window.__it]; Player.FocusGroup = { Name: "ItemPelvis" }; window.CurrentCharacter = Player; window.DialogFocusItem = null; window.DialogExtendItem({ Asset: { Name: n, IsLock: true } }, window.__it); return new Promise((r) => setTimeout(() => r([...document.querySelectorAll("#pm-lockbox .ls-nav button")].map((b) => b.innerText.trim())), 900)); }, name);
  let pg = await pages("BnbChronoPadlock");
  check(pg.some((t) => /timer/i.test(t)) && pg.some((t) => /Keyholders/.test(t)) && pg.some((t) => /Note/.test(t)) && !pg.some((t) => /Code/.test(t)), "a Chrono Padlock has Keyholders, Lock & timer and Note pages, no Code", pg);
  await z(() => document.querySelector('#pm-lockbox [data-lb="close"]').click());
  pg = await pages("BnbSolePadlock");
  check(pg.some((t) => /Overview/.test(t)) && pg.some((t) => /Keyholders/.test(t)) && pg.some((t) => /Note/.test(t)) && !pg.some((t) => /Code|Timer/.test(t)), "a Sole-Key Padlock has Overview, Keyholders and Note, with no Code or Timer", pg);
  await z(() => document.querySelector('#pm-lockbox [data-lb="tab"][data-t="access"]').click());
  check(await z(() => /must accept/.test(document.querySelector("#pm-lockbox").innerText) && !document.querySelector('#pm-lockbox [data-lb="save"]')), "Sole-Key explains wearer approval and has no dead Save changes button");
  pg = await pages("BnbSovereignVault");
  check(pg.some((t) => /Setup/.test(t)) && pg.some((t) => /History/.test(t)) && pg.some((t) => /Keyholders/.test(t)) && pg.some((t) => /Code/.test(t)) && pg.some((t) => /Lock/.test(t)), "a Sovereign Vault has the setup, history and all access/code/timer settings", pg);
  await z(() => document.querySelector('#pm-lockbox [data-lb="close"]').click());
  // the safeword frees you from a lock you can't open
  await z(() => { window.__UN = []; Player.Appearance = [{ Asset: { Group: { Name: "ItemPelvis" } }, Property: { LockedBy: "BnbCipherPadlock", LockMemberNumber: 2 } }]; window.DialogFocusItem = null; window.CurrentCharacter = null; BnBPlaymates.safeword(); });
  await A.pg.waitForTimeout(500);
  check(await z(() => __UN.length === 1 && __UN[0] === "ItemPelvis"), "the safeword opens a Playmates lock someone else placed");
  check(await z(() => new Image() && !!window.DrawCacheImage && DrawCacheImage.has("Assets/Female3DCG/ItemMisc/Preview/BnbRoleLatch.png")), "our icons are in the game's picture cache");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
