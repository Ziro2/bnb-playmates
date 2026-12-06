import { HOUR, MIN, clamp, now, pick, rnd } from "./00-core.js";
import { S, ST } from "./01-settings.js";
import { P, arousal, chastity, hasPenis, hasVagina, me } from "./02-game-helpers.js";
import { say } from "./03-talking.js";
import { LINES, line } from "./04-lines.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  DESIRE (0.10): how worked-up you are drives your lines. Arousal + hours since you came + hours locked up,
//  minus a lull after cumming a lot. {n} = you, {t} = whoever touches you.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const DESIRE_NAME = ["Calm", "Warm", "Needy", "Desperate", "Frantic"];
const D_LINES = {
  // ── ambient wanting: [context]_[tier 1-4] ──
  want_cock_1: ["{n} fidgets, a low warmth settling in that keeps pulling {his} thoughts back.", "{n} catches {himself} staring at nothing, lost in a pleasant, restless heat.", "A slow flush creeps up {n}'s neck as {his} mind wanders somewhere warm.", "{n} shifts {his} weight and bites {his} lip, a little distracted."],
  want_cock_2: ["{n} can't sit still, shifting around as the ache grows.", "{n} lets out a shaky breath, clearly needing more than this.", "Every brush of fabric makes {n} twitch; {his} body is getting impatient.", "{n} squirms, cheeks flushed, eyes flicking hopefully toward anyone nearby."],
  want_cock_3: ["{n} is trembling with need, breath coming in short, desperate bursts.", "{n} whines under {his} breath, so wound up that standing still is hard.", "{n} can barely string a thought together; all {his} focus is on the ache.", "{n} rocks {his} hips helplessly, begging with {his} eyes for someone to take pity."],
  want_cock_4: ["{n} is frantic with need, shaking all over and begging for release.", "{n} gasps out a pleading whimper, completely unravelled by how badly {his} body wants to finish.", "{n} is a trembling mess, mindless with wanting, ready to promise anything for relief.", "Nothing exists for {n} except the need; {his} whole body is strung tight and aching."],
  want_pussy_1: ["{n} presses {his} thighs together, a warm flush spreading as {his} thoughts wander.", "{n} shifts restlessly, a soft heat building low in {his} belly.", "{n} traces absent circles on {his} thigh, cheeks pink.", "{n} sighs, distracted by a gentle, growing warmth."],
  want_pussy_2: ["{n} rocks {his} hips slightly, squeezing {his} thighs together, wanting far more than this.", "{n} is visibly flustered, the ache between {his} legs impossible to ignore.", "{n} lets out a restless sigh, every shift of {his} clothes a tease.", "{n} fans {himself}, flushed and fidgety."],
  want_pussy_3: ["{n}'s thighs tremble as {n} shifts, need coiling tight and low.", "{n} whimpers softly, so wound up that {his} whole body feels sensitive.", "{n} is breathless and flushed, hungry for any touch at all.", "{n} grinds {his} thighs together, whining, desperate for attention."],
  want_pussy_4: ["{n} is shaking with need, pleading for someone, anyone, to touch {him}.", "{n} is overwhelmed, trembling and teary, so on edge that {his} whole body aches.", "{n} sobs out a begging whimper, completely lost to the need.", "{n} writhes in place, so desperate that nothing else exists."],
  want_cage_1: ["{n} tugs at {his} chastity, suddenly aware of the cage keeping everything locked away.", "{n} shifts, very aware of how snug and unyielding {his} cage is.", "{n} gives {his} cage a small, absent-minded adjustment, a flush rising.", "The cage reminds {n} with every movement that nothing is allowed to happen."],
  want_cage_2: ["{n} squirms in {his} cage, every flutter of excitement turning into a frustrated ache.", "{n} presses against the steel and sighs; there's nowhere for this feeling to go.", "Each time {n}'s thoughts drift, the cage makes the point: no relief, not yet.", "{n} flushes as {his} cage grows uncomfortably snug, {his} body wanting more than the steel allows."],
  want_cage_3: ["{n} whimpers, hips shifting against the unforgiving cage, desperate for relief that stays out of reach.", "{n} claws at the edge of {his} chastity, shaking, so wound up it hurts.", "{n} begs under {his} breath for the key, every second in the cage stretching longer.", "The cage has {n} trembling and teary-eyed, a frustrated whimper escaping with each breath."],
  want_cage_4: ["{n} sobs out a pleading whimper, completely undone by the cage and the ache behind it.", "{n} is wrecked with frustration, shaking in {his} chastity, ready to beg anyone who'll listen.", "{n} can think of nothing but the key, whispering please, please, please into the air.", "Locked tight and shaking, {n} is a desperate, whining mess, utterly at the mercy of {his} cage."],
  want_belt_1: ["{n} fidgets with {his} chastity belt, the steel a constant, teasing reminder.", "{n} shifts in {his} belt, a little flushed at how firmly it holds everything in place.", "The belt's cool steel makes {n} very aware of what {his} body is wishing for.", "{n} smooths {his} hands over the belt, distracted and a bit breathless."],
  want_belt_2: ["{n} squirms in {his} belt, thighs pressing together to no effect.", "{n} lets out a frustrated little huff; the belt won't give {him} an inch.", "{n} rocks {his} hips against the steel, wanting touch the belt refuses to allow.", "Heat pools under the locked belt, and {n} can do nothing but fidget."],
  want_belt_3: ["{n} whines, tugging uselessly at {his} belt, the need growing unbearable.", "{n} presses {his} palms to the steel, trembling, wishing it would simply disappear.", "{n}'s breath hitches with every shift; the belt keeps all that heat locked in.", "{n} pleads quietly to nobody, shaking in {his} belt and unable to get any relief."],
  want_belt_4: ["{n} is wrecked by {his} belt, shaking and desperate, begging for even a moment of mercy.", "{n} trembles from head to toe, the belt turning every thought into a pleading ache.", "{n} is past all pride now, whimpering for anyone with a key to take pity.", "Locked in and on the edge, {n} can only whimper and plead, unable to do anything for {himself}."],
  // ── how long you've been locked up ──
  lock_1: ["{n} has gotten used to the weight of the lock, but not to the way it keeps {him} on edge.", "An hour or two locked up, and {n} is already catching {himself} thinking about the key.", "{n} taps the lock idly; it's only just sinking in how long this could go.", "The novelty of the chastity is wearing off, replaced by a steady, simmering want."],
  lock_2: ["Hours in chastity have {n} restless and snappish, the want never quite leaving.", "{n} has been locked up so long that every little thing feels like a tease.", "{n} aches in {his} chastity, the day dragging on with that constant need underneath.", "The lock hasn't budged all day, and {n} is starting to bargain with {himself} for relief."],
  lock_3: ["{n} has lost count of the hours locked away, and {his} patience is long gone.", "Day after day in chastity has {n} trembling at the slightest thing, hopelessly pent up.", "{n} is so desperate after all this time locked up that even a stray thought makes {him} shiver.", "{n} is soft-voiced and shaky, worn thin by how long {his} chastity has gone on."],
  lock_4: ["{n} has been locked away so long that need has become {his} whole world.", "After days of denial, {n} is mindless with it, begging for release with every breath.", "Days locked up have {n} so sensitive that everything, even a breeze, feels unbearable.", "{n} is thoroughly broken down by the denial: desperate, dazed, and ready to promise anything."],
  // ── how long since you last came (no chastity) ──
  wait_1: ["It's been a while, and {n} is beginning to feel it, a restless hum under {his} skin.", "{n} realizes how long it's been and shivers, the thought alone warming {him} up.", "{n} is getting a little needy, the hours since the last release catching up with {him}.", "A familiar ache settles in for {n}, a reminder it's been a while."],
  wait_2: ["{n} has been wound up for the better part of a day and it shows, every touch making {him} twitch.", "The longer {n} goes without release, the harder it is to think about anything else.", "{n} is jittery and flushed, so pent up that {his} whole body hums.", "{n} squirms, painfully aware it's been far too long since {his} last release."],
  wait_3: ["{n} has gone so long without release that {his} whole body is on a hair trigger.", "{n} is almost shaking, so pent up that concentrating is hopeless.", "Days without relief have {n} dazed, aching, and begging for anyone to help.", "{n} is overwhelmed by how long it's been, thighs trembling, mind completely fogged."],
  // ── after cumming again and again ──
  after_2: ["{n} is still catching {his} breath, so sensitive that every little touch makes {him} jump.", "{n} shivers in the afterglow, oversensitive and giggly from that second round.", "{n} melts, boneless and warm, still twitching from the last wave.", "{n} lets out a breathless laugh, flushed and a little dizzy."],
  after_3: ["{n} is trembling, overstimulated, every nerve raw after cumming again and again.", "{n} gasps at the faintest touch, too sensitive to handle more and not wanting it to stop either.", "{n} has gone a bit glassy-eyed, limbs shaking, thoroughly worn out and oversensitive.", "{n} squirms away from every touch, overwhelmed, yet hovering right at the edge again."],
  after_4: ["{n} is completely wrecked, a shivering, overstimulated mess that can barely speak.", "{n} is spent, dazed, and limp, twitching helplessly with every little aftershock.", "After so many, {n} is boneless and trembling, begging for a break and for more in the same breath.", "{n} has been pushed far past the limit, whimpering at every touch, utterly drained."],
  spent: ["{n} lies there in a daze, twitching with aftershocks.", "{n} breathes slowly, still tingling all over, utterly spent.", "{n} flops back, limbs heavy and warm, content in a worn-out haze.", "{n} gives a weak, blissful sigh, too tired to move."],
  // ── reactions to being touched ({t} = who) ──
  react_1: ["{n} shivers at {t}'s touch, a pleased little flush rising.", "{n} leans into {t}, breath catching.", "{n} bites {his} lip as {t} touches {him}, warm all over."],
  react_2: ["{n} squirms under {t}'s touch, eager for more.", "{n} lets out a needy little sound as {t} touches {him}.", "{n} arches into {t}, cheeks flushed, not even trying to hide the want."],
  react_3: ["{n} whimpers at {t}'s touch, trembling, so sensitive from the long wait.", "{n} clutches at {t}, begging with {his} eyes for more.", "Every touch from {t} makes {n} shake; {n} is so close to losing it."],
  react_4: ["{n} cries out at {t}'s touch, wound so tight that it's almost too much.", "{n} sobs {t}'s name, shaking and begging, ready to fall apart at any moment.", "{n} clings to {t}, utterly desperate, pleading for release with every shaky breath."],
  react_cage_1: ["{n} gasps as {t} touches {him}, the cage making every sensation feel trapped.", "{n} shivers under {t}'s hands, very aware of the steel keeping it all contained."],
  react_cage_2: ["{n} whines as {t} teases {him}, the cage allowing nothing but frustration.", "{n} squirms under {t}'s touch, pressed hopelessly against the steel."],
  react_cage_3: ["{n} whimpers, shaking in {his} cage as {t}'s touch winds {him} higher with nowhere to go.", "{n} begs {t} for mercy, locked up tight and trembling."],
  react_cage_4: ["{n} sobs and pleads for the key as {t}'s touch pushes {him} to the edge of madness.", "{n} is a shaking, desperate mess in {his} cage, every touch from {t} pure torture."],
  react_belt_1: ["{n} shivers at {t}'s touch, aware of the steel keeping everything out of reach.", "{n} flushes as {t} touches {him}, the belt a firm reminder of the rules."],
  react_belt_2: ["{n} squirms as {t} touches {him}, the belt making it all tantalizingly out of reach.", "{n} huffs and wriggles under {t}'s hands, frustrated by the belt."],
  react_belt_3: ["{n} whines, pressing into {t}'s hands, desperate against the unyielding belt.", "{n} shakes as {t} teases {him}, begging with every breath for the belt to come off."],
  react_belt_4: ["{n} pleads with {t}, trembling and wrecked, begging for the belt to come off.", "{n} is shaking and tearful under {t}'s touch, utterly at the mercy of {his} belt."],
  // headpats (tier 0 = calm)
  react_pat_0: ["{n} smiles and leans into {t}'s hand, content.", "{n} closes {his} eyes and hums happily at the headpats.", "{n} beams, soaking up the attention from {t}."],
  react_pat_1: ["{n} melts a little under {t}'s head pats, cheeks warming.", "{n} leans into {t}'s palm, a soft, flustered sound escaping.", "{n} is pleasantly flushed by the gentle pats, a bit too warm."],
  react_pat_2: ["{n} squirms at {t}'s headpats, so on edge that even this feels like too much.", "{n} lets out a needy sigh and nuzzles into {t}'s hand, wanting far more.", "{n} blushes hard under the pats, clearly craving something else entirely."],
  react_pat_3: ["{n} trembles under {t}'s hand; even a headpat sends a shiver through {him}.", "{n} whimpers into {t}'s palm, so wound up that gentle pats feel torturous.", "{n} leans into {t}'s hand with a desperate little whine, begging to be touched properly."],
  react_pat_4: ["{n} nearly breaks down at {t}'s headpats, shaking, desperate for anything more.", "{n} clings to {t}'s hand, whimpering, so wound up that even this much affection is overwhelming.", "{n} dissolves under the headpats, a pleading, shivering mess."],
  react_oral_1: ["{n} sighs happily as {t}'s mouth gets to work, warm and relaxed."],
  react_oral_2: ["{n} squirms and whimpers as {t} teases {him} with {t_his} mouth, hips shifting eagerly.", "{n} gasps, fingers curling, trying not to rush {t}."],
  react_oral_3: ["{n} shakes as {t}'s mouth works {him}, so sensitive that every flick is torture and bliss.", "{n} whines {t}'s name, thighs trembling, begging {t_him} not to stop."],
  react_oral_4: ["{n} is shaking apart under {t}'s mouth, begging, nearly sobbing, so close that everything blurs.", "{n} cries out, gripping anything in reach, completely lost to {t}'s attention."],
  react_pen_1: ["{n} sighs and sinks into the rhythm with {t}, warm and willing."],
  react_pen_2: ["{n} gasps, moving along with {t}, wanting more with every motion."],
  react_pen_3: ["{n} cries out, trembling, every movement from {t} pushing {him} higher."],
  react_pen_4: ["{n} is shaking and breathless, so desperate that {t} has {him} hanging by a thread."],
  react_spank_1: ["{n} yelps and flushes at {t}'s spanking, not entirely displeased."],
  react_spank_2: ["{n} squirms under {t}'s hand, wiggling for more despite the sting."],
  react_spank_3: ["{n} whimpers at each smack from {t}, the sting blurring into a need that makes {him} shake."],
  react_spank_4: ["{n} is a quivering mess under {t}'s hand, begging for more through tears and gasps."],
  // headpats from the giver's side ({n} = giver, {t} = receiver)
  act_headpat: ["{n} pats {t}'s head with a teasing smile, ruffling {t_his} hair.", "{n} gives {t}'s head a few playful pats, looking pleased with {himself}.", "{n} strokes {t}'s hair and pats {t_him} like a good pet.", "{n} cups {t}'s cheek and gives {t_his} head a slow, affectionate pat."],
  act_headpat_sweet: ["{n} gently pats {t}'s head and smiles.", "{n} strokes {t}'s hair softly, murmuring praise.", "{n} gives {t} a few warm headpats, eyes full of affection."],
  act_headpat_rough: ["{n} pats {t}'s head firmly and tells {t_him} to be a good pet.", "{n} pats {t}'s head in a way that makes it clear who's in charge.", "{n} ruffles {t}'s hair, a little too firmly, and smirks."],
};
let ready = false;
function ensureLines() { if (ready) return; ready = true; for (const [k, v] of Object.entries(D_LINES)) LINES[k] = (LINES[k] || []).concat(v); }

function dstate() {
  let D = ST.desire; if (!D || typeof D !== "object") D = ST.desire = {};
  if (!Array.isArray(D.climaxes)) D.climaxes = [];
  if (!Number.isFinite(Number(D.chasteSince))) D.chasteSince = 0;
  return D;
}
// the one answer for "how worked up am I?"
function desire() {
  const C = P(), A = arousal(), D = dstate(), t = now(), cg = chastity(C);
  const prog = A ? clamp(Number(A.Progress) || 0, 0, 100) : 0;
  const hSince = ST.lastClimax ? Math.max(0, (t - ST.lastClimax) / HOUR) : 0;
  const hLocked = cg.any && D.chasteSince ? Math.max(0, (t - D.chasteSince) / HOUR) : 0;
  const recent = D.climaxes.filter((x) => t - x < HOUR).length;
  const score = clamp(prog * 0.85 + Math.min(25, hSince * 2) + Math.min(70, hLocked * 2) - recent * 8, 0, 100);
  const tier = score < 18 ? 0 : score < 38 ? 1 : score < 58 ? 2 : score < 78 ? 3 : 4;
  const pe = hasPenis(C), va = hasVagina(C);
  const ctx = cg.cage ? "cage" : cg.belt ? "belt" : pe && va ? pick(["cock", "pussy"]) : pe ? "cock" : "pussy";
  const lockLvl = !cg.any || hLocked < 1 ? 0 : hLocked < 4 ? 1 : hLocked < 12 ? 2 : hLocked < 48 ? 3 : 4;
  const waitLvl = cg.any || hSince < 3 ? 0 : hSince < 12 ? 1 : hSince < 36 ? 2 : 3;
  return { score, tier, ctx, prog, hSince, hLocked, recent, lockLvl, waitLvl, name: DESIRE_NAME[tier] };
}

let seen = null, nextWant = now() + 4 * MIN;
// called from the main clock every few seconds
function desireTick() {
  ensureLines();
  if (!S.on || S.desireLines === false || !P()) return;
  const D = dstate(), t = now(), cg = chastity(P());
  if (cg.any) { if (!D.chasteSince) D.chasteSince = t; } else D.chasteSince = 0;
  const oc = Number(ST.stats.orgasms) || 0;
  if (seen === null || oc < seen) seen = oc;
  if (oc > seen) {
    for (let i = 0; i < Math.min(5, oc - seen); i++) D.climaxes.push(t);
    seen = oc; D.climaxes = D.climaxes.filter((x) => t - x < 6 * HOUR).slice(-12);
    const n = Math.min(4, D.climaxes.filter((x) => t - x < HOUR).length);
    if (n >= 2) setTimeout(() => { if (LINES["after_" + n]) say(line("after_" + n, me()), { ambient: true }); }, rnd(5, 8) * 1000);
    return;
  }
  if (t < nextWant) return;
  const d = desire();
  nextWant = t + clamp(Number(S.desireEvery) || 6, 1, 60) * MIN * rnd(0.7, 1.3) / (1 + d.tier * 0.5);   // needier = chattier
  const keys = [];
  if (d.lockLvl) keys.push("lock_" + d.lockLvl, "lock_" + d.lockLvl);
  if (d.waitLvl) keys.push("wait_" + d.waitLvl);
  if (d.tier >= 1) keys.push("want_" + d.ctx + "_" + d.tier, "want_" + d.ctx + "_" + d.tier);
  if (d.recent >= 3 && d.tier <= 2) keys.push("spent");
  const k = keys.length ? pick(keys) : "";
  if (k && LINES[k]) say(line(k, me()), { ambient: true });
}

// my body reacting to being touched (headpats, mouths, spanking, fucking...). id = the table action id, or "pen"
const ACT_POOL = { headpat: "pat", eat: "oral", suck: "oral", rim: "oral", spank: "spank", pen: "pen" };
const reactAt = {};
function desireTouch(giver, id) {
  if (!S.on || S.desireLines === false || S.desireTouch === false) return;
  ensureLines();
  const d = desire(), pool = ACT_POOL[id] || "";
  if (d.tier === 0 && pool !== "pat") return;
  if (Math.random() > [0.3, 0.35, 0.55, 0.75, 0.9][d.tier]) return;
  if (now() < (reactAt[giver] || 0)) return;
  reactAt[giver] = now() + rnd(20, 40) * 1000;
  const keys = [];
  if (pool && LINES["react_" + pool + "_" + d.tier]) keys.push("react_" + pool + "_" + d.tier);
  if (d.tier >= 1) keys.push(LINES["react_" + d.ctx + "_" + d.tier] ? "react_" + d.ctx + "_" + d.tier : "react_" + d.tier);
  if (keys.length) say(line(pick(keys), me(), { t: giver }), { ambient: true });
}

export { DESIRE_NAME, D_LINES, ensureLines, desire, desireTick, desireTouch };
