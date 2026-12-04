# Changelog

Every version of BnB Playmates. Newest first. Each version also has developer notes where something works in a way that isn't obvious.

## 0.6.1 — 2026-12-05

The project moved into a proper repository. **Nothing changes in game.**
- The one big file is now split into `src/parts/` (one file per part: settings, game helpers, lines, body, toys, room, washing, BnB bridge, page, stats page…). `npm run build` joins them back into `dist/bnb-playmates.user.js`, the file you install.
- Install from GitHub and Violentmonkey/Tampermonkey update it for you (`@updateURL` / `@downloadURL` point at `dist/` on `main`).
- `npm test` runs a browser smoke test against a fake game (fucking/pegging lines, loads, body detection, washing, stats, old saves).
- The version number lives in `package.json` only. The build writes it into the header and the script.
- The changelog moved out of the script header into this file; the developer guide is `docs/HANDOFF.md`.

## 0.6.0 — 2026-12-04

Bodies, stats and the missing 0.5 pieces.
- Body detection: one anatomy() check that every line, stat and mechanic reads. It knows pussy, cock, BOTH (futa) and flat chest. It reads the game body, then crafted items ("futa", "hermaphrodite", "real cock", "living pussy"...), and your own "Body type" setting (Auto / Pussy / Cock / Both) and "Breasts" setting always win. Your choice is shared with other Playmates in the room so their lines about you match. A futa now cums AND squirts, can breed and be bred; before, someone with both was read as pussy-only.
- New Stats tab (first tab): cards for Body, Belly, Ass, Pussy, Throat, Cock, Balls, Breasts, Breeding, Mess & wash, Partners and History. Cards for parts you don't have are hidden. Each card has its own reset. New tracked stats: times used and biggest taken per hole (ass / pussy / throat), mL swallowed, orgasms, ruined orgasms, mL given, people fucked / pegged / toyed, times milked, loads on you by body area, washes, time spent caged / belted / plugged, most active partners, and the last 25 events. /pm stats prints a short version.
- Fucking and pegging lines are really on now. 0.5.1 had the act lines written but nothing called them. The act gets a line at the start of a scene and on rough thrusts, the body gets lines on the cooldown, a side without Playmates is narrated by the other, held toys (MasturbateItem with a dildo/strap-on/tentacle) count, and the activity reader also understands tagged dictionary entries and the message text as a fallback.
- Washing takes the Companion's drawn goo off at once. See NOTES 0.6.0 for how it works.
- Optional "Share my stats" (Consent tab, default off): people in the Room tab see your stat summary.

**NOTES 0.6.0**

- anatomy(C) → { cock, pussy, both, breasts, source }. hasPenis/hasVagina now just read it. It is cached for 5 s per character, and the cache is cleared when a setting changes or a hello arrives. Peers send ana:{o,b} in hello.
- Stats: ST.v = 2. New fields are filled in by loadStore() for old saves (nested uses/biggest/byArea/ms merge). bump helpers: sceneStats() (penetration start), statLog() (history), partnerHit(). Time stats run in tick().
- bnbLocalWash(): the Companion only washes its drawn messes when the farm bot (#260239) sends it a hidden "FarmhandMsg" {type:"mark", wash:true} (extension/src/index.js onFarmMsg → messWash() + washMarks()). We call window.ChatRoomMessage() with that object locally. It is never sent to the server. The Companion's hook (priority 10) takes it and doesn't pass it on to the game. The Companion then replies "markDone" to the bot, which the server drops if the bot isn't in the room. Turn it off with "Use BnB's own wash" (washBnb).

## 0.5.1 — 2026-12-03

Review fixes ported onto 0.5 (0.5.0 had branched from before them), plus the diagnostics 0.5.0 described but had not wired up. See "CORRECTIONS TO THE 0.5.0 NOTES" below.
- Crafted-item reading: "anal"/"oral"/"normal"/"total" no longer read as a litre (a craft got 1000 mL a squirt instead of 250); "good" is no longer slime, "speed"/"peel" no longer piss; "through" is no longer "rough" power; BnB Dispensary auto-injectors and a bare "drip" (its IV-drip gear) are no longer read as Playmates toys.
- Safety: loads from others are capped (new "Biggest load I accept", default 5000 mL) and rate-limited; toy, splash and wash messages are rate-limited; malformed hello/splash messages can't break the Room tab or the messes.
- Bridge: window.FarmhandDispensary is now a live Proxy over the real Dispensary (nothing copied or frozen, newer Dispensary methods pass straight through, a frozen Dispensary can't trip it). /pm bridge reports on it.
- /pm trace [live|clear] now exists and works (the last 30 actions Playmates saw and what it did with each), errors from the room hook and the 5 s clock are recorded instead of only logged, /pm debug lists the last errors, the trace count and the hook states, and shows the amount/liquid/power each crafted item was read as.

**CORRECTIONS TO THE 0.5.0 NOTES (0.5.0's text described these, but the 0.5.0 code did not have them)**

- NOT IMPLEMENTED: bnbLocalWash() and the washBnb setting. Washing today = take off the game's Splatters items and empty the Companion's SAVED mess list (drawn messes leave on the next reload). To make the drawn goo come off at once, the Companion needs to be reached through its own wash path; that needs the exact shape of the "FarmhandMsg" mark/wash message from its source (extension/src/marks.js / messes.js), which wasn't available. washBnb is reserved and unused.
- onActivity() did not return a "what I did" string and traceAdd() was never called; both are now real.

## 0.5.0 — 2026-12-03

Fixes from the v0.5 build spec (B1, B2, B3, D1).
- Leaks show again: drips no longer vanish when you wear panties, a skirt or a belt. There are now bare, clothed (soaks through), belted (seeps around the steel) and caged versions; only a plug stops it. A leak also comes 20-60 s after a load in your pussy or ass. Lines name the right fluid (milk, slime, honey...).
- Fucking and pegging talk: the act itself gets a line ("Z pushes the strap-on into Y's ass") at the start of a scene (nothing from that partner in that hole for 3 min) and on rough (Fast) thrusts, plus the body lines on their cooldown. If the other person has no Playmates, your script narrates their side too. Held toys count: MasturbateItem and other toy actions with a dildo/strap-on/tentacle on a pussy or ass.
- [NOT IMPLEMENTED, see 0.5.1] Washing uses BnB's own wash: the Companion's drawn goo comes off right away (no reload), the same wash the farm's ?wash does, run only on your screen. Then any game splatters left are taken off as before.
- /pm trace shows the last 30 actions Playmates saw and what it did with each; /pm trace live prints them as they happen. Errors are no longer hidden: the first 3 per session show as a red note, /pm debug lists them.

**NOTES 0.5.0 (for whoever works on this next)**

- onActivity() returns a short "what I did" string that goes into the trace. Keep that when adding actions.
- Act lines: actText() picks act_<tool>[_first|_rough], act_throat_* for mouths, act_strap_caged. tool is cock | strap | toy | tentacle (penOf). Body lines: bodyKey() → fuckin_* for any receiver, gape variants for you.
- Who narrates: giver says the act; receiver says the body. A side without Playmates is narrated by the other.
- [NOT IMPLEMENTED, see 0.5.1] bnbLocalWash() hands the Companion's own ChatRoomMessage hook a hidden "FarmhandMsg" {type:"mark", wash} from the farm bot's number (260239), locally only (never sent). The Companion's hook swallows it and runs messWash() + washMarks(). It also tries to tell the bot "markDone"; the server drops it if the bot isn't there. If BnB ever adds FarmhandCompanion.wash(), that is used first. Setting: washBnb.

## 0.4.1

Wash looks wider: any splatter/cum/fluid-type item in any face or body markings slot (not only BnB's three), and the Companion's saved messes under both its per-account and old shared name. /pm debug lists every item in those slots and the saved-mess counts, so a stain that won't wash can be identified.

## 0.4.0

Washing: /pm wash (everything) and /pm rinse (one splatter) take off the stains BnB leaves on you: the game's own "Splatters" items BnB puts in your Mask / FaceMarkings / BodyMarkings slots (locked ones stay), optionally BnB's body writing too, and the saved copy of the Companion's drawn messes (those leave your screen on the next reload; the Companion has no public wash). /pm wash <who> washes someone else (their consent applies). New "Washing" tab with counts and buttons, a wash button on Status and in the Room list.

## 0.3.1

Crafted toys give feedback: a note in chat when one is found (and a "running" note once per session), auto toys fire within a minute of being found instead of 2-6 minutes, then every "Auto toys every" minutes (new setting, default 3), /pm toy me <action> works on your own toys, /pm debug also shows whether the script is running, in a chat room, and your belly numbers.

## 0.3.0

Hole stretching for ass and pussy: the toys already worn (the game's own plugs, beads, dildos, pump-ups and crafted ones) open the hole to their size, repeated use trains it, and it recovers over time (closes back up after a toy comes out, and your trained size slowly shrinks if nothing stretches you). Loose holes leak faster, fuck lines change for tight vs loose, too-big toys ache, /pm ass, a new "Ass & pussy stretch" tab, and your trained ass size feeds BnB's drawn-body ass slot (FarmhandDispensary.grow().ass).

## 0.2.0

Crafted items read properly (hyphens/underscores count as spaces, so "breast-pump" = "breast pump"); /pm debug shows exactly what each crafted item was read as; cages and plugs can be crafted items too. Plugs seal (cum stays in, "held in" lines), pulling one out gushes most of it out; hollow/tunnel plugs don't seal. A cage no longer silences leaking from the ass. New line pools: fucking (given/received, cage vs no cage, per hole), orgasms (cage, plug, ruined, while being fucked), leaking and precum (cage/plug aware). New toy words: leaky (leaks on its own) and forced orgasm. Horny/hungry/living removed from "auto" (BnB's Dispensary owns those words, so nothing fires twice).

## 0.1.0

First version: cum in/on, squirting, breeding, belly/breast fullness, stretching, crafted toys, page.
