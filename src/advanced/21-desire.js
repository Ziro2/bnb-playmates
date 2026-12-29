import { HOUR, MIN, clamp, now, pick, rnd } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { P, arousal, chastity, hasPenis, hasVagina, me, restrictions } from "../game/02-game-helpers.js";
import { oops, say } from "../interaction/03-talking.js";
import { LINES, line, more } from "../interaction/04-lines.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  DESIRE (0.10): how worked-up you are drives your lines.
//  desire() = arousal meter + hours since you last came + hours locked in chastity, minus a lull after cumming a lot.
//  It gives a tier 0-4 (Calm, Warm, Needy, Desperate, Frantic). The tier picks ambient lines (on a timer that speeds up
//  the needier you are) and how your body reacts when someone touches you.
//  {n} = you, {t} = whoever touches you. Lines never put a verb after {he}, so they read right for every pronoun.
//  Penetration calls desireTouch(giver, "pen") from penLines in 09-room.js; the action table calls it from actionSeen.
//  Want more variety? Add strings to any array below (or push to LINES[key] from anywhere): the keys do the rest.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const DESIRE_NAME = ["Calm", "Warm", "Needy", "Desperate", "Frantic"];
const D_LINES = {
  // ── ambient wanting: want_[cock|pussy|cage|belt]_[tier 1-4] ──
  want_cock_1: ["{n} fidgets, a low warmth settling in that keeps pulling {his} thoughts away.", "{n} catches {himself} staring at nothing, lost in a pleasant, restless heat.", "A slow flush creeps up {n}'s neck as {his} mind wanders somewhere warm.", "{n} shifts {his} weight and bites {his} lip, a little distracted."],
  want_cock_2: ["{n} can't sit still, shifting around as the ache grows.", "{n} lets out a shaky breath, clearly needing more than this.", "Every brush of fabric makes {n} twitch; {his} body is getting impatient.", "{n} squirms, cheeks flushed, eyes flicking hopefully toward anyone nearby."],
  want_cock_3: ["{n} is trembling with need, breath coming in short, desperate bursts.", "{n} whines under {his} breath, so wound up that standing still is hard.", "{n} can barely string a thought together; every bit of {his} focus is on the ache.", "{n} rocks {his} hips helplessly, begging with {his} eyes for someone to take pity."],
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
  // ── how long you've been locked up: lock_[1-4] (1-4 h, 4-12 h, 12-48 h, 48 h+) ──
  lock_1: ["{n} has gotten used to the weight of the lock, but not to the way it keeps {him} on edge.", "An hour or two locked up, and {n} is already catching {himself} thinking about the key.", "{n} taps the lock idly; it's only just sinking in how long this could go.", "The novelty of the chastity is wearing off, replaced by a steady, simmering want."],
  lock_2: ["Hours in chastity have {n} restless and snappish, the want never quite leaving.", "{n} has been locked up so long that every little thing feels like a tease.", "{n} aches in {his} chastity, the day dragging on with that constant need underneath.", "The lock hasn't budged all day, and {n} is starting to bargain with {himself} for relief."],
  lock_3: ["{n} has lost count of the hours locked away, and {his} patience is long gone.", "Day after day in chastity has {n} trembling at the slightest thing, hopelessly pent up.", "{n} is so desperate after all this time locked up that even a stray thought makes {him} shiver.", "{n} is soft-voiced and shaky, worn thin by how long {his} chastity has gone on."],
  lock_4: ["{n} has been locked away so long that need has become {his} whole world.", "After days of denial, {n} is mindless with it, begging for release with every breath.", "Days locked up have {n} so sensitive that everything, even a breeze, feels unbearable.", "{n} is thoroughly broken down by the denial: desperate, dazed, and ready to promise anything."],
  // ── how long since you last came (not locked): wait_[1-3] (3-12 h, 12-36 h, 36 h+) ──
  wait_1: ["It's been a while, and {n} is beginning to feel it, a restless hum under {his} skin.", "{n} realizes how long it's been and shivers, the thought alone warming {him} up.", "{n} is getting a little needy, the hours since the last release catching up with {him}.", "A familiar ache settles in for {n}, a reminder it's been a while."],
  wait_2: ["{n} has been wound up for the better part of a day and it shows, every touch making {him} twitch.", "The longer {n} goes without release, the harder it is to think about anything else.", "{n} is jittery and flushed, so pent up that {his} whole body hums.", "{n} squirms, painfully aware it's been far too long since {his} last release."],
  wait_3: ["{n} has gone so long without release that {his} whole body is on a hair trigger.", "{n} is almost shaking, so pent up that concentrating is hopeless.", "Days without relief have {n} dazed, aching, and begging for anyone to help.", "{n} is overwhelmed by how long it's been, thighs trembling, mind completely fogged."],
  // ── after cumming again and again (2, 3, 4+ in the last hour) ──
  after_2: ["{n} is still catching {his} breath, so sensitive that every little touch makes {him} jump.", "{n} shivers in the afterglow, oversensitive and giggly from that second round.", "{n} melts, boneless and warm, still twitching from the last wave.", "{n} lets out a breathless laugh, flushed and a little dizzy."],
  after_3: ["{n} is trembling, overstimulated, every nerve raw after cumming again and again.", "{n} gasps at the faintest touch, too sensitive to handle more and not wanting it to stop either.", "{n} has gone a bit glassy-eyed, limbs shaking, thoroughly worn out and oversensitive.", "{n} squirms away from every touch, overwhelmed, yet hovering right at the edge again."],
  after_4: ["{n} is completely wrecked, a shivering, overstimulated mess that can barely speak.", "{n} is spent, dazed, and limp, twitching helplessly with every little aftershock.", "After so many, {n} is boneless and trembling, begging for a break and for more in the same breath.", "{n} has been pushed far past the limit, whimpering at every touch, utterly drained."],
  spent: ["{n} lies there in a daze, twitching with aftershocks.", "{n} breathes slowly, still tingling all over, utterly spent.", "{n} flops back, limbs heavy and warm, content in a worn-out haze.", "{n} gives a weak, blissful sigh, too tired to move."],
  // ── reactions to being touched ({t} = who): react_[tier], react_[cage|belt]_[tier] ──
  react_1: ["{n} shivers at {t}'s touch, a pleased little flush rising.", "{n} leans into {t}, breath catching.", "{n} bites {his} lip as {t} touches {him}, warm all over."],
  react_2: ["{n} squirms under {t}'s touch, eager for more.", "{n} lets out a needy little sound as {t} touches {him}.", "{n} arches into {t}, cheeks flushed, not even trying to hide the want."],
  react_3: ["{n} whimpers at {t}'s touch, trembling, so sensitive from the long wait.", "{n} clutches at {t}, begging with {his} eyes for more.", "Every touch from {t} makes {n} shake; {n} is so close to losing it."],
  react_4: ["{n} cries out at {t}'s touch, wound so tight that it's almost too much.", "{n} sobs {t}'s name, shaking and begging, ready to fall apart at any moment.", "{n} clings to {t}, utterly desperate, pleading for release with every shaky breath."],
  react_cage_1: ["{n} gasps as {t} touches {him}, the cage making every sensation feel trapped.", "{n} shivers under {t}'s hands, very aware of the steel keeping it all contained.", "{n} flushes at {t}'s touch, the cage turning every tingle into a tease.", "{n} bites {his} lip as {t} touches {him}, the cage allowing only so much."],
  react_cage_2: ["{n} whines as {t} teases {him}, the cage allowing nothing but frustration.", "{n} squirms under {t}'s touch, pressed hopelessly against the steel.", "{n} lets out a frustrated sigh as {t} touches {him}; the cage swallows every bit of it.", "{n} shifts under {t}'s hands, the steel pinching with every twitch."],
  react_cage_3: ["{n} whimpers, shaking in {his} cage as {t}'s touch winds {him} higher with nowhere to go.", "{n} begs {t} for mercy, locked up tight and trembling.", "{n} whines {t}'s name, hips jerking against the cage, nowhere for the feeling to go.", "{n} trembles under {t}'s touch, each caress winding {him} tighter inside the cage."],
  react_cage_4: ["{n} sobs and pleads for the key as {t}'s touch pushes {him} to the edge of madness.", "{n} is a shaking, desperate mess in {his} cage, every touch from {t} pure torture.", "{n} begs {t} for the key, shaking so hard the cage rattles.", "{n} is a sobbing, helpless wreck in {his} cage, {t}'s touch pushing {him} past all reason."],
  react_belt_1: ["{n} shivers at {t}'s touch, aware of the steel keeping everything out of reach.", "{n} flushes as {t} touches {him}, the belt a firm reminder of the rules.", "{n} sighs at {t}'s touch, the belt turning every tingle into a tease.", "{n} fidgets under {t}'s hands, very aware of the steel in the way."],
  react_belt_2: ["{n} squirms as {t} touches {him}, the belt making it all tantalizingly out of reach.", "{n} huffs and wriggles under {t}'s hands, frustrated by the belt.", "{n} presses into {t}'s touch, the belt giving {him} nothing but frustration.", "{n} lets out a needy whimper as {t} teases {him}, the belt in the way of everything."],
  react_belt_3: ["{n} whines, pressing into {t}'s hands, desperate against the unyielding belt.", "{n} shakes as {t} teases {him}, begging with every breath for the belt to come off.", "{n} clutches at {t}, trembling, the belt keeping every bit of relief out of reach.", "{n} whimpers {t}'s name, grinding against the steel, wishing it would just disappear."],
  react_belt_4: ["{n} pleads with {t}, trembling and wrecked, begging for the belt to come off.", "{n} is shaking and tearful under {t}'s touch, utterly at the mercy of {his} belt.", "{n} sobs and clings to {t}, begging for the key with every shaky breath.", "{n} is frantic under {t}'s hands, the belt turning every touch into sweet torture."],
  // soft touches react even when calm: headpats, kisses and hugs (tier 0-4)
  react_pat_0: ["{n} smiles and leans into {t}'s hand, content.", "{n} closes {his} eyes and hums happily at the headpats.", "{n} beams, soaking up the attention from {t}."],
  react_belly_0: ["{n} relaxes under {t}'s warm hand, content with the gentle belly rub.", "{n} gives a happy sigh and settles into {t}'s soothing touch.", "{n} smiles as {t} rubs slow, comforting circles."],
  react_tickle_0: ["{n} bursts into easy giggles as {t} finds a ticklish spot.", "{n} squirms away with a playful laugh, then edges back toward {t}.", "{n} laughs and tries to catch {t}'s hand before the next tickle."],
  react_foot_0: ["{n} relaxes as {t} gives {his} foot a gentle, soothing massage.", "{n} wiggles {his} toes and smiles at {t}'s careful attention.", "{n} lets out a content sigh as {t} rubs away the tension."],
  react_pat_1: ["{n} melts a little under {t}'s head pats, cheeks warming.", "{n} leans into {t}'s palm, a soft, flustered sound escaping.", "{n} is pleasantly flushed by the gentle pats, a bit too warm."],
  react_pat_2: ["{n} squirms at {t}'s headpats, so on edge that even this feels like too much.", "{n} lets out a needy sigh and nuzzles into {t}'s hand, wanting far more.", "{n} blushes hard under the pats, clearly craving something else entirely."],
  react_pat_3: ["{n} trembles under {t}'s hand; even a headpat sends a shiver through {him}.", "{n} whimpers into {t}'s palm, so wound up that gentle pats feel torturous.", "{n} leans into {t}'s hand with a desperate little whine, begging to be touched properly."],
  react_pat_4: ["{n} nearly breaks down at {t}'s headpats, shaking, desperate for anything more.", "{n} clings to {t}'s hand, whimpering, so wound up that even this much affection is overwhelming.", "{n} dissolves under the headpats, a pleading, shivering mess."],
  react_kiss_0: ["{n} smiles into {t}'s kiss, warm and content.", "{n} kisses {t} back, soft and unhurried.", "{n} hums happily against {t}'s lips."],
  react_kiss_1: ["{n} melts into {t}'s kiss, a flush creeping up {his} cheeks.", "{n} sighs against {t}'s lips, a little breathless.", "{n} kisses {t} back with a shy, warm eagerness."],
  react_kiss_2: ["{n} kisses {t} hungrily, clearly wanting much more than a kiss.", "{n} whimpers into {t}'s mouth, clinging closer.", "{n} presses against {t}, the kiss turning needy and unhurried no more."],
  react_kiss_3: ["{n} trembles into {t}'s kiss, so wound up that it's almost too much.", "{n} gasps against {t}'s lips, pleading without words.", "{n} kisses {t} desperately, hands shaking, aching for more."],
  react_kiss_4: ["{n} comes apart in {t}'s kiss, shaking and desperate for more.", "{n} clings to {t}, sobbing a needy breath between kisses.", "{n} melts completely against {t}, a pleading, trembling mess."],
  react_hug_0: ["{n} sinks into {t}'s hug with a happy sigh.", "{n} hugs {t} back, content and warm.", "{n} nuzzles into {t}'s shoulder, smiling."],
  react_hug_1: ["{n} melts into {t}'s arms, cheeks warming.", "{n} holds on to {t} a little longer than usual, flushed.", "{n} leans into the hug, breath catching softly."],
  react_hug_2: ["{n} presses close to {t}, squirming, wanting a lot more than a hug.", "{n} clings to {t}, a restless sigh escaping.", "{n} burrows into {t}'s arms, flushed and fidgety."],
  react_hug_3: ["{n} trembles in {t}'s arms, so wound up that even a hug feels like too much.", "{n} whimpers against {t}'s shoulder, holding on tight.", "{n} shakes in the hug, begging quietly to be touched properly."],
  react_hug_4: ["{n} nearly collapses into {t}'s arms, shaking and desperate.", "{n} clings to {t}, sobbing a needy breath into {t_his} shoulder.", "{n} dissolves into the hug, a trembling, pleading mess."],
  // sex acts: react_[oral|pen|spank]_[tier 1-4]
  react_oral_1: ["{n} sighs happily as {t}'s mouth gets to work, warm and relaxed.", "{n} lets out a soft breath as {t} focuses on {him}, relaxed and warm.", "{n} settles back with a pleased hum under {t}'s attention."],
  react_oral_2: ["{n} squirms and whimpers as {t} teases {him} with {t_his} mouth, hips shifting eagerly.", "{n} gasps, fingers curling, trying not to rush {t}.", "{n} lets out a needy moan, hips rolling toward {t}'s mouth."],
  react_oral_3: ["{n} shakes as {t}'s mouth works {him}, so sensitive that every flick is torture and bliss.", "{n} whines {t}'s name, thighs trembling, begging {t_him} not to stop.", "{n} grips the nearest thing and cries out, so close it hurts."],
  react_oral_4: ["{n} is shaking apart under {t}'s mouth, begging, nearly sobbing, so close that everything blurs.", "{n} cries out, gripping anything in reach, completely lost to {t}'s attention.", "{n} babbles pleas to {t}, wound so tight that one more touch could end it."],
  react_pen_1: ["{n} sighs and sinks into the rhythm with {t}, warm and willing.", "{n} lets out a low, content breath as {t} sets the pace.", "{n} moves along with {t}, flushed and relaxed."],
  react_pen_2: ["{n} gasps, moving along with {t}, wanting more with every motion.", "{n} shifts eagerly with {t}, breath coming a little faster.", "{n} clings to {t}, a needy whimper escaping with every move."],
  react_pen_3: ["{n} cries out, trembling, every movement from {t} pushing {him} higher.", "{n} whines breathlessly, gripping {t} as the pace builds.", "{n} shakes with every motion, so sensitive it's almost too much."],
  react_pen_4: ["{n} is shaking and breathless, so desperate that {t} has {him} hanging by a thread.", "{n} gasps and trembles, barely holding onto {himself} as {t} pushes {him} right to the edge.", "{n} sobs {t}'s name, wound up so tight that {his} whole body is begging."],
  react_spank_1: ["{n} yelps and flushes at {t}'s spanking, not entirely displeased.", "{n} squirms a little at the sting from {t}, cheeks warming.", "{n} bites {his} lip at the smack, a flush spreading."],
  react_spank_2: ["{n} squirms under {t}'s hand, wiggling for more despite the sting.", "{n} gasps softly, shifting {his} hips right back into {t}'s hand.", "{n} whines at the smack, eager and flushed."],
  react_spank_3: ["{n} whimpers at each smack from {t}, the sting blurring into a need that makes {him} shake.", "{n} shivers and whines, caught between the sting and how badly {his} body wants more.", "{n} cries out at each smack, tears pricking, trembling for more."],
  react_spank_4: ["{n} is a quivering mess under {t}'s hand, begging for more through tears and gasps.", "{n} sobs and shivers with every strike from {t}, completely overwhelmed.", "{n} is wrecked by the spanking, pleading and shaking, needing so much more."],
  // Extra action reactions: these are gated by the same wearer consent path and cooldown as the core reactions.
  react_hand_1: ["{n} catches {t}'s hand and leans into the touch, cheeks warm.", "{n} gives a small, pleased shiver as {t}'s hand wanders.", "{n} relaxes into {t}'s touch, a quiet smile crossing {his} face."],
  react_hand_2: ["{n} squirms at {t}'s hand, then edges closer for more.", "{n} lets out a breathy little sound as {t} keeps touching {him}.", "{n}'s breath hitches; that hand is making it hard to think."],
  react_hand_3: ["{n} trembles under {t}'s hand, suddenly sensitive everywhere.", "{n} grips {t}'s wrist, asking for more without quite finding the words.", "{n} squirms and gasps, struggling to keep still for {t}."],
  react_hand_4: ["{n} clings to {t}, shaking as every touch lands too intensely.", "{n} can only whimper as {t}'s hand keeps {him} on edge.", "{n} presses close to {t}, overwhelmed and begging for relief."],
  react_fingers_1: ["{n} tenses for a moment, then slowly relaxes around {t}'s touch.", "{n} gives a quiet, surprised gasp as {t} explores carefully.", "{n} watches {t} closely, then nods for {t} to continue."],
  react_fingers_2: ["{n} squirms and catches {t}'s shoulder, wanting the touch to continue.", "{n} gasps at {t}'s fingers, hips shifting restlessly.", "{n} tries to stay still, but keeps leaning into {t}."],
  react_fingers_3: ["{n} shudders at each movement, breath breaking into needy little gasps.", "{n} clutches {t}, trembling as the sensation builds.", "{n} lets out a shaky whine, too sensitive to hide how much {t} affects {him}."],
  react_fingers_4: ["{n} shakes in {t}'s arms, overwhelmed by every careful movement.", "{n} can barely speak, only clinging to {t} and pleading for release.", "{n} trembles hard, caught between wanting more and needing a moment."],
  react_breasts_1: ["{n} leans into {t}'s hands, enjoying the gentle attention.", "{n} blushes as {t} explores, a pleased hum escaping.", "{n} smiles shyly and lets {t} take {his} time."],
  react_breasts_2: ["{n} arches into {t}'s touch, breathing a little faster.", "{n} squirms as {t}'s hands linger, wanting them to stay.", "{n} gives a needy sigh and presses closer to {t}."],
  react_breasts_3: ["{n} shivers under {t}'s hands, every brush sending a flutter through {him}.", "{n} gasps and clutches {t}, flushed and trembling.", "{n} tries to hold still, but {t}'s touch keeps drawing a soft whimper."],
  react_breasts_4: ["{n} trembles against {t}, breathless and overwhelmed by the attention.", "{n} clings to {t}, shaking as every touch turns overwhelming.", "{n} is left quivering in {t}'s hands, desperate for a pause or more."],
  react_nipples_1: ["{n} gives a small, startled gasp at {t}'s touch, then relaxes.", "{n} flushes and lets {t} explore gently.", "{n} shivers at the attention and leans toward {t}."],
  react_nipples_2: ["{n} squirms as {t} keeps teasing, a breathless laugh escaping.", "{n} gasps and arches into {t}'s hand.", "{n} presses closer, visibly affected by {t}'s attention."],
  react_nipples_3: ["{n} trembles and catches {t}'s arm, breath catching at each touch.", "{n} whimpers softly, flushed and unusually sensitive.", "{n} shudders under {t}'s attention, unable to keep still."],
  react_nipples_4: ["{n} shakes against {t}, every little touch hitting far too hard.", "{n} clings to {t}, caught in a breathless, trembling haze.", "{n} gasps for a moment to breathe, then pulls {t} close again."],
  react_belly_1: ["{n} relaxes as {t} rubs {his} belly, warm and content.", "{n} gives a happy sigh and settles under {t}'s hand.", "{n} leans into the slow, soothing circles."],
  react_belly_2: ["{n} squirms as {t} rubs {his} belly, smiling at the attention.", "{n} giggles and shifts under {t}'s wandering hand.", "{n} catches {t}'s hand and keeps it resting on {his} tummy."],
  react_belly_3: ["{n} shivers at {t}'s touch, suddenly aware of every slow circle.", "{n} lets out a needy little sigh and presses into {t}'s palm.", "{n} trembles softly, the gentle rub feeling surprisingly intense."],
  react_belly_4: ["{n} holds {t}'s hand in place, overwhelmed but unwilling to let go.", "{n} trembles under the gentle touch, needing a moment to collect {himself}.", "{n} curls toward {t}, breathless from a simple, soothing rub."],
  react_tickle_1: ["{n} giggles and squirms away from {t}'s tickling fingers.", "{n} catches {t}'s hand, laughing and trying to guess the next spot.", "{n} kicks lightly and laughs as {t} finds a ticklish place."],
  react_tickle_2: ["{n} twists and laughs, trying to escape {t}'s playful fingers.", "{n} squeals and grabs {t}, still giggling too hard to protest coherently.", "{n} squirms helplessly, laughter breaking into breathless gasps."],
  react_tickle_3: ["{n} laughs until {his} sides ache, then begs {t} for a tiny pause.", "{n} twists away from {t}, breathless and helpless with laughter.", "{n} gasps between giggles, trying to catch {t}'s hands."],
  react_tickle_4: ["{n} is laughing and shaking, finally catching {t}'s hands to ask for a breather.", "{n} curls up against {t}, breathless from the tickling.", "{n} clings to {t}, still giggling as {his} body tries to settle."],
  react_foot_1: ["{n} relaxes as {t} warms {his} foot between gentle hands.", "{n} wiggles {his} toes and smiles at {t}'s attention.", "{n} gives a pleased sigh as {t} massages {his} foot."],
  react_foot_2: ["{n} squirms as {t} works along {his} sole, toes flexing.", "{n} laughs softly and tries not to pull {his} foot away.", "{n} shivers at the attention and lets {t} continue."],
  react_foot_3: ["{n} jolts as {t} finds a sensitive spot, then melts back into the massage.", "{n} squirms and grips {t}, breath catching at each stroke.", "{n} lets out a shaky laugh, foot twitching in {t}'s hands."],
  react_foot_4: ["{n} shakes with a breathless laugh, overwhelmed by {t}'s attention.", "{n} curls {his} toes and clings to {t}, needing a moment.", "{n} gasps and laughs, asking {t} to slow down before leaning back in."],
  react_step_1: ["{n} glances at {t}, then relaxes under the careful pressure.", "{n} braces {himself} and gives {t} a small nod to continue.", "{n} shifts to get comfortable beneath {t}'s steady foot."],
  react_step_2: ["{n} squirms under {t}'s weight, a surprised gasp escaping.", "{n} grips the nearest support and adjusts beneath {t}'s foot.", "{n} arches slightly, reacting to the firm pressure."],
  react_step_3: ["{n} winces and gasps, the pressure catching {him} off guard.", "{n} trembles beneath {t}, asking for a moment to adjust.", "{n} grips {t}'s ankle, breath shaky as the pressure builds."],
  react_step_4: ["{n} shakes beneath {t} and clearly needs a pause to catch {his} breath.", "{n} gasps and signals for {t} to ease up, still trembling.", "{n} clings to {t}, overwhelmed by the sustained pressure."],
  // Occasional extra ambient heat beats; ordinary desire timing stays unchanged.
  flare_cock: ["A sudden warmth curls through {n}, leaving {him} distracted and restless.", "{n} catches {himself} shifting, heat gathering low and hard to ignore.", "A stray thought sends a quick flush through {n}; {his} attention wanders again."],
  flare_pussy: ["A little rush of warmth rolls through {n}, bringing a restless shiver.", "{n}'s thoughts drift and a sudden flush follows, leaving {him} fidgety.", "A spark of heat catches {n} off guard, and {his} thighs press together."],
  flare_cage: ["A sudden wave of heat makes {n} acutely aware of the cage holding {him} in place.", "{n} shifts as a warm pulse meets the unyielding steel, frustration rising with it.", "A stray thought sends a shiver through {n}; the cage makes the feeling linger."],
  flare_belt: ["A sudden warmth spreads beneath {n}'s belt, leaving {him} restless.", "{n} shifts as heat gathers under the steel, the belt a firm reminder of the rules.", "A warm pulse catches {n} off guard, and the belt keeps {him} from doing much about it."],
};
for (const [k, v] of Object.entries(D_LINES)) more(k, v);

// ── 0.34.29: more variety in the ambient "wanting" pools (appended, so earlier lines keep their places) ──
more("want_cock_1", ["{n} hums some tune without noticing, the warmth underneath the hum slowly growing.", "{n} catches {himself} biting {his} lip, the day's thoughts all sliding toward warmer ones."]);
more("want_cock_2", ["{n} is too warm and too still; the two do not agree for long.", "A slow pulse of need moves through {n}, and {he} goes quiet thinking about it."]);
more("want_cock_3", ["{n} is shaking now, need outweighing reason every which way.", "Every breath {n} takes shivers; the ache has {his} whole body listening for someone to help."]);
more("want_cock_4", ["{n} is beyond pretense, begging the air itself for relief.", "Need has {n} glowing and desperate, promises forming that {he} does not care who hears."]);
more("want_pussy_1", ["A soft, warm restlessness settles in {n}, low and patient and impossible to ignore.", "{n} smooths {his} clothes with sudden, unnecessary care, flushed and aware of too much."]);
more("want_pussy_2", ["{n} cannot settle; the warmth keeps building and {his} thoughts keep agreeing with it.", "A helpless little sound escapes {n}; {his} body has started asking loudly for attention."]);
more("want_pussy_3", ["{n} is a live wire of need, every shift of {his} hips a small question with an eager answer.", "The hunger between {n}'s legs has {him} seeing in warm pulses, wanting badly."]);
more("want_pussy_4", ["{n} is shaking, openly needing, past the point where hiding it would matter.", "One more touch and {n} knows {he} will come apart; until then {he} can only tremble and wait."]);
// ── 0.34.29: bound hands ──
// Lines about touching the cage or belt only make sense when the hands are free. When they are not (restraint
// items, a hogtie-style pose — see restrictions() in 02-game-helpers.js), these "_bound" variants narrate the
// straining instead. desireTick picks them automatically; /pm bound shows what the script detects.
more("want_cage_bound_1", ["With {his} hands bound behind {him}, {n} can do nothing but squirm; the cage stays exactly where the restraints put it.", "{n} shifts as far as the ropes allow, the cage grinding at exactly the wrong moments and nowhere {he} can reach to adjust it.", "Bound fast, {n} can only rock slowly and let the cage remind {him} of the rules, one helpless shift at a time.", "{n} leans toward {his} cage as far as the restraints allow, then stops; there is no angle that helps."]);
more("want_cage_bound_2", ["The ache builds and {n} cannot scratch it, cannot adjust the cage, cannot even touch {himself}; all {he} can do is writhe.", "{n} bucks faintly against the restraints; the cage pinches at exactly the wrong moment and there is nowhere to put it.", "Every spasm of need finds the cage unyielding and {n}'s hands nowhere near it.", "Tied solid, {n} grits {his} teeth; the cage is a cruel joke {he} cannot reach."]);
more("want_cage_bound_3", ["{n} whimpers and strains against the restraints, cage and ropes teasing at once.", "With nowhere to touch and nothing to ease the pressure, {n} shakes; the cage rubs raw where {he} cannot even check.", "{n} begs through the frustration, body arching toward a cage {his} bound hands cannot reach.", "Tight restraints and a tighter cage: {n} trembles, unable to do one single thing about it."]);
more("want_cage_bound_4", ["{n} sobs against the restraints, shaking; cage and ropes both say no to everything {he} wants.", "Bound and locked, {n} comes apart, begging anyone nearby to deal with both locks at once.", "{n} cannot touch, cannot struggle free, cannot catch a breath; the cage has {him} exactly where it wants.", "Frantic under the restraints, {n} makes small, helpless sounds; the cage grinds with every shift {he} cannot control."]);
more("want_belt_bound_1", ["{n} shifts in {his} belt, hands bound, the steel every bit as maddening and nowhere closer to giving.", "With {his} wrists tied, {n} can only rock against the belt and let the flush spread.", "{n} strains toward the belt for half a second, then remembers the ropes. It does not help.", "The belt sits firm and {n}'s hands are nowhere near it; {he} might as well be bolted in place."]);
more("want_belt_bound_2", ["The want builds under the belt and {n} cannot grind back, cannot touch, cannot fix one thing.", "{n} whines softly, bucking a little against the restraints; the belt does not move.", "Every shift of {his} hips only presses new creases into the ropes; the belt offers no mercy.", "Bound hands, locked belt, and a body that keeps asking for a relief neither of them will give."]);
more("want_belt_bound_3", ["{n} trembles in {his} belt, straining against the restraints with nowhere for it to go.", "{n} begs, small and shaky, aware that not one thing about {his} situation is under {his} control.", "The belt pinches with every desperate squirm; {n}'s bound hands dangle, useless.", "{n} shakes against the steel, ropes biting, need climbing, and nothing about it is fixable."]);
more("want_belt_bound_4", ["{n} is wrecked in {his} belt, weeping and straining against restraints that only hold {him} tighter.", "Locked, bound and shaking, {n} can only beg — for the key, for the ropes, for mercy of some kind.", "{n} is past pretending: a trembling, bound mess, belt and ropes smug and unyielding.", "Every pleading breath makes the belt creak; {n}'s bound hands shake, and nothing changes."]);
more("lock_1_bound", ["An hour or two locked up with {his} hands tied, and {n} is already learning how little {he} can do about it.", "The lock is new; the restraints are not forgiving. {n} keeps forgetting {his} hands are not free.", "A couple of hours in, {n} starts to reach for the lock and stops. The ropes win that one.", "The novelty has not worn off, but {n} cannot even tap the lock to feel it; it just hangs there, out of reach."]);
more("want_pussy_bound_2", ["{n} squirms, thighs pressing together, hands hopelessly bound out of reach of any relief.", "The ache between {n}'s legs grows and {he} cannot fan, cannot touch, cannot so much as scratch; {he} just glares at {his} wrists.", "{n} bites {his} lip; the warmth keeps building with nowhere for it to go."]);

// ── 0.34.29 batch 2: more lines in every reaction pool — the receiver's own body answering being touched ──
// Rules for these and every new line: a react line always names {n} (tests filter on the reactor's name),
// no "{he} + verb" constructions (pronoun-safe for they/them players), and the tickle / foot / step pools keep
// their action words so asserted wording rules can never pick a silent variant. Appended: earlier lines keep
// their indices.
more("react_1", ["{n} leans into {t}'s touch, a pleased little sound escaping.", "Everywhere {t} lands, {n} warms a shade more, eyes drifting shut.", "{n} melts under {t}'s hand, a slow shiver running the whole length of {him}."]);
more("react_2", ["{n} cannot settle under {t}'s hands, hips rolling with a mind of {his} own.", "A breathless little whine escapes {n} as {t} keeps {him} waiting.", "{n} goes eager and fidgety, chasing every place {t} touches not to stop."]);
more("react_3", ["{n} trembles wherever {t} lands, wound so tight that even this is almost too much.", "Each touch from {t} stacks on the last; {n} shakes, breath coming in short, desperate pulls."]);
more("react_4", ["{n} comes apart at the slightest touch, sobbing and shaking, already past the edge.", "There is nothing left in {n} but need; {t}'s touch wrings broken pleas out of {him}."]);
more("react_cage_1", ["{n} flushes under {t}'s touch, every tingle trapped along with the ache inside the cage.", "{n} leans in as far as the steel allows, chasing the warmth {t} offers."]);
more("react_cage_2", ["{n} whines and rocks toward {t}'s hands, the cage refusing to give an inch.", "Each touch builds and stays built; {n} shivers in the cage with nowhere for it to go."]);
more("react_cage_3", ["{n} jerks {his} hips against the bars, begging in words that never quite arrive.", "{n} trembles, steel and need alike, every caress from {t} winding the spring tighter."]);
more("react_cage_4", ["{n} sobs against the cage, pleading through every breath as {t}'s touch pushes past all reason.", "Locked, rattling, wrecked: {n} can only shake and beg while {t} keeps {him} right at the edge."]);
more("react_belt_1", ["{n} sighs under {t}'s hands, aware of the belt and of exactly how little it gives.", "{n} goes pliant and warm, the steel a firm, humbling counterpoint to the touch."]);
more("react_belt_2", ["{n} squirms toward {t}, the belt teasing with how close relief looks and never being.", "A needy little sound escapes {n}; the belt keeps its rules while {t}'s hands keep asking."]);
more("react_belt_3", ["{n} presses into {t}'s touch, trembling, the belt an unmovable wall between {him} and mercy.", "Every stroke of {t}'s hand winds {n} tighter against the unyielding steel."]);
more("react_belt_4", ["{n} is shaking and pleading, belt and rules equally indifferent to {his} need.", "Tears and desperate sounds: {n} comes apart under {t}'s hands with the belt still smugly locked."]);
more("react_pat_0", ["{n} hums softly under the pats, shoulders melting.", "{n} nuzzles {t}'s palm, eyes drifting shut, completely content."]);
more("react_pat_1", ["{n} goes pink under {t}'s palm, the pats landing straight to {his} heart.", "{n} leans hard into the hand, a happy little sigh escaping."]);
more("react_pat_2", ["{n} squirms, half hiding and half leaning in, the pats asking for more than hands can give.", "{n} melts under {t}'s palm, a restless, flushed sigh following it."]);
more("react_pat_3", ["{n} shivers under the gentle pats, so tight with need that kindness nearly breaks {him}.", "A shaky breath escapes {n}; even headpats send a jolt straight through."]);
more("react_pat_4", ["{n} dissolves at {t}'s palm, tears and trembles, needing everything and nothing at once.", "{n} clings to the hand that pats, shaking, unable to say any of it properly."]);
more("react_kiss_0", ["{n} smiles against {t}'s lips, warm and slow.", "{n} tilts into the kiss, content in a way that is hard to hide."]);
more("react_kiss_1", ["{n} goes breathless at the kiss, hands finding {t}'s shoulders.", "A soft, flustered sigh is all {n} manages as the kiss breaks."]);
more("react_kiss_2", ["{n} kisses {t} back with no subtlety at all, already wanting more.", "{n} clings to the kiss, hips shifting, warmth building everywhere."]);
more("react_kiss_3", ["{n} trembles against {t}'s mouth, the kiss turning into something close to desperate.", "A broken little gasp escapes {n} mid-kiss, shaking, so close to the edge already."]);
more("react_kiss_4", ["{n} pours into the kiss, trembling, pleading without a single word.", "The kiss tips {n} over into tears and shaking; nothing else matters now."]);
more("react_hug_0", ["{n} wraps {t} up in a hug, happy and boneless.", "{n} rests {his} chin on {t}'s shoulder, sighing contentedly."]);
more("react_hug_1", ["{n} holds the hug a beat too long, flushed and not apologizing.", "{n} burrows into {t}'s neck, a happy, flustered hum in {his} chest."]);
more("react_hug_2", ["{n} clings and squirms, the hug nowhere near enough for how {his} body feels.", "{n} presses close and does not let go, a restless heat radiating off {him}."]);
more("react_hug_3", ["{n} shakes in the hug, wound so tight that comfort is almost too much.", "A muffled, needy whine escapes {n} into {t}'s shoulder."]);
more("react_hug_4", ["{n} collapses into the hug, sobbing, clutching like the arms are the only solid thing left.", "{n} trembles against {t}, pleading softly into {t_his} shoulder, undone."]);
more("react_belly_0", ["{n} sighs as {t}'s hand circles {his} belly, all the tension draining out.", "{n} goes pliant under the rub, a happy, drowsy sound in {his} throat."]);
more("react_belly_1", ["{n} smiles at {t}'s warm palm, belly soft and content under it.", "{n} leans into the rub, chasing the circles with a slow roll of {his} hips."]);
more("react_belly_2", ["{n} giggles softly as {t}'s hand wanders, squirming just a little.", "{n} catches at the touch, not to stop it, only because it aches to be continued."]);
more("react_belly_3", ["{n} shivers at every slow circle, suddenly aware of how good the rub feels.", "A needy sigh escapes {n}; the simple rub is turning into too much."]);
more("react_belly_4", ["{n} trembles under {t}'s hand, overwhelmed by gentleness, unable to ask for it to stop.", "{n} curls toward the warmth, breathless from a handful of soothing circles."]);
more("react_tickle_0", ["{n} squeals and squirms, the tickle catching {him} completely off guard.", "{n} dissolves into giggles, trying and failing to keep still."]);
more("react_tickle_1", ["{n} wriggles from the tickling, laughing, already half-surrendering.", "A bright, helpless giggle escapes {n} as {t}'s fingers find the spot again."]);
more("react_tickle_2", ["{n} squirms hard, laughter breaking into gasps, nowhere to escape to.", "{n} twists and giggles, begging between breathless bursts for mercy that never comes."]);
more("react_tickle_3", ["{n} laughs until {his} sides ache, squirming helplessly under {t}'s fingers.", "Tears of laughter shine on {n}'s cheeks; the tickle has {him} entirely wrecked."]);
more("react_tickle_4", ["{n} collapses into giggles and trembling, finally still only when {t} pauses.", "Breathless and squirming, {n} cannot string a single word together."]);
more("react_foot_0", ["{n} sighs as {t}'s thumbs work along {his} sole.", "{n} wiggles {his} toes, loosening under the slow, careful massage."]);
more("react_foot_1", ["{n} melts into the foot massage, toes curling, pleased.", "A contented hum escapes {n} as {t} kneads the ache out of {his} arch."]);
more("react_foot_2", ["{n} squirms, laughing softly, far more sensitive down there than expected.", "{n} bites {his} lip as the massage finds that spot and keeps it."]);
more("react_foot_3", ["{n} jolts and shivers at every stroke, the footplay running straight on {his} nerves.", "A shaky, breathless laugh escapes {n}; too sensitive, and not wanting it to stop."]);
more("react_foot_4", ["{n} curls {his} toes and trembles, overwhelmed by the attention on {his} feet.", "{n} gasps and laughs, pleading for a pause that {t} may or may not grant."]);
more("react_oral_1", ["{n} goes loose and warm under {t}'s mouth, already half-melted.", "A pleased hum starts in {n}'s chest as {t} settles in to work."]);
more("react_oral_2", ["{n} writhes, hips lifting to meet {t}'s mouth, breath coming faster.", "{n}'s fingers find {t_his} hair, holding on through a growing, needy tremble."]);
more("react_oral_3", ["{n} shakes, every flick of {t}'s tongue landing like a spark on a raw wire.", "A broken whine escapes {n}; {t}'s mouth has {him} right at the edge and climbing."]);
more("react_oral_4", ["{n} sobs and shakes under {t}'s attention, one more flick would finish {him}.", "{n} cannot hold on; {t}'s mouth is the whole world and the edge is right there."]);
more("react_pen_1", ["{n} sinks into the rhythm, warm and pliant under {t}'s pace.", "A low, pleased sound escapes {n} as {t} finds the groove."]);
more("react_pen_2", ["{n} meets every thrust halfway, need overriding manners by the stroke.", "{n}'s nails scratch light lines down {t_his} back, hips rolling to match."]);
more("react_pen_3", ["{n} cries out with each drive of {t}'s hips, trembling on a knife's edge.", "Every move stacks up inside {n}; {his} breath comes in short, desperate snaps."]);
more("react_pen_4", ["{n} clings to {t}, wrecked, one thrust from falling over the edge.", "{n} sobs {t}'s name, every nerve screaming, hanging by a thread on {t}'s rhythm."]);
more("react_spank_1", ["{n} flushes at the sting of {t}'s hand, more pleased than pained.", "A small yelp escapes {n} at the first smack, then stillness, waiting for more."]);
more("react_spank_2", ["{n} squirms, the sting blooming hot, hips rocking back toward {t}'s hand.", "Each smack lands and {n} shivers, wanting the next before the first has faded."]);
more("react_spank_3", ["{n} whimpers through the smacks, the sting blurring into something {his} body demands.", "Tears prick at {n}'s eyes as {t}'s hand keeps its rhythm; trembling, caught between ouch and need."]);
more("react_spank_4", ["{n} is a sobbing, shaking mess under {t}'s hand, burning and begging at once.", "Every crack of {t}'s palm wrings a cry out of {n}, overwhelmed past sense."]);
more("react_hand_1", ["{n} goes quiet under {t}'s hand, listening to how good it feels.", "{n} relaxes into the touch, a small, surprised sigh escaping."]);
more("react_hand_2", ["{n} squirms, the wandering hand making it hard to think straight.", "A breathless sound escapes {n}; {t}'s hand knows exactly where to linger."]);
more("react_hand_3", ["{n} trembles under {t}'s palm, every brush of fingers landing like a spark.", "{n} cannot hold still; the touch is too much and not enough at the same time."]);
more("react_hand_4", ["{n} shakes, overwhelmed, clinging to the wrist that keeps touching.", "{n} has no composure left; {t}'s hand wrecks {him} completely."]);
more("react_fingers_1", ["{n} stills, then yields, breathing through the first careful touches.", "A surprised little gasp escapes {n} as {t}'s fingers settle in."]);
more("react_fingers_2", ["{n} shifts along {t}'s fingers, wanting the rhythm to keep going.", "Every careful movement draws a shaky breath out of {n}."]);
more("react_fingers_3", ["{n} shudders, clenching around {t}'s touch, way past comfortable into desperate.", "A needy whine escapes {n}; the fingers have {him} strung tight and shaking."]);
more("react_fingers_4", ["{n} shakes, overwhelmed, unable to decide between more and a moment.", "Pleas spill out of {n} with every movement, voice gone, knees weak."]);
more("react_breasts_1", ["{n} shivers as {t}'s hands settle over {his} chest, surprised by how it lands.", "A soft, pleased sound escapes {n}; the attention is gentler than expected."]);
more("react_breasts_2", ["{n} arches into the touch, breath picking up, already flushed.", "{n} goes warm and restless under {t}'s exploring hands."]);
more("react_breasts_3", ["{n} gasps, every brush of {t}'s thumbs sending a jolt straight through.", "{n} trembles, unable to look away while {t} keeps {him} breathless."]);
more("react_breasts_4", ["{n} shakes under the attention, oversensitive to the point of tears.", "A broken plea escapes {n}; every touch lands far past the point of okay."]);
more("react_nipples_1", ["{n} gives a small, startled gasp, then goes pliant under {t}'s touch.", "A flush spreads at the attention; {n} lets {t} take {his} time."]);
more("react_nipples_2", ["{n} squirms, a breathless laugh caught somewhere between a giggle and a gasp.", "Each tease of {t}'s fingers pulls a needy little shiver through {n}."]);
more("react_nipples_3", ["{n} trembles, hand gripping {t_his} arm, far too sensitive to bear the teasing.", "A whine escapes {n} with every twist; the nipple play winds {him} up fast."]);
more("react_nipples_4", ["{n} shakes, breathless, past the point where teasing is survivable.", "Tears gather at {n}'s eyes; the little touches have {him} quivering past all defense."]);
more("react_step_1", ["{n} settles beneath {t}'s steady foot, breathing through the surprise.", "A small, surprised sound escapes {n} as the pressure settles in."]);
more("react_step_2", ["{n} gasps and squirms slightly under the unexpected weight, adjusting.", "{n} braces, then yields to the firm pressure, flush creeping up."]);
more("react_step_3", ["{n} winces, a sharp breath caught as {t}'s foot presses a little deeper.", "{n} trembles beneath {t}, the sustained weight asking too much all at once."]);
more("react_step_4", ["{n} shakes, clearly needing a moment beneath {t}, voice thin with overwhelm.", "A strained gasp escapes {n}; the steady weight has {him} breathless and past protest."]);
// aftercare gets its own reactions too (new pools; care is not in SOFT, so these fire from tier 1 up)
more("react_aftercare_1", ["{n} leans into {t}'s care, a soft sound of surprise at how good it feels.", "{n} goes quiet and pliant under the gentle attention, shoulders dropping."]);
more("react_aftercare_2", ["{n} melts into {t}'s arms, the care landing straight to {his} core.", "{n} nuzzles into {t}'s touch, flushed and impossibly soft."]);
more("react_aftercare_3", ["{n} trembles despite the gentleness, still too wound up to settle.", "{n} clings to {t}, breathing shakily, the aftercare the first solid thing all day."]);
more("react_aftercare_4", ["{n} comes apart quietly in {t}'s arms, tears and trembles, too wrecked to speak.", "{n} holds on like the arms are the only thing keeping {him} upright."]);

// ── 0.34.34: bound-hand react variants — a character whose hands are tied never narrates grabbing,
// clutching, catching or clinging. desireTouch swaps each react key to its "_bound" pool when that
// pool exists (same pattern as the ambient want_/lock_ swap in desireTick). Every line names {n},
// avoids "{he} + verb", and the tickle / foot / step pools keep their action words. ──
more("react_3_bound", ["{n} strains toward {t}'s touch, bound hands pinned fast, begging with {his} eyes for more.", "{n} trembles wherever {t} lands and cannot catch {t_his} wrist, cannot hold on, only shake."]);
more("react_4_bound", ["{n} cries out at {t}'s touch, bound fast and shaking, with nowhere for any of it to go.", "{n} sobs {t}'s name, wrists tied, utterly desperate, pleading for release with every shaky breath."]);
more("react_belt_3_bound", ["{n} whines, pressing {his} body into {t}'s hands, bound arms useless against the unyielding belt.", "{n} strains toward {t}, ropes holding {his} hands fast, the belt keeping every bit of relief out of reach."]);
more("react_belt_4_bound", ["{n} pleads with {t}, trembling and wrecked, bound hands shaking, begging for the belt to come off.", "{n} sobs and strains against the restraints, begging for the key with every shaky breath."]);
more("react_pat_4_bound", ["{n} nearly breaks down at {t}'s headpats, shaking, bound hands unable to even hold the hand that pats.", "{n} dissolves under the pats, whimpering, unable to catch or keep {t_his} hand, only lean in as far as the ropes allow."]);
more("react_kiss_1_bound", ["{n} goes breathless at the kiss, bound hands useless, a soft, flustered sigh as it breaks.", "{n} melts into the kiss, unable to touch, leaning in as far as the restraints allow."]);
more("react_kiss_4_bound", ["{n} comes apart in {t}'s kiss, shaking and desperate, bound arms pinned and useless.", "{n} sobs a needy breath between kisses, unable to hold on, only tremble against {t}."]);
more("react_hug_2_bound", ["{n} presses close to {t}, squirming, the hug nowhere near enough and {his} bound hands unable to fix it.", "{n} burrows into {t}, a restless sigh escaping, wrists tied and useless for holding on."]);
more("react_hug_4_bound", ["{n} nearly collapses into {t}'s arms, shaking and desperate, bound hands dangling useless.", "{n} sobs a needy breath into {t_his} shoulder, unable to clutch back, only tremble."]);
more("react_pen_2_bound", ["{n} meets every thrust halfway, need overriding manners, bound hands pinned out of reach.", "{n} shifts eagerly with {t}, a needy whimper escaping, unable to hold on, only rock."]);
more("react_pen_3_bound", ["{n} cries out, trembling, every movement from {t} pushing {him} higher with no way to grip or hold.", "{n} shakes with every motion, bound wrists useless, so sensitive it's almost too much."]);
more("react_pen_4_bound", ["{n} is shaking and breathless, wrecked, one thrust from falling over the edge with nowhere to hold.", "{n} sobs {t}'s name, bound hands pinned, wound so tight that {his} whole body is begging."]);
more("react_hand_4_bound", ["{n} shakes as every touch lands too intensely, bound hands unable to cling or hold.", "{n} presses close to {t}, overwhelmed and begging for relief, wrists tied and useless."]);
more("react_fingers_3_bound", ["{n} shudders at each movement, breath breaking into needy little gasps, bound arms unable to clutch or hold.", "{n} lets out a shaky whine, too sensitive to hide how much {t} affects {him}, hands pinned fast."]);
more("react_fingers_4_bound", ["{n} shakes in {t}'s arms, overwhelmed by every careful movement, bound hands nowhere near.", "{n} can barely speak, only pleading for release, unable to cling, only tremble."]);
more("react_breasts_3_bound", ["{n} shivers under {t}'s hands, every brush sending a flutter through {him}, bound arms useless.", "{n} gasps and trembles, flushed, unable to clutch or hold, only arch in as far as the ropes allow."]);
more("react_breasts_4_bound", ["{n} trembles against {t}, breathless and overwhelmed by the attention, bound hands pinned.", "{n} quivers in {t}'s hands, desperate for a pause or more, unable to hold on, only shake."]);
more("react_nipples_3_bound", ["{n} trembles and strains toward {t}, breath catching at each touch, bound hands unable to catch or hold.", "{n} whimpers softly, flushed and unusually sensitive, wrists tied fast."]);
more("react_nipples_4_bound", ["{n} shakes against {t}, every little touch hitting far too hard, bound arms useless.", "{n} gasps for a moment to breathe, then leans in again, unable to cling, only tremble."]);
more("react_belly_2_bound", ["{n} giggles softly as {t}'s hand wanders, squirming just a little, bound hands pinned out of the way.", "{n} shifts under {t}'s wandering hand, wanting it to stay, unable to catch or hold it."]);
more("react_belly_4_bound", ["{n} trembles under the gentle touch, unable to hold {t_his} hand in place, only curled toward {t}.", "{n} curls toward {t}, breathless from a simple, soothing rub, bound hands useless."]);
more("react_tickle_0_bound", ["{n} bursts into easy giggles as {t} finds a ticklish spot, bound hands unable to catch or stop them.", "{n} laughs and squirms, unable to catch {t_his} hand, the tickle landing everywhere at once."]);
more("react_tickle_1_bound", ["{n} giggles and squirms away from {t}'s tickling fingers, bound hands pinned and useless.", "{n} kicks lightly and laughs, unable to catch or guess, the tickle finding {his} spot again."]);
more("react_tickle_2_bound", ["{n} twists and laughs, still giggling too hard to protest, bound hands unable to grab or catch.", "{n} squirms helplessly, laughter breaking into breathless gasps, wrists tied fast."]);
more("react_tickle_3_bound", ["{n} laughs until {his} sides ache, unable to catch {t_his} hands, breathless and helpless with laughter.", "{n} twists away from {t}, gasps between giggles, bound arms pinned and useless."]);
more("react_tickle_4_bound", ["{n} is laughing and shaking, unable to catch {t_his} hands, finally still only when {t} pauses.", "{n} curls up against {t}, breathless from the tickling, bound hands resting useless."]);
more("react_foot_3_bound", ["{n} jolts as {t} finds a sensitive spot, then melts back into the massage, bound hands pinned.", "{n} lets out a shaky laugh, foot twitching in {t}'s hands, bound arms unable to grip or hold."]);
more("react_foot_4_bound", ["{n} shakes with a breathless laugh, overwhelmed by the attention on {his} feet.", "{n} curls {his} toes and trembles, needing a moment, bound hands unable to cling, only press closer."]);
more("react_step_2_bound", ["{n} gasps and squirms slightly under the unexpected weight, bound hands unable to grip or brace.", "{n} arches slightly, reacting to the firm pressure, wrists tied and unable to catch {himself}."]);
more("react_step_3_bound", ["{n} winces and gasps, the pressure catching {him} off guard, bound hands unable to grip or push.", "{n} trembles beneath {t}'s foot, asking for a moment to adjust, breath shaky, hands pinned fast."]);
more("react_step_4_bound", ["{n} shakes beneath {t} and clearly needs a pause to catch {his} breath, bound arms useless.", "{n} gasps and signals for {t} to ease up, still trembling under the sustained pressure, unable to cling, only endure."]);
more("react_oral_2_bound", ["{n} writhes, hips lifting to meet {t}'s mouth, breath coming faster, bound hands pinned.", "{n} gasps, unable to hold on, trying not to rush {t}, bound wrists useless."]);
more("react_oral_3_bound", ["{n} shakes as {t}'s mouth works {him}, so sensitive that every flick is torture and bliss, bound hands unable to grip.", "{n} whines {t}'s name, thighs trembling, begging {t_him} not to stop, arms pinned fast."]);
more("react_oral_4_bound", ["{n} is shaking apart under {t}'s mouth, begging, nearly sobbing, bound hands unable to grip anything.", "{n} babbles pleas to {t}, wound so tight that one more touch could end it, wrists tied and useless."]);
more("react_aftercare_3_bound", ["{n} trembles despite the gentleness, still too wound up to settle, bound arms unable to cling or hold.", "{n} breathes shakily into the care, the aftercare the first solid thing all day, hands pinned fast."]);
more("react_aftercare_4_bound", ["{n} comes apart quietly in {t}'s arms, tears and trembles, bound hands unable to hold on.", "{n} trembles, too wrecked to speak, the care the only thing keeping {him} upright."]);

function dstate() {
  let D = ST.desire;
  if (!D || typeof D !== "object" || Array.isArray(D)) D = ST.desire = {};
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
  // a running key timer (Key app on the phone) adds up to 25 points the closer it gets to the end
  const K = ST.key, keyBoost = K && S.keyDesire !== false && K.end > K.start ? 25 * clamp((t - K.start) / (K.end - K.start), 0, 1) : 0;
  // The game's arousal meter is the strongest signal; denial and a running Key timer add context around it.
  const score = clamp(prog * 0.6 + Math.min(30, hSince * 2) + Math.min(50, hLocked * 2.5) + keyBoost - recent * 8, 0, 100);
  const tier = score < 18 ? 0 : score < 38 ? 1 : score < 58 ? 2 : score < 78 ? 3 : 4;
  const pe = hasPenis(C), va = hasVagina(C);
  const ctx = cg.cage ? "cage" : cg.belt ? "belt" : pe && va ? pick(["cock", "pussy"]) : pe ? "cock" : "pussy";
  const lockLvl = !cg.any || hLocked < 1 ? 0 : hLocked < 4 ? 1 : hLocked < 12 ? 2 : hLocked < 48 ? 3 : 4;
  const waitLvl = cg.any || hSince < 3 ? 0 : hSince < 12 ? 1 : hSince < 36 ? 2 : 3;
  return { score, tier, ctx, prog, hSince, hLocked, recent, lockLvl, waitLvl, keyBoost, name: DESIRE_NAME[tier] };
}

let seen = null, nextWant = now() + 4 * MIN, nextFlare = now() + rnd(2, 5) * MIN;
// called from the clock loop every few seconds (tick() in 08-stretch-and-clock.js)
function desireTick() {
  if (!S.on || !P()) return;
  const D = dstate(), t = now(), cg = chastity(P());
  // hours locked in a row: starts when a cage or belt is first seen, resets when it comes off
  if (cg.any) { if (!D.chasteSince) D.chasteSince = t; } else D.chasteSince = 0;
  if (S.desireLines === false) return;
  // you came: remember it; two or more in the last hour gets an oversensitive line a few seconds later
  const oc = Number(ST.stats && ST.stats.orgasms) || 0;
  if (seen === null || oc < seen) seen = oc;
  if (oc > seen) {
    for (let i = 0; i < Math.min(5, oc - seen); i++) D.climaxes.push(t);
    seen = oc;
    D.climaxes = D.climaxes.filter((x) => t - x < 6 * HOUR).slice(-12);
    const n = Math.min(4, D.climaxes.filter((x) => t - x < HOUR).length);
    if (n >= 2) setTimeout(() => { try { if (LINES["after_" + n]) say(line("after_" + n, me()), { ambient: true }); } catch (e) { oops("desire", e); } }, rnd(5, 8) * 1000);
    return;
  }
  const d = desire();
  if (S.heatSurges !== false && d.tier >= 2 && t >= nextFlare) {
    nextFlare = t + rnd(4, 8) * MIN / (1 + d.tier * 0.12);
    if (Math.random() < [0, 0, 0.18, 0.3, 0.4][d.tier]) {
      const key = "flare_" + d.ctx;
      if (LINES[key]) say(line(key, me()), { ambient: true });
      nextWant = Math.max(nextWant, t + rnd(45, 90) * 1000);
      return;
    }
  }
  if (t < nextWant) return;
  nextWant = t + clamp(Number(S.desireEvery) || 6, 1, 60) * MIN * rnd(0.7, 1.3) / (1 + d.tier * 0.5);   // needier = chattier
  const keys = [];
  if (d.lockLvl) keys.push("lock_" + d.lockLvl, "lock_" + d.lockLvl);
  if (d.waitLvl) keys.push("wait_" + d.waitLvl);
  if (d.tier >= 1) keys.push("want_" + d.ctx + "_" + d.tier, "want_" + d.ctx + "_" + d.tier);
  if (d.recent >= 3 && d.tier <= 2) keys.push("spent");
  const k = keys.length ? pick(keys) : "";
  // 0.34.29: bound hands swap lines about touching the cage/belt for their "_bound" variants (straining
  // against the restraints instead of claiming contact). Without a variant the plain line is used.
  const kb = !restrictions(P()).hands && LINES[k + "_bound"] ? k + "_bound" : k;
  if (kb && LINES[kb]) say(line(kb, me()), { ambient: true });
}

// my body reacting to being touched. id = the table action id from 16-moods-actions.js, or "pen" (someone is inside me)
const ACT_POOL = { headpat: "pat", kiss: "kiss", hug: "hug", eat: "oral", suck: "oral", rim: "oral", spank: "spank", pen: "pen",
  handjob: "hand", finger: "fingers", fingerass: "fingers", fist: "fingers", breasts: "breasts", nipples: "nipples", bellyrub: "belly", poke: "belly", care: "aftercare", tickle: "tickle", footplay: "foot", step: "step" };
const SOFT = new Set(["pat", "kiss", "hug", "belly", "tickle", "foot"]);   // positive, nonsexual touch can get a calm response
const reactAt = {};
function desireTouch(giver, id) {
  if (!S.on || S.desireLines === false || S.desireTouch === false) return;
  const d = desire(), pool = ACT_POOL[id] || "";
  if (d.tier === 0 && !SOFT.has(pool)) return;
  if (Math.random() > [0.3, 0.35, 0.55, 0.75, 0.9][d.tier]) return;
  if (now() < (reactAt[giver] || 0)) return;
  reactAt[giver] = now() + rnd(20, 40) * 1000;
  // 0.34.34: bound hands never narrate grabbing/clinging — each react key swaps to its "_bound"
  // variant when that pool exists (same pattern as the ambient swap in desireTick above).
  const bnd = !restrictions(me()).hands;
  const sk = (k) => (bnd && LINES[k + "_bound"] ? k + "_bound" : k);
  const keys = [];
  if (pool && LINES["react_" + pool + "_" + d.tier]) keys.push(sk("react_" + pool + "_" + d.tier));
  if (d.tier >= 1) { const base = LINES["react_" + d.ctx + "_" + d.tier] ? "react_" + d.ctx + "_" + d.tier : "react_" + d.tier; keys.push(sk(base)); }
  if (!keys.length) return;
  const k = pick(keys);
  // a moment after the touch itself, so the reaction reads after the line for the action
  setTimeout(() => { try { say(line(k, me(), { t: giver })); } catch (e) { oops("desire", e); } }, rnd(1500, 3500));
}
export { DESIRE_NAME, D_LINES, desire, desireTick, desireTouch };

