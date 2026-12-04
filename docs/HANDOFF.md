# BnB Playmates: developer guide

This is for anyone (person or AI) continuing the work. It explains how the script fits together and why. For the
day-to-day workflow see [CONTRIBUTING.md](../CONTRIBUTING.md); for what changed when, see [CHANGELOG.md](../CHANGELOG.md).
The original feature spec was the "v0.5 build spec" PDF. Its bug fixes, body detection and Stats page are built
(0.5 to 0.6); its more action lines and new functions are the next work (section 12 below).

## 1. What it is

A Violentmonkey/Tampermonkey userscript for Bondage Club R134 (`bondageeurope.com/R134/BondageClub/`). It adds
player-to-player RP: cum inside and on, squirting, breeding, belly and breast fullness, stretching, crafted toys, washing,
body detection and stats, all narrated in chat. It **rides on** [BnB Farms](https://github.com/Laynie667/BnBfarms):
BnB's Farmhand Companion draws the belly, breasts and messes, and Playmates feeds it numbers. Playmates never loads,
copies or patches BnB code.

**Tools you need.** Node 18+ (build), a browser with Violentmonkey, two Bondage Club accounts for testing (a private room
with both), the BnB Farms Companion installed for drawing tests, and optionally Playwright for `npm test`.

## 2. Layout and build

```
src/header.txt          userscript header (__VERSION__ is filled in from package.json)
src/parts/NN-name.js    the code, in pieces that share ONE scope
tools/build.mjs         joins the parts (sorted by name) inside one (function () { "use strict"; … })()
dist/bnb-playmates.user.js   the built file players install (committed; @updateURL points here)
tests/smoke.mjs         browser smoke test against tests/fake-game.mjs
```

Why not ES modules and a bundler? The script was one 1,900-line IIFE whose sections already call each other freely.
Joining parts in one scope keeps it byte-for-byte the same as before, with no dependencies. Moving to real modules
(`import`/`export` plus esbuild, like BnB's own repo) is a fine later step: do it one part at a time, and keep the smoke
test green.

The parts map is in CONTRIBUTING.md.

## 3. Boot

`99-start.js`: puts up `window.BnBPlaymates` (version, status, stage, cups, openPage, safeword, wash, rinse) and installs
the bridge **immediately** (so a Dispensary that loads later lands in our setter). Then it waits for `Player` and the
mod SDK (`window.bcModSdk`, which BnB brings) and runs `start()`:

1. `loadStore()`
2. `installHooks()`
3. `commands()`
4. `registerPage()`
5. a 5-second loop running `tick()`, room-change hellos, cleanup of peers who left, and page refresh

The duplicate guard is `window.__bnbPlaymates`.

## 4. Saved data

`Player.ExtensionSettings.BnBPlaymates` holds LZString base64 JSON `{ s: settings, st: state }`, synced with
`ServerPlayerExtensionSettingsSync`. A backup copy goes in localStorage `BnBPlaymates:<member number>`. Saving is debounced.

- `S` = settings (`DEFAULTS` in `01-settings.js`). `ST` = state (`freshState()`). The current `ST.v` is **2**.
- `ST.belly.{vulva,butt,stomach}` = `{ ml, by: {mn: ml}, kind: {cum|milk|slime|honey|water|piss: ml} }`, plus
  `ST.belly.air` (toy inflation).
- `ST.gape.{butt,vulva}` = `{ open, trained }` on a 1 to 10 scale. `ST.stretch` = extra belly capacity (mL).
  `ST.breast` = `{ milk, stretchCups, lactUntil }`. `ST.preg` = `{ sire, sireName, at, due, n }`.
- `ST.stats` (`freshStats()`): load and mL counters, plus:
  - `uses`, `biggest` (per hole: butt, vulva, throat)
  - `byArea` (where loads landed on you)
  - `ms` (time spent caged, belted, plugged)
  - `orgasms`, `ruined`
  - `fucked`, `pegged`, `toyed` (people you've done each to)
  - `washes`
- `ST.partners` (mn → `{ name, n, last, what }`, max 40). `ST.log` (last 25 events).
- **Migration:** `loadStore()` merges old saves into fresh defaults, including nested objects, and fixes non-numbers. Any new
  field needs a default there.

## 5. Bodies: `anatomy(C)`

In `02-game-helpers.js`, `anatomy(C)` returns `{ cock, pussy, both, breasts, source }`. `hasPenis` and `hasVagina` just
read it. It is cached for 5 seconds per character, and the cache is cleared on any setting change or hello.

How it decides, in order:
1. The game: `C.HasPenis()`, `C.HasVagina()` and `C.IsFlatChested()`, with fallbacks that read the Pussy and BodyUpper assets.
2. Crafted items: "futa", "hermaphrodite" or "herm" means both. "real/living/bio cock" adds a cock; "real/living pussy" adds a pussy.
3. The override: your `S.anatomy` and `S.breasts`, or a peer's `ana:{o,b}` from their hello.

Nobody is ever left with neither.

## 6. Hearing the room (`09-room.js`)

A ChatRoomMessage hook at priority 5 handles Activity messages. BnB's hooks run first (priority 10 and 11), and they only
take their own hidden messages.

- `activityFacts(data)` reads `ActivityName`, `SourceCharacter`, `TargetCharacter`, `FocusGroupName` and the
  `ActivityAsset` entry. It also understands tagged entries, and falls back to the message text (`ChatOther-ItemButt-PenetrateSlow`).
- `penOf(f)` decides whether it's penetration and with what:
  - `Penetrate*` on ItemVulva, ItemButt or ItemMouth. No asset or `Penis` means a real cock; anything else is a strap-on,
    toy or tentacle (BnB's USE_ASSET list).
  - A held toy also counts: MasturbateItem and friends, with a dildo, strap-on or tentacle asset or crafted name, on a pussy or ass.
  - A toy cums only if its craft text has cum words; `parseAmount` reads the amount.
- `penLines(giver, receiver, pen)` decides who says what:
  - The **act** (`act_<tool>[_first|_rough]`, `act_throat_*`, `act_strap_caged`) is said by the giver's script, or by the
    receiver's if the giver has no Playmates. It comes at scene start (nothing for 3 minutes from that partner on that
    hole) and on rough thrusts (every 25 seconds at most).
  - The **body** line (`fuckin_*`, picked by `bodyKey`: cage, free, tight or loose) is said by the receiver's script, or by
    the giver's if the receiver has no Playmates. It runs on the `fuckEvery` cooldown.
- `sceneStats()` counts uses, biggest and partners when a scene starts.
- Orgasms arrive as Activity `Orgasm1-5`:
  - **Theirs:** if they penetrated you in the last 90 seconds with something that can cum, a load comes in. If they run
    Playmates, their exact load message is awaited first.
  - **Yours:** `ActivityOrgasmStart` hook → `onMyClimax()`, which covers cumming in or on (from `lastOut`), squirting
    (into the face of whoever licked you recently), ruined orgasms, and cage or plug variants.
- Every activity goes into the trace (`/pm trace`) with what Playmates decided. Errors go to `oops()`: the first 3 per
  session show as a red note, and `/pm debug` lists the last 10.

## 7. Network messages between Playmates scripts

Hidden chat messages: `{ Type: "Hidden", Content: "BnBPMMsg", Dictionary: [{ BnBPM: { v: 1, t, …fields } }] }`.

| `t` | Fields | Meaning |
|---|---|---|
| `hello` | `ver, ask, stage, cups, preg, toys, ana:{o,b}, sum` | presence plus what others need; `ask` asks for a hello back |
| `load` | `hole, ml, kind, mode (in/on), areas, strap, potent, name` | I came in or on you (the exact numbers) |
| `splash` | `areas, kind, ml, name` | I squirted on you |
| `toy` | `key, act` | use your crafted toy (checked against your consent) |
| `toyNo` | `why` (consent, none, cant, wash) | refused |
| `wash` | `mode` | wash me (if you allow it) |

## 8. The BnB bridge (`11-bridge.js`)

An accessor on `window.FarmhandDispensary`:
- The **setter** captures the real Dispensary whenever it loads.
- The **getter** returns a frozen merged copy:
  - `seedBelly()` = the bigger of theirs and ours (or both added, per `bridgeStack`), capped at 4
  - `grow().cup` += our cups, `grow().ass` = our ass step (the Companion doesn't read `ass` yet)
  - stand-ins for `active`, `dose`, `nipples`, `hard`, `keyholders`, `doses` and `who` when there's no Dispensary

The old addon's `__mahShim` is recognised.

Messes are drawn by firing `farmhand-dispensary` CustomEvents: `{type:"leak", mess, areas, amount}`.
- `mess` is one of cum, milk, slime, honey or piss.
- `areas` are face, forehead, chest, tummy, hair, thighs or back.
- The player must have the Companion's "Farm can mark my body" turned on.

Facts checked against BnB on 2 Dec 2026 (Companion 0.98.2, Dispensary 0.30.2): the drawn body reads `seedBelly`,
`grow()` cup/cock/balls and `dose("fillout")`. Messes are saved in localStorage `farmhand-messes@<MN>`. Re-check these
whenever BnB updates, and if a name changes, fix the bridge only.

## 9. Washing (`10-washing.js`)

`washBody(mode, by)` tries these in order:
1. `FarmhandCompanion.wash()`, if BnB ever adds one.
2. `bnbLocalWash()`: hands `window.ChatRoomMessage` the bot's hidden `{Type:"Hidden", Content:"FarmhandMsg", Sender:260239,
   Dictionary:{type:"mark", wash:true}}`. This is local only and never sent. The Companion's own hook takes it and runs
   `messWash()` and `washMarks()`. The Companion then tries to tell the bot "markDone", which the server drops if the bot
   isn't there. Setting: `washBnb`.
3. Fallback: empty the saved messes so they're gone after a reload.

Then any game `Splatters` (and `BodyWritings` if `washInk` is on) left in the Mask, FaceMarkings and BodyMarkings slots
are removed. Locked items are skipped. Washing someone else goes through the `wash` network message and their consent.

## 10. Lines (`04-lines.js`)

`LINES[key]` holds arrays of strings. `line(key, who, {t, hole, ml, toy, kind, area, plug, by})` fills in:
- `{n}`, `{his}`, `{him}`, `{he}`, `{himself}`, `{his_cap}` (the person)
- `{t}`, `{t_his}`, `{t_him}` (the other person)
- `{hole}` (a random word for that hole), `{amt}`, `{toy}`, `{kind}`, `{area}`, `{plug}`, `{by}`

`fixThey()` fixes verb agreement for "they" using the `THEY_VERBS` list. `lineKey(base, variants)` picks the first variant
that exists. Write at least 4 lines per key.

Room narration is an Action using the same Beep dictionary trick as BnB, with a 20-second room cooldown; ambient lines
fall back to a local note. Settings: `narrate` (room, local or off) and `fuckLines` with `fuckEvery`.

## 11. Page and commands

The page is registered with `PreferenceRegisterExtensionSetting`. Its tabs:
- Stats (first)
- Status
- Room
- Consent
- Giving
- Belly
- Ass & pussy stretch
- Breasts
- Breeding
- Toys
- Washing
- Narration
- BnB link

Settings rows are declared in `ROWS.<tab>` as `[key, label, help, type, options]`. Commands are `/pm …` (see the README
and `13-commands.js`).

## 12. Known gaps and next steps

- **v0.7 (spec sections 5 and 6):**
  - a table-driven line system for every action (fingers, fist, oral, breasts, spanking, belly rubs, climax variants)
  - moods (Sweet / Dirty / Rough)
  - pull out / stay in buttons, plug-it, balls that refill, belly reactions, aftercare, soreness
- BnB's drawn body ignores `grow().ass`. Ask BnB for it, and for a public `FarmhandCompanion.wash()`.
- There's possible double narration with the Dispensary's own "breed me" lines when both handle the same load.
- Inferred loads (partner without Playmates) use *your* load size setting. A separate "partner load size" setting would be better.
- Activity names for some held toys in R134 aren't confirmed. Ask testers for `/pm trace` output and add any new names to `penOf`.
