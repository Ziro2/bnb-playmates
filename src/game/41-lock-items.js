import { W, warn } from "../core/00-core.js";
import { have } from "../physical/40-lock-tiers.js";
import { P } from "./02-game-helpers.js";
import { EXTRA_ART } from "./29-items.js";
import { ART_CIPHER, ART_ROLE } from "./lock-art.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PLAYMATE LOCK ITEMS (0.31): the padlocks are real items in the game's own item menu (the Misc group, next to the game's padlocks), with their own pictures.
//  You get one in your item menu for every lock of that tier you own (buy it in the Lockshop); when you lock yourself in with it, that padlock goes on your
//  chastity, and it's used up. Same mechanism as the cock milker (29-items.js): AssetAdd to register, an image hook for the menu icon, a local InventoryAdd.
//  A tier without its own picture yet keeps using the game's padlock it's listed with (see TIERS in 40-lock-tiers.js). To give a tier its item: add its
//  picture to lock-art.js, then a row to ITEMS below and `item: "<name>"` on the tier.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const FAM = "Female3DCG", GROUP = "ItemMisc";
const ITEMS = [
  { tier: "cipher", name: "BnbCipherPadlock", desc: "Cipher Padlock", art: ART_CIPHER },
  { tier: "role", name: "BnbRoleLatch", desc: "Role Latch", art: ART_ROLE },
];
const LI = { done: false, why: "", ok: {} };
const reg = (n) => typeof W.AssetGet === "function" && !!W.AssetGet(FAM, GROUP, n);

function lockItemsInit() {
  try {
    for (const it of ITEMS) EXTRA_ART[it.name] = it.art;   // the image hook hands the game our picture for it
    if (typeof W.AssetGet !== "function" || typeof W.AssetGroupGet !== "function") { LI.why = "the game's asset functions aren't there"; return; }
    const G = W.AssetGroupGet(FAM, GROUP);
    if (!G) { LI.why = "there's no " + GROUP + " group"; return; }
    if (typeof W.AssetAdd !== "function") { LI.why = "this game version has no AssetAdd"; return; }
    for (const it of ITEMS) {
      if (!reg(it.name)) {
        try { W.AssetAdd(G, { Name: it.name, Value: -1, Random: false, Difficulty: 0, Time: 5, RemoveTime: 5, IsLock: true, Wear: false }, W.AssetFemale3DCGExtended || {}); } catch (e) { warn("lock item:", e); }
        const a = reg(it.name) ? W.AssetGet(FAM, GROUP, it.name) : null;
        if (a) a.Description = it.desc;
      }
      LI.ok[it.name] = reg(it.name);
    }
    LI.done = true; lockItemsSync();
  } catch (e) { warn("lock items:", e); LI.why = String((e && e.message) || e); }
}
// the lock items in your item menu follow how many locks you own (local only, like the milker; your saved account inventory is left alone)
function lockItemsSync() {
  const C = P(); if (!LI.done || !C || typeof W.InventoryAdd !== "function" || !Array.isArray(C.Inventory)) return;
  for (const it of ITEMS) {
    if (!LI.ok[it.name]) continue;
    const has = C.Inventory.some((i) => i && i.Name === it.name && i.Group === GROUP), want = have(it.tier) > 0;
    try {
      if (want && !has) W.InventoryAdd(C, it.name, GROUP, false);
      else if (!want && has) C.Inventory = C.Inventory.filter((i) => !(i && i.Name === it.name && i.Group === GROUP));
    } catch (e) { warn("lock item menu:", e); }
  }
}
// the game padlock that goes on for a tier: its own item if it's registered, else null
const lockItemFor = (tierId) => { const it = ITEMS.find((x) => x.tier === tierId); return it && LI.ok[it.name] && reg(it.name) ? it.name : null; };
const lockItemsStatus = () => (LI.done ? ITEMS.filter((x) => LI.ok[x.name]).length + " lock items registered" : "lock items not available: " + (LI.why || "not started"));
export { lockItemsInit, lockItemsSync, lockItemFor, lockItemsStatus };
