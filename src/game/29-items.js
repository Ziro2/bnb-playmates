import { W, clamp, warn } from "../core/00-core.js";
import { S, keyBlocks, save } from "../core/01-settings.js";
import { P, amountSay, inRoom, me } from "./02-game-helpers.js";
import { jarState, myToys, toyAct } from "../physical/06-toys.js";
import { lockItemsStatus } from "./41-lock-items.js";
import { local } from "../interaction/03-talking.js";
import { esc } from "../ui/14-page.js";
import { milkerSvg, wornMilkerSvg } from "../ui/28-milker-art.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PLAYMATES ITEMS (0.16): real items in the game, added by this script. Everyone running Playmates has them; to everyone
//  else the item simply isn't there. The first one is the COCK MILKER (asset "BnbMilker", worn in the penis slot ItemPenis, or ItemVulva if the game has none). Wearing it
//  gives you Milk and Empty jar on the Toys page (06-toys.js treats the worn asset as a cock-milker toy).
//
//  How it works, in the order it happens:
//   1. An <img> src hook: when the game asks for ".../BnbMilker.png" (the worn picture) or ".../Preview/BnbMilker.png" (the
//      menu icon) we hand it our own picture instead. Works for the normal canvas and for WebGL, both set img.src.
//   2. AssetAdd() registers the item in the ItemVulva group. If this game version has no AssetAdd, or anything else is
//      missing, nothing is registered and /pm item says exactly which step failed. Nothing here can break the game: every
//      step is guarded, and "Custom items" can be switched off.
//   3. The worn picture is a transparent 500 x 1000 image (the game's body-sized canvas) with the machine painted at
//      (itemX, itemY) and itemSize %. Because the position is painted INTO the picture, it doesn't matter where the game
//      puts the group's origin: if it sits wrong on the body you nudge it (Items page or /pm item move) and it redraws.
//  Wearing: InventoryWear + ChatRoomCharacterUpdate, so others in the room (with Playmates) see it.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const NAME = "BnbMilker", FAM = "Female3DCG", GROUPS = ["ItemPenis", "ItemVulva"], DESC = "Cock Milker";   // the penis slot (cock cages, rings) if this game has it, else the vulva slot
const TOP = 60;   // draw order: higher is drawn later, so on top. Items in the vulva slot normally sit UNDER underwear and clothes.
const IT = { hits: 0, hitsPrev: 0, seen: [], mode: "", blobs: [], panelKey: "", panelOn: false, base: undefined, hooked: false, asset: false, group: "", why: "", png: "", prev: "", busy: false, again: false, steps: [] };
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const pos = () => ({ x: clamp(num(S.itemX, 250), 0, 500), y: clamp(num(S.itemY, 470), 0, 1000), z: clamp(num(S.itemSize, 100), 40, 250) });
const step = (ok, txt) => { IT.steps.push((ok ? "ok: " : "FAILED: ") + txt); if (IT.steps.length > 14) IT.steps.shift(); return ok; };
const fail = (why) => { IT.why = why; return step(false, why); };

// ── 1. give the game our pictures ──
const EXTRA_ART = {};   // other Playmates items (41-lock-items.js): asset name -> its menu icon
const BLANK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";   // 1x1 clear, for pictures the game asks for that a padlock doesn't have
const MATCH = /(?:^|\/)(Preview\/)?BnbMilker(?:_[^/]*)?\.png(?:\?.*)?$/;
const MATCH2 = /(?:^|\/)(Preview\/)?(Bnb[A-Za-z0-9]+?)(?:_[^/]*)?\.png(?:\?.*)?$/;   // any Playmates item that has a picture in EXTRA_ART
function rewrite(v) {
  if (typeof v === "string" && v.indexOf("Bnb") >= 0 && v.slice(0, 5) !== "data:" && v.slice(0, 5) !== "blob:") { const x = MATCH2.exec(v); if (x && EXTRA_ART[x[2]]) return x[1] ? EXTRA_ART[x[2]] : BLANK; }
  if (typeof v !== "string" || v.indexOf(NAME) < 0 || v.slice(0, 5) === "data:" || v.slice(0, 5) === "blob:") return v;
  if (IT.seen.indexOf(v) < 0 && IT.seen.length < 8) IT.seen.push(v);   // what the game really asks for (shown on the Items page)
  const m = MATCH.exec(v); if (!m) return v;
  const out = (m[1] ? IT.prev : IT.png) || v;
  if (out !== v) { if (m[1]) IT.hitsPrev++; else IT.hits++; }   // the game is drawing it / showing its menu icon
  return out;
}
function installAttrHook() {
  const el = W.Element && W.Element.prototype; if (!el || typeof el.setAttribute !== "function" || el.setAttribute.__bnbPlaymates) return;
  const orig = el.setAttribute; const f = function (n, v) { return orig.call(this, n, this && this.tagName === "IMG" && String(n).toLowerCase() === "src" ? rewrite(v) : v); }; f.__bnbPlaymates = true; el.setAttribute = f;
}
function installSrcHook() {
  try { installAttrHook(); } catch (e) { /* the src setter below is the main route */ }
  const proto = W.HTMLImageElement && W.HTMLImageElement.prototype, d = proto && Object.getOwnPropertyDescriptor(proto, "src");
  if (!d || typeof d.set !== "function") return false;
  if (d.set.__bnbPlaymates) return true;
  const set = function (v) { d.set.call(this, rewrite(v)); }; set.__bnbPlaymates = true;
  Object.defineProperty(proto, "src", { configurable: true, enumerable: d.enumerable, get: d.get, set });
  return true;
}
function loadSvg(svg) {
  return new Promise((resolve, reject) => {
    const img = new W.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("the picture didn't render"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}
async function renderWorn() {
  const img = await loadSvg(wornMilkerSvg()), p = pos(), k = 0.7 * p.z / 100, w = 260 * k, h = 290 * k;
  const c = W.document.createElement("canvas"); c.width = 500; c.height = 1000;
  c.getContext("2d").drawImage(img, p.x - w / 2, p.y, w, h);
  return c;
}
async function renderPreview() {
  const img = await loadSvg(milkerSvg(0.5, false).replace("<svg ", '<svg width="320" height="240" ')), c = W.document.createElement("canvas");
  c.width = 100; c.height = 100;
  c.getContext("2d").drawImage(img, 0, 12.5, 100, 75);
  return c;
}
// can this page load an image from this address? (some pages block data: or blob: pictures)
const probe = (url) => new Promise((res) => { const i = new W.Image(); i.onload = () => res(true); i.onerror = () => res(false); setTimeout(() => res(false), 4000); i.src = url; });
async function usable(c) {
  const data = c.toDataURL("image/png");
  if (await probe(data)) return { url: data, mode: "data" };
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  if (blob && W.URL && W.URL.createObjectURL) { const u = W.URL.createObjectURL(blob); IT.blobs.push(u); if (await probe(u)) return { url: u, mode: "blob" }; }
  throw new Error("this page won't load generated pictures (data: and blob: both failed)");
}
// the game keeps every picture it has loaded; forget ours so the new one is fetched, then redraw whoever wears it
function forgetPictures() {
  for (const n of ["DrawCacheImage", "GLDrawImageCache"]) {
    const m = W[n]; if (m && typeof m.keys === "function" && typeof m.delete === "function") for (const k of [...m.keys()]) if (String(k).indexOf(NAME) >= 0) m.delete(k);
  }
}
function redrawWearers() {
  const all = [P()].concat(Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).filter((c, i, a) => c && a.indexOf(c) === i);
  for (const c of all) { try { if (c.Appearance && c.Appearance.some((i) => i.Asset && i.Asset.Name === NAME) && typeof W.CharacterRefresh === "function") W.CharacterRefresh(c, false, false); } catch (e) { /* fine */ } }
}
async function buildArt() {
  if (IT.busy) { IT.again = true; return; }
  IT.busy = true;
  try {
    const old = IT.blobs.splice(0);
    const a = await usable(await renderWorn()), b = await usable(await renderPreview());
    IT.png = a.url; IT.prev = b.url; IT.mode = a.mode;
    for (const u of old) { try { W.URL.revokeObjectURL(u); } catch (e) { /* fine */ } }
    forgetPictures(); redrawWearers();
    step(true, "pictures drawn as " + a.mode + " addresses (" + pos().x + ", " + pos().y + ", " + pos().z + "%)");
  } catch (e) { fail("pictures: " + ((e && e.message) || e)); }
  IT.busy = false;
  if (IT.again) { IT.again = false; buildArt(); }
}

// ── 2. register the item ──
function addAsset() {
  if (typeof W.AssetGet !== "function" || typeof W.AssetGroupGet !== "function") return fail("the game's asset functions aren't there");
  const G = GROUPS.find((g) => W.AssetGroupGet(FAM, g)); if (!G) return fail("there's no " + GROUPS.join(" or ") + " group");
  if (W.AssetGet(FAM, G, NAME)) { IT.group = G; IT.asset = true; ensureInventory(); return step(true, "item was already registered"); }
  if (typeof W.AssetAdd !== "function") return fail("this game version has no AssetAdd (send me Scripts/Asset.js and I'll adapt it)");
  W.AssetAdd(W.AssetGroupGet(FAM, G), { Name: NAME, Value: -1, Random: false, Difficulty: 0, Time: 5, RemoveTime: 5 }, W.AssetFemale3DCGExtended || {});
  const a = W.AssetGet(FAM, G, NAME);
  if (!a) return fail("AssetAdd ran, but the item isn't there afterwards");
  a.Description = DESC; IT.group = G; IT.asset = true; IT.base = a.Priority; applyPriority(); ensureInventory();
  return step(true, "registered " + NAME + " in " + G);
}
// so it shows in the game's own item menu for that slot. Local only (Push = false): your account's saved inventory is left alone,
// and it's added again every time the game loads.
function ensureInventory() {
  const C = P(); if (!C || !IT.asset || typeof W.InventoryAdd !== "function") return;
  if (Array.isArray(C.Inventory) && C.Inventory.some((i) => i && i.Name === NAME && i.Group === IT.group)) return;
  try { W.InventoryAdd(C, NAME, IT.group, false); step(true, "added to your item menu (" + IT.group + ")"); } catch (e) { step(false, "couldn't add it to your item menu: " + ((e && e.message) || e)); }
}
// over the clothes (default) or the game's usual draw order for that slot
function applyPriority() {
  const a = typeof W.AssetGet === "function" && IT.group ? W.AssetGet(FAM, IT.group, NAME) : null; if (!a) return;
  const p = S.itemOnTop === false ? IT.base : TOP;
  a.Priority = p; if (Array.isArray(a.Layer)) for (const l of a.Layer) if (l) l.Priority = p;
  step(true, S.itemOnTop === false ? "draws in the game's usual order (under clothes)" : "draws over clothes (priority " + TOP + ")");
  redrawWearers();
}
async function itemsInit() {
  if (S.itemsOn === false) { step(false, "switched off (Items page)"); return; }
  try {
    if (!step(installSrcHook(), "image hook")) { fail("couldn't hook image loading"); return; }
    IT.hooked = true;
    await buildArt();          // pictures first, so they exist the first time the game asks for them
    if (!addAsset()) return;
    if (!IT.panelOn) { IT.panelOn = true; setInterval(() => { try { panelTick(); } catch (e) { warn("item panel:", e); } }, 600); }
  } catch (e) { warn("items:", e); fail("error: " + ((e && e.message) || e)); }
}

// ── 3. wearing it ──
const worn = () => { const C = P(), it = C && IT.group && typeof W.InventoryGet === "function" ? W.InventoryGet(C, IT.group) : null; return !!(it && it.Asset && it.Asset.Name === NAME); };
function wearMilker() {
  if (!IT.asset) { local("The cock milker isn't available: " + (IT.why || "not set up") + "."); return false; }
  const C = P(); if (!C || typeof W.InventoryWear !== "function") { local("The game can't put it on right now."); return false; }
  try {
    if (typeof W.InventoryGroupIsBlocked === "function" && W.InventoryGroupIsBlocked(C, IT.group)) { local("Something is blocking that spot (a chastity belt?)."); return false; }
    const old = typeof W.InventoryGet === "function" ? W.InventoryGet(C, IT.group) : null;
    if (old && typeof W.InventoryItemHasEffect === "function" && W.InventoryItemHasEffect(old, "Lock", true)) { local("What you're wearing there is locked."); return false; }
    W.InventoryWear(C, NAME, IT.group);
    if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C);
  } catch (e) { warn("wear:", e); local("Couldn't put it on: " + ((e && e.message) || e)); return false; }
  local("You put on the cock milker. Milk and Empty jar are on the Toys page.");
  return true;
}
function removeMilker() {
  const C = P(); if (!C || !worn()) { local("You aren't wearing the cock milker."); return false; }
  try { W.InventoryRemove(C, IT.group); if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C); } catch (e) { warn("remove:", e); local("Couldn't take it off: " + ((e && e.message) || e)); return false; }
  local("You take off the cock milker."); return true;
}

// ── the settings panel on the game's own item screen ──
// When you open the penis slot (the screen with the item list), a small panel shows up with the milker's settings: wear / take off,
// Milk, Empty jar and its jar, Line it up, Draw over clothes. Same controls as the Items page. Off: "Settings panel" on the Items page.
const PANEL_CSS = `#pm-itembox{position:fixed;left:12px;bottom:12px;z-index:2147483000;width:244px;padding:10px 12px;border-radius:16px;background:#1d0e15f2;border:1px solid #c8566f88;box-shadow:0 8px 26px #000a;color:#f7e9ec;font:13px/1.4 'Hanken Grotesk',system-ui,sans-serif}
#pm-itembox .ib-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}#pm-itembox .ib-h b{font-size:15px;color:#fff}#pm-itembox .ib-h span{color:#d9bcc3;font-size:12px}
#pm-itembox .ib-t{margin:8px 0 3px;color:#a98893;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
#pm-itembox .ib-r{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
#pm-itembox button{font:600 12px 'Hanken Grotesk',system-ui,sans-serif;color:#f7e9ec;background:#2e1520;border:1px solid #4a2430;border-radius:999px;padding:4px 10px;cursor:pointer}
#pm-itembox button:hover:not(:disabled){border-color:#f2b5c4}#pm-itembox button:disabled{opacity:.45;cursor:default}
#pm-itembox .ib-j{color:#d9bcc3;font-size:12px;margin-left:4px}`;
function panelHtml() {
  const w = worn(), t = myToys().find((x) => x.a && x.a.cockmilk), j = t ? jarState(t) : null, p = pos();
  const b = (act, label, attrs, off) => `<button data-item="${act}"${attrs || ""}${off ? " disabled" : ""}>${label}</button>`;
  const mv = (t2, dx, dy, l) => b("move", t2, ` data-dx="${dx}" data-dy="${dy}" aria-label="${l}"`);
  return `<div class="ib-h"><b>Cock Milker</b><span>${w ? "worn" : "not worn"}</span></div>
    <div class="ib-r">${b("wear", "Wear it", "", w)}${b("remove", "Take it off", "", !w)}</div>
    <div class="ib-t">Milking</div>
    <div class="ib-r">${b("milk", "Milk", "", !t)}${b("empty", "Empty jar", "", !t)}<span class="ib-j">${j ? esc(amountSay(j.ml)) + " / " + esc(amountSay(j.cap)) : "wear it first"}</span></div>
    <div class="ib-t">Line it up (${p.x}, ${p.y}, ${p.z}%)</div>
    <div class="ib-r">${mv("◀", -5, 0, "left")}${mv("▲", 0, -5, "up")}${mv("▼", 0, 5, "down")}${mv("▶", 5, 0, "right")}${b("size", "−", ' data-d="-5" aria-label="smaller"')}${b("size", "+", ' data-d="5" aria-label="bigger"')}${b("reset", "Reset")}</div>
    <div class="ib-r" style="margin-top:6px">${b("top", "Over clothes: " + (S.itemOnTop === false ? "off" : "on"))}</div>`;
}
function panelClick(e) {
  const el = e.target.closest ? e.target.closest("button") : null; if (!el || el.disabled) return;
  const a = el.dataset.item;
  if ((a === "milk" || a === "empty") && keyBlocks("toys")) local("Your keyholder doesn't let you play with your own toys while you're locked in.");
  else if (a === "milk" || a === "empty") { const t = myToys().find((x) => x.a && x.a.cockmilk); if (t) toyAct(t, a, me()); }
  else itemDo(el.dataset);
  IT.panelKey = ""; panelTick();
}
function panelTick() {
  const C = P(), fg = C && C.FocusGroup && C.FocusGroup.Name, doc = W.document;
  const show = IT.asset && S.itemsOn !== false && S.itemPanel !== false && fg === IT.group;
  let el = doc.getElementById("pm-itembox");
  if (!show) { if (el) el.remove(); IT.panelKey = ""; return; }
  if (!el) {
    if (!doc.getElementById("pm-itembox-style")) { const st = doc.createElement("style"); st.id = "pm-itembox-style"; st.textContent = PANEL_CSS; doc.head.appendChild(st); }
    el = doc.createElement("div"); el.id = "pm-itembox"; el.addEventListener("click", panelClick);
    for (const ev of ["keydown", "keyup", "wheel"]) el.addEventListener(ev, (x) => x.stopPropagation());
    doc.body.appendChild(el); IT.panelKey = "";
  }
  const html = panelHtml(); if (html !== IT.panelKey) { el.innerHTML = html; IT.panelKey = html; }
}

// ── the page and the command ──
function nudge(dx, dy, dz) {
  S.itemX = clamp(pos().x + num(dx, 0), 0, 500); S.itemY = clamp(pos().y + num(dy, 0), 0, 1000); S.itemSize = clamp(pos().z + num(dz, 0), 40, 250);
  save(); if (IT.asset) buildArt();
}
function itemDo(ds) {
  switch (ds.item) {
    case "wear": wearMilker(); break;
    case "remove": removeMilker(); break;
    case "move": nudge(ds.dx, ds.dy, 0); break;
    case "size": nudge(0, 0, ds.d); break;
    case "reset": S.itemX = 250; S.itemY = 470; S.itemSize = 100; save(); if (IT.asset) buildArt(); break;
    case "top": S.itemOnTop = S.itemOnTop === false; save(); if (IT.asset) applyPriority(); break;
    case "retry": IT.steps = []; IT.why = ""; itemsInit(); break;
  }
}
function itemCmd(arg) {
  const a = String(arg || "").trim().toLowerCase(), n = a.split(/\s+/).slice(1).map(Number);
  if (!a || a === "status") { local("Items: " + itemsStatus() + "; " + lockItemsStatus() + (IT.steps.length ? " (" + IT.steps.join("; ") + ")" : "")); return; }
  if (/^(wear|on)$/.test(a)) { wearMilker(); return; }
  if (/^(remove|off|take off)$/.test(a)) { removeMilker(); return; }
  if (/^move\b/.test(a) && n.length >= 2 && n.every(Number.isFinite)) { nudge(n[0], n[1], 0); local("Moved. Now at " + pos().x + ", " + pos().y + "."); return; }
  if (/^size\b/.test(a) && Number.isFinite(n[0])) { S.itemSize = clamp(n[0], 40, 250); save(); if (IT.asset) buildArt(); local("Size " + pos().z + "%."); return; }
  if (/^top\b/.test(a)) { S.itemOnTop = !/\boff\b/.test(a); save(); if (IT.asset) applyPriority(); local("The milker now draws " + (S.itemOnTop ? "over" : "under") + " clothes."); return; }
  if (a === "reset") { itemDo({ item: "reset" }); local("Position and size reset."); return; }
  if (a === "retry") { itemDo({ item: "retry" }); local("Items: " + itemsStatus()); return; }
  local("/pm item [status | wear | remove | move <x> <y> | size <percent> | top [on|off] | reset | retry]");
}
const itemsStatus = () => (IT.asset ? "the cock milker is ready" + (worn() ? " and you're wearing it; the game has asked for its picture " + IT.hits + " time" + (IT.hits === 1 ? "" : "s") + (IT.hits ? "" : " (if it stays 0, the game isn't drawing it)") : "") + "; its menu icon " + IT.hitsPrev + " time" + (IT.hitsPrev === 1 ? "" : "s") : "not available: " + (IT.why || "not started"));
function itemsHtml() {
  const ok = IT.asset, w = worn(), p = pos(), nb = (t, dx, dy, label) => `<button class="pm-b" data-item="move" data-dx="${dx}" data-dy="${dy}" aria-label="${label}">${t}</button>`;
  return `<div class="pm-card"><h3>Cock milker</h3>
    <div class="pm-art">${milkerSvg(0.4, false)}<div>A clear cylinder with a soft sleeve, a hose to a control pod and a collection jar. Wear it and you get <b>Milk</b> and <b>Empty jar</b> on the Toys page.<br><span class="pm-muted">Only people running Playmates can see this item. To everyone else it isn't there.</span></div></div>
    <div class="pm-row"><div class="pm-l"><b>Status</b><small>${esc(itemsStatus())}</small></div>${ok ? "<span class='pm-ok'>ready</span>" : "<span class='pm-warn'>not available</span>"}</div>
    <div class="pm-btns"><button class="pm-b" data-item="wear"${ok && !w ? "" : " disabled"}>Wear it</button><button class="pm-b" data-item="remove"${w ? "" : " disabled"}>Take it off</button>${ok ? "" : '<button class="pm-b" data-item="retry">Try again</button>'}</div></div>
  <div class="pm-card"><h3>Line it up</h3>
    <p class="pm-muted">If the item sits in the wrong place on the body, nudge it until it fits. Big steps are 25, small steps are 5. Now at ${p.x}, ${p.y}, size ${p.z}%.</p>
    <div class="pm-btns">${nb("◀◀", -25, 0, "left a lot")}${nb("◀", -5, 0, "left a little")}${nb("▶", 5, 0, "right a little")}${nb("▶▶", 25, 0, "right a lot")}</div>
    <div class="pm-btns">${nb("▲▲", 0, -25, "up a lot")}${nb("▲", 0, -5, "up a little")}${nb("▼", 0, 5, "down a little")}${nb("▼▼", 0, 25, "down a lot")}</div>
    <div class="pm-btns"><button class="pm-b" data-item="size" data-d="-5">Smaller</button><button class="pm-b" data-item="size" data-d="5">Bigger</button><button class="pm-b" data-item="reset">Reset</button></div>
    <div class="pm-btns"><button class="pm-b" data-item="top">Draw over clothes: ${S.itemOnTop === false ? "off" : "on"}</button></div>
    <small class="pm-muted">If you can't see it, make sure this is on. Things in this slot are normally drawn under underwear and clothes.</small>
    <small class="pm-muted">If you tell me where it ended up (the numbers above), I can make that the default for everyone.</small></div>
  <div class="pm-card"><h3>Details</h3>
    <div class="pm-btns"><span class="pm-muted">Menu icon</span>${IT.prev ? `<img src="${IT.prev}" width="50" height="50" alt="">` : '<span class="pm-warn">not drawn</span>'}<span class="pm-muted">Worn picture</span>${IT.png ? `<img src="${IT.png}" width="40" height="80" alt="" style="background:#2a1a22">` : '<span class="pm-warn">not drawn</span>'}</div>
    <p class="pm-muted">${IT.steps.length ? IT.steps.map(esc).join("<br>") : "Nothing has run yet."}</p>
    <p class="pm-muted">Pictures the game has asked for:<br>${IT.seen.length ? IT.seen.map((u) => esc(u) + (MATCH.test(u) ? "" : " (not matched!)")).join("<br>") : "none yet"}</p></div>`;
}
// called every few seconds: the item menu is rebuilt from the server on login, so make sure ours is in it
const itemsSync = () => { if (IT.asset) ensureInventory(); };
export { EXTRA_ART, NAME as MILKER_ASSET, itemsSync, itemsInit, itemsHtml, itemDo, itemCmd, itemsStatus, wearMilker, removeMilker, buildArt };
