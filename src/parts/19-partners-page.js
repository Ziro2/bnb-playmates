import { W } from "./00-core.js";
import { S, ST, save } from "./01-settings.js";
import { P, allowed, amountSay, charOf, holeWord } from "./02-game-helpers.js";
import { peers } from "./09-room.js";
import { esc } from "./14-page.js";
import { ago, statRow } from "./15-stats-page.js";
import { ACTIONS } from "./16-moods-actions.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PARTNER CARDS (0.8.0): one card per person you've played with, on the Partners tab
// ════════════════════════════════════════════════════════════════════════════════════════════════
function relationOf(mn) {
  const p = P() || {};
  if (S.blacklist.includes(mn) || (Array.isArray(p.BlackList) && p.BlackList.includes(mn))) return "blacklisted";
  if (p.Ownership && p.Ownership.MemberNumber === mn) return "owner";
  if (Array.isArray(p.Lovership) && p.Lovership.some((l) => l && l.MemberNumber === mn)) return "lover";
  if (S.whitelist.includes(mn) || (Array.isArray(p.WhiteList) && p.WhiteList.includes(mn))) return "whitelisted";
  if (Array.isArray(p.FriendList) && p.FriendList.includes(mn)) return "friend";
  return "nobody special";
}
const CONSENT_NAME = { everyone: "Everyone", friends: "Friends+", whitelist: "Whitelist+", owner: "Owner & lovers" };
function partnerCard(mn, p) {
  const holes = Object.entries(p.holes || {}).sort((a, b) => b[1] - a[1]);
  const fav = holes.length ? holes.slice(0, 2).map(([h, n]) => holeWord(h) + " ×" + n).join(", ") : "-";
  const acts = Object.entries(p.acts || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => {
    const A = ACTIONS.find((x) => x.id === k);
    return (A ? A.label : k === "care" ? "aftercare" : k) + " ×" + n;
  }).join(", ");
  const ok = allowed(Number(mn)), rel = relationOf(Number(mn)), here = !!charOf(Number(mn)), pm = peers.has(Number(mn));
  const tags = `<span class="pm-tag">${esc(rel)}</span>${here ? `<span class="pm-tag">in this room</span>` : ""}${pm ? `<span class="pm-tag">runs Playmates</span>` : ""}`;
  return `<div class="pm-card"><h3 style="display:flex;align-items:center;gap:6px;text-transform:none;letter-spacing:0;font-size:15px;color:#f6b7d8">${esc(p.name || "#" + mn)} <span class="pm-muted">#${mn}</span></h3>
    <div>${tags}</div>
    ${statRow("Can use you", ok ? "yes" : "no", "Your consent mode: " + (CONSENT_NAME[S.consentMode] || S.consentMode) + ". Everything that changes your body checks this.")}
    ${statRow("Times", String(p.n || 0), "First " + (p.first ? ago(p.first) : "?") + " · last " + ago(p.last))}
    ${statRow("Favourite holes", fav, "Theirs in you, yours in them.")}
    ${(p.mlIn || p.mlOut) ? statRow("Cum", (p.mlIn ? amountSay(p.mlIn) + " in you" : "") + (p.mlIn && p.mlOut ? " · " : "") + (p.mlOut ? amountSay(p.mlOut) + " in them" : "")) : ""}
    ${acts ? statRow("Most often", acts) : ""}
    ${statRow("Last", p.what || "-")}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
      <button class="pm-b sm" data-pwl="${mn}">${S.whitelist.includes(Number(mn)) ? "Remove from whitelist" : "Whitelist"}</button>
      <button class="pm-b sm" data-pbl="${mn}">${S.blacklist.includes(Number(mn)) ? "Unblock" : "Block"}</button>
      <button class="pm-b sm" data-pforget="${mn}">Forget</button></div></div>`;
}
function partnersHtml() {
  const list = Object.entries(ST.partners).sort((a, b) => b[1].last - a[1].last);
  if (!list.length) return `<div class="pm-card pm-muted">Nobody yet. Everyone you play with gets a card here: how often, favourite holes, how much, and whether your consent settings let them use you.</div>`;
  return `<div class="pm-muted" style="margin:0 0 10px">${list.length} people (the 40 most recent are kept) · ${(ST.met || []).length} different people since you started counting.</div><div class="pm-sgrid">${list.map(([mn, p]) => partnerCard(mn, p)).join("")}</div>`;
}
function partnerButton(el) {
  const mn = Number(el.dataset.pwl || el.dataset.pbl || el.dataset.pforget); if (!mn) return false;
  if (el.dataset.pwl) S.whitelist = S.whitelist.includes(mn) ? S.whitelist.filter((x) => x !== mn) : S.whitelist.concat([mn]);
  else if (el.dataset.pbl) S.blacklist = S.blacklist.includes(mn) ? S.blacklist.filter((x) => x !== mn) : S.blacklist.concat([mn]);
  else if (el.dataset.pforget) { if (W.confirm && !W.confirm("Forget this person's card?")) return true; delete ST.partners[mn]; }
  save();
  return true;
}

export { relationOf, CONSENT_NAME, partnerCard, partnersHtml, partnerButton };
