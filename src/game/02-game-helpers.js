import { W, clamp, now } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { peers } from "../physical/09-room.js";
import { sealed } from "../advanced/17-sore-balls-finish.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  GAME HELPERS
// ════════════════════════════════════════════════════════════════════════════════════════════════
const P = () => W.Player;
const me = () => (W.Player && W.Player.MemberNumber) || 0;
const inRoom = () => W.CurrentScreen === "ChatRoom" && typeof W.ServerSend === "function";
const room = () => W.ChatRoomCharacter || [];
const charOf = (mn) => (mn === me() ? P() : room().find((c) => c && c.MemberNumber === mn)) || null;
const nameOfC = (C) => (C ? String(C.Nickname || C.Name || "Someone") : "Someone");
const nameOf = (mn) => nameOfC(charOf(mn));
const inv = (C, g) => { try { return typeof W.InventoryGet === "function" ? W.InventoryGet(C, g) : (C.Appearance || []).find((i) => i.Asset && i.Asset.Group && i.Asset.Group.Name === g); } catch (e) { return null; } };

function pronouns(C) {
  const n = String((inv(C, "Pronouns") || {}).Asset ? inv(C, "Pronouns").Asset.Name : "");
  if (/HeHim/i.test(n)) return { he: "he", him: "him", his: "his" };
  if (/SheHer/i.test(n)) return { he: "she", him: "her", his: "her" };
  return { he: "they", him: "them", his: "their" };
}
// ── anatomy (0.6.0): one answer for "what's between their legs", used everywhere ──
function gamePenis(C) { try { if (typeof C.HasPenis === "function") return !!C.HasPenis(); } catch (e) { /* below */ } const p = inv(C, "Pussy"); return !!(p && p.Asset && /Penis/i.test(p.Asset.Name)); }
function gameVagina(C) { try { if (typeof C.HasVagina === "function") return !!C.HasVagina(); } catch (e) { /* below */ } const p = inv(C, "Pussy"); return !!(p && p.Asset && !/Penis/i.test(p.Asset.Name)); }
function gameFlat(C) {
  try { if (typeof C.IsFlatChested === "function") return !!C.IsFlatChested(); } catch (e) { /* below */ }
  const b = inv(C, "BodyUpper"); return !!(b && b.Asset && /flat/i.test(b.Asset.Name));
}
const FUTA_WORD = /\b(?:futa(?:nari)?|hermaphrodite|herm|intersex|dickgirl)\b/, COCK_WORD = /\b(?:real|living|bio(?:logical)?|grown|working|attached) (?:cock|dick|penis)\b/, PUSSY_WORD = /\b(?:real|living|bio(?:logical)?|grown|working) (?:pussy|vagina|cunt)\b/;
const anaCache = new Map();
function anatomy(C) {
  if (!C) return { cock: false, pussy: false, both: false, breasts: false, source: "none" };
  const mn = Number(C.MemberNumber) || 0, hit = anaCache.get(mn);
  if (hit && now() - hit.at < 5000) return hit.a;
  let ov = "auto", bo = "auto";
  if (mn && mn === me()) { ov = S.anatomy || "auto"; bo = S.breasts || "auto"; }
  else { try { const p = peers.get(mn); if (p && p.ana) { ov = p.ana.o; bo = p.ana.b; } } catch (e) { /* peers not ready */ } }
  let cock = gamePenis(C), pussy = gameVagina(C), source = "game body";
  // crafted items can say what's really there ("futa", "real cock", "living pussy")
  let cc = false, cp = false;
  for (const it of (C.Appearance || [])) {
    if (!it || !it.Craft) continue;
    const t = craftText(it);
    if (FUTA_WORD.test(t)) { cc = cp = true; break; }
    if (COCK_WORD.test(t)) cc = true;
    if (PUSSY_WORD.test(t)) cp = true;
  }
  if (cc && !cock) { cock = true; source = "crafted item"; }
  if (cp && !pussy) { pussy = true; source = "crafted item"; }
  if (ov === "pussy") { pussy = true; cock = false; source = "setting"; }
  else if (ov === "cock") { cock = true; pussy = false; source = "setting"; }
  else if (ov === "both") { cock = pussy = true; source = "setting"; }
  if (!cock && !pussy) pussy = true;   // the game always has one; never leave someone with nothing
  const breasts = bo === "yes" ? true : bo === "no" ? false : !gameFlat(C);
  const a = { cock, pussy, both: cock && pussy, breasts, source };
  anaCache.set(mn, { at: now(), a });
  return a;
}
const hasPenis = (C) => anatomy(C).cock;
const hasVagina = (C) => anatomy(C).pussy;
const anaWord = (a) => (a.both ? "pussy and cock" : a.cock ? "cock" : "pussy") + (a.breasts ? ", breasts" : ", flat chest");
const effectsOf = (it) => (it ? [].concat((it.Asset && it.Asset.Effect) || [], (it.Property && it.Property.Effect) || []) : []);
function chastity(C) {
  let belt = false, cage = false;
  for (const g of ["ItemPelvis", "ItemVulva", "ItemVulvaPiercings", "ItemButt"]) {
    const it = inv(C, g); if (!it || !it.Asset) continue;
    const fx = effectsOf(it), nm = it.Asset.Name || "", ct = craftText(it);
    const ctCage = /\b(?:cock|penis|dick|cum) ?cage\b|chastity cage|\bcaged\b/.test(ct), ctBelt = /chastity belt|chastity/.test(ct);
    if (fx.includes("Chaste") || /chastity|cage|belt/i.test(nm) || ctCage || ctBelt) {
      if (hasPenis(C) && (/cage|chastity/i.test(nm) || ctCage || g === "ItemVulva" || g === "ItemVulvaPiercings")) cage = true;
      if ((fx.includes("Chaste") || (ctBelt && !ctCage)) && g === "ItemPelvis") belt = true;
    }
  }
  return { cage, belt, any: cage || belt };
}
// ── 0.34.29: restraints ──
// Bondage Club has no single "is this character bound?" flag, so read the signals that exist: restraint-looking
// items in the hand/arm/leg/foot slots, unmistakable restraint names or effects anywhere on the body, and poses
// that hold a character in place. Item names differ per asset pack, so this is best-effort: /pm bound shows
// exactly what it sees, and when nothing matches the narration behaves exactly like before.
const BIND_STRONG = /handcuff|shackle|manacle|fetter|hogt(?:ie|ied|y)|straitjacket|shibari|mummy|zip ?tie|captured|suspended/i;
// slot-scoped, so plain substrings are fine here (the slot already implies "restraint-ish"); BIND_STRONG scans
// every slot and stays strict
const BIND_SLOT_WORD = /handcuff|cuff|shackle|manacle|fetter|rope|chain|wire|tape|bind|bound|restrain|hobble|hogt|straitjacket|shibari|mummy|ziptie/i;
const GAG_WORD = /\bgags?\b|\bgagged\b|muzzle|bit[- ]?gag|ball[- ]?gag|ring[- ]?gag|panty[- ]?gag/i;
const BIND_POSE = /hogtie|hobble|mummy|shibari|suspend|straitjacket|captured|\bbound\b|\btied\b/i;
const HAND_SLOT = /^(?:ItemHands|ItemArms|ItemLegs|ItemFeet)$/;
const MOUTH_SLOT = /^(?:ItemMouth|ItemMouth2|ItemMouth3|ItemHead|ItemHood)$/;
function restrictions(C) {
  const out = { hands: true, mouth: true, pose: "", why: [] };
  if (!C) return out;
  const poses = [].concat(C.Pose || []).map((x) => (typeof x === "string" ? x : String((x && (x.Name || (x.Asset && x.Asset.Name))) || ""))).filter(Boolean);
  const pose = poses.find((p) => BIND_POSE.test(p));
  if (pose) { out.hands = false; out.pose = pose; out.why.push("pose " + pose); }
  for (const it of C.Appearance || []) {
    if (!it || !it.Asset) continue;
    const g = String((it.Asset.Group && it.Asset.Group.Name) || "");
    const nm = String(it.Asset.Name || "");
    const txt = (nm + " " + craftText(it)).toLowerCase();
    const fx = effectsOf(it).map(String).join(" ").toLowerCase();
    const label = nm || g;
    if ((GAG_WORD.test(txt) && MOUTH_SLOT.test(g)) || /gag/.test(fx)) { if (out.mouth) { out.mouth = false; out.why.push("gag " + label); } }
    if (BIND_STRONG.test(txt) || (BIND_SLOT_WORD.test(txt) && HAND_SLOT.test(g)) || /bind|restrain|cuff|hogtie|hobble/.test(fx)) { if (out.hands) { out.hands = false; out.why.push("bind " + label); } }
  }
  return out;
}
// a plug seals its hole unless the craft says it is hollow/tunnel/leaky/draining
const OPEN_PLUG = /\b(?:hollow|tunnel|open ?ended|leaky|drain(?:s|ing)?|unsealed|funnel)\b/;
const plugItem = (C, hole) => { const g = hole === "vulva" ? "ItemVulva" : hole === "butt" ? "ItemButt" : null; const it = g && inv(C, g); return it && it.Asset ? it : null; };
const plugged = (C, hole) => {
  if (hole !== "vulva" && hole !== "butt") return false;
  if (C === P() && sealed(hole)) return true;   // plugged by a partner after they came (0.7)
  const it = plugItem(C, hole);
  if (it) return !OPEN_PLUG.test(craftText(it));
  return hole === "vulva" && chastity(C).belt;
};
const plugLabel = (C, hole) => { const it = plugItem(C, hole); return it ? String((it.Craft && it.Craft.Name) || (it.Asset && it.Asset.Description) || "plug").slice(0, 40) : "plug"; };
// can leaks reach the outside? (a cage only covers the cock; a belt or panties cover the holes)
function holeExposed(C, h) { if (inv(C, "Panties") || inv(C, "ClothLower")) return false; const c = chastity(C); return h === "butt" ? !c.belt : !c.any; }
const crotchBare = (C) => !inv(C, "Panties") && !inv(C, "ClothLower") && !chastity(C).any;
const nipsBare = (C) => !inv(C, "Bra") && !inv(C, "Cloth") && !inv(C, "ItemNipples") && !inv(C, "ItemBreast");
function arousal() { const A = P() && P().ArousalSettings; return A && A.Active !== "Inactive" && A.Active !== "NoMeter" ? A : null; }
function addArousal(n) {
  const A = arousal(); if (!A || typeof W.ActivitySetArousal !== "function") return;
  try {
    const v = clamp((Number(A.Progress) || 0) + n, 0, 100);
    W.ActivitySetArousal(P(), v);
    if (v >= 98 && !(Number(A.OrgasmStage) > 0) && typeof W.ActivityOrgasmPrepare === "function") W.ActivityOrgasmPrepare(P());
  } catch (e) { /* fine */ }
}
function craftText(item) {
  if (!item || !item.Craft) return "";
  let d = item.Craft.Description || "";
  try { if (W.CraftingDescription && typeof W.CraftingDescription.Decode === "function") d = W.CraftingDescription.Decode(d); } catch (e) { /* as is */ }
  return ((item.Craft.Name || "") + " | " + d).toLowerCase().replace(/[_\-]+/g, " ");
}
// "500ml", "2 l", "1.5 liters", "a gallon", "3 cups", "8oz" → mL
function parseAmount(t, fallback) {
  const m = /(?<![\w.,])(?:(\d+(?:[.,]\d+)?)\s*|(a|an|one|two|three)\s+)(ml|millilit\w*|l|lit(?:er|re)s?|gal(?:lon)?s?|cups?|oz|ounces?)\b/i.exec(String(t || ""));
  if (!m) return fallback;
  const words = { a: 1, an: 1, one: 1, two: 2, three: 3 };
  const n = m[1] ? parseFloat(m[1].replace(",", ".")) : words[m[2].toLowerCase()];
  const u = m[3].toLowerCase();
  const mult = /^ml|^milli/.test(u) ? 1 : /^l/.test(u) ? 1000 : /^gal/.test(u) ? 3785 : /^cup/.test(u) ? 240 : 30;
  return clamp(Math.round(n * mult), 1, 40000);
}
const amountSay = (ml) => (ml >= 3785 ? (ml / 3785).toFixed(1).replace(/\.0$/, "") + " gallons" : ml >= 1000 ? (ml / 1000).toFixed(1).replace(/\.0$/, "") + " L" : Math.round(ml) + " mL");

// ── stat helpers (0.6.0) ──
function statLog(text) { try { ST.log.push([now(), String(text).slice(0, 140)]); if (ST.log.length > 25) ST.log.splice(0, ST.log.length - 25); } catch (e) { /* fine */ } }
// x (0.8): { hole, act, mlIn, mlOut } fills the partner card
function partnerHit(mn, what, x) {
  mn = Number(mn) || 0; if (!mn || mn === me()) return;
  const p = ST.partners[mn] || (ST.partners[mn] = { name: "", n: 0, last: 0, what: "", first: now(), holes: {}, acts: {}, mlIn: 0, mlOut: 0 });
  if (!p.holes) p.holes = {}; if (!p.acts) p.acts = {};
  const nm = charOf(mn) ? nameOf(mn) : "";
  p.name = String(nm || p.name || "#" + mn).slice(0, 40); p.n++; p.last = now(); p.what = String(what || "").slice(0, 40);
  if (x && x.hole) p.holes[x.hole] = (p.holes[x.hole] || 0) + 1;
  if (x && x.act) p.acts[x.act] = (p.acts[x.act] || 0) + 1;
  if (x && x.mlIn) p.mlIn = (Number(p.mlIn) || 0) + x.mlIn;
  if (x && x.mlOut) p.mlOut = (Number(p.mlOut) || 0) + x.mlOut;
  if (Array.isArray(ST.met) && !ST.met.includes(mn)) { ST.met.push(mn); if (ST.met.length > 2000) ST.met.shift(); }
  const ks = Object.keys(ST.partners);
  if (ks.length > 40) { ks.sort((a, b) => ST.partners[a].last - ST.partners[b].last); for (const k of ks.slice(0, ks.length - 40)) delete ST.partners[k]; }
}
const holeStat = (h) => (h === "stomach" ? "throat" : h);
const holeWord = (h) => (h === "butt" ? "ass" : h === "vulva" ? "pussy" : h === "stomach" ? "throat" : String(h || "hole"));
// ── consent ──
function allowed(mn, mode) {
  mn = Number(mn) || 0;
  if (!mn || mn === me()) return true;
  if (S.blacklist.includes(mn)) return false;
  const p = P() || {};
  const owner = p.Ownership && p.Ownership.MemberNumber === mn;
  const lover = Array.isArray(p.Lovership) && p.Lovership.some((l) => l && l.MemberNumber === mn);
  const white = S.whitelist.includes(mn) || (Array.isArray(p.WhiteList) && p.WhiteList.includes(mn));
  const friend = Array.isArray(p.FriendList) && p.FriendList.includes(mn);
  switch (mode || S.consentMode) {
    case "everyone": return !(Array.isArray(p.BlackList) && p.BlackList.includes(mn));
    case "friends": return owner || lover || white || friend;
    case "whitelist": return owner || lover || white;
    case "owner": return owner || lover;
    default: return false;
  }
}

export { P, me, inRoom, room, charOf, nameOfC, nameOf, inv, pronouns, gamePenis, gameVagina, gameFlat, FUTA_WORD, COCK_WORD, PUSSY_WORD, anaCache, anatomy, hasPenis, hasVagina, anaWord, effectsOf, chastity, restrictions, OPEN_PLUG, plugItem, plugged, plugLabel, holeExposed, crotchBare, nipsBare, arousal, addArousal, craftText, parseAmount, amountSay, statLog, partnerHit, holeStat, holeWord, allowed };
