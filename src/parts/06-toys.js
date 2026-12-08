import { HOUR, clamp, now, rnd } from "./00-core.js";
import { S, ST, save } from "./01-settings.js";
import { P, addArousal, amountSay, craftText, me, nameOf, parseAmount } from "./02-game-helpers.js";
import { local, say } from "./03-talking.js";
import { line } from "./04-lines.js";
import { MESS_KIND, lactating, leakMess } from "./05-body.js";
import { receiveInside } from "./07-receiving.js";
import { helloSoon } from "./09-room.js";
import { bridgeNudge } from "./11-bridge.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  CRAFTED TOYS (worn on you). Keywords in the crafted item's name/description give it abilities.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const TOY_WORDS = {
  inflate: /inflat|expand|swell|balloon|pump(?:s|ing)? up|grow(?:s|ing)? inside/,
  squirt: /squirt|(?<!auto )inject(?!or)|spray|ejaculat|flood|cum(?:s|ming)? inside|pump(?:s|ing)? (?:cum|milk|slime|water|honey)|fill(?:s|ing)? (?:you|her|him|them)/,
  vibe: /vibrat|buzz|\bvibe/,
  thrust: /thrust|\bmov(?:e|es|ing)\b|wriggl|squirm|piston|fuck(?:ing)? machine|grind|writh/,
  arouse: /aphrodis|arous|tease|teasing|edging/,
  pump: /milker|milking|breast pump|nipple pump|suction|suck(?:s|ing)? (?:milk|nipples?)/,
  lactate: /lactat|let ?down|milk ?inducing|hucow/,
  breed: /breed|impregnat|fertil|virile|potent/,
  auto: /\bauto\b(?! ?inject)|automatic|random|possessed|timer|on its own|by itself/,
  leak: /leaky|leaking|\bleaks?\b|drool|dribbl|ooz(?:e|es|ing)|dripping|\bdrips\b/,   // bare "drip" is Dispensary gear (an IV drip), not a leak
  climax: /forced orgasm|force orgasm|forces? (?:an? )?(?:orgasm|climax)|makes? (?:you|her|him|them) (?:cum|climax)|orgasm trigger/,
};
const KIND_WORDS = [["milk", /\bmilk/], ["slime", /\bslime|\bgoo(?:ey|y)?\b|\booze\b|\booz(?:es|ing)\b/], ["honey", /\bhoney|\bsyrup/], ["water", /\bwater|\benema/], ["piss", /\bpiss|\bpee(?:s|ing)?\b|\burine\b/], ["cum", /\bcum|\bseed|\bsemen|\bspunk|\bloads?\b/]];
const kindOf = (t) => { for (const [k, re] of KIND_WORDS) if (re.test(t)) return k; return "cum"; };
const powerOf = (t) => (/\b(?:brutal|cruel|max|maximum|extreme|relentless)\b/.test(t) ? 3 : /\b(?:strong|hard|rough|intense)\b/.test(t) ? 2 : 1);
const HOLE_OF_GROUP = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach", ItemNipples: "breast", ItemBreast: "breast", ItemPelvis: "vulva", ItemTorso: "stomach", ItemVulvaPiercings: "vulva" };
function toyFromItem(it) {
  const t = craftText(it); if (!t) return null;
  const a = {}; for (const [k, re] of Object.entries(TOY_WORDS)) if (re.test(t)) a[k] = true;
  // "stops leaking" must not make a plug leak: strip those phrases before testing the leak words
  a.leak = TOY_WORDS.leak.test(t.replace(/(?:stop(?:s|ping)?|prevent(?:s|ing)?|no|never|without|won'?t) (?:\w+ ){0,2}leak\w*/g, " "));
  if (!a.leak) delete a.leak;
  if (!a.inflate && !a.squirt && !a.vibe && !a.thrust && !a.arouse && !a.pump && !a.lactate && !a.leak && !a.climax) return null;
  const g = it.Asset.Group.Name;
  return {
    key: g, group: g, hole: HOLE_OF_GROUP[g] || "stomach", label: String(it.Craft.Name || it.Asset.Description || it.Asset.Name).slice(0, 40),
    crafter: Number(it.Craft.MemberNumber) || 0, a, power: powerOf(t), kind: kindOf(t),
    ml: parseAmount(t, 250), max: parseAmount((/up to ([^|,.]+)/.exec(t) || [])[1], Number(S.bellyCap) || 2000),
  };
}
let toyCache = [], toyCacheAt = 0;
function myToys() {
  if (now() - toyCacheAt < 3000) return toyCache;
  toyCacheAt = now();
  toyCache = ((P() && P().Appearance) || []).filter((it) => it && it.Craft && it.Asset && it.Asset.Group).map(toyFromItem).filter(Boolean);
  return toyCache;
}
const toysLactate = () => myToys().some((t) => t.a.lactate);
const toyActs = (t) => [t.a.inflate && "inflate", t.a.inflate && "deflate", t.a.squirt && "squirt", t.a.vibe && "buzz", t.a.thrust && "thrust", t.a.pump && "pump", t.a.leak && "leak", t.a.climax && "climax"].filter(Boolean);

function toyAct(t, act, by) {
  if (!t || !S.on) return false;
  const byName = by && by !== me() ? nameOf(by) : "";
  const tail = byName ? line("toy_by", me(), { by: byName }) : "";
  const X = { toy: t.label };
  switch (act) {
    case "inflate": {
      if (!S.allowInflate || !t.a.inflate) return false;
      const cur = ST.belly.air[t.key] || 0, step = Math.max(100, Math.round(t.ml * (0.6 + 0.4 * t.power)));
      if (cur >= t.max) { local("Your " + t.label + " is already pumped as far as it goes."); return false; }
      ST.belly.air[t.key] = Math.min(t.max, cur + step);
      say(line("toy_inflate", me(), X) + tail); addArousal(4 * t.power); break;
    }
    case "deflate": {
      if (!t.a.inflate || !ST.belly.air[t.key]) return false;
      ST.belly.air[t.key] = Math.max(0, ST.belly.air[t.key] - Math.max(100, t.ml));
      if (!ST.belly.air[t.key]) delete ST.belly.air[t.key];
      say(line("toy_deflate", me(), X) + tail); break;
    }
    case "squirt": {
      if (!t.a.squirt) return false;
      if (t.hole === "breast") { ST.breast.milk += t.ml; say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail); break; }
      receiveInside(t.hole, t.ml, t.a.breed ? (t.crafter || by || 0) : 0, t.kind, { quiet: true, potent: !!t.a.breed, sireName: t.a.breed ? (nameOf(t.crafter) || "the toy") : "" });
      say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail); addArousal(6 * t.power); break;
    }
    case "leak": {
      if (!t.a.leak) return false;
      say(line("toy_leak", me(), Object.assign(X, { kind: t.kind })) + tail, { ambient: !by });
      leakMess(MESS_KIND(t.kind), ["thighs"], clamp(0.5 * t.power, 0.5, 2)); addArousal(2); break;
    }
    case "climax": {
      if (!t.a.climax) return false;
      say(line("toy_climax", me(), X) + tail); addArousal(100); break;
    }
    case "buzz": if (!t.a.vibe && !t.a.arouse) return false; say(line("toy_buzz", me(), X) + tail, { ambient: !by }); addArousal(8 * t.power); break;
    case "thrust": if (!t.a.thrust) return false; say(line("toy_thrust", me(), X) + tail, { ambient: !by }); addArousal(12 * t.power); break;
    case "pump": {
      if (!t.a.pump) return false;
      const took = Math.min(ST.breast.milk, 60 * t.power + rnd(0, 60));
      ST.breast.milk -= took; ST.stats.milked += took;
      if (!lactating() && Math.random() < 0.15) ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 6 * HOUR);   // pumping can bring milk in
      say(line("toy_pump", me(), X) + tail + (took > 5 ? " (" + amountSay(took) + ")" : ""), { ambient: !by }); addArousal(3 * t.power); break;
    }
    default: return false;
  }
  save(); bridgeNudge(); helloSoon();
  return true;
}

export { TOY_WORDS, KIND_WORDS, kindOf, powerOf, HOLE_OF_GROUP, toyFromItem, toyCache, toyCacheAt, myToys, toysLactate, toyActs, toyAct };
