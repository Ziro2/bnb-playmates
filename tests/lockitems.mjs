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
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
