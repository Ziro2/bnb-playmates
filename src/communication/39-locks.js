import { MIN, W, now } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { esc } from "../ui/14-page.js";
import { OPT_LABEL, TIERS, have, padAsset, tierName } from "../physical/40-lock-tiers.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PLAYMATE LOCKS, the phone app (0.30). Two tabs:
//   · Lockshop: buy the five lock tiers (40-lock-tiers.js) with your game money.
//   · Keyring: the locks you own, the lock you're wearing, and the keys you hold for other people.
//  Money is the game's own (Player.Money), paid through its CharacterChangeMoney. A lock is only handed over once your money has really gone down,
//  so a game that doesn't take the payment never gives a free one. A lock you own is used up when it goes on (31-chastity.js).
// ════════════════════════════════════════════════════════════════════════════════════════════════
const MAX = 20;
let tab = "shop", armed = "", note = "";
const money = () => { const m = Number(W.Player && W.Player.Money); return Number.isFinite(m) ? m : null; };
const canPay = () => typeof W.CharacterChangeMoney === "function" && money() !== null;
const label = (id) => { const n = padAsset(id), a = (Array.isArray(W.Asset) ? W.Asset : []).find((x) => x && x.Name === n); return String((a && (a.Description || a.Name)) || n).replace(/([a-z])([A-Z])/g, "$1 $2"); };
const span = (ms) => { const m = Math.max(1, Math.ceil(ms / MIN)); return m >= 2880 ? Math.floor(m / 1440) + " days" : m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min"; };

function buy(id, redraw) {
  const p = TIERS.find((x) => x.id === id);
  if (!p) return;
  if (have(id) >= MAX) { note = "You already have " + MAX + " of those."; armed = ""; return redraw(); }
  if (!canPay()) { note = "This game version doesn't let apps take money, so buying is off."; armed = ""; return redraw(); }
  const before = money();
  if (before < p.price) { note = "Not enough money: " + p.name + " costs $" + p.price + " and you have $" + before + "."; armed = ""; return redraw(); }
  if (armed !== id) { armed = id; note = ""; return redraw(); }   // the first tap asks, the second pays
  armed = "";
  try { W.CharacterChangeMoney(W.Player, -p.price); } catch (e) { note = "The game wouldn't take the payment."; return redraw(); }
  if (money() > before - p.price) { note = "The game didn't take the payment, so nothing was bought."; return redraw(); }
  if (!S.locksOwned || typeof S.locksOwned !== "object") S.locksOwned = {};
  S.locksOwned[id] = have(id) + 1;
  note = "Bought a " + p.name + " for $" + p.price + ". It's in your keyring."; save(); redraw();
}
function locksClick(d, redraw) {
  if (d.lk === "tab") { tab = d.t === "ring" ? "ring" : "shop"; armed = ""; note = ""; redraw(); }
  else if (d.lk === "buy") buy(String(d.id), redraw);
  else if (d.lk === "no") { armed = ""; redraw(); }
}
const locksLeave = () => { armed = ""; note = ""; tab = "shop"; };

function shopHtml() {
  const m = money(), row = (p) => {
    const act = armed === p.id ? `<button class="red" data-lk="buy" data-id="${p.id}">Pay $${p.price}</button><button class="dim" data-lk="no">Cancel</button>`
      : `<button data-lk="buy" data-id="${p.id}" ${canPay() && m >= p.price && have(p.id) < MAX ? "" : "disabled"}>Buy $${p.price}</button>`;
    return `<div class="rc-s"><h4>${esc(p.name)} · you have ${have(p.id)}</h4><small>${esc(p.blurb)}</small>
      <ul class="lk-opts">${p.opts.map((o) => `<li>${esc(OPT_LABEL[o])}</li>`).join("")}</ul><div><small>Goes on as: ${esc(label(p.id))}</small></div><div>${act}</div></div>`;
  };
  return `<div class="rc-s"><small>${m === null ? "This game version doesn't show your money, so buying is off." : "Your money: <b>$" + m + "</b>"}. Each lock is a real padlock in the game, and it is used up when it goes on. A lock only has the options listed under it. The safeword opens every lock.</small></div>${note ? `<div class="ky-info" role="status">${esc(note)}</div>` : ""}${TIERS.map(row).join("")}`;
}
function ringHtml() {
  const t = now(), mine = TIERS.filter((p) => have(p.id) > 0), L = ST.klock;
  const owned = mine.length ? mine.map((p) => `<div><b>${esc(p.name)}</b> ×${have(p.id)}</div>`).join("") : `<small>Nothing yet. Buy a lock in the Lockshop.</small>`;
  const worn = L ? `<div><b>${esc(tierName(L.lockId))}</b> on you, key held by ${esc(L.holderName || "someone")} · ${L.hide ? "time hidden" : L.end ? esc(span(Math.max(0, L.end - t))) + " left" : "no time set"}</div>` : `<small>You aren't locked in.</small>`;
  const held = Object.entries(ST.kholds || {}).filter(([, h]) => h && h.ok);
  const keys = held.length ? held.map(([mn, h]) => `<div><b>${esc(h.name || "#" + mn)}</b> · ${esc(tierName(h.tier))}${h.role === "dep" ? " (deputy)" : ""} · ${h.hide && h.role !== "dep" ? "time hidden" : h.end ? esc(span(Math.max(0, h.end - t))) + " left" : "no time set"}</div>`).join("") : `<small>You hold no keys.</small>`;
  return `<div class="rc-s"><h4>Your locks</h4>${owned}</div><div class="rc-s"><h4>On you</h4>${worn}</div><div class="rc-s"><h4>Keys you hold</h4>${keys}<div><small>Open the Key app to manage them.</small></div></div>`;
}
function locksBody() {
  const b = (id, name) => `<button data-lk="tab" data-t="${id}" class="${tab === id ? "" : "dim"}" aria-pressed="${tab === id}">${name}</button>`;
  return `<div class="rc-s">${b("shop", "Lockshop")}${b("ring", "Keyring")}</div>${tab === "ring" ? ringHtml() : shopHtml()}`;
}
export { locksBody, locksClick, locksLeave };
