// A tiny fake Bondage Club for tests: just enough of the game (Player, chat, inventory, the mod SDK with hook priorities)
// and a fake Farmhand Companion hook at priority 10 that takes the farm bot's hidden "mark" wash, like the real one does.
// Options: player = { mn, name, pussy: "PussyLight1" | "Penis", pron, flat }, save = an old save to start from.
// Date.now() runs SKEW ms ahead (tests move time forward with window.SKEW += ...). Local notes are also put in the page
// as real HTML (in #chat) so tests can click buttons in them.
export function fakeGame({ player = {}, save = null } = {}) {
  const p = Object.assign({ mn: 1, name: "Zoe", pussy: "PussyLight1", pron: "SheHer", flat: false }, player);
  return `window.__T = ${JSON.stringify({ p, save })};\n` + STUB_BODY;
}
const STUB_BODY = `
{ const n0 = Date.now.bind(Date); window.SKEW = 0; Date.now = () => n0() + window.SKEW; }
window.LZString = { compressToBase64: s => btoa(unescape(encodeURIComponent(s))), decompressFromBase64: s => decodeURIComponent(escape(atob(s))) };
const A = (g, n, extra) => Object.assign({ Asset: { Name: n, Description: n, Group: { Name: g }, Effect: [] } }, extra || {});
window.mkChar = (mn, name, pussy, pron) => ({ MemberNumber: mn, Name: name, Nickname: name,
  Appearance: [A("Pussy", pussy), A("Pronouns", pron), A("BodyUpper", "Normal")], ArousalSettings: { Active: "Hybrid", Progress: 10 },
  HasPenis() { return /Penis/.test(this.Appearance.find(i => i.Asset.Group.Name === "Pussy").Asset.Name); },
  HasVagina() { return !this.HasPenis(); }, IsPlayer() { return this === window.Player; },
  IsFlatChested() { const b = this.Appearance.find(i => i.Asset.Group.Name === "BodyUpper"); return !!b && /Flat/.test(b.Asset.Name); } });
window.Player = mkChar(__T.p.mn, __T.p.name, __T.p.pussy, __T.p.pron); if (__T.p.flat) Player.Appearance.find(i => i.Asset.Group.Name === "BodyUpper").Asset.Name = "FlatSmall"; if (__T.save) localStorage.setItem("BnBPlaymates:" + __T.p.mn, JSON.stringify(__T.save)); Player.ExtensionSettings = {};
const cast = { 1: () => mkChar(1, "Zoe", "PussyLight1", "SheHer"), 2: () => mkChar(2, "Bob", "Penis", "HeHim"), 3: () => mkChar(3, "Amy", "PussyLight1", "SheHer") };
window.Zoe = __T.p.mn === 1 ? Player : cast[1](); window.Bob = __T.p.mn === 2 ? Player : cast[2](); window.Amy = __T.p.mn === 3 ? Player : cast[3]();
Player.FriendList = [1, 2, 3].filter((x) => x !== __T.p.mn);
Player.FriendNames = new Map([[1, "Zoe"], [2, "Bob"], [3, "Amy"]]); Player.BlackList = []; Player.GhostList = [];
window.ServerSocket = { _h: {}, on(ev, cb) { (this._h[ev] = this._h[ev] || []).push(cb); }, emit(ev, d) { (this._h[ev] || []).forEach((f) => f(d)); } };
window.ChatRoomCharacter = [Zoe, Bob, Amy]; window.CurrentScreen = "ChatRoom"; window.ChatRoomData = { Name: "Test" };
window.OUT = []; window.SENT = [];
window.ServerSend = (t, d) => { SENT.push([t, d]); if (t === "ChatRoomChat" && d.Type === "Action") OUT.push("ROOM: " + JSON.stringify(d.Dictionary).slice(0, 400)); };
window.ChatRoomSendLocal = (h) => { OUT.push("LOCAL: " + h.replace(/<[^>]+>/g, "")); let c = document.getElementById("chat"); if (!c) { c = document.createElement("div"); c.id = "chat"; document.body.appendChild(c); } c.insertAdjacentHTML("beforeend", h); };
window.InventoryGet = (C, g) => C.Appearance.find(i => i.Asset.Group.Name === g) || null;
window.InventoryRemove = (C, g) => { C.Appearance = C.Appearance.filter(i => i.Asset.Group.Name !== g); };
window.ChatRoomCharacterUpdate = () => {}; window.ActivitySetArousal = (C, v) => { C.ArousalSettings.Progress = v; };
window.ServerPlayerExtensionSettingsSync = () => {}; window.CommandCombine = (c) => { window.CMD = c[0]; };
window.PreferenceRegisterExtensionSetting = () => {};
if (!__T.p.noAssets) {
  window.__groups = { ItemVulva: { Name: "ItemVulva", Asset: [] }, ItemMisc: { Name: "ItemMisc", Asset: [] } }; if (!__T.p.noPenisGroup) window.__groups.ItemPenis = { Name: "ItemPenis", Asset: [] }; Player.Inventory = []; window.__INV = [];
  window.InventoryAdd = (C, n, g, push) => { window.__INV.push([n, g, push]); C.Inventory.push({ Name: n, Group: g }); }; window.Asset = []; window.__ADDED = [];
  window.AssetGroupGet = (f, g) => window.__groups[g] || null;
  window.AssetGet = (f, g, n) => (window.__groups[g] ? window.__groups[g].Asset.find((a) => a.Name === n) || null : null);
  window.AssetAdd = (grp, def) => { const a = Object.assign({ Group: grp, Description: def.Name }, def); grp.Asset.push(a); window.Asset.push(a); window.__ADDED.push(def); };
  window.InventoryWear = (C, n, g) => { C.Appearance = C.Appearance.filter((i) => i.Asset.Group.Name !== g); C.Appearance.push({ Asset: window.AssetGet("Female3DCG", g, n) }); };
  window.__DRAWN = []; window.DrawAssetPreview = () => {}; window.DrawImageResize = (src, x, y, w, h) => { window.__DRAWN.push([String(src).slice(0, 10), x, y, w, h]); };
  window.DrawGetImage = (src) => { const i = new Image(); i.src = src; return i; };
  window.CharacterRefresh = () => { window.REFRESHED = (window.REFRESHED || 0) + 1; };
  window.DrawCacheImage = new Map();
} else { window.AssetGet = () => null; window.AssetGroupGet = (f, g) => ({ Name: g, Asset: [] }); }
// a mod SDK with priorities, and a fake Companion hook at priority 10 that swallows FarmhandMsg (like BnB does)
const hooks = {};
window.ChatRoomMessage = function (d) { window.LASTGAME = d; };
window.ActivityOrgasmStart = function () {};
window.DialogExtendItem = function (item, source) { window.EXT_LAST = [item, source]; };   // the game's "Inspect the lock" button ends up here
function rebuild(fn) { const base = window["__orig_" + fn] || (window["__orig_" + fn] = window[fn]); const hs = (hooks[fn] || []).slice().sort((a, b) => b.p - a.p);
  window[fn] = function (...args) { const run = (i, a) => i < hs.length ? hs[i].cb(a, (x) => run(i + 1, x)) : base.apply(this, a); return run(0, args); }; }
window.bcModSdk = { registerMod: () => ({ hookFunction(fn, p, cb) { (hooks[fn] = hooks[fn] || []).push({ p, cb }); rebuild(fn); return () => {}; } }) };
window.WASHED = 0; localStorage.setItem("farmhand-messes@1", JSON.stringify([1, 2, 3]));
window.FarmhandCompanion = { version: "0.98.2" };
// an optional fake Dispensary (player.dispensary: true) with just enough of the public API for the bridge:
// window.__SEED is the ledger tests move to pretend BnB's breed-anywhere booked a load
if (__T.p.dispensary) {
  window.__SEED = { loads: 0, ml: 0 };
  // 0.34.32: the Overview's Farm Dispensary card reads doses()/dose()/parasites() live; tests fill these in
  window.__DOSES = []; window.__PARAS = [];
  window.FarmhandDispensary = Object.freeze({ version: "0.40.0",
    seed: () => ({ loads: window.__SEED.loads, ml: window.__SEED.ml, held: {} }),
    seedBelly: () => 0, grow: () => ({ cup: 0, ass: 0, cock: 0, balls: 0 }),
    doses: () => window.__DOSES,
    dose: (id) => { const x = window.__DOSES.find((z) => z && z.id === id); return x ? { x: 1, p: x.p || "", left: x.left } : null; },
    active: (id) => window.__DOSES.some((z) => z && z.id === id),
    parasites: () => window.__PARAS });
}
bcModSdk.registerMod().hookFunction("ChatRoomMessage", 10, (args, next) => { const d = args[0];
  if (d && d.Type === "Hidden" && d.Content === "FarmhandMsg") { if (d.Sender === 260239 && d.Dictionary.type === "mark" && d.Dictionary.wash) { WASHED++; localStorage.setItem("farmhand-messes@1", "[]"); } return; }
  return next(args); });
`;

