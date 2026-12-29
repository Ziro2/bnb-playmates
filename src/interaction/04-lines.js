import { pick } from "../core/00-core.js";
import { P, amountSay, charOf, nameOfC, pronouns } from "../game/02-game-helpers.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  LINES (ERP narration). {n} = the person, {his}/{him}/{he} = their pronouns, {t} = the other person,
//  {t_his}/{t_him} = theirs, {hole} = where, {amt} = how much. Written so verbs never depend on pronouns.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const HOLE_WORD = { vulva: ["pussy", "cunt", "slit"], butt: ["ass", "hole", "rear"], stomach: ["throat", "mouth", "throat"] };
const LINES = {
  precum_cage: ["{n}'s penis leaks from {his} chastity, dripping down {his} balls.", "A slow string of precum oozes through the bars of {n}'s cage and drips onto the floor.", "{n}'s caged cock throbs uselessly, a wet bead welling at the tip of {his} chastity."],
  precum_free: ["{n}'s cock twitches, a clear drop of precum beading at the tip.", "Precum drools from {n}'s stiff cock, glistening down the shaft.", "{n}'s cock leaks steadily, slick and eager."],
  wet_belt: ["Slick seeps out around the edges of {n}'s chastity belt.", "{n} squirms in {his} belt, wetness trickling down {his} thighs from under the steel."],
  wet_free: ["{n}'s pussy glistens, slick running down {his} inner thighs.", "A wet sheen coats {n}'s swollen lips, {his} arousal impossible to hide."],
  cum_in: ["{n} buries {himself} deep in {t}'s {hole} and cums, pumping {amt} of hot seed inside.", "{n} groans and floods {t}'s {hole}, thick ropes of cum filling {t_him} up.", "With a final thrust {n} empties {his} balls into {t}'s {hole}, holding there until every drop is in."],
  // 0.34.34: a load into a hole that is ALREADY plugged — the {plug} holds every drop in. Every line still says cums/floods/empties (tests/bnb-breed.mjs scans for those words).
  cum_in_plug: ["{n} cums deep into {t}'s plugged {hole}, the {plug} already holding the first ropes inside.", "{n} floods every drop into {t}'s blocked {hole}; the {plug} keeps everything exactly where it lands.", "{n} empties into {t}'s sealed {hole}, the load with nowhere to go but to stay.", "{n} grinds deep and cums, {amt} of seed packed in behind the {plug} waiting in {t_his} {hole}."],
  cum_in_strap: ["{n}'s strap-on twitches and pumps {amt} of warm fake cum deep into {t}'s {hole}.", "{n} grinds in deep and the strap-on gushes, flooding {t}'s {hole}."],
  cum_on: ["{n} pulls out and paints {t}'s {area} with thick ropes of cum.", "{n} strokes {himself} over {t} and splatters {t_his} {area} with hot seed.", "{n} pulls free just in time, cum spurting across {t}'s {area}."],
  cum_self: ["{n} cums hard, splattering {his} own belly and thighs.", "{n} shudders as {his} cock spurts across {his} own stomach."],
  cum_cage: ["{n}'s caged cock dribbles a ruined load through the bars, cum oozing down {his} balls.", "{n} shudders in {his} chastity as cum leaks pathetically from the cage, no relief at all."],
  squirt: ["{n} squirts hard, a gush splashing down {his} thighs.", "{n} cries out as {his} pussy gushes, soaking everything beneath {him}.", "{n}'s thighs shake as {he} squirts, again and again."],
  squirt_belt: ["{n} cums inside {his} belt, squirt seeping out around the steel and running down {his} legs."],
  squirt_face: ["{n} squirts right into {t}'s face, drenching {t_him}.", "{n} grinds down and gushes all over {t}'s mouth and chin."],
  filled: ["{n} moans as warmth floods {his} {hole}.", "{n} feels {amt} of cum pump into {his} {hole}, belly tightening."],
  full1: ["{n}'s belly has a soft, sloshing curve to it now."],
  full2: ["{n}'s stomach is visibly rounded, sloshing with every movement."],
  full3: ["{n}'s belly is taut and swollen, stuffed full of cum."],
  full4: ["{n}'s belly is grotesquely bloated, skin drum-tight, gurgling with every breath."],
  overfill_plug: ["{n} whimpers, belly straining against the plug, nowhere for it all to go.", "{n}'s plugged belly strains, stretching to make room."],
  overfill_spill: ["Cum gushes out of {n}'s overfilled {hole}, splattering {his} thighs.", "{n} can't hold any more; it spills out of {his} {hole} in a thick stream."],
  stretch: ["{n}'s belly gives a little more, stretched out by the abuse. It'll hold more next time.", "{n} feels {his} insides stretch, permanently a little roomier."],
  drip: ["Cum drips steadily from {n}'s {hole}, running down {his} thighs.", "A thick dribble of cum leaks out of {n}'s used {hole}.", "{n} clenches, but cum still oozes from {his} {hole}."],
  slosh: ["{n}'s full belly sloshes audibly as {he} moves.", "A wet gurgle comes from {n}'s stuffed belly."],
  milk_full: ["{n}'s breasts are swollen and heavy, aching with milk.", "{n}'s nipples are stiff and beading with milk, breasts tight and full."],
  milk_leak: ["Milk leaks from {n}'s nipples, running down {his} chest.", "{n}'s overfull breasts drip milk in steady drops."],
  milked: ["{t} drinks from {n}'s breast, warm milk flowing into {t_his} mouth.", "{t} suckles at {n}'s nipple, drawing out a rich stream of milk."],
  conceive: ["A warm flutter settles deep in your belly. Something has taken."],
  preg1: ["{n}'s belly has started to round out, just a soft swell."],
  preg2: ["{n}'s pregnant belly is obvious now, round and firm."],
  preg3: ["{n}'s belly is heavily swollen with child."],
  preg4: ["{n} is enormously pregnant, belly huge and heavy, ready to pop."],
  birth: ["{n} gasps and strains, and after a long, sweaty struggle, gives birth. {his_cap} belly slowly softens, breasts swelling with milk."],
  toy_inflate: ["{n}'s {toy} pumps up, swelling inside {him} and pushing {his} belly out.", "With a hiss, {n}'s {toy} inflates bigger, stretching {him} wide."],
  toy_deflate: ["{n}'s {toy} hisses and deflates, letting {his} belly ease back."],
  toy_squirt: ["{n}'s {toy} spurts {amt} of {kind} deep inside {him}.", "{n} squeals as {his} {toy} floods {him} with {amt} of warm {kind}."],
  toy_buzz: ["{n}'s {toy} buzzes to life, making {him} squirm.", "{n}'s {toy} vibrates hard, {his} hips jerking."],
  toy_thrust: ["{n}'s {toy} starts thrusting, pumping in and out of {him}.", "{n}'s {toy} pounds into {him} relentlessly."],
  toy_pump: ["{n}'s {toy} sucks rhythmically, drawing milk from {his} nipples.", "{n}'s {toy} pumps, milk spraying into the cups."],
  toy_milk: ["{n}'s {toy} hums to life and draws out {amt}, the jar filling with a soft, steady rhythm.", "{n} gasps as the {toy} settles into a patient pull, milking {amt} out of {him} and into the jar.", "The {toy} works {n} in a slow, relentless rhythm until {amt} has collected in the jar.", "{n} squirms as the {toy} keeps up its tireless rhythm, {amt} slowly filling the jar.", "{n}'s {toy} pulses and draws, mechanical and patient, and {amt} runs down the hose."],
  toy_milk_dry: ["{n}'s {toy} keeps working, but there is nothing left to take, only a helpless, aching tremble.", "The {toy} hums on, wringing {n} dry; {n}'s knees shake from the overstimulation.", "{n} whimpers as the {toy} keeps pulling at nothing, empty and oversensitive."],
  toy_milk_full: ["The jar on {n}'s {toy} is full to the brim. The machine whirs to a stop until it's emptied.", "{n}'s {toy} clicks off; the collection jar is full."],
  toy_empty: ["{n} unscrews the jar on {his} {toy} and empties out {amt}.", "{n} pours out the jar from {his} {toy}, {amt} in all, and screws it back on."],
  toy_by: [" ({by} set it off.)"],
  wash_self: ["{n} scrubs {himself} clean, washing the sticky mess off {his} skin.", "{n} rinses down under warm water until every streak of cum is gone.", "{n} wipes {himself} down, cleaning off the dried mess."],
  wash_by: ["{t} washes {n} down, wiping the cum and mess from {his} skin.", "{t} scrubs {n} clean with a warm, soapy cloth.", "{t} rinses {n} off, rubbing the dried mess away."],
  rinse_self: ["{n} splashes some water over {himself}, rinsing off part of the mess.", "{n} wipes off the worst of it, though some still clings to {him}."],
  rinse_by: ["{t} wipes some of the mess off {n}, though not all of it.", "{t} rinses part of the mess off {n}."],
};
Object.assign(LINES, {
  // ── leaking / precum, aware of cage and plug ──
  precum_cage_plug: ["The {plug} in {n}'s ass presses {his} prostate and {his} caged cock drools through the bars, helpless.", "{n} clenches around {his} {plug}; precum runs down the bars of {his} cage and drips from {his} balls.", "Every little shift grinds the {plug} against {n}'s sweet spot, and {his} caged cock dribbles precum."],
  precum_free_plug: ["{n}'s cock leaks steadily, the {plug} filling {his} ass and pressing against {his} prostate.", "Precum drools from {n}'s stiff cock while {he} clenches around {his} {plug}."],
  wet_plug: ["{n} squirms around the {plug} in {his} pussy, slick seeping out around the base and down {his} thighs.", "{n}'s pussy clenches on {his} {plug}, wetness dripping off the base.", "Slick glistens around the {plug} stuffed in {n}'s pussy, {his} thighs shaking."],
  wet_butt_plug: ["{n} shifts on the {plug} in {his} ass, {his} pussy soaking wet and dripping down {his} thighs."],
  drip_cage: ["Cum leaks from {n}'s used {hole} while {his} caged cock hangs useless and dripping.", "{n} clenches, but cum still oozes from {his} {hole}, {his} locked-up cock twitching in its cage."],
  held: ["{n} clenches around {his} {plug}, every drop of cum held deep inside, belly sloshing.", "The {plug} keeps {n} sealed up tight, {his} belly gurgling with all that cum.", "{n} whimpers, desperate to let go, but the {plug} holds all of it inside."],
  held_cage: ["{n}'s caged cock drips pitifully while the {plug} keeps every drop of cum sealed inside {his} {hole}."],
  plug_in: ["{n} whimpers as the {plug} sinks into {his} {hole}, sealing it shut.", "The {plug} slides into {n}'s {hole} and stays, stopping up every drop."],
  plug_out: ["{n} gasps as the {plug} slips free and cum floods out of {his} {hole}, spattering {his} thighs.", "The {plug} pops out of {n}'s {hole} and a thick, hot gush of cum runs down {his} legs.", "{n} shudders as {his} {plug} comes out, {his} {hole} gaping and spilling cum."],
  // ── being fucked (my body, my reactions) ──
  fuckin_butt: ["{t} pushes deep into {n}'s ass, each thrust rocking {him} forward.", "{n} moans as {t} pounds {his} ass, deep and slow.", "{t} grips {n}'s hips and fucks {his} ass hard, the slap of skin echoing.", "{n}'s ass clenches around {t} as {he} takes every inch."],
  fuckin_butt_cage: ["{t} fucks {n}'s ass and every thrust milks a string of precum from {his} caged cock.", "{n}'s cage clinks with each thrust while {t} pounds {his} ass, precum dripping from the bars.", "{t} drives into {n}'s ass, rubbing {his} prostate until {his} locked-up cock leaks helplessly."],
  fuckin_butt_free: ["{t} fucks {n}'s ass, {n}'s hard cock bouncing and dripping precum with every thrust.", "{n}'s cock leaks all over {his} belly as {t} pounds {his} prostate."],
  fuckin_vulva: ["{t} thrusts into {n}'s pussy, slick sounds filling the room.", "{n} gasps as {t} fills {his} pussy, hips rocking to meet each thrust.", "{t} fucks {n} deep, {n}'s wetness running down {his} thighs."],
  fuckin_stomach: ["{t} slides into {n}'s throat, {n} gagging around every inch.", "{n} chokes and drools around {t}, eyes watering."],
  fuckout_cock: ["{n} grinds deep into {t} with a groan, {his} cock throbbing and leaking inside.", "{n} fucks into {t} harder, {his} balls tightening with every thrust."],
  fuckout_strap: ["{n} drives the strap-on into {t}, {his} hips snapping forward.", "{n} fucks {t} with the strap-on, steady and deep."],
  // ── orgasms ──
  cum_self_plug: ["{n} arches and cums, the {plug} in {his} ass milking {him} as cum spurts across {his} belly."],
  cum_ruined: ["{n}'s cock twitches and spills a weak, ruined dribble, no relief at all.", "{n} whimpers as the orgasm is ruined, cum dribbling out uselessly."],
  cum_fucked_free: ["{n} cums untouched as {t} pounds {his} prostate, cum spurting over {his} belly.", "{n} shudders and cums hard while {t} keeps fucking {him}, ropes of cum landing across {his} chest."],
  cum_fucked_cage: ["{n} cums while {t} fucks {him}, {his} caged cock spasming and dribbling through the bars."],
  cum_cage_plug: ["{n} cums with a muffled cry, the {plug} milking {him} as cum oozes helplessly from {his} cage.", "The {plug} grinds {n}'s prostate and {his} caged cock dribbles out a ruined orgasm."],
  squirt_plug: ["{n} squirts around the {plug}, slick running out past the base and down {his} thighs.", "{n}'s pussy clamps on the {plug} and gushes, soaking {his} thighs."],
  squirt_fucked: ["{n} clamps down on {t} and cums, squirting around the cock inside {him}.", "{n} cries out and gushes while {t} keeps fucking {him}, soaking them both."],
  // ── toys ──
  toy_leak: ["{n}'s {toy} leaks {kind}, dripping down {his} thighs.", "A slow drizzle of {kind} oozes out around {n}'s {toy}."],
  toy_climax: ["{n}'s {toy} drives {him} over the edge, {his} body locking up in a helpless orgasm.", "{n} cries out as {his} {toy} forces a climax out of {him}."],
});
const more = (k, a) => { LINES[k] = (LINES[k] || []).concat(a); };
more("precum_cage", ["A glistening thread of precum slips through the bars of {n}'s cage and swings from the tip.", "{n}'s caged cock swells against the steel, a wet bead sliding down between the bars.", "Precum pools inside {n}'s cage, trickling out in a slow, helpless drip.", "{n} shifts and the cage clinks; {his} trapped cock leaks a clear string onto {his} thigh."]);
more("precum_free", ["{n}'s hard cock bobs, a long string of precum stretching from the tip as {he} squirms.", "A bead of precum slides down the head of {n}'s cock and drips off.", "{n}'s cock is rock hard and dripping, {his} thighs trembling with need."]);
more("wet_belt", ["{n} rocks {his} hips in {his} belt, slick leaking out around the steel and shining on {his} thighs."]);
more("wet_free", ["{n} squeezes {his} thighs together, but the wetness running down them gives {him} away."]);
more("cum_self", ["{n} arches and cums, thick ropes landing across {his} chest and belly.", "{n} groans as {his} cock jerks and shoots, cum spilling over {his} fingers."]);
more("cum_cage", ["{n}'s caged cock spasms behind the bars, cum dribbling out in a slow, unsatisfying ooze.", "{n} cries out as {he} cums in {his} cage, a messy trickle running down {his} balls."]);
more("squirt", ["{n}'s orgasm hits and {he} squirts hard, spraying {his} thighs and the floor."]);
Object.assign(LINES, {
  gape_fit_tight: ["{n}'s {hole} takes the {plug} easily, snug and sealed around it.", "The {plug} slides into {n}'s {hole} with barely a stretch, held in tight."],
  gape_fit_stretch: ["{n} groans as the {plug} stretches {his} {hole} wide, a deep, full stretch.", "{n}'s {hole} spreads around the {plug}, stretched and stuffed."],
  gape_fit_hard: ["{n}'s {hole} strains around the {plug}, aching as it is forced to open.", "{n} whimpers, {his} {hole} stretched to the limit around the {plug}."],
  gape_fit_hurts: ["{n} cries out as the oversized {plug} forces {his} {hole} open; it hurts.", "The {plug} is far too big for {n}'s {hole}, and {n} shakes, stretched past what {he} can take."],
  gape_ache: ["{n} shifts uncomfortably, {his} {hole} aching around the {plug}.", "The {plug} is too much for {n}'s {hole}; every movement aches."],
  gape_up: ["{n}'s {hole} has been stretched wider; it stays a little looser now.", "{n} feels {his} {hole} give for good, a size roomier than before."],
  gape_out: ["{n}'s {hole} stays stretched open after the {plug} comes out, slowly clenching shut.", "{n}'s {hole} winks open around nothing, gaping where the {plug} was."],
  gape_closed: ["{n}'s {hole} has tightened back up, snug again."],
  gape_idle: ["{n}'s well-used {hole} still gapes slightly, clenching shut a little at a time."],
  gape_idle_leak: ["{n}'s gaping {hole} winks open and shut, cum oozing out of it.", "Cum trickles from {n}'s stretched-out {hole}, which can't quite close."],
  fuckin_butt_tight: ["{t} has to work to push into {n}'s tight ass, {n} gasping as it gives way.", "{n}'s tight ass grips {t} like a vise with every thrust."],
  fuckin_butt_loose: ["{t} slides easily into {n}'s stretched ass, wet sounds filling the room.", "{n}'s loose ass takes {t} to the hilt without a struggle."],
  fuckin_vulva_tight: ["{t} pushes into {n}'s tight pussy, {n} gasping as it gives way.", "{n}'s tight pussy squeezes {t} with every thrust."],
  fuckin_vulva_loose: ["{t} sinks easily into {n}'s stretched pussy, slick sounds filling the room.", "{n}'s loose pussy takes {t} deep without a struggle."],
});
// ── 0.5.0: the act itself ({n} = the one doing it, {t} = the one taking it, {toy} = the toy's name) ──
Object.assign(LINES, {
  act_cock_first: ["{n} lines up behind {t} and slowly pushes {his} cock into {t_his} {hole}.", "{n} presses the head of {his} cock against {t}'s {hole}, then sinks in inch by inch.", "{n} grabs {t}'s hips and slides {his} cock deep into {t_his} {hole} in one long push.", "{n} rubs {his} cock against {t}'s {hole} until it gives, then buries {himself} inside."],
  act_cock: ["{n} keeps fucking {t}'s {hole}, steady and deep.", "{n} rolls {his} hips, cock sliding in and out of {t}'s {hole}.", "{n} works {his} cock into {t}'s {hole} again and again."],
  act_cock_rough: ["{n} slams {his} cock into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} without mercy, hips slapping against {t_him}.", "{n} grips {t} tight and fucks {t_his} {hole} rough and fast.", "{n} picks up the pace, ramming {t}'s {hole} until {t} can barely keep up."],
  act_strap_first: ["{n} buckles {his} strap-on tight and eases it into {t}'s {hole}.", "{n} presses the tip of {his} {toy} to {t}'s {hole} and slowly pegs {t_him}.", "{n} spreads {t} open and pushes {his} {toy} deep into {t_his} {hole}.", "{n} grinds {his} {toy} against {t}'s {hole} until it slips inside."],
  act_strap: ["{n} pegs {t} with long, slow strokes of {his} {toy}.", "{n} rocks {his} hips, the {toy} sliding in and out of {t}'s {hole}.", "{n} keeps {t} stuffed with {his} {toy}, thrusting steadily."],
  act_strap_rough: ["{n} pegs {t} hard, slamming {his} {toy} into {t_his} {hole}.", "{n} fucks {t}'s {hole} fast and rough with {his} {toy}.", "{n} grabs {t} by the hips and drives {his} {toy} in to the base, again and again."],
  act_strap_caged: ["{n}, caged and useless, straps on a {toy} instead and pushes it into {t}'s {hole}.", "{n}'s own cock stays locked away while {he} pegs {t}'s {hole} with a {toy}."],
  act_toy_first: ["{n} presses a {toy} against {t}'s {hole} and slowly works it inside.", "{n} slides the {toy} into {t}'s {hole}, twisting it in deeper.", "{n} teases {t}'s {hole} with the tip of a {toy}, then pushes it in."],
  act_toy: ["{n} fucks {t}'s {hole} with the {toy}, slow and deep.", "{n} pumps the {toy} in and out of {t}'s {hole}.", "{n} twists the {toy} inside {t}'s {hole}, working it around."],
  act_toy_rough: ["{n} rams the {toy} into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} with the {toy} until {t} squirms.", "{n} jackhammers the {toy} into {t}'s {hole} without slowing down."],
  act_tentacle_first: ["A slick tentacle curls up {t}'s thigh and pushes into {t_his} {hole}.", "{n}'s tentacle prods at {t}'s {hole} and wriggles its way inside."],
  act_tentacle: ["The tentacle squirms deep in {t}'s {hole}, pulsing and twisting.", "{n}'s tentacle thrusts in and out of {t}'s {hole}, slick and relentless."],
  act_tentacle_rough: ["The tentacle swells and pounds {t}'s {hole} brutally fast.", "{n}'s tentacle forces itself deeper into {t}'s {hole}, thrashing."],
  act_throat_cock_first: ["{n} holds {t}'s head and slides {his} cock past {t_his} lips and down {t_his} throat.", "{n} pushes {his} cock into {t}'s mouth, all the way to the back of {t_his} throat."],
  act_throat_cock: ["{n} fucks {t}'s mouth, slow and deep.", "{n} slides {his} cock in and out of {t}'s throat."],
  act_throat_cock_rough: ["{n} grips {t}'s hair and fucks {t_his} throat hard, {t} gagging around {him}.", "{n} face-fucks {t} roughly, drool running down {t_his} chin."],
  act_throat_first: ["{n} pushes the {toy} past {t}'s lips and deep into {t_his} throat.", "{n} feeds {t} the {toy} inch by inch until {t} gags."],
  act_throat: ["{n} works the {toy} in and out of {t}'s mouth.", "{n} pushes the {toy} deeper down {t}'s throat."],
  act_throat_rough: ["{n} thrusts the {toy} down {t}'s throat roughly, {t} choking around it."],
  // ── leaking: bare (drip/drip_cage), clothed, belted ──
  drip_clothed: ["A dark wet patch spreads across {n}'s panties as cum seeps out of {his} {hole}.", "{n} shifts uncomfortably; cum is soaking through {his} clothes from {his} used {hole}.", "Cum leaks from {n}'s {hole} into {his} underwear, a sticky trickle running down {his} thigh.", "{n}'s clothes cling wetly between {his} legs as cum keeps oozing out of {him}."],
  drip_belt: ["Cum seeps out around the edges of {n}'s chastity belt and trickles down {his} thighs.", "{n} squirms in {his} belt as cum oozes out past the steel.", "A slow stream of cum leaks from under {n}'s chastity belt, glistening on {his} legs."],
  leak_after: ["{n} clenches, but a warm trickle of cum still escapes {his} {hole} and runs down {his} thigh.", "A thick dribble of fresh cum oozes back out of {n}'s {hole}.", "{n} shifts and cum starts leaking out of {his} freshly filled {hole}.", "{n}'s {hole} twitches, letting a slow string of cum spill out."],
  leak_after_clothed: ["A wet spot blooms on {n}'s clothes as the fresh load starts leaking out of {his} {hole}.", "{n} feels the cum seep out into {his} panties, warm and sticky.", "Cum soaks through {n}'s underwear only moments after {he} was filled."],
  leak_after_belt: ["Fresh cum leaks out around the edges of {n}'s chastity belt.", "{n}'s belt can't hold it all; cum seeps out from under the steel."],
});
// "they squirts" -> "they squirt": verbs after a neutral "they" lose their -s
const THEY_VERBS = { shakes: "shake", squirts: "squirt", cums: "cum", squirms: "squirm", takes: "take", clenches: "clench", moves: "move", groans: "groan", gasps: "gasp", whimpers: "whimper", asks: "ask", needs: "need", wants: "want",
  pegs: "peg", was: "were", feels: "feel", shifts: "shift", is: "are", has: "have", moans: "moan", cries: "cry", arches: "arch", melts: "melt", leans: "lean", pushes: "push", slides: "slide", sighs: "sigh", purrs: "purr", giggles: "giggle", yelps: "yelp", tries: "try", wiggles: "wiggle", winces: "wince", blushes: "blush", grinds: "grind", sinks: "sink", rubs: "rub", relaxes: "relax", owns: "own", means: "mean", gushes: "gush", spurts: "spurt", sits: "sit"
};
const THEY_RE = new RegExp("\\bthey (" + Object.keys(THEY_VERBS).join("|") + ")\\b", "gi");
const RECENT_LINE = new Map();
function variedLine(key, arr) {
  if (arr.length < 2) return arr[0] || "";
  const history = RECENT_LINE.get(key) || [], depth = Math.min(5, arr.length - 1);
  const recent = new Set(history.slice(-depth)), available = arr.map((_, i) => i).filter((i) => !recent.has(i));
  const i = pick(available.length ? available : arr.map((_, j) => j));
  const next = history.concat(i).slice(-depth);
  RECENT_LINE.delete(key); RECENT_LINE.set(key, next);
  if (RECENT_LINE.size > 256) RECENT_LINE.delete(RECENT_LINE.keys().next().value);
  return arr[i];
}
function fixThey(text, pr) {
  if (pr.he !== "they") return text;
  return text.replace(THEY_RE, (m, v) => m.slice(0, 5) + THEY_VERBS[v.toLowerCase()]);
}
function line(key, who, extra) {
  const arr = LINES[key]; if (!arr) return "";
  const C = charOf(who) || P(), pr = pronouns(C), x = extra || {};
  const T = x.t ? charOf(x.t) : null, tp = T ? pronouns(T) : { his: "their", him: "them" };
  const self = { he: "himself", she: "herself", they: "themself" }[pr.he] || "themself";
  const pairKey = key + ":" + (Number(C.MemberNumber) || 0) + ":" + (Number((T && T.MemberNumber) || x.t) || 0);
  return fixThey(variedLine(pairKey, arr).replace(/\{n\}/g, nameOfC(C)).replace(/\{himself\}/g, self)
    .replace(/\{his_cap\}/g, pr.his.charAt(0).toUpperCase() + pr.his.slice(1))
    .replace(/\{his\}/g, pr.his).replace(/\{him\}/g, pr.him).replace(/\{he\}/g, pr.he)
    .replace(/\{t\}/g, T ? nameOfC(T) : x.tName || "someone").replace(/\{t_his\}/g, tp.his).replace(/\{t_him\}/g, tp.him)
    .replace(/\{hole\}/g, x.hole ? pick(HOLE_WORD[x.hole] || [x.hole]) : "hole")
    .replace(/\{amt\}/g, x.ml ? amountSay(x.ml) : "a load").replace(/\{area\}/g, x.area || "body")
    .replace(/\{plug\}/g, x.plug || "plug").replace(/\{toy\}/g, x.toy || "toy").replace(/\{kind\}/g, x.kind || "cum").replace(/\{by\}/g, x.by || "someone").replace(/\{act\}/g, x.act || "play"), pr);
}

// ── 0.34.29: more variety in the busiest pools (appended with more(), so earlier lines keep their places) ──
// NOTE: every cum_in line must contain "cums", "floods" or "empties" — tests/bnb-breed.mjs looks for those words
// to tell a narrated load from a quiet one. New lines avoid "{he} + verb" so they read right for every pronoun.
more("cum_in", ["{n} growls low and cums hard, seed jetting deep into {t}'s {hole} in heavy spurts.", "{n} holds {t_him} close and floods {t}'s {hole}, warming it with rope after rope of cum.", "The last thrust sinks deep and {n} empties {his} balls into {t}'s {hole}, hips locked, breeding {t_him} thoroughly.", "{n} shudders once, twice, and cums again, painting the inside of {t}'s {hole} white."]);
more("cum_on", ["{n} finishes with a groan, cum patterning across {t}'s {area} in thick, hot splatters.", "{n} grips {t_him} and shoots, messy ropes landing on {t_his} {area} and dripping.", "{n} comes over {t}'s {area}, thick ropes of cum hitting skin and sliding down."]);
more("cum_self", ["{n} spills over, ropes of cum hitting {his} own thigh with a wet slap.", "{n} bucks once and holds, cum spurting in heavy jets down {his} stomach.", "{n} groans at the ceiling and cums, twitching as the last drops stretch."]);
more("cum_cage", ["Behind the bars, {n}'s cock shakes and drips; the cage catches everything and gives nothing back.", "{n} grinds hips against the unforgiving steel, cum leaking from the bars in a slow, ruining trickle.", "The cage does its job: {n} comes and gets nothing, thick cum pooling inside the bars."]);
// 0.34.29: climaxing with hands bound — no self-touch claimed (picked in onMyClimax when restrictions() says bound)
more("cum_self_bound", ["{n} cums with {his} hands pinned, hips snapping against the restraints; it spills down {his} belly with nowhere to be caught.", "Bound fast, {n} shudders through {his} orgasm unable to touch a single thing, and just rides it out, shaking.", "{n} comes with a strained groan against the ropes; cum lands on {his} own skin because {his} hands cannot catch any of it.", "The orgasm wracks {n} helplessly; with {his} hands bound there is nothing to hold and nothing to steer it, wave after wave.", "{n} cums hard against the restraints, breath caught, cum splattering {his} thighs while {his} arms stay exactly where they are."]);
more("squirt", ["{n} goes taut with a gasp and gushes, hips lifting off the floor as the first wave hits.", "Warmth floods out of {n} in waves, a puddle spreading beneath {his} hips.", "{n} squeezes {his} thighs together, too late; slick keeps running down {his} legs."]);
more("filled", ["{n} goes quiet and heavy, warmth settling deep in {his} {hole}.", "{n} breathes shallow, slow to believe how full {his} {hole} feels."]);
more("fuckin_butt", ["Each thrust of {t}'s drives a gasp out of {n}; {his} ass clenches and holds.", "{n} bounces on {t}, ass gripped tight, the slap of skin keeping the rhythm.", "{t} pulls almost out and slams back in; {n}'s head falls back and {his} ass takes it."]);
more("fuckin_vulva", ["{n} arches as {t} bottoms out, pussy clenching hard around {t_him}.", "{n} meets each thrust halfway, wet sounds sharpening with every stroke.", "{t} keeps a slow, brutal pace while {n}'s lips slick themselves around {t_him}."]);
more("fuckout_cock", ["{n} fucks into {t} with heavy, deliberate strokes, cock hot and leaking inside.", "{n} grinds slow circles against {t}, balls full and tight, cock straining."]);
more("fuckout_strap", ["{n} pegs {t} with long drags, hips flat against {t_his} backside.", "{n} works the strap-on deep, steady and possessive, never quite letting go."]);
more("precum_cage", ["The cage gleams while {n}'s cock drips behind it, a slow varnish of precum on the bars.", "Precum soaks the hair at the base of {n}'s caged cock, drop by helpless drop."]);
more("precum_free", ["{n}'s cock gleams wet, a clear bead growing at the tip and not falling yet.", "Precum runs down {n}'s shaft in a thin, eager line, soaking more with every twitch."]);
more("drip", ["Every time {n} moves, cum sloshes and escapes from {his} used {hole}.", "A fat drip lands on the floor beside {n}'s thigh; {his} hole keeps betraying {him}."]);
more("leak_after", ["Fresh cum can't stay: it churns inside {n}'s {hole} and starts leaking again at once.", "{n} shifts and the fresh load churning inside {him} finds the way out."]);
more("milked", ["{t} milks {n}'s nipple, rhythm steady, milk running down {t_his} chin.", "Milk flows in a thick stream from {n}'s breast into {t}'s mouth; {t_his} throat works around it."]);

// ── 0.34.29 batch 2: more lines in the plug and toy pools (appended; {plug}/{toy} name the actual item) ──
more("held", ["Cum churns slowly inside {n}, held past the point of comfort by the {plug}.", "{n} shifts, the {plug} holding everything in, belly tight and insistent."]);
more("plug_in", ["The {plug} seats itself with a soft, final pop; {n}'s {hole} gives up on closing around it.", "{n} gasps as the last of the {plug} slides home, every drop trapped deep inside."]);
more("plug_out", ["{n} shudders as the {plug} slides out, {his} {hole} gaping for a second before it remembers."]);
more("toy_climax", ["The {toy} keeps its rhythm through {n}'s orgasm, milking the climax out of {him}, wave after wave."]);
more("toy_squirt", ["Warmth erupts around the base of the {toy}; {n} cries out as {his} thighs soak."]);
more("wet_plug", ["Slick keeps escaping around the {plug}, down {n}'s inner thighs, a slow betrayal."]);
more("cum_self_plug", ["{n} comes around the {plug}, hips stuttering, cum churning inside instead of spilling."]);
more("cum_cage_plug", ["The {plug} grinds {n}'s prostate with every pulse; cum oozes from the cage in a thin, ruined thread."]);
more("squirt_plug", ["Slick floods past the {plug} in waves, soaking {n}'s thighs."]);
more("toy_leak", ["The {toy} keeps leaking, a slow shine spreading beneath {n}."]);
more("toy_buzz", ["The {toy} hums against {n}'s insides, the buzz turning {his} knees weak."]);
more("toy_thrust", ["The {toy} pumps in and out on its own, {n}'s hips jerked along with every stroke."]);
more("toy_inflate", ["{n}'s {toy} swells another size, {his} belly rounding out with a taut, glossy sheen."]);

// ── 0.34.31: narration overhaul — wider pools so the same moment reads many ways. Appended with more() and
// Object.assign so earlier lines keep their places (variedLine remembers indices per pair+key). Rules still hold:
// nothing starts "{he} + verb" (pronoun-safe for he / she / they), and the pools tests assert words on are left
// alone — act_finger/fist/spank, climax_fingers, act_lick_pussy_sweet and the belly lines keep their wording rules
// in 16-moods-actions.js. cum_in keeps its "cums/floods/empties" rule. Mood variants (key_sweet / key_rough) are
// only added for pools the narration actually runs through mkey(), so they get picked up. ──
// ── cum: more ways to finish on the outside, alone, and caged ──
more("cum_on", ["{n} finishes with a grunt, cum patterning in thick ropes across {t}'s {area}.", "{n} keeps {t_him} pinned and shoots, messy seed sliding down {t_his} {area}.", "Warm cum spatters over {t}'s {area}, {n} groaning into the crook of {t_his} neck."]);
more("cum_self", ["{n} comes with a shaky breath, cum dotting {his} own stomach and thighs.", "{n} spurs once and holds it, rope after rope landing on {his} belly.", "{n} shudders through the last drops, cum splashing {his} thighs and dripping off."]);
more("cum_cage", ["{n} cries out as {his} caged cock spasms, cum leaking through the bars in a thin, ruined trickle.", "The cage holds firm: {n} comes and gets nothing, seed pooling hot behind the steel.", "{n} grinds {his} hips against the unforgiving bars and drips, denied all the way through."]);
more("squirt", ["{n} gasps and gushes, slick flooding down {his} thighs in wave after wave.", "Warmth erupts from {n}'s pussy, soaking {his} legs and pooling on the floor beneath {him}.", "{n} buckles as the squirt hits, hips lifting, slick spraying all beneath {him}."]);
// ── being fucked: more body reactions (the pools already split ass / pussy / throat) ──
more("fuckin_butt", ["{n} whimpers as {t} works into {his} ass, every thrust sending a shiver through {him}.", "{n}'s ass clenches and holds around {t}, rocking with each deep stroke.", "{t} sets a brutal pace; {n}'s ass answers with wet, slapping sounds."]);
more("fuckin_vulva", ["{n} moans into {t_his} shoulder as {t} fills {his} pussy and drags back out.", "{n}'s pussy squeezes around {t}, slick running down {his} thighs.", "{t} fucks into {n} deep and {n} meets every stroke with a shaky gasp."]);
// ── the act: more fucking, pegging and throat lines ──
more("act_cock", ["{n} fucks {t}'s {hole} with long, heavy strokes, {his} cock slapping high.", "{n} grips {t_his} ass and drives {his} cock into {t_his} {hole}, deep and rough.", "{n} works {t}'s {hole} into a slick, slopping mess, {his} cock never slowing down."]);
more("act_strap", ["{n} pegs {t} with hard, driving strokes of {his} {toy}.", "{n} keeps {t_him} stuffed, the {toy} slamming home every time.", "{n} rocks {his} hips, the {toy} dragging out then pounding back in."]);
more("act_throat_cock", ["{n} sets a slow pace, {his} cock working {t_his} throat over and over.", "{n} pulls almost out, then sinks {his} cock back down {t_his} throat."]);
more("act_throat", ["{n} keeps the {toy} moving, in and out of {t}'s mouth.", "{n} twists the {toy} deep, holding it at the back of {t_his} throat."]);
// ── how full and how used: more leak, held, filled and stuffed-belly lines ──
more("drip", ["Cum runs down {n}'s thigh in a slow, steady line from {his} worked-over {hole}.", "{n} takes one step and cum follows, dripping from {his} {hole}.", "A fat drop lands and another; {n}'s {hole} can't hold what's inside."]);
more("held", ["The {plug} does its job: nothing escapes, {n}'s belly tight and sloshing.", "{n} bounces lightly on the {plug}, held full and aching and leaking nothing.", "Every drop stays put behind the {plug}; {n} whimpers with the weight of it."]);
more("filled", ["{n} goes soft and heavy, warmth settling deep in {his} {hole}.", "{n} rests a palm on {his} belly, already aware of the weight inside."]);
more("full2", ["{n} shifts and {his} belly sloshes, round and heavy."]);
more("full3", ["{n}'s stuffed belly gurgles audibly, tight and full."]);
more("slosh", ["{n}'s belly sloshes loudly with every move, stuffed with cum."]);
more("leak_after", ["Cum slides back out of {n}'s {hole} almost at once, a warm trickle down {his} leg."]);
// ── mood variants for the climax and body pools the narration runs through mkey() but had none ──
Object.assign(LINES, {
  cum_fucked_free_sweet: ["{n} sighs and comes softly as {t} keeps moving inside {his} prostate.", "{n} melts into a gentle orgasm with {t}'s rhythm, warm spill across {his} belly."],
  cum_fucked_free_rough: ["{n} barks and cums hard while {t} pounds {his} prostate, cum splashing {his} gut.", "{n} is jerked off inside by {t}'s brutal pace, coming helplessly over {his} own stomach."],
  cum_self_plug_sweet: ["{n} comes gently around the {plug}, cum churning warm inside instead of spilling.", "{n} sighs through a soft orgasm, the {plug} holding everything in."],
  cum_self_plug_rough: ["{n} barks and cums around the {plug}, hips stuttering, nothing let go.", "{n} is squeezed off by the {plug}, orgasm wracking {him} with nowhere to spill."],
  fuckin_stomach_sweet: ["{n} takes {t} slowly, eyes wet and gasping soft around {him}.", "{n} whimpers as {t} works {t_his} throat, tender about it."],
  fuckin_stomach_rough: ["{n} gags as {t} hammers {t_his} throat, no pause between the thrusts.", "{n} chokes and drools, fucked down hard with no let-up."],
});

export { HOLE_WORD, LINES, more, THEY_VERBS, THEY_RE, fixThey, line };

