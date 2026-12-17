import { S, ST, save } from "../core/01-settings.js";
import { irlStop } from "./33-irl.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE STORE (0.26): apps are installed per player. What you've installed is S.appsOn (saved with your settings, so it follows your account).
//   The Store and Settings are system apps: always there, can't be removed. Everyone who played before the Store existed keeps all their
//   apps (see loadStore in core/01-settings.js); a new player starts with Messages and the Store.
//   Removing an app only hides it: its settings and data stay, so installing it again brings everything back. An app can't be removed while
//   it is in use for something that affects other people (a key lock, remote control that someone holds or has been given).
//   To add an app to the Store: add it to APPS in 23-phone.js, give appBody() something to show, and add a line to CATALOG here.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const SYSTEM = ["store", "settings"];
const CATALOG = [
  { id: "messages", name: "Messages", desc: "Chat with friends who run Playmates, even when they are in another room." },
  { id: "remote", name: "Remote", desc: "Let people work your toys, and work theirs, with the permissions you set. Has the safety pause." },
  { id: "key", name: "Key", desc: "Keyholder timers and key locks: lock yourself in, or hold someone's key." },
  { id: "pet", name: "Pet", desc: "A small pet to feed, play with and look after." },
  { id: "tetris", name: "Tetris", desc: "A game for when you're waiting. Keeps your best scores." },
  { id: "arcade", name: "Arcade", desc: "Play Tic-Tac-Toe against the phone or a Playmate, Snake, Memory, Codebreaker and optional Prompt Dice." },
  { id: "lovense", name: "Lovense", desc: "Connect your real Lovense toy and let your in-game toys move it." },
  { id: "xtoys", name: "XToys", desc: "Connect XToys and let your in-game toys move your real toy." },
  { id: "locks", name: "Playmate Locks", desc: "Buy locks with your game money (Lockshop) and keep track of them (Keyring). They go on your chastity as real padlocks." },
  { id: "news", name: "What's new", desc: "What changed in each Playmates update." },
];
const known = (id) => CATALOG.some((a) => a.id === id);
const installed = (id) => SYSTEM.includes(id) || (S.appsOn || []).includes(id);
let hint = "", busy = {}, note = "";
const names = () => Object.fromEntries(CATALOG.map((a) => [a.id, a.name]));
const setHint = (id) => { hint = known(id) ? id : ""; };
// why an app can't be removed right now ("" = it can)
function whyNot(id) {
  if (SYSTEM.includes(id)) return "It's part of the phone.";
  if (id === "key" && (ST.klock || Object.keys(ST.kholds || {}).length)) return "Finish your key locks first (you're locked in, or you hold someone's key).";
  const r = ST.remote;
  if (id === "remote" && r && (Object.keys(r.holds || {}).length || Object.keys(r.grants || {}).length)) return "Remote control is in use. End it first, or use the safety pause.";
  return "";
}
function install(id, redraw) {
  if (!known(id) || installed(id) || busy[id]) return;
  busy[id] = true; note = ""; redraw();
  setTimeout(() => {
    delete busy[id];
    if (!(S.appsOn || []).includes(id)) S.appsOn = (S.appsOn || []).concat([id]);
    if (hint === id) hint = "";
    note = names()[id] + " is installed."; save(); redraw();
  }, 1400);
}
function remove(id, redraw) {
  const why = whyNot(id);
  if (why) { note = "Can't remove it: " + why; redraw(); return; }
  S.appsOn = (S.appsOn || []).filter((x) => x !== id);
  if (id === "lovense") S.irlLov = false;   // a hidden app must not keep sending to a real toy
  if (id === "xtoys") S.irlXt = false;
  if (id === "lovense" || id === "xtoys") irlStop(true);
  note = names()[id] + " is removed. Its settings are kept."; save(); redraw();
}
function storeClick(d, redraw) { if (d.st === "get") install(d.id, redraw); else if (d.st === "del") remove(d.id, redraw); }
// the Store screen. `p` gives it the phone's icons and each app's badge (so this file doesn't import the phone)
function storeBody(p) {
  const esc = p.esc, row = (a) => {
    const on = installed(a.id), b = on ? 0 : Number(p.badge(a.id)) || 0;
    const act = busy[a.id] ? `<button disabled>Installing…</button>` : on ? `<button data-app="${a.id}">Open</button><button class="dim" data-st="del" data-id="${a.id}">Remove</button>` : `<button data-st="get" data-id="${a.id}">Install</button>`;
    return `<div class="rc-s st-app"><button class="ph-app st-ico" data-app="${a.id}" tabindex="-1" aria-hidden="true"><span class="ph-ico">${p.icon(a.id)}</span></button><div class="st-t"><h4>${esc(a.name)}</h4><small>${esc(a.desc)}${b ? ` <b class="st-w">${b} waiting. Install it to answer.</b>` : ""}</small><div>${act}</div></div></div>`;
  };
  const h = hint && !installed(hint) ? `<div class="ky-info" role="status">Install ${esc(names()[hint])} to open it.</div>` : "";
  const n = note ? `<div class="ky-info" role="status">${esc(note)}</div>` : "";
  const mine = CATALOG.filter((a) => installed(a.id)), more = CATALOG.filter((a) => !installed(a.id));
  return `<div class="rc-s"><small>Apps live on your phone only. Removing one just hides it, and everything you set up in it is kept.</small></div>${h}${n}${more.length ? `<div class="st-h">Get</div>${more.map(row).join("")}` : ""}${mine.length ? `<div class="st-h">Installed</div>${mine.map(row).join("")}` : ""}`;
}
const storeWaiting = (badge) => CATALOG.reduce((n, a) => n + (installed(a.id) ? 0 : Number(badge(a.id)) || 0), 0);
const storeLeave = () => { note = ""; hint = ""; };
export { CATALOG, SYSTEM, installed, whyNot, setHint, storeBody, storeClick, storeWaiting, storeLeave };

