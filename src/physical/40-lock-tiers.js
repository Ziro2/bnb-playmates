import { W } from "../core/00-core.js";
import { S, TIER_IDS } from "../core/01-settings.js";
import { lockItemFor } from "../game/41-lock-items.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PLAYMATE LOCKS: the five lock tiers (0.30). This file is only data and tiny helpers; the shop and the keyring are in 39-locks.js, and the
//  lock itself (timer, code, penalty, log, keyholders) is the Key lock in 31-chastity.js.
//  Every tier lists the options it has (`opts`), and a lock exposes and enforces only those. The ideas (tiers, role ladder, a sole key, a
//  short self-bondage setup window) come from the Divine Padlock mod's design; the code here is our own.
//
//  Options:   roles    keyholders by role (friend, whitelist, family, lover, owner)        holders  keyholders by member number
//             code     a 6-digit PIN or a long password                                    timer    a countdown that opens the lock
//             retime   keyholders can extend, shorten or hide the countdown                pen      time added for a failed attempt
//             note     a note anyone inspecting the lock can read                          hidden   settings hidden from the wearer (they still see who placed it)
//             log      a per-lock action log                                               setup    a 5-minute setup window on a lock you put on yourself
//             sole     only the placer can open it (plus the wearer's owner as a safety); a placer who isn't whitelisted needs the wearer to accept
//  To sell a new tier: add a row here (and its id to TIER_IDS in 01-settings.js).
// ════════════════════════════════════════════════════════════════════════════════════════════════
const ROLES = ["friend", "whitelist", "family", "lover", "owner"];   // low to high: a role holds the key when the placer is at least that close
const SETUP_MS = 5 * 60000;
// how close someone is to you, judged by YOUR game (the wearer's): 0 anyone, then friend, whitelist, family, lover, owner. "Family" is approximated: someone who
// has the same owner as you, or who is owned by you.
const ROLE_RANK = { anyone: 0, friend: 1, whitelist: 2, family: 3, lover: 4, owner: 5 };
const ROLE_NAME = { anyone: "Anyone running Playmates", friend: "Friends", whitelist: "Whitelisted people", family: "Family", lover: "Lovers", owner: "Owner" };
function roleRankOf(mn) {
  const me = W.Player; mn = Number(mn); if (!me || !mn) return 0;
  const has = (l) => Array.isArray(l) && l.some((x) => Number(x && typeof x === "object" ? x.MemberNumber : x) === mn);
  let r = 0;
  if (has(me.FriendList)) r = Math.max(r, 1);
  if (has(me.WhiteList)) r = Math.max(r, 2);
  const them = (Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).find((c) => c && c.MemberNumber === mn);
  if (them && them.Ownership && ((me.Ownership && them.Ownership.MemberNumber === me.Ownership.MemberNumber) || them.Ownership.MemberNumber === me.MemberNumber)) r = Math.max(r, 3);
  if (has(me.Lovership)) r = Math.max(r, 4);
  if (me.Ownership && Number(me.Ownership.MemberNumber) === mn) r = 5;
  return r;
}
const OPT_LABEL = {
  roles: "Role keyholders (friend, whitelist, family, lover, owner)", holders: "Keyholders by member number", code: "6-digit PIN or a long password",
  timer: "Countdown timer", retime: "Keyholders can extend, shorten or hide the timer", pen: "Penalty time for failed attempts", note: "Inspectable note",
  hidden: "Hide settings from the wearer (placer stays visible)", log: "Action history on the lock", setup: "5-minute setup window when you lock yourself",
  guard: "Optional anti-removal relock", punish: "Configurable tamper punishments for the Sole-Key and Vault",
  sole: "Only the placer opens it (the wearer's owner can as a safety)",
};
const TIERS = [
  { id: "role", name: "Role Latch", price: 20, bc: "MetalPadlock", opts: ["roles", "holders", "note", "guard"],
    blurb: "The key goes to whoever fits a role, or to member numbers you pick. Optional: relock if removed.", t: { ms: 4 * 3600000, pen: 0, hideOk: false, pin: false } },
  { id: "cipher", name: "Cipher Padlock", price: 40, bc: "IntricatePadlock", opts: ["holders", "code", "pen", "note", "guard"],
    blurb: "Opens with a code too. Wrong tries trigger the penalty time. Optional: relock if removed.", t: { ms: 4 * 3600000, pen: 10, hideOk: false, pin: true } },
  { id: "chrono", name: "Chrono Padlock", price: 40, bc: "ExclusivePadlock", opts: ["holders", "timer", "retime", "note", "guard"],
    blurb: "A countdown the keyholders can stretch, cut or hide. Optional: relock if removed.", t: { ms: DAYS(1), pen: 0, hideOk: true, pin: false } },
  { id: "sole", name: "Sole-Key Padlock", price: 60, bc: "ExclusivePadlock", opts: ["sole", "note", "guard", "punish", "log"],
    blurb: "Only the placer or the wearer's owner can open it. Optional relocking, tamper alerts, penalties and history. A placer who isn't whitelisted needs the wearer to accept.", t: { ms: 0, pen: 0, hideOk: false, pin: false } },
  { id: "vault", name: "Sovereign Vault", price: 150, bc: "HighSecurityPadlock", opts: ["roles", "holders", "code", "timer", "retime", "pen", "note", "hidden", "log", "setup", "guard", "punish"],
    blurb: "Roles, keyholders, code, timer, retiming, penalties, note, hidden settings, history, optional relocking and configurable tamper punishments. Self-locks have a 5-minute setup window.", t: { ms: DAYS(7), pen: 30, hideOk: true, pin: true } },
];
function DAYS(n) { return n * 86400000; }
const tierOf = (id) => TIERS.find((x) => x.id === id) || null;
const tierName = (id) => (tierOf(id) || { name: "Plain lock" }).name;
// does this lock (a tier id, or "" for the plain lock) have the option? The plain lock is the free basic lock from before the tiers.
const tierHas = (id, opt) => { const t = tierOf(id); return t ? t.opts.includes(opt) : opt !== "sole"; };
const have = (id) => Number((S.locksOwned || {})[id]) || 0;
const owned = (id) => !id || !tierOf(id) || have(id) > 0;
// the real game padlock that goes on the item (the Metal Padlock if this game version has no such one)
const padAsset = (id) => { const own = lockItemFor(id); if (own) return own; const t = tierOf(id), n = t && t.bc; return n && Array.isArray(W.Asset) && W.Asset.some((a) => a && a.Name === n) ? n : "MetalPadlock"; };
export { ROLE_RANK, ROLE_NAME, roleRankOf, ROLES, SETUP_MS, OPT_LABEL, TIERS, TIER_IDS, tierOf, tierName, tierHas, have, owned, padAsset };
