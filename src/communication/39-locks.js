import { S, save } from "../core/01-settings.js";
import { W } from "../core/00-core.js";
import { esc } from "../ui/14-page.js";
import { PADLOCKS, owned, padAsset } from "../physical/31-chastity.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE LOCKS APP (0.29): buy padlocks with your game money. A bought padlock is used up when it goes on (the Key app, 31-chastity.js), and it
//  goes on as a real game padlock (PADLOCKS[].bc). The free Classic padlock is always yours. To sell a new padlock: add a row to PADLOCKS in
//  31-chastity.js with a price and a "bc" game padlock, nothing else.
//  Money is the game's own (Player.Money). Payment goes through the game's CharacterChangeMoney, and a padlock is only handed over once the money
//  really went down, so a game that doesn't take the payment never gives a free lock.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const MAX = 20;
let armed = "", note = "";
const money = () => { const m = Number(W.Player && W.Player.Money); return Number.isFinite(m) ? m : null; };
const canPay = () => typeof W.CharacterChangeMoney === "function" && money() !== null;
const have = (id) => Number((S.locksOwned || {})[id]) || 0;
const label = (id) => { const n = padAsset(id), a = (Array.isArray(W.Asset) ? W.Asset : []).find((x) => x && x.Name === n); return String((a && (a.Description || a.Name)) || n).replace(/([a-z])([A-Z])/g, "$1 $2"); };

function buy(id, redraw) {
  const p = PADLOCKS.find((x) => x.id === id);
  if (!p || !p.price) return;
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
  note = "Bought a " + p.name + " padlock for $" + p.price + ". Pick it in the Key app when you lock yourself in."; save(); redraw();
}
function locksClick(d, redraw) { if (d.lk === "buy") buy(String(d.id), redraw); else if (d.lk === "no") { armed = ""; redraw(); } }
const locksLeave = () => { armed = ""; note = ""; };
function locksBody() {
  const m = money(), row = (p) => {
    const n = have(p.id), free = !p.price;
    const act = free ? "<small>Always yours</small>"
      : armed === p.id ? `<button class="red" data-lk="buy" data-id="${p.id}">Pay $${p.price}</button><button class="dim" data-lk="no">Cancel</button>`
      : `<button data-lk="buy" data-id="${p.id}" ${canPay() && m >= p.price && n < MAX ? "" : "disabled"}>Buy $${p.price}</button>`;
    return `<div class="rc-s"><h4>${esc(p.name)}${free ? "" : " · you have " + n}</h4><small>${esc(p.blurb)}</small><div><small>Goes on as: ${esc(label(p.id))}</small></div><div>${act}</div></div>`;
  };
  return `<div class="rc-s"><small>${m === null ? "This game version doesn't show your money, so buying is off." : "Your money: <b>$" + m + "</b>"}. A padlock goes on your chastity as a real padlock in the game, and it is used up when you lock yourself in with it. The safeword always opens every lock.</small></div>${note ? `<div class="ky-info" role="status">${esc(note)}</div>` : ""}${PADLOCKS.filter((p) => p.for === "chastity").map(row).join("")}`;
}
export { locksBody, locksClick, locksLeave, owned };
