// Lock items (0.31): the Cipher Padlock and the Role Latch are real items in the game's Misc group with their own pictures. You have one in your item
// menu for each lock of that tier you own, and the game's picture requests for them are answered by the script.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { locksOwned: { cipher: 1 } } });
  await A.pg.waitForTimeout(7000);
  const z = (f, a) => A.pg.evaluate(f, a);
  check(await z(() => { const a = AssetGet("Female3DCG", "ItemMisc", "BnbCipherPadlock"), b = AssetGet("Female3DCG", "ItemMisc", "BnbRoleLatch"); return !!a && !!b && a.IsLock === true && a.Description === "Cipher Padlock" && b.Description === "Role Latch"; }), "both are registered as padlocks in the Misc group, with names");
  check(await z(() => Player.Inventory.some((i) => i.Name === "BnbCipherPadlock") && !Player.Inventory.some((i) => i.Name === "BnbRoleLatch")), "only the one you own is in your item menu");
  check(await z(() => __INV.every(([n, g, push]) => push === false || !/^Bnb(Cipher|Role)/.test(n))), "and it's added locally, never pushed to your account");
  const pic = await z(() => new Promise((res) => { const i = new Image(); i.onload = () => res([i.src.slice(0, 22), i.naturalWidth]); i.onerror = () => res(["err", 0]); i.src = "Assets/Female3DCG/ItemMisc/Preview/BnbCipherPadlock.png"; }));
  check(pic[0] === "data:image/png;base64," && pic[1] === 128, "the menu icon is our picture", pic);
  const worn = await z(() => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(-1); i.src = "Assets/Female3DCG/ItemMisc/BnbRoleLatch_Chain.png"; }));
  check(worn === 1, "any other picture the game asks for is a clear 1×1, so nothing breaks", worn);

  // the lock screen: a panel next to the item, with Unlock for whoever placed it
  await z(() => {
    window.__UN = []; window.InventoryUnlock = (C, it) => { window.__UN.push(it.Asset.Group.Name); it.Property.LockedBy = null; };
    window.__it = { Asset: { Group: { Name: "ItemPenis" } }, Property: { LockedBy: "BnbRoleLatch", LockMemberNumber: 2 } };
    Player.FocusGroup = { Name: "ItemPenis" }; window.CurrentCharacter = Player; window.DialogFocusItem = window.__it;
  });
  await A.pg.waitForTimeout(900);
  const open = () => z(() => { const b = document.querySelector('#pm-lockbox [data-lb="open"]'); return b ? { off: b.disabled, t: document.getElementById("pm-lockbox").innerText } : null; });
  let box = await open();
  check(!!box && /Role Latch/.test(box.t) && /placed by/i.test(box.t) && /Status/i.test(box.t), "looking at a Role Latch opens our big lock screen", box);
  check(box && box.off && /can't open this yourself/.test(box.t), "someone else placed it, so there's no Unlock for you", box);
  check(await z(() => !document.getElementById("lb-note")), "and no settings either");
  await z(() => { window.__it.Property.LockMemberNumber = 1; }); await A.pg.waitForTimeout(900);
  check(await z(() => !!document.getElementById("lb-note") && !!document.getElementById("lb-hrs")), "you placed it: the settings are there (note, timer, hide, who may open)");
  await z(() => { document.getElementById("lb-note").value = "Be good"; document.getElementById("lb-hrs").value = "2"; document.getElementById("lb-hide").checked = true; document.querySelector('#pm-lockbox [data-lb="save"]').click(); });
  await A.pg.waitForTimeout(300);
  await A.pg.waitForTimeout(900);
  check(await z(() => /Be good/.test(document.getElementById("pm-lockbox").innerText)), "the note shows on the lock screen after saving");
  await z(() => document.querySelector('#pm-lockbox [data-lb="open"]').click());
  check(await z(() => __UN.length === 0 && /Tap again/.test(document.getElementById("pm-lockbox").innerText)), "Unlock asks you to tap again");
  await z(() => document.querySelector('#pm-lockbox [data-lb="open"]').click());
  await z(() => document.querySelector('#pm-lockbox [data-lb="close"]').click());
  check(await z(() => !document.getElementById("pm-lockbox")), "Close hides the lock screen");
  await z(() => { window.DialogFocusItem = null; });
  // the safeword frees you from a lock you can't open
  await z(() => { window.__UN = []; Player.Appearance = [{ Asset: { Group: { Name: "ItemPelvis" } }, Property: { LockedBy: "BnbCipherPadlock", LockMemberNumber: 2 } }]; window.DialogFocusItem = null; window.CurrentCharacter = null; BnBPlaymates.safeword(); });
  await A.pg.waitForTimeout(500);
  check(await z(() => __UN.length === 1 && __UN[0] === "ItemPelvis"), "the safeword opens a Playmates lock someone else placed");
  check(await z(() => new Image() && !!window.DrawCacheImage && DrawCacheImage.has("Assets/Female3DCG/ItemMisc/Preview/BnbRoleLatch.png")), "our icons are in the game's picture cache");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
