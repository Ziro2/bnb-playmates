# BnB Playmates: developer guide

This is for anyone (person or AI) continuing the work. It explains how the script fits together and why. For the
day-to-day workflow see [CONTRIBUTING.md](../CONTRIBUTING.md); for what changed when, see [CHANGELOG.md](../CHANGELOG.md).
The original feature spec was the "v0.5 build spec" PDF. All of it is built: bug fixes, body detection and the Stats
page (0.5 to 0.6), then the action table, moods and new mechanics (0.7), plus scenes, achievements and partner cards (0.8,
all released together as 0.8.0). What's left is in section 15.

## 1. What it is

A Violentmonkey/Tampermonkey userscript for Bondage Club R134 (`bondageeurope.com/R134/BondageClub/`). It adds
player-to-player RP: cum inside and on, squirting, breeding, belly and breast fullness, stretching, crafted toys, washing,
body detection and stats, all narrated in chat. It **rides on** [BnB Farms](https://github.com/Laynie667/BnBfarms):
BnB's Farmhand Companion draws the belly, breasts and messes, and Playmates feeds it numbers. Playmates never loads,
copies or patches BnB code.

**Tools you need.** Node 18+ and `npm install` (esbuild for the build, Playwright for the tests), a browser with
Violentmonkey, two Bondage Club accounts for testing (a private room with both), and the BnB Farms Companion installed for
drawing tests.

## 2. Layout and build

```
src/header.txt          userscript header (__VERSION__ is filled in from package.json)
src/main.js             imports every part in number order (the esbuild entry point)
src/<folder>/NN-name.js one ES module per file (folders: core, game, interaction, physical, ui, advanced,
                        communication, management); the map is in CONTRIBUTING.md
src/loader.user.js      the auto-updating loader, copied to dist/ by the build
tools/build.mjs         esbuild → one IIFE, header on top, version filled in, node --check
dist/bnb-playmates.user.js   the built file players install (committed; @updateURL points here)
tests/fake-game.mjs     a tiny fake Bondage Club (Player, chat, inventory, mod SDK with priorities, a fake Companion)
tests/harness.mjs       opens a page with the fake game + the built script; relays messages for two-player tests
tests/smoke.mjs         the basics · tests/features.mjs 0.7/0.8 features · tests/two-players.mjs two scripts talking · tests/desire, consent, remote, phone, messages, receipts and pet.mjs one per feature
dist/bnb-playmates.loader.user.js   the auto-updating loader (reads the release branch)
.github/workflows/ci.yml      on push and PR: runs the build/test suite and confirms committed dist/ matches src/
```

Until 0.6.1 the parts shared one scope and were simply joined. 0.8.0 turned them into real modules (a one-off tool
worked out each part's imports from the code). Parts only define things; `99-start.js` starts the script. An imported
variable can't be assigned, so the files that own `nextFinish`, `sdk`, `traceLive`, `lastOut`, `scene`, `lastStage` and
`lastPregStage` export setters (`setNextFinish()` …). esbuild turns top-level `let` into `var`, so in `99-start.js` the
state variables are declared *before* `boot0()` runs (declared after, they'd be reset to their start values).

The file map is in CONTRIBUTING.md.

**Releases and the loader.** The loader asks the GitHub API which commit `release` points at, downloads
`dist/bnb-playmates.user.js` from that commit (so the 5-minute raw cache doesn't matter), checks it looks like
Playmates and compiles, runs it, and keeps it in localStorage (`BnBPlaymatesLoader`) only once it has started. If a new
copy fails, the kept one runs. If the API can't be reached or rate-limits (60 requests an hour per IP, unauthenticated),
the loader first tries a cache-busted `release`/`main` file and only then uses its kept copy. Until a `release` branch exists it reads `main`.

## 3. Boot

`99-start.js`: unless `DUPLICATE` (another copy already runs), puts up `window.BnBPlaymates` (version, status, stage,
cups, openPage, safeword, mood, recap, wash, rinse) and installs the bridge **immediately** (so a Dispensary that loads later lands in our setter). Then it waits for `Player` and the
mod SDK (`window.bcModSdk`, which BnB brings) and runs `start()`:

1. `loadStore()`
2. `installHooks()`
3. `commands()`
4. `registerPage()`, `finishClicks()` (the click listener for the finish buttons in chat)
5. a 5-second loop running `tick()` (which now also runs soreness, balls, plugs, scenes and achievements), room-change hellos, cleanup of peers who left, and page refresh

The duplicate guard is `window.__bnbPlaymates`, read into `DUPLICATE` in `00-core.js`.

## 4. Saved data

`Player.ExtensionSettings.BnBPlaymates` holds LZString base64 JSON `{ s: settings, st: state }`, synced with
`ServerPlayerExtensionSettingsSync`. A backup copy goes in localStorage `BnBPlaymates:<member number>`. Saving is debounced.

- `S` = settings (`DEFAULTS` in `01-settings.js`). `ST` = state (`freshState()`). The current `ST.v` is **3**.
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
  - 0.8: `fisted, fingered, licked, spanked, bellyRubs, aftercareGot, aftercareGiven, scenes, bestSceneMl`
- `ST.partners` (mn → `{ name, n, last, what, first, holes, acts, mlIn, mlOut }`, max 40); `ST.met` (every member
  number ever played with). `ST.log` (last 25 events).
- 0.7/0.8: `ST.sore` `{butt, vulva, throat, cheeks}` 0–10 and `ST.careUntil`; `ST.balls` 0–1; `ST.seal` `{hole: {until, by}}`
  (a plug a partner put in); `ST.ach` `{id: time}`; `ST.lastRecap` / `ST.recaps`; `ST.moodsUsed`; `ST.dryOnce`.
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
| `mood` | `mood, at` | I picked a mood (0.8). `hello` also carries `mood, moodAt`; `load` can carry `plug: true`. 0.34.32: the receiver orders mood picks by **arrival**, never by `at`/`moodAt` (those are kept for partners on ≤0.34.31; `moodAt > 0` is read as a "did they ever pick" flag only) |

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

Re-checked 27 Dec 2026 (Companion 0.129.0, Dispensary 0.40.0): everything above still holds. The Dispensary is now
`Object.freeze`d with 18 members (new since 0.30.2: `dosedOf`, `take`, `parasites`, `deedPart`, `nipsInfo`, `holes`,
`seed`, `carry`) — the Proxy passes them through untouched, and `seedSnap()`/`seedBooked()` (§8b) use `seed()`.
The Companion's `farmhand-dispensary` listener also accepts `dose` and `nips` detail types, and its mark handler has
a `rinse` branch (`rinseMarks()`), so `bnbLocalWash(true)` works live now. `FarmhandCompanion` is frozen with 8
members (`version`, drone/hard/remote prefs) and still has no `wash()`. `BOT_MEMBER` is still 260239 and the
`farmhand-messes@<MN>` key format is unchanged (built in `acct.js`). Dispensary hole sizes are 1–20 (10 natural),
not our 1–10 gape scale — scale anything that ever reads `holes()`.

The Overview's **Farm Dispensary card** (0.34.32, `dispensaryCard()` in `20-overview.js`) reads `doses()`
(`[{id, left}]`, left in ms), `dose(id)` (`{x, p, left}` — `p` is the Fill-Out part / Tender spot) and `parasites()`
(`[{kind, label, by, until}]`, `by` a member number, `until` a timestamp) off `bridge.real`, every read wrapped so a
missing method or a throw degrades to the empty states. `doses()` only hands out ids, so the card carries its own
id→label map (`DOSE_LABEL`, mirroring the Dispensary's labels through 0.40.0: denial…purge); an unmapped id shows
prettified. No real Dispensary → the card isn't rendered at all. Test: `tests/dispensary-card.mjs` (the fake game's
Dispensary serves `window.__DOSES` / `window.__PARAS`).

## 8b. Yielding to BnB's breed lines (0.34.27)

When both scripts handle the same load, both used to speak: the Dispensary's breed-anywhere books it and says a
`load_<hole>` line, and our `cum_in` line said the same thing. Now `handleLoad` (`09-room.js`) snapshots the
Dispensary's public seed ledger with `seedSnap()` when a cum load goes in (`S.bnbBreedLines !== "always"`), and 4
seconds later `seedBooked()` checks whether `seed().loads`/`seed().ml` moved: moved → BnB narrated it, we skip our
line and leave a trace entry; not moved → the line is said. The window covers BnB's 2.5 s `dispLoad` wait; the
callback is guarded by `S.on`, `inRoom()` and an unchanged room name. Body, stats, scene and partner card are
untouched either way. Setting `S.bnbBreedLines` (`auto` | `always`), row under *BnB link*. Test: `tests/bnb-breed.mjs`
(fake game grows an opt-in fake Dispensary with `player.dispensary`, ledger in `window.__SEED`).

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

## 10b. Bound-aware narration (0.34.29)

`restrictions(C)` in `02-game-helpers.js` answers "can this character use their hands / mouth?" — BC has no such flag, so
it reads: `C.Pose` entries against `BIND_POSE` (hogtie, mummy, shibari, suspended, captured, bound, tied), worn items
against `BIND_STRONG` (strict, any slot: handcuffs, shackles, manacles, fetters, hogtie, straitjacket, shibari, mummy,
zip ties, captured, suspended), against `BIND_SLOT_WORD` **only inside** `ItemHands/ItemArms/ItemLegs/ItemFeet`
(looser substrings: rope, chain, wire, tape, bind, bound, restrain, hobbles…), against `GAG_WORD` inside
`ItemMouth/ItemMouth2/ItemMouth3/ItemHead/ItemHood`, and item `Effect`s against bind/restrain/cuff/hogtie/hobble/gag.
Returns `{ hands, mouth, pose, why[] }`; `why` feeds the **`/pm bound`** diagnostic (`boundText()` in `13-commands.js`),
which lists you plus anyone bound in the room — always point users there when detection looks wrong, since item names
differ per asset pack. Nothing detected → narration behaves exactly like before; it never blocks game actions.

Where it's used:
- `desireTick` (21-desire.js): when bound, `key` → `key + "_bound"` if that pool exists. Variants exist for
  `want_cage_1..4`, `want_belt_1..4`, `lock_1`, `want_pussy_2` (the pools whose base lines claim touching the cage,
  belt or lock, or fanning). Flare/after/spent/react lines make no self-touch claims and are not swapped.
- `onMyClimax` (09-room.js): `boundSelf` (nobody touched me, not fucked, not ruined, hands bound) picks
  `cum_self_bound` — the base `cum_self` pool contains "cum spilling over {his} fingers".

Line-authoring rules the tests enforce (they pick from pools at random): every `cum_in` line must contain "cums",
"floods" or "empties" (`bnb-breed.mjs`); `act_finger` lines must say finger/clit, `act_fist` fist, `act_spank`
spank/smack/swat/crack, `climax_fingers` "{t}'s fingers", belly lines must name the belly AND the fullness
(`features.mjs`). New lines avoid "{he} + verb" unless the verb is in `THEY_VERBS`. Covered by `tests/bound.mjs`.

## 11. Page and commands

The page is registered with `PreferenceRegisterExtensionSetting`. Since 0.9.0 it is one window in the style of the Claude
Design mock (dark plum, Bricolage Grotesque + Hanken Grotesk, dotted-leader rows). It has a header (mood slider, Safeword,
Close), a sidebar with "Find a setting" and grouped pages (`NAV` in `14-page.js`):
- **Now:** Overview (first), Scene and mood, Partners
- **My body:** Body and belly, Stretch and soreness, Breasts and breeding
- **Rules:** Consent, Giving and toys
- **More:** Achievements, All stats, Narration, BnB link

`pageHtml(tab)` builds each page from stat cards (`statsHtml(only)`, filtered by `data-card`) and settings cards
(`rowsCard(title, ROWS.x)`). Overview and Achievements live in `20-overview.js`: the dress-form figure (`figureSvg`), the
headline sentence (`headline`), the consent options (`consentOpts`), the next-achievement ruler (`nextAch` +
`ACH_PROGRESS`). Typing in "Find a setting" switches to a search page over every `ROWS` entry (`searchHtml`, with
`ROW_PAGE` saying which page a row lives on). The Safeword button asks first, then does what `/pm safeword` does. The
fonts load from Google unless `S.pageFonts` is off. Below 980px the figure is hidden; below 760px the window is full screen.

Settings rows are declared in `ROWS.<tab>` as `[key, label, help, type, options]`. Commands are `/pm …` (see the README
and `13-commands.js`).

## 12. Moods and the action table (`16-moods-actions.js`)

- **Moods.** `S.mood` is sweet, dirty or rough, with `S.moodAt` = when it was picked. `moodWith(mn)` is the mood of my
  scene with `mn`: whichever of us picked last (peers send theirs in `hello` and in a `mood` message). `mkey(key, mood)`
  uses `key_sweet` / `key_rough` when that line exists; the plain key is the dirty one. Rough multiplies soreness by 1.4 and
  keeps pleasure up when sore; Sweet multiplies soreness by 0.6.
- **Mood ordering is arrival order, not clocks (0.34.32).** `S.moodAt`/`p.moodAt` wall-clock stamps are no longer
  compared: two machines' clocks disagree, and a fast clock made a partner's mood win forever (every `hello` re-stamped
  it) while a slow clock made their newer picks look old. Instead one shared counter per client (`moodStamp()` in
  `16-moods-actions.js`, persisted as `S.moodSeq` for my own pick): `setMood`, every arriving `mood` message, and every
  `hello` that reveals a mood the partner actually picked (`moodAt > 0`) and I haven't seen takes the next number; the
  higher stamp wins. A repeated hello with the same mood is not news and doesn't re-stamp; a never-picked partner
  (default mood) is adopted without a stamp so it can't out-rank my pick. `moodWith` keeps the old clock compare only
  for unstamped peer entries (defensive — can't happen with 0.34.32+ peers). `at`/`moodAt` still ride along in the
  messages for partners on ≤0.34.31. Test: `tests/moodseq.mjs` (both skew directions + the hello re-win regression).
- **`ACTIONS`**: one entry per kind of touch: `{ id, grp (zone regex), name (activity regex), who (pussy|cock), key, narr,
  fx: {arousal, sore, soreOn, gape}, stat, belly, care, cd, extended, label }`. Entries marked `extended` are controlled by the Narration → More action responses setting. The first entry that matches the zone, the activity
  and the receiver's body wins, so put specific entries first.
- `actionSeen(f)` runs for every activity that isn't penetration (and isn't milking): the **receiver's own script** applies
  the effects; the line follows the same rule as the act line (giver's script, or the receiver's if the giver has no
  Playmates), or the reverse for `narr: "receiver"` (belly reactions, because only the receiver knows their belly).
- Aftercare (`care: true`) only counts when the receiver is sore or had a scene in the last 20 minutes, so ordinary petting
  stays silent.
- `lastTouch` remembers what each person last did to me, and `onMyClimax()` uses it for `climax_*` lines (`CLIMAX_BY`).

## 13. Soreness, balls, finishing, plugging (`17-sore-balls-finish.js`)

- **Soreness:** `soreAdd(spot, x)` (lines when it crosses 4 and 8), `soreTick()` heals by `SORE_RECOVER` points per hour, three
  times faster until `ST.careUntil`. Penetration adds 0.2 (rough 0.5) plus 0.1 per size above your trained size. Sore holes
  pick `fuckin_<hole>_sore` lines in `bodyKey()`.
- **Balls:** `ballsDrain()` on every real-cock climax leaves 15% (60% if ruined); `loadFactor(level)` = 0.15 + 0.85 ×
  level; `ballsTick()` refills over `S.ballsRefill` hours. Under 25% the load uses the `*_dry` lines.
- **Finish buttons:** `finishPrompt()` posts a local note with `data-pm-finish` buttons when arousal is 80+ while you're
  inside someone with something that can cum (once per 3 min per partner). A capturing document click listener calls
  `finishPick()`, which sets `nextFinish` `{mode, area, plug}`.
- **Plugging:** a `load` with `plug: true` → `sealHole()` for the receiver's `S.sealMin` minutes. `plugged()` treats a sealed
  hole as plugged, so leaking stops, held-in lines run and `plugWatch()` narrates the gush when it expires.

## 14. Scenes, recaps, achievements, partner cards (`18-…`, `19-…`)

- `sceneTouch(mn, what)` starts or extends the scene (penetration, actions, loads, climaxes call it); `sceneAdd()` counts
  loads, mL and orgasms. `sceneTick()` ends it after `S.sceneIdle` minutes → `recapText()` → a local note (and the room, if
  `recapRoom`), `ST.lastRecap`, `achCheck(scene)`. A scene with only one action and no load gives no recap.
- `ACH` rows are `[id, title, how, test(stats, ST, scene)]`. `achCheck()` runs every tick and after loads and climaxes;
  adding one is one row.
- Partner cards read `ST.partners`; `partnerHit(mn, what, { hole, act, mlIn, mlOut })` fills them. The consent line uses
  `allowed()`; `relationOf()` names the relationship.

## 14b. The Key lock (0.18, locks 0.23)

`physical/31-chastity.js` + the Key app (`communication/30-key.js`). The wearer's lock is `ST.klock` (`holder`, `deps` for added keyholders,
`end`, `pen`/`penAdded`, `hideOk`/`hide`, `pin {salt,h}`, `log`); a keyholder's list is `ST.kholds[wearerMn]` (`role` holder or dep, the plain
`pin`, `log`); requests waiting are `ST.kreqs`. Hidden messages `kReq kAck kOpen kAdd kSub kHide kDeputy kPin kEvt kState` (also as friend
beeps `BnBPMKey`). The wearer's side decides who may do what with `lvl()`. The safeword (`klockSafeword`) is never gated by any option.
To lock another kind of item, add an entry to `GEAR`; the rest works on the item in `L.group`.

## 14c. Safety, selftest, backup (0.25)

`management/35-safety.js`: `safetyPause(why)` (remote pause + `irlStop` + `klockAlert`), the check-in clock `safetyTick()` (called every second from `99-start.js`), `safetyCard()`.
`36-backup.js`: `PRIVATE` is the one list of settings a shared file may never carry; `backupApply()` type-checks every value against `DEFAULTS`.
`37-selftest.js`: add a name to `NEED` (script breaks without it) or `NICE` (one feature breaks) when the code starts relying on another game function.

## 14d. Padlock room sync (0.31+; join trigger and the ask offer fixed 0.34.28)

Playmate Locks are real game padlock items (`41-lock-items.js` registers them, `42-lock-screen.js` is the inspect
screen, `40-lock-tiers.js` is the tier data, `39-locks.js` the shop). Bondage Club does not reliably carry an item's
custom `Property.LockedBy` to other clients, so every client keeps a **shadow**: `plock` messages carry the sender's
own lock list (`l`) plus a relay of locks it sees on others (`r`); `applyPlState` patches `LockedBy`,
`LockMemberNumber` and the `Lock` effect onto the room-side copy, snapshotting the prior state (`plockSnapshot`) so
expiry restores it. `plockSend` broadcasts on every change (forced) and at least every 60 s; since 0.34.28
`plockPeer()` also forces an announce the moment a **hello** arrives from a peer (3 s cooldown), so a player who
joins mid-scene sees locks within seconds instead of up to a minute. Shadow entries expire after 5 min without a
refresh (`PLOCK_TTL`); `plockTick` re-applies them every 2 s. Who may open is always decided on the **wearer's**
client (`mayOpen`, `plsetMsg` → `roleRankOf(from)` against the wearer's own lists). The viewer-side `byRole` in
`who()` is an optimistic offer only — since 0.34.28 it no longer calls `roleRankOf(me0)` on the viewer's client
(that asked how close the viewer is to *themselves*, always nobody, so "Ask to unlock" never showed on role locks).
The `securityHolder` sole/owner branch has the same viewer-side shape; it is display-only and wearer-validated.
Tests: `plocksync.mjs` (two players, settings/code/roles), `plockjoin.mjs` (a late joiner sees the lock fast),
`lockitems.mjs`, `padlocks.mjs`.

## 15. Known gaps and next steps

- Activity names for touching in R134 (especially `ItemPenis`/`ItemGlans` and some held-item ones) still need checking
  against `/pm trace` output from real games. Unknown names just get no line; add them to the `ACTIONS` regexes.
- Moods use each player's own clock for "who picked last". Clocks a few minutes apart can pick the wrong one; resend with
  `/pm mood`.
- The finish buttons rely on `ChatRoomSendLocal` keeping HTML attributes; if a game update sanitizes them, fall back to
  `/pm in|out|plug`.
- Ideas: a partner-side recap exchange (send the other player your numbers), more achievements, tickling and feet
  actions, an aftercare reminder after rough scenes.
- BnB's drawn body ignores `grow().ass`. Ask BnB for it, and for a public `FarmhandCompanion.wash()`.
- ~~There's possible double narration with the Dispensary's own "breed me" lines when both handle the same load.~~
  Addressed in 0.34.27 for load lines: we yield to the Dispensary's `load_<hole>` narration via its public `seed()`
  ledger (§8b, `S.bnbBreedLines`). Its ripe/knot/legs-up lines are its own and don't overlap ours; nothing left to do here.
- Inferred loads (partner without Playmates) use *your* load size setting. A separate "partner load size" setting would be better.
- Activity names for some held toys in R134 aren't confirmed. Ask testers for `/pm trace` output and add any new names to `penOf`.
- Restraint detection (0.34.29, §10b) is best-effort: real BC restraint item/pose names still need a pass with
  `/pm bound` from a real game (what the user actually wears when bound). Tune `BIND_STRONG`/`BIND_SLOT_WORD`/`BIND_POSE`
  from its output.
- ~~More narration batches: `react_*` tiers, sweet/rough mood variants of the expanded act pools, item-aware
  (`{toy}`/`{plug}`) variants.~~ Done in 0.34.29 batch 2: ~240 new lines — every react pool at every tier (incl. new
  `react_aftercare_1..4`), soreness reactions + tender/overwhelmed variants of being fucked, sweet/rough variants for all
  the expanded act pools, and the plug/toy pools. Line rules added to the batch-1 ones: react lines always name the
  reactor (`{n}`), keep their action word in the tickle/foot/step pools, never "{he} + verb".
- Remaining narration fill candidates: react lines that claim grabbing/clinging are not yet bound-aware (a bound
  character can still "clutch at {t}" — the §10b `_bound` swap could extend to react pools); item-aware cum lines
  (cumming while wearing a named toy); deeper `sore_idle_*` pools.
