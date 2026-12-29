# Changelog

Every version of BnB Playmates. Newest first. Each version also has developer notes where something works in a way that isn't obvious.

## 0.34.34 — 2026-12-29

Locks that notice tampering and rebuild themselves, presets for both lock screens, and narration that knows when a plug is holding the load in.

- **Key locks are now tamper-evident and self-healing.** If the saved data is edited to weaken a lock — a shorter time, a removed penalty, a swapped keyholder — the script notices on the next tick, puts the saved settings back and tells the keyholder. If the saved lock data is wiped while the lock is still worn, the wearer asks the keyholder to rebuild it and the keyholder answers with the key they still hold: the lock comes back exactly as it was (time, penalty, PIN and deputies intact). The safeword still always opens everything, and now also clears leftover lock items. On top of that, a keyholder gets one notice when a wearer they hold for hasn't checked in for over three minutes, and the wearer's card then says "no check-in for a while".
- **Padlocks got the same treatment.** Padlock settings are sealed against the same kind of saved-data editing. A worn padlock whose settings get wiped is rebuilt from the copy the room relayed, or the guard is told once. Refusals to open log-tier locks are written into the lock screen's History tab, and newly placed padlocks now have the guard on by default.
- **Lock presets.** The Key app's lock-up form saves up to eight named presets (gear, time, penalty, hideable, PIN, tier) with load and delete buttons, and the padlock's lock screen does the same for its editable fields (role minimum, member numbers, code type, penalty, hours, hide, guard, tamper penalty). Presets stay on your device and are checked field by field when they load.
- **Narration and realism.** A new **Partner load size (mL)** setting: an inferred load (the partner doesn't run Playmates) now uses it instead of a guess. A load into a hole that's already plugged or sealed speaks the plug-aware lines — the plug holds the load in, and every one of them still says so. Reaction lines no longer claim a bound character has free movement, and the soreness and idle pools run deeper.

- Developer note: `sealCore(L)`/`reseal(L)` in `31-chastity.js` snapshot the tamper-relevant core into `ST.kseal` and reseal at every legitimate mutation (startLock, kAdd/kSub, kPin, kGear, kRule, deputy add/remove, penalize; cleared on release); `klockTick` compares `sealSig` and restores the core on mismatch (`tamper++`, logE, `kEvt{e:"seal"}` to keyholders), adopting a missing seal once per session. Orphan probe: a worn MARK craft with no `ST.klock` sends `kLost` to `Number(S.keyHolder)` (2-min rate limit, 2-min post-release grace via `KL.relaxedAt`/`KL.lostAt`); the keyholder answers `kRestore` (rateOk 30 s, `role !== "dep"`), and the wearer accepts it only from `Number(S.keyHolder)`, rebuilding with `start=now, tamper=1`, re-equipping and resealing. `klockSafeword` now also removes orphan MARK items. Silence note: one-time `kholds[*].silentNoted`, rendered in the "Keys you hold" card. Padlocks: `ST.plseal` seals {end, guard, guardName, guardBy, hasCode, code, pen, tamperPenalty, tamperAlert, roleMin, nums}, resealed in saveFor/plsetMsg/restoreGuardedLocks and the mayOpen penalty branch, deleted in unlockSelf + lockItemsSafeword; `plockTick`'s wipe check rebuilds from the PLS relayed copy or notes once via `LI.wipeNoted`; `plopenMsg`'s refusal paths call `logLock` when `tierHas(tier, "log")`; `draftOf` in `42-lock-screen.js` defaults `guard: true` for fresh placements only. Presets: `S.kpresets`/`S.plpresets` (max 8) with `kpresetsClean`/`plpresetsClean` in `01-settings.js` (name clips, PENS/ROLEKEYS/HRS validation), local only, never synced. `S.partnerLoadMl` (0 → loadMl → 120) in the onOtherClimax inference; `cum_in_plug` pool in `04-lines.js` wired through `plugged(P(), hole)` in `handleLoad` and `tgtPlugged` in onMyClimax — both take a character object, since `plugged` compares against `P()` and reads the worn item. `_bound` reaction variants and deeper `sore_idle_*` pools. Tests: `tests/klock-guards.mjs` (seal tamper, one-time silence note, orphan kLost/kRestore over wire or beep, no re-equip noise), `tests/plock-refusal.mjs` (refusal said, `plno` sent, History entry), `tests/lock-presets.mjs` (save/apply/delete in both UIs), `tests/partner-load.mjs` (partnerLoadMl in the stats; cum_in_plug wording for a worn plug item and a virtual seal); the harness seeds `opts.st` into the save blob before the script loads.

## 0.34.33 — 2026-12-28

The phone's update news now comes from the branch you installed — beta gets beta's changelog.

- **What's new was reading the wrong branch.** The update checker fetched the version and the changelog from `main`, which lags behind `beta`, so the phone's What's new app kept showing main's old list (stuck at 0.34.29 for a while) and the "a new version is out" notices never fired for beta installs. Every build is now stamped with the channel it was built from (beta by default), and the checker reads both small files from that channel: the phone's news, the update beeps and the changelog link all follow the branch you installed. If your What's new looked outdated, it refreshes itself on the first check after this update (within six hours, or straight away with **Check for updates** in the app).
- **Developer notes stay on GitHub.** "- Developer note:" bullets in the changelog are for readers there; they no longer turn up as news items in the phone's What's new list and beeps.

- Developer note: `tools/build.mjs` fills `__CHANNEL__` in the bundle from `BNB_CHANNEL` (only `"main"` selects main; anything else, including unset, is `"beta"` — the branch this source tree ships on), and `27-update.js` validates the stamp with `/^(beta|main)$/`, falling back to `"beta"` when the file runs unbundled straight from src; `RAW`/`WEB` are built from `CHANNEL`, so the same source can serve either channel. `sections()` now skips `- Developer note` bullets (case-insensitive) on top of the old `**NOTES**` block skip; saved `ST.news` is replaced on the first successful check after the update. Tests: `tests/update.mjs` asserts both files are fetched from `beta/` (not main) and that a developer-note bullet reaches neither the beep nor the chat note; `tests/news.mjs` asserts the same for the What's new app.

## 0.34.32 — 2026-12-28

Scene moods that survive a bad clock, and a live Farm Dispensary card on the Overview.

- **The scene's mood no longer depends on anyone's clock.** Which of your mood and your partner's mood a scene runs on is now decided by the order each client *saw* the picks arrive — never by comparing timestamps from two machines. Before, a partner whose clock ran fast could have their mood win forever (every hello re-stamped it, even over a pick you made later), and a partner whose clock ran slow had their newer picks ignored on your side, so the two of you could watch the same scene run in different moods. Now the pick you observed last is the scene's mood. Partners on older versions still work both ways; there's nothing to configure.
- **A Farm Dispensary card on the Overview.** When BnB's Dispensary is running, the Overview shows what the farm has you on, read live: your active doses (name, the body part for Fill-Out, time left) and any parasites (name, who put them in, time left). Doses a future Dispensary adds show under a prettified name instead of going missing, and a Dispensary that misbehaves degrades to "Nothing dosed right now" instead of breaking the page. No Dispensary → no card.

- Developer note: mood ordering is a shared per-client counter — `moodStamp()` in `16-moods-actions.js`, persisted as `S.moodSeq` for my own pick (`setMood`). The receiver side (`09-room.js` `onMsg`) stamps a peer on every arriving `mood` message, and on a `hello` only when the revealed mood is news *and* the partner actually picked one (`moodAt > 0` is read as a did-they-ever-pick flag, never as a time; a never-picked partner is adopted unstamped so it can't out-rank my pick, and a repeated hello with the same mood no longer re-stamps — that re-stamp was the fast-clock bug). `moodWith` compares stamps, keeping the old clock compare only for unstamped entries; `at`/`moodAt` still ride in the messages for ≤0.34.31 partners. Test: `tests/moodseq.mjs` (both skew directions, the hello re-win regression, and the never-picked case). The card is `dispensaryCard()` in `20-overview.js`, reading `doses()`/`dose()`/`parasites()` off `bridge.real` with every read wrapped; `DOSE_LABEL` mirrors the Dispensary's own id→label set through 0.40.0 with a prettify fallback. The fake game's Dispensary now serves `window.__DOSES`/`window.__PARAS`; test: `tests/dispensary-card.mjs`.

## 0.34.31 — 2026-12-28

"Only my side" narration by default, a prominent mood display, and a wider line pool.

- **Your script now narrates only your own side.** By default each client narrates just what its own player does and what happens to that player — it never speaks for a partner who isn't running Playmates. Turn on **Narration → Narrate partners without Playmates** to get the old behaviour back (your script also narrates a partner's side so the moment isn't silent); it's off by default. Both directions are covered across the three narration points (the act line, the action/body line, and the load line), and your own side is always narrated either way.
- **Mood is now front and centre.** A large, mood-coloured banner sits at the top of the Overview: a glowing orb in the mood's colour, the mood name at display size, and a one-line blurb. Click it (or press Enter) to jump to Scene & Mood. The always-visible header slider still shows and sets the mood on every tab.
- **Many more narration lines** (~50 new): more ways to come on the outside, alone and caged; more being-fucked reactions in the ass, pussy and throat; more fucking, pegging and throat-fucking act lines; and more leaking, held and stuffed-belly lines that read how full or how used someone is. Sweet and Rough mood variants were added to the climax and body pools that were missing them (coming while being fucked, coming around a plug, and being throat-fucked). Everything is appended to the existing pools, so the no-repeat system keeps its memory of recent lines.

- Developer note: the side rule gates the three `!peers.has(...)` fallbacks — `penLines`'s `sayAct`/`bodyMine` and `handleLoad`'s `speak` (`09-room.js`) and `actionSeen`'s `narr` (`16-moods-actions.js`) — behind `S.narrateNoPM` (default `false`; `01-settings.js`, row in `14-page.js`). The test harness injects `narrateNoPM: true` so the existing tests that drive partners with `act()` (their member numbers never send a hello, so they aren't "peers") still assert the fallback narration, and `tests/side-rule.mjs` pins both directions across all three gates. Mood variants ride the existing `mkey()` mechanism (`key_sweet`/`key_rough` are used only when they exist), so the new pools are picked by mood with no selection-logic change; the word-ruled pools the tests assert on (`act_finger`/`act_fist`/`act_spank`, `climax_fingers`, `act_lick_pussy_sweet`, the belly lines, `cum_in`) are deliberately left untouched. The Overview banner is `overviewHtml()` in `20-overview.js` (`MOOD_THEME`) with its CSS in `14-page.js`; it's a `data-tab="room"` section with `role="button"`, reusing the page's existing click and keyboard delegation.

## 0.34.30 — 2026-12-28

A **Session Log** tab so you can see exactly what Playmates is doing — and hand it over when something's off.

- New **Diagnostics → Session Log** tab at the bottom of the Playmates menu. One screen with everything the script knows right now: your body and belly, worn and crafted items, restraints on you and everyone bound in the room, Companion/Dispensary bridge state, the last 100 events it watched (who did what to whom, with the item), and any errors this session. Plus a header line with the version, room state, master switch and hook health.
- **Copy log** puts the whole thing on your clipboard (with a fallback for browsers that block it), **Download log** saves it as a timestamped `.txt`, **Refresh** re-reads everything. Paste the export into a chat and you get precise help instead of guesswork.
- The activity trace behind `/pm trace` and `/pm debug` now keeps **100** events instead of 30, so a longer session is fully covered.
- Developer note: the tab is `logHtml()`/`sessionLogText()` in `14-page.js`; it composes the existing `statusText()`/`debugText()`/`boundText()`/`bridgeText()` from `13-commands.js` with `TRACE`/`ERRS`/`hookState` from `03-talking.js` — no new state. `boundText` is now exported from `13-commands.js`. Copy uses `navigator.clipboard` with an `execCommand` textarea fallback; download reuses the Blob/anchor pattern from `36-backup.js`.

## 0.34.29 — 2026-12-27

Bound-aware narration (no more claiming you're touching yourself when your hands are tied) and a much bigger line pool.

- **A bound character is never narrated touching itself.** When your hands are tied — restraint items in the hands/arms/legs/feet slots, unmistakable restraint names or effects anywhere, or a hogtie-style pose — the ambient desire lines stop claiming you tug at, claw at, smooth or tap your cage/belt, and a solo climax no longer claims cum on your fingers. New "_bound" variants narrate the straining instead (writhing against the ropes, the cage exactly where the restraints put it, coming with nowhere to catch it). Detection is best-effort by design, because item names differ between asset packs: **`/pm bound`** (alias `/pm restraints`) shows exactly what Playmates sees on you and on anyone bound in the room, and why. When nothing is detected the narration behaves exactly like before. It only changes lines — game actions are never blocked.
- **Many more narration lines** (~130 new): every tier of the ambient `want_cock`/`want_pussy` pools, the new bound cage/belt/lock pools, `cum_in`/`cum_on`/`cum_self`/`cum_cage`/`squirt`/`filled`, fucking, leaking, dripping and milking lines, action lines for fisting, fingering, handjobs, blowjobs, eating out, rimming, spanking, nipple and breast play and belly rubs, extra climax variants, and full-belly reactions. New lines are appended to the existing pools, so nothing repeats sooner than before.
- **Reactions got the same treatment** (~240 more lines): the body's answer to being touched now has more variety at every desire tier and for every kind of touch — headpats, kisses, hugs, belly rubs, tickling, foot play, stepping, oral, being filled, spanking, hands, fingers, breasts, nipples — plus brand-new aftercare reactions, soreness reactions (tender / sore / overwhelmed), tender-and-overwhelmed variants of being fucked, more soreness ambient lines, and more lines in the plug and toy pools. Sweet and Rough mood variants were expanded for fisting, fingering (both holes), handjobs, blowjobs, eating out, rimming, spanking, nipple and breast play, and cumming inside. Everything is appended, so the no-repeat system keeps its memory of recent lines.

- Developer note: `restrictions(C)` in `02-game-helpers.js` reads `C.Pose` plus worn items (strict `BIND_STRONG` on any slot, looser `BIND_SLOT_WORD` only inside hand/arm/leg/foot slots, `GAG_WORD` in mouth/head/hood slots, restraint effects). `desireTick` swaps `key` → `key + "_bound"` when bound and a variant exists (`want_cage_1..4`, `want_belt_1..4`, `lock_1`, `want_pussy_2` have them); `onMyClimax` picks `cum_self_bound` when bound and nobody touched you. Line-authoring rules the tests enforce: every `cum_in` line must contain "cums", "floods" or "empties" (`bnb-breed.mjs` tells a narrated load from a quiet one by those words); `act_finger` lines must say finger/clit, `act_fist` fist, `act_spank` spank/smack/swat/crack, `climax_fingers` "{t}'s fingers", belly lines must name the belly and the fullness (`features.mjs` picks from the pools at random). Reaction lines must always name the reactor (`{n}` — `desire.mjs` filters on it), keep their action word in the tickle/foot/step pools, and avoid "{he} + verb" constructions so they read right for they/them players. Covered by the new `tests/bound.mjs`.

## 0.34.28 — 2026-12-27

Locks sync between players in the room, including players who join later — and the "Ask to unlock" offer shows up.

- **Joining players see locks at once.** The lock lists were re-sent when they changed and every minute, but a player who joined the room got nothing until a minute happened to pass. Now a hello from anyone new re-announces the lock lists straight away (`plockPeer`, at most one forced announce per 3 seconds), so a joiner sees the locks on people's bodies within seconds instead of up to a minute — the "when someone joins" the code always promised but never did.
- **Role Latch locks offer "Ask to unlock" again.** On someone else's screen the offer asked "how close is the viewer to *themselves*" (friend lists don't sync between clients), which is always nobody, so a role-locked item showed "You don't hold the key to this one." with no way to ask. The offer is now what the screen always said it would be: anyone may ask, and **the wearer's game decides** — `mayOpen` and `plsetMsg` re-check the role on the wearer's side, so it still can't be faked from the other client.
- Fixed a stale test expectation: the Cipher Padlock's Overview says "A wrong try adds 15 min" (the test looked for the Code page's longer phrase).
- Developer note: `who()`'s `byRole` in `41-lock-items.js` no longer calls `roleRankOf(me0)` on the viewer's client; `plockPeer()` sits next to `plockSend()` and is called from the hello case in `09-room.js`. New `tests/plockjoin.mjs` (Amy joins after the lock, must see it well inside the 60 s window). The `securityHolder` sole/owner branch in `who()` has the same viewer-side shape but is display-only and wearer-validated; left alone for now.

## 0.34.27 — 2026-12-27

No more double-narrating a load BnB's Dispensary already narrated.

- When the Dispensary's breed-anywhere books a load (partner on your dose ladder), it says its own load line. Playmates now snapshots the Dispensary's public seed ledger when a load arrives and checks again 4 seconds later: if the count moved, BnB spoke, so the `cum_in` line for that load is skipped. Your body, stats, scene and partner card still update exactly as before. If BnB didn't book it — no Dispensary, breed-anywhere off, or the partner isn't on your ladder — the line is said as before.
- New setting under **BnB link**: **BnB's breeding lines** — *Yield to BnB* (default) or *Always narrate* (the old behaviour, lines can double).
- Three extended action lines now name their action, so a fingering line always reads as fingering ("shallow strokes of {his} fingers"), a spank line as a spank ("a measured rhythm of smacks") and a foot line as a foot ("the sole of {t}'s foot"). They were the only lines in their pools that a player (or the test suite's action check) could not recognise; the same call 0.34.25 made for the step lines.
- Developer note: `seedSnap()`/`seedBooked()` in `11-bridge.js` read only the public `FarmhandDispensary.seed()` (`loads`/`ml`), verified against Dispensary 0.40.0. The delayed check lives in `handleLoad` (`09-room.js`, `bnbWait` map, 4 s window, guarded by `S.on`, `inRoom()` and a room-change check). The fake game has an opt-in fake Dispensary (`player.dispensary`, ledger in `window.__SEED`); covered by `tests/bnb-breed.mjs`. The whole bridge was re-verified against Companion 0.129.0 / Dispensary 0.40.0 this release — see the updated facts in docs/HANDOFF.md §8.

## 0.34.26 — 2026-12-18

Fix the Arcade app: Tic-Tac-Toe wouldn't start and some games had no way back.

- Tic-Tac-Toe (against the phone and pass and play) opened the Arcade menu again instead of the board. The game never recognised its own mode. Room play used the same check, so it is unblocked too.
- Prompt Dice now has a back button.
- Inside any game the phone's top-left button says "‹ Arcade" and returns to the Arcade menu. It only goes Home from the menu itself.
- Going back out of a room game tells your opponent you left.
- Developer note: `arcadeBack()` feeds the phone's `back` slot. Covered by the new `tests/arcade.mjs`.

## 0.34.25 — 2026-12-17

Keep the step narration cue clear across the full randomized line pool.

- Make every alternate step line explicitly describe stepping or pressing, keeping the response recognizable and the multi-player action check reliable.

## 0.34.24 — 2026-12-17

Add phone Arcade and a Pet pattern game.

- Add Tic-Tac-Toe against the phone (easy or unbeatable hard), local pass-and-play, and room invites for two Playmates users.
- Add Snake, three Codebreaker difficulties, a daily code, Memory, and opt-in Prompt Dice; save personal game records.
- Add `/pm actions` to list recognized actions and their configured narration pool sizes, plus `/pm arcade` as a phone shortcut.
- Add a Pet color-pattern memory game alongside the existing direction-guessing game.
- Arcade prompts are suggestions only and never trigger character actions.

## 0.34.23 — 2026-12-17

Match the dashboard frame and clean up duplicate status.

- Add the wider margins shown in the desktop reference while keeping the narrow layout full-screen.
- Remove the extra Plugs footer; the physical-state illustration already shows plug status.

## 0.34.22 — 2026-12-17

Bring the dashboard illustration closer to the design reference.

- Give the dress form its rose outline glow and a subtle plum fill.
- Show live belly volume and capacity beneath the stage in the body callout.
- Keep capacity, mood, desire, permissions, activity and progress based on the player's current settings and state.

## 0.34.21 — 2026-12-17

Add more varied action and desire narration.

- Expand the action line pools for tracked touch, care, and playful actions, including headpats, kisses, hugs, and aftercare.
- Avoid reusing a line from the recent five choices for the same action and player pair when the pool is large enough.
- Add desire reactions for hand, finger, breast, nipple, belly, tickle, foot and step actions, with intensity-scaled reactions.
- Tie desire tiers more closely to the game's arousal meter, while keeping denial, recent release and Key timers as context; add calm, content reactions to gentle touch.
- Add optional, infrequent random heat surges at Needy desire or higher. They are narration only and can be disabled under **Narration**.
- Keep wearer reactions behind the existing consent checks and cooldowns.
- Add a beta-specific auto-updater so beta testers don't accidentally load stable/main; keep beta and stable installers separate.

## 0.34.20 — 2026-12-17

Make action narration respond to accumulated strain and repeated use.

- Add Quiet, Adaptive and Expressive reaction styles. Repeated actions in a scene and soreness can shift responses from tender to sore to asking for a pause.
- Add distinct wearer-side reactions when both players use Playmates, while retaining the existing action narration and cooldowns.
- Roughness comes from the action's intensity, not the selected mood; strong soreness affects pleasure and reaction lines in every mood.
- Keep adaptive body effects behind the wearer's existing consent settings. Reactions are narration only and do not stop Bondage Club actions.
- Document the reaction thresholds and extension points in `docs/narration-dynamics.md`.

## 0.34.19 — 2026-12-17

Fix the Overview silhouette mode toggle.

- Pass the selected Subtle or Interactive mode into the Overview renderer so clicking the control changes the illustration.
- Keep beta userscript updates pointed at the `beta` branch.

## 0.34.18 — 2026-12-17

Redesign the settings Overview as a live dashboard.

- Add a dark plum card layout with grouped navigation, a collapsible More group, responsive layout, and setting search shortcuts.
- Add a body state illustration with optional interactive callouts, volume and vitals cards, mood and consent controls, achievement progress and recent activity.
- Keep dashboard controls wired to the existing settings, narration, consent and save paths.
- Document the design, state contract, keyboard behavior and responsive breakpoints in `docs/ui-redesign.md`.
- Remove the unused root-level legacy bundle; the maintained install files remain under `dist/`.

## 0.34.17 — 2026-12-17

Expand event-aware action narration.

- Add contextual responses for tickling, foot massage and stepping.
- Add a Narration setting to switch the added response categories off without disabling existing action lines.
- Keep the existing per-pair action cooldowns, mood variants, consent gate for wearer-side effects, scene tracking and recap labels.
- Extend feature coverage with fixtures for all three game activities.
- Update loader fallback ordering: retry a failed known release without ever substituting untested main; when the API is offline, try a cache-busted branch before saved code.

## 0.34.16 — 2026-12-15

Fix: the update notice that never went away ("0.34.15 is out, you have 0.34.13").

- **Cause.** The published `dist/bnb-playmates.user.js` for 0.34.15 had the right version in its header but the old `VERSION = "0.34.13"` inside its code. So every copy reported itself as 0.34.13, and the in-game check (which compares GitHub's header with that inner version) kept saying a newer one was out, however often you reloaded. Violentmonkey also saw 0.34.15 as already installed and wouldn't update.
- **Fix.** Rebuilt, and bumped to 0.34.16 so the update goes through for everyone (Violentmonkey and the auto-updating loader).
- **So it can't happen again:** `node tools/build.mjs` now stops if the header, the code and `package.json` disagree on the version, and `tests/version.mjs` (run first in `npm test`, on the files exactly as committed) checks package.json, the published file's header, its inner version and the top CHANGELOG entry.

**NOTES 0.34.16**

- Always commit `dist/` from the same `node tools/build.mjs` run as the version bump. `git diff --exit-code dist/` after a build in CI would catch a stale dist too.
- If you had both the regular script and the auto-updating loader installed, remove the regular one (the loader says so in its description): two copies fight over `window.BnBPlaymates`.

## 0.34.15 — 2026-12-15

Add optional anti-removal protection and tamper consequences to Playmate locks.

- Every lock can be configured to restore itself if removed; the wearer’s safeword still opens it.
- Sole-Key and Sovereign Vault settings allow authorized keyholders to configure alerts and timer penalties (when the Vault has an active timer), and record tampering in lock history.
- Update the Lockshop descriptions and README with the new options and client-side protection limits.

## 0.34.14 — 2026-12-15

Relay visible Playmates locks across room clients even when lock placer metadata is missing from a room copy.

- Clients share visible custom Playmates locks on other room characters without requiring the local appearance copy to report a matching placer member number.
- Receivers accept relayed lock snapshots even when the lock's placer metadata differs from the relaying client.

## 0.34.13 — 2026-12-15

Publish synced locks from the wearer's client to the room.

- When Playmates applies a remotely placed lock to the wearer’s own item, it now sends the updated appearance to the room server.
- Lock diagnostics now distinguish wearer syncs from remote-placement syncs.

## 0.34.12 — 2026-12-15

Fix lock tabs and sync locks placed on other Playmates users.

- The published lock screen now uses the matching tab data, so it displays tab names and icons instead of color codes.
- A placer broadcasts custom locks they put on another room member; that wearer's Playmates client applies and refreshes the lock locally.
- Removed remote locks clear the temporary lock state and restore the item properties that were there before sync.

## 0.34.11 — 2026-12-15

Use the Playmates theme in the lock settings UI.

- Match the add-on's wine-black background, rose accents, gold highlights, typography and settings-window layout.
- Keep the panel centered on desktop and full-screen on narrow displays.

## 0.34.9 — 2026-12-15

Match the Playmates lock screen to Bondage Club's parchment UI theme.

- Replace the dark overlay and sidebar with the game's warm beige-and-gold palette.
- Keep the clearer lock navigation, settings layout, and narrow-screen support.

## 0.34.8 — 2026-12-15

Redesign the Playmates lock settings screen.

- The lock panel now uses a compact, high-contrast layout with a persistent lock identity and clearer page navigation.
- The lock screen adapts to narrow displays and keyboard focus.
- Open a lock's settings by inspecting its padlock in the game, as with Divine Padlock.

## 0.34.7 — 2026-12-15

Make the Sole-Key access page explain approval and remove its unused save button.

- The page now explains when wearer acceptance is required.
- Static Sole-Key access details no longer show a Save changes button.

## 0.34.6 — 2026-12-15

Match padlock controls and enforcement to the Lockshop tier options.

- Chrono and Vault member-number/role keyholders can edit the countdown and hide it; the wearer’s game validates each change.
- Vault separates hiding its timer from hiding its settings. The wearer sees who placed it and the public note, while the other lock settings and pages are hidden.
- Wrong-code penalty time now extends an active Vault countdown, while the configured penalty blocks further attempts.
- Lock editor copy describes penalties and hidden settings accurately.

## 0.34.5 — 2026-12-15

Align purchased padlock menus with their Lockshop options.

- Sole-Key now has a Keyholders page that explains its restricted opener rule and the owner safety exception.
- Sovereign Vault now has Setup and History pages for its five-minute self-lock setup window and saved settings history.
- Vault settings record recent updates and enforce the five-minute setup period for self-placed locks.
- The Lockshop labels its hidden option accurately as hiding the timer from the wearer.

## 0.34.4 — 2026-12-15

Make player-to-player lock sync more reliable and preserve game-owned lock state.

- Key requests retry while awaiting a response. Duplicate requests can recover a lost acceptance, including the code verification data, without creating another request.
- Keyholder time commands carry persistent operation numbers. Wearers ignore duplicates and send an acknowledged state; keyholders keep retrying until that exact operation is acknowledged.
- Active key locks send a state heartbeat and resync when a keyholder joins the room. Stale commands receive an off response so old key lists can clear.
- Padlock state retries after failed sends, removes stale peer lock entries, and restores the original game lock properties and effects when a room-side shadow lock expires.
- Narration avoids repeating the same template for the same action and player pair on consecutive lines.
- Removed stale root duplicates, obsolete one-off patch scripts, and documentation that no longer described the source layout. The built userscripts in dist remain.

**NOTES 0.34.4**

- Key open/add/sub retries reuse the same operation number. The wearer stores the latest number per keyholder before applying the action, and a duplicate returns the current state without applying again.
- Room-side padlock overlays snapshot prior lock fields and the Lock effect. On expiry/removal they restore those values only if the overlay still owns the current lock, avoiding clobbering later game changes.
- Simulated browser regressions cover retry after a dropped acknowledgement, failed padlock sync sends, restoration of native locks, and varied narration. Live Bondage Club sessions were not available for verification.

## 0.34.3 — 2026-12-15

Fix missing padlock pictures in menus that render icons as real HTML images.

- Watches only for image elements whose source is a Playmates padlock preview path, then replaces that unavailable game asset path with the padlock's embedded icon. This covers both markup-created images and later `src` changes; unrelated page images are left alone.
- Keeps the existing game image-loader hook and canvas preview fallback for menus rendered through Bondage Club's drawing functions.
- `/pm item status` reports whether the DOM observer started and how many preview images it repaired.
- The DOM observer has not been verified in a live Bondage Club room. It observes document image-source and child-list mutations, then processes only matching Playmates padlock paths.

**NOTES 0.34.3**

- `41-lock-items.js`: `watchImages()` repairs real `<img>` previews using a narrowly matched selector, and `fixImg()` limits substitutions to the four registered padlocks. The `DrawAssetPreview` fallback remains active for the canvas-based menu path. This patch addresses padlock preview icons; the attached handoff does not establish that it fixes the small lock badge drawn over an already-locked item in every game screen, so that still needs a live-game check.

## 0.34.2 — 2026-12-15

Safety release after a crash report in a busy room.

- **Emergency switch.** `/pm item locks off` (then reload the game page) turns the padlock items completely off: no items, no picture hooks, no lock lists sent or read. `/pm item locks on` turns them back on. Use it to find out whether Playmates is involved in a crash.
- **Removed the page-wide `setAttribute` patch** added in 0.34.1. It touched every element on the page for every mod, which was more reach than the icon fix needed.
- The lock list is now neither sent nor read while the padlock items are off or never started.
- Test: `tests/lockitems.mjs` checks the switch.

**NOTES 0.34.2**

- The crash seen on someone joining came from ClubGaming's own code (`prune` reading `.MemberNumber` of an undefined entry). Nothing in Playmates writes to `ChatRoomCharacter`; we only read it (`charOf`, `29-items.js`), so this is not confirmed to be ours. If it still happens with `/pm item locks off`, and then with Playmates disabled in the userscript manager, it isn't Playmates.

## 0.34.1 — 2026-12-15

Two fixes for the new padlocks: other players didn't see the lock, and the icons were missing.

- **Other accounts now see the lock as locked.** The game counts an item as locked when its effects include "Lock". We put the lock back on other players' copy of the item (0.31.2) but without that effect, so the game still showed it as unlocked. It's added now (and taken off again when the lock opens).
- **Icons.** If the game never asks for our picture (so the square in the item menu stays empty), Playmates now draws the picture into that square itself. It switches itself off as soon as the game does ask for one, so you never get two. The picture is also given to the game if it sets the image with `setAttribute`.
- `/pm item status` now also says how many lock lists were sent and received, and whether the preview was hooked and how often we drew into it.
- Tests: `tests/plocksync.mjs` checks the effect; `tests/lockitems.mjs` the drawing fallback.
- Not done: the small lock badge on a locked item in the list is drawn by the game from the same picture, so it needs the first fix to work; I can't tell yet whether it does.

**NOTES 0.34.1**

- `41-lock-items.js`: `applyPl` sets/removes `Property.Effect "Lock"`; `previewOverlay` is a `DrawAssetPreview` hook that calls `DrawImageResize(art, …)` only while `LI.imgAsked === 0` (guessing the game's 225×275 box). `29-items.js`: `installAttrHook`.

## 0.34.0 — 2026-12-15

The Chrono Padlock and the Sole-Key Padlock are real items too, and the item icon fix.

- **Two more padlocks as game items**, with your artwork (the final images, already transparent, so the shackle gap and keyholes show through): the **Chrono Padlock** and the **Sole-Key Padlock**. Like the first two they sit in the game's item menu once you own one, go on the chastity, sync to other Playmates players, open the big lock screen on Inspect, and the safeword opens them.
- **Their pages come from their tier.** Chrono: Keyholders, Lock & timer (with hide the time), Note. Sole-Key: Overview and Note only. Nobody else holds a key; the wearer's owner can open it as a safety (the wearer's game checks).
- **Item icon in the menu.** The picture is now also handed out when the game's own picture loader asks for it (before it only worked through the image hook), so the square in the item list shows the lock instead of staying empty. `/pm item status` now says how many times the game asked for our pictures and what the last request looked like, so if an icon is still blank we can see why.
- The Sovereign Vault is the only lock without its own item and picture left; it keeps the game's High Security Padlock until its art is made.
- Tests: `tests/lockitems.mjs` covers the four items, the picture loader and the pages of the Chrono and Sole-Key locks.

**NOTES 0.34.0**

- `41-lock-items.js`: `ITEMS` now has four rows; `artFor(src)` + a `DrawGetImage` hook (priority 5) answer `.../Preview/<name>.png` with the already-loaded picture; `mayOpen` has the sole-key owner safety. `29-items.js`: the image-hook pattern accepts any `Bnb…` name that has an entry in `EXTRA_ART`, so a new lock needs no regex change. `lock-art.js`: new `ART_CHRONO`, `ART_SOLE` (128 px, made by keying out near-black).
- Not done: the Sole-Key's "a placer who isn't whitelisted needs the wearer to accept" and the Chrono "keyholders can extend or shorten" (only the placer edits for now).
- Not checked in the real game: whether `DrawGetImage` is the function the item menu uses for the icon. If the icon is still blank, send the `/pm item status` line.

## 0.33.0 — 2026-12-14

The lock screen is now a full page, opened from the game's own "Inspect the lock" button, and the Role Latch and Cipher Padlock get their real options.

- **Press the padlock-with-a-magnifier button** on a locked item and the lock opens on its own page: a parchment screen with a menu down the left and cards of label/value rows (Status, Ways to unlock, Unlock), in the style of the Divine Padlock mod. It replaces the game's blank screen for our locks, and no longer pops up just because you selected the item. Other padlocks still get the game's own screen.
- **Each lock shows only the pages of its tier.** The **Role Latch** has Overview, Keyholders (who may open it by role, and member numbers) and Note. The **Cipher Padlock** has Overview, Keyholders (member numbers), Code and Note. Timers belong to the tiers that have them, so these two no longer have one.
- **Roles.** The placer picks who may open a Role Latch: anyone running Playmates, or friends, whitelisted people, family, lovers or only the owner (each also includes everyone closer). The **wearer's own game** judges how close someone is, so it can't be faked from the other side.
- **Code and penalty.** A Cipher Padlock can have a 6-digit PIN or a password (6 to 32 characters) and a penalty: a wrong try locks that person out for 5, 15, 30 or 60 minutes. The wearer's game only ever receives a salted hash of the code, and the room never sees it. Only the placer can see the code, and only on the game where they set it.
- **Unlocking.** The placer and the listed member numbers open the lock with the key. Anyone else types the code, or taps "Ask to unlock" on a Role Latch. If the wearer's game says no, you're told why, and a wrong code shows how long you're locked out.
- Locks from 0.32 keep their note. A lock that was set to "anyone in the room can open it" becomes "Anyone running Playmates". A timer set on a Role Latch or Cipher Padlock is ignored from now on.
- Tests: `tests/lockitems.mjs` (the screen, its pages per tier, saving, the PIN rules, the fallback) and `tests/plocksync.mjs` (two players: sync, who may open it, codes, lockouts, roles).

**NOTES 0.33.0**

- `42-lock-screen.js` is the screen (`openLockScreen`, `lockScreenTick`); `41-lock-items.js` keeps the settings (`cleanS`, `getS`, `saveFor`), the rules (`mayOpen`) and the messages (`plset`, `plopen`, and the new `plno` that carries a refusal back). It hooks `DialogExtendItem` at priority 5; the old "the game's own screen is up" check is kept as a fallback only.
- Settings on a lock: `{ note, end, hide, roleMin, nums[], code { salt, h, type }, hasCode, ctype, pen }`. The wearer keeps the full copy in `ST.plocks`; the room gets `pubS()` (no code). The placer's own copy of a code is `ST.plcodes["wearer:group"]`.
- `40-lock-tiers.js` has the role ladder (`ROLE_RANK`, `roleRankOf`). "Family" is approximated: the same owner as the wearer, or owned by the wearer.
- Not checked in the real game: the item-menu button's arguments (the hook accepts the lock or the item in either order and the group of the focused item), and whether the screen should also hide the game's chat while open.

## 0.32.0 — 2026-12-14

A big lock screen for our padlocks, like Divine Padlock's.

- **Opens when you look at the lock.** Inspect an item locked with a Cipher Padlock or Role Latch and a full lock screen opens: the lock and its picture, who it's on, who placed it, its status and time left, the note and who may open it. **Close** hides it.
- **Settings for whoever placed it:** a note shown to anyone who looks, a timer (1 hour to 7 days, counted from when you save), hide the time left from the wearer, and who may open it (only you, or anyone in the room running Playmates). It works the same whether the lock is on you or on someone else.
- **Unlock** (tap twice). On someone else's lock it asks the wearer's own game to open it, and the wearer's game checks that you may. When the timer ends, the wearer's game opens the lock by itself. The safeword still opens everything.
- Settings are saved with the wearer and sent to the room with the lock list, so everyone sees the same note and timer.
- Tests: `tests/lockitems.mjs` and `tests/plocksync.mjs` cover the screen, the settings, asking for the lock to be opened, and an outsider being refused.
- Still to do: a code for the Cipher Padlock, roles for the Role Latch, the other three locks and their pictures.

**NOTES 0.32.0**

- `41-lock-items.js`: the lock screen (`#pm-lockbox`, HTML overlay), settings `{ note, end, hide, open }` in `ST.plocks["wearer:group"]` (wearer's copy) and `PLS` (seen from others); `plset` (placer → wearer, checked against the item's `LockMemberNumber`), `plopen` (anyone → wearer, wearer decides), the timer runs in `plockTick`. `plock` entries now carry `s`.
- `01-settings.js`: `ST.plocks`.
- Not verified in the real game: which dialog state the game is in when you inspect (the screen opens when the item in focus is locked by one of ours, so it may also open from the lock menu).

## 0.31.2 — 2026-12-14

Other Playmates players now see your padlock.

- **Sync.** When a Cipher Padlock or Role Latch is on you (put on from the game's menu or by the Key app), Playmates tells the room: which item, which lock, who placed it. It is sent when it changes, once a minute, and when someone joins. Players running Playmates put the lock back on their own copy of your item, so they see it locked and can look at it, and the lock panel works for them too. It goes away on their screen when you open it.
- This is on their screen only and sends nothing to the game's server. Players without Playmates still see what the game itself shows.
- Test: `tests/plocksync.mjs`.
- Still to do: the settings menu on the lock (keyholders by role, timer, code, note), the other three locks and their pictures.

**NOTES 0.31.2**

- `41-lock-items.js`: `plockSend` (wearer side, called every 2 s and from `hello()`), `plockMsg` / `applyPl` (receiver: sets `Property.LockedBy` and `LockMemberNumber` on the copy of the item and calls `CharacterRefresh(C, false, false)`; clears what it set when the list shrinks or after 5 minutes of silence). New message type `plock { l: [{ g, n, by }] }`, handled in `09-room.js`.

## 0.31.1 — 2026-12-13

Fix: a Cipher Padlock or Role Latch put on from the game's own lock menu now has a lock screen and can be opened.

- **Lock screen.** While you look at an item locked by one of our padlocks (the Inspect the lock screen, or the lock menu), a small panel shows next to it: what lock it is, who placed it, who wears it, and an **Unlock** button (tap twice) for whoever may open it. Before this the game's own screen was blank, because it doesn't know our locks.
- **Who can open it.** The one who placed it (and you, on a lock you put on yourself). A lock from the Key app is opened by its keyholder through the Key app, so both players stay in step.
- **The safeword opens every Playmates lock on you**, including one someone placed by hand from the game's menu.
- **Icons.** The two pictures are now also put straight into the game's picture cache, so the item menu shows them even if the game doesn't go through our image hook. `/pm item status` now reports the lock items (how many pictures were cached and how many times the panel showed).
- Still to do: the options screens for a hand-placed lock (keyholders by role, timer, code, note), the other three locks and their pictures.
- Test: `tests/lockitems.mjs` now covers the panel, Unlock and the safeword.

**NOTES 0.31.1**

- `41-lock-items.js`: `focus()` finds the item in the dialog (`DialogFocusItem`, else the focused group's item) whose `Property.LockedBy` is one of ours; the panel (`#pm-lockbox`) is an HTML overlay like the milker's, because we don't know the game's lock-screen function names. The placer is `Property.LockMemberNumber` (what `InventoryLock` records). `seedPictures()` fills `DrawCacheImage`. `lockItemsSafeword()` is called from `klockSafeword()`.
- `31-chastity.js`: `klockHeld(mn)` / `klockGiveKey(mn)` let the panel hand over a Key-app key.
- Not verified in the real game: that the game accepts our `InventoryUnlock` on someone else's item (the other player's game decides), and which screen the icons are shown on.

## 0.31.0 — 2026-12-13

The Cipher Padlock and the Role Latch are now real items in the game.

- **Both show up in the game's own item menu** (the Misc group, next to the game's padlocks) with their own pictures and names, once you own one. You get one entry for each tier you own, and it goes away when you've used them all up.
- **They are the padlock that goes on.** When you lock yourself in with a Cipher Padlock or a Role Latch, the chastity gets that padlock, not a stand-in game padlock. A tier with no picture yet (Chrono, Sole-Key, Sovereign Vault) keeps using the game padlock it's listed with.
- Only people running Playmates can see these items; to everyone else the lock on your chastity looks like a plain lock. Your saved account inventory is never changed (they're added locally each time the game loads).
- Test: `tests/lockitems.mjs`.

**NOTES 0.31.0**

- `src/game/41-lock-items.js`: `ITEMS` (tier, asset name, description, picture), `lockItemsInit` (AssetAdd with `IsLock: true`, `Wear: false`), `lockItemsSync` (the item menu follows `have(tier)`), `lockItemFor(tier)`. `lock-art.js` holds the 128 px icons made from the artwork.
- `29-items.js`: the image hook also answers `Bnb(CipherPadlock|RoleLatch)` pictures: the Preview path gets the icon (`EXTRA_ART`), anything else a clear 1×1.
- `40-lock-tiers.js`: `padAsset(id)` prefers the tier's own item. To give another tier an item: add its picture, a row in `ITEMS`, and (nothing else needed in the tier).
- Not verified against the real game: whether R134 accepts `IsLock` in `AssetAdd`, and how the game's own lock menu treats these locks if you pick them there by hand (the safeword in Playmates always opens the Key lock either way).

## 0.30.0 — 2026-12-13

Playmate Locks, step 1: five lock tiers, a Lockshop to buy them and a Keyring to keep track of them.

- **Five lock tiers** replace the old padlock presets. Each one has only the options listed for it: **Role Latch** (role keyholders: friend, whitelist, family, lover, owner, or member numbers; a note), **Cipher Padlock** (keyholders, a 6-digit PIN or long password, penalty time for failed tries, a note), **Chrono Padlock** (keyholders, a countdown that keyholders can extend, shorten or hide, a note), **Sole-Key Padlock** (only the placer opens it, plus your owner as a safety; a note) and **Sovereign Vault** (all of it: keyholders, PIN/password, timer, penalty, hidden settings, an action log and a 5-minute setup window when you lock yourself).
- **The Locks app is now Playmate Locks, with two tabs.** **Lockshop** sells each tier for game money ($20 / $40 / $40 / $60 / $150), listing what it can do and which real game padlock it goes on as. **Keyring** shows the locks you own, the lock on you and who holds its key, and the keys you hold for other people (with the lock type).
- **The Key app** offers the free **Plain** lock (as before) and the five tiers; you can only pick a tier you own, and a tier you use is used up when it goes on. Padlocks bought in 0.29 carry over: Trial became Role Latch, Mystery became Chrono, Code became Cipher and Long haul became Sovereign Vault (never more than 99 of one tier). The free Classic is now the Plain lock.
- Still to come in the next steps: placing a lock on another player with their consent, the Sole-Key and setup-window rules, and each tier's own options screen. Until then a tier sets its starting terms, and every option can still be changed in the Key app.
- Tests: `tests/locktiers.mjs` (old padlocks turning into tiers), and `tests/locks.mjs` / `tests/padlocks.mjs` now cover the Lockshop, the Keyring and the tiers in the Key app.

**NOTES 0.30.0**

- `src/physical/40-lock-tiers.js` is the one place that defines the tiers (`TIERS`, each with `price`, `bc` game padlock, `opts` and starting terms `t`), plus `tierOf`, `tierName`, `tierHas(id, opt)`, `have`, `owned`, `padAsset`, `ROLES` (the role ladder) and `SETUP_MS` (the 5-minute window). `tierHas` is what the next step will use to show and enforce only a tier's own options; the plain lock ("") has every option except `sole`. To sell a new tier: add a row there and its id to `TIER_IDS` in `01-settings.js`.
- `01-settings.js`: `S.locksOwned { tierId: count }`, `kTier()` (also maps the 0.29 ids), `ST.klock.lockId` is the tier on you ("" = plain), `ST.kholds[mn].tier` is the tier on someone you hold the key for. `kState` now carries `tier`.
- The ideas (tiers, role ladder, sole key, setup window) are adapted from the Divine Padlock mod's design (GPL-3.0); no code was copied, and this repo stays MIT.

## 0.29.0 — 2026-12-12

A Locks app: buy padlocks with your game money, and they go on for real.

- **New Locks app** (get it in the Store). It shows your game money and sells the padlocks: **Classic** (free, always yours), **Trial** $10, **Mystery** $40, **Code** $60 and **Long haul** $100. Buying takes two taps (the first asks, the second pays), and you can't buy what you can't afford.
- **They are real padlocks in the game.** When you lock yourself in with a bought padlock, it goes on your chastity as that game padlock (Mystery: Intricate, Code: Exclusive, Long haul: High Security, Trial and Classic: Metal; if your game doesn't have one, the Metal Padlock goes on). The padlock is **used up** once the lock goes on.
- **In the Key app** you can only pick a padlock you own. The buttons show how many you have (×2) and a 🔒 for ones you'd have to buy. Changing the terms by hand (Custom) stays free.
- The **safeword** still opens every lock, whichever padlock it is.
- Payment goes through the game's own money function, and a padlock is only handed over once your money has really gone down. A game that doesn't take the payment never gives a free padlock.
- Tests: `tests/locks.mjs` (and `tests/padlocks.mjs` now buys its padlocks first).

**NOTES 0.29.0**

- `39-locks.js` is the shop; `PADLOCKS` rows in `31-chastity.js` now have `price` and `bc`. To sell a new padlock add a row there. `S.locksOwned` is `{ id: count }` (cleaned on load, at most 99 each). `ST.klock.lockId` says which padlock is on, `owned(id)` and `padAsset(id)` are exported from `31-chastity.js`.
- Money is `Player.Money`, spent with `CharacterChangeMoney(Player, -price)`. If that function is missing, buying is switched off with a note.
- **Not checked in the real game:** which padlock names exist in your game version (the fallback is Metal), and whether the game's own padlock rules (such as who may open an Exclusive or High Security padlock) get in the way. Playmates still opens its own locks through the timer, the keyholder and the safeword.

## 0.28.0 — 2026-12-12

Padlock types for the Key lock.

- **Pick a padlock** when you lock yourself in: **Classic**, **Trial**, **Mystery** (time may be hidden), **Code** (also opens with a six-digit code) and **Long haul**. One tap sets the time, penalty, hidden time and code; you can still change any of them, and it then shows as Custom.
- Every padlock is made of the same safe parts, so the **safeword always opens all of them**.
- Test: `tests/padlocks.mjs`.

**NOTES 0.28.0**

- `31-chastity.js`: `PADLOCKS` is a list of `{ id, name, for, blurb, t }`. Add a row to add a padlock. `for` is what it locks (only `"chastity"` so far, so other kinds can share the list later). `padOf(sel)` finds which padlock the current terms match. Nothing was copied from Divine Padlock (GPL-3.0); these are our own presets.

## 0.27.0 — 2026-12-11

An app Store. Each player installs the apps they want on their own phone.

- **New Store app** on the phone (always there, like Settings). It lists every app you can **Get**, with a short description, and the ones you have under **Installed**, each with Open and Remove.
- **Per player.** What you install is saved with your own settings, so it follows you and never changes anyone else's phone.
- **New players start with Messages, the Store and Settings.** Players who had settings saved before 0.27 keep every app they had.
- **Removing only hides an app.** Everything you set up in it is kept and comes back if you install it again. Removing Lovense or XToys also stops it driving a real toy.
- **Some apps can't be removed while in use:** Key while you are locked in or holding keys, and Remote while remote control is active.
- **Opening an app you don't have** (for example from a Remote button or `/pm remote`) takes you to the Store with "Install it to open it". Requests waiting for an app you haven't installed show as a badge on the Store.
- Installing takes a moment ("Installing…") so it feels like a real store. Nothing is downloaded.
- Test: `tests/store.mjs`.

**NOTES 0.27.0**

- `38-store.js`: the catalog (`CATALOG`), `installed(id)`, `install()`, `remove()`, `whyNot(id)`, `storeBody`, `storeClick`, `storeWaiting`. `SYSTEM = ["store","settings"]` are always installed.
- `01-settings.js`: `S.appsOn` (installed app ids) and `S.appsInit`. `loadStore` gives a save without `appsInit` all 8 apps, and a brand-new player `["messages"]`.
- `23-phone.js`: `shown()` filters the home and lock screens; `route(id)` sends an uninstalled app to the Store.
- `tests/harness.mjs`: `opts.fresh` skips the settings seed to simulate a brand-new player.

## 0.26.0 — 2026-12-11

A stronger keyholder: they pick the chastity, and decide what you can still do while you're locked in.

- **The keyholder chooses your chastity.** In the Key app, the main keyholder's **More** shows what you wear and every chastity item this game has that fits your body: **belts for a pussy, cages for a cock, both if you have both**. Tap one and it replaces what you wear, still locked and still marked as the Playmates lock. If it can't go on, your old one stays and the keyholder is told. Only the main keyholder can do this, and your Playmates checks that the item really fits you, so a made-up request does nothing.
- **Rules while you're locked in** (the keyholder switches each on or off in **More**):
  - **Own toys: not allowed** (the default for a new lock). You can't work your own toys: the Toys page buttons, the Remote app's game toys on yourself, the Lovense and XToys "Try it" buttons, the milking machine buttons and `/pm toy` on yourself. Other people's access to your toys, in-game toys that already run, and **Stop** are untouched.
  - **Settings: locked** (the default). Your key, remote control and real-toy (Lovense / XToys) settings, and loading a backup file that would change them, are locked. Everything else in Settings, the safety check-in and the pause button stay yours.
- The lock request and its confirm now spell this out, and your lock card shows the rules and the item you wear. Locks made before 0.26 keep your own toys allowed, because that was never agreed; their settings are locked as well.
- The **safeword** still opens everything at once, and with it the rules end.
- Tests: `tests/keyrules.mjs` and `tests/keyrules2.mjs`.

**NOTES 0.26.0**

- `31-chastity.js`: `gearList(kind)` / `gearOptions({ c, p })` / `kindsFor()` find the usable items in `W.Asset` (belts: `ItemPelvis`, chaste or "chastity belt"; cages: `ItemPenis` / `ItemVulva`, name has "cage"; preferred names first, at most 12 per kind). New messages: `kGear { group, asset }` (the wearer re-checks the item against its own body and list, swaps, and falls back to the old item if it can't go on; `kEvt gearfail` tells the keyholders) and `kRule { toys, set }`. `kState` now also carries `asset`, `anat { c, p }` and `rules`; keyholders keep them in `ST.kholds[mn]`.
- `01-settings.js`: `ST.klock.rules { toys, set }` (true = the wearer may), `ST.klock.choice { group, asset }` (the keyholder's pick; `equip()` uses it for every re-fit), `keyBlocks("toys" | "set")` and `keySettingLocked(k)` (settings matching `/^(key|remote|irl|gameToys)/`). The checks sit in `14-page.js` (settings changes, Toys buttons, the Remote page), `33-irl.js`, `34-gametoys.js`, `29-items.js`, `13-commands.js` and `36-backup.js`.
- A keyholder on an older Playmates sees "needs Playmates 0.26 or newer" instead of the new controls, and an older wearer just doesn't enforce the rules.

## 0.25.0 — 2026-12-11

Safety, a self-test and settings backup.

- **One-tap pause.** The Remote app has a **Safety** card with **Pause everything for 1 h** (also `/pm pause` and a button on the new **Safety and backup** settings page). It stops remote control for an hour (grants and asks are cleared), sends Stop to real toys, and **tells your keyholders** (a message and a line in their log). It doesn't open a lock; the safeword still does that.
- **Check-in timer** (off until you switch it on, Settings, Safety and backup). While a key lock, remote control or a scene is active it asks "are you OK?" every 30 min, 1 h or 2 h (chat line and a friend-beep). Answer with **I'm OK** in the Remote app or `/pm ok`. No answer within 3, 5 or 10 minutes does the same as the pause and tells your keyholders you didn't answer.
- **`/pm selftest`** checks that the game functions Playmates relies on exist in this game version, says which feature each missing optional one breaks, shows whether the room and orgasm hooks are on, and prints your save size. Send it along with `/pm debug` when something doesn't work.
- **Settings backup.** `/pm export` (or **Download setup**) saves your taste settings to a file you can share. `/pm export backup` (or **Download backup**) saves all your settings, for you. **Load a file** on the Safety and backup page takes one back in. Who may touch you (consent, remote control, real toys, key, check-in, block list) is never taken from a shared file, and a backup is only taken back whole by the same member number. Stats, locks and your pet stay with your account.
- Tests: `tests/safety.mjs`.

**NOTES 0.25.0**

- New modules `management/35-safety.js` (pause, check-in, `safetyCard()` used by the Remote app and the page), `36-backup.js` (`backupMake`, `backupApply`, the `PRIVATE` key pattern is the one list that decides what a shared file can carry) and `37-selftest.js` (the `NEED` and `NICE` lists of game functions). `klockAlert(e)` in `31-chastity.js` sends the new keyholder events `pause` and `missed` (`kEvt`).
- The check-in timer is not saved: after a reload it starts again. It only counts while something can affect you (`exposed()`).
- Not done yet from the ideas list: keyholder challenges (Tetris score, aftercare) and shared scene recaps.

## 0.24.0 — 2026-12-09

Messages, upgraded.

- **Who's online keeps itself up to date.** The Messages app now asks the game who's online by itself: every 20 seconds while the Messages app is open, every 45 seconds with the phone open on something else, and every minute with the phone shut. A friend who logs in after you still shows up as online, and the online list no longer goes stale while you play.
- **"Friend online" pop-up.** A small pop-up tells you when a friend comes online while you're playing ("Amy is online", or "Amy and 2 others are online"). It never covers a message pop-up and respects Do not disturb. **Friend online pop-up** on the Consent page switches it off.
- **Reply from the pop-up.** A message pop-up now has a **Reply** button: type your answer in the pop-up and press Enter, without opening the phone. Answering counts as reading the message.
- **Reply to one message.** Every message has a small **↩** button. It puts "Replying to ..." above the message box, and your answer is sent with the quote (`↪ “the message” your answer`), so they see what it's about even if they don't run Playmates. Quotes show as a quoted line above the words.
- **Nicknames.** In a chat, **Nickname** lets you give a friend your own name: it shows in the chat title, the friends list (the game's name is the tooltip), the pop-ups and the Key app. Remove it to get the game's name back. Nicknames are kept in this browser with the chats.
- `tests/messages-plus.mjs`.

**NOTES 0.24.0**

- `communication/24-messages.js`: `msgSync()` calls `queryOnline(false, gap)` every tick (the throttle is the gap). `onQueryResult()` compares with the last answer (the first answer is only the starting point) and calls `cameOnline()`. The pop-up is now a `div#pm-toast` with `.pm-tm` (open the chat) and `.pm-tq` (Reply; `quickReply()` / `quickSend()` use `msgSendTo`). Nicknames live in `data().nick` (the same browser storage as the chats, never in synced settings): `nick()`, `realName()`, `setNick()`; `nameOf()` returns the nickname first. Quote replies use a plain-text prefix, parsed by `QUOTE`.
- `communication/23-phone.js`: `drawPhone()` keeps a half-typed message or nickname (`#pm-msg-in`, `#pm-nick-in`) across redraws; Enter in the nickname box saves it.

## 0.23.0 — 2026-12-10

Custom locks in the Key app: more than one keyholder, a keyholder who controls the time, penalties, and a code.

- **Choose the terms when you lock in.** The lock-up form now has **time added each time it comes off or a wrong code is tried** (off, 10 min, 30 min, 1 h), **keyholder may hide the time**, and **opens with a code too**. The confirm spells them out, and your keyholder sees them before accepting.
- **The keyholder controls the time.** Besides +1 h / +6 h / +1 day they can now take time off (**-1 h / -6 h**), and **hide the time** from you if you allowed it. While hidden, your card and the phone's Key line just say "time hidden". There is no way to hide it unless you switched that on.
- **Penalty time.** If the item is taken off any other way it goes straight back on, as before, and now also adds the time you chose (never more than 24 h in total). Your keyholders are told, and the log shows it. Taking it off in the first 30 seconds after locking doesn't count.
- **A code.** If you switch it on, your keyholder gets a six-digit code and you get a box to type it into. The right code opens the lock. A wrong code adds the penalty, and three wrong ones in a row lock the box for 5 minutes. The keyholder can show the code and make a new one, and can pass it to whoever they like.
- **More keyholders.** Your keyholder can add up to three more people (they have to be in the room, run Playmates and accept). Added keyholders can open it and add or remove time; only the main keyholder can hide the time, change the code or add and remove people.
- **Log and alerts.** Every lock shows its last events (locked, time changed, it came off, wrong codes, people added), on your side and on each keyholder's side (tap **More** next to a wearer). Keyholders get a message when it comes off or a wrong code is tried.
- **The safeword is not touched.** It still opens the lock at once, costs nothing and can't be turned off by any option. There is no strict mode.
- Tests: `tests/klock2.mjs`.

**NOTES 0.23.0**

- All in `physical/31-chastity.js` (rewritten from `// ── terms, codes, log` down) and the cleaners in `core/01-settings.js` (`klockClean`, `kholdsClean`, `kreqsClean`). Old saves load unchanged: every new field has a default.
- New hidden messages (all `k[A-Z][a-z]+`, so they also work as friend beeps): `kSub` (take time off), `kHide {on}`, `kDeputy {mn, on}`, `kPin {salt, h}` and `kEvt {e, add}`. `kReq` carries the terms (`pen`, `hideOk`, `pin`, `role: "dep"` for an added keyholder), `kAck` carries `salt` and `ph` (the code's hash), `kState` carries `hide`, `hideOk`, `pin`, `pen` and `deps`. Who may send what is checked on the wearer's side by `lvl(L, from)`: 2 = main keyholder, 1 = added keyholder, 0 = nobody.
- The code is `cyrb53(salt + ":" + code)`. It keeps the code out of the saved data, but it runs in the player's own browser, so this is a speed bump, not a safe. The plain code is kept only in the keyholder's saved data.
- Locks are still chastity (belt or cage). The `GEAR` table is the place to add collars, cuffs and so on: everything else works on "the item in `L.group`".
- Divine Padlock (https://github.com/Stro0dle/divine-padlock, GPL-3.0-or-later) was the model for the feature list. No code was copied (this project is MIT); its strict mode, which makes the safeword free nothing, was deliberately left out.

## 0.22.1 — 2026-12-10

An auto-updating install, so new versions arrive on the next reload.

- **New: BnB Playmates (auto-updating).** Install `dist/bnb-playmates.loader.user.js` instead of the regular script. Every time the game opens it loads the newest Playmates from GitHub, so there's nothing to reinstall. If GitHub can't be reached it runs the last copy it saw. Remove the regular script when you switch, otherwise that one keeps starting first.
- `/pm debug` says which kind you're running: "auto-updating, from GitHub abc1234" or "installed copy".
- The "new version is out" notice says "Reload the game to get it" when you use the auto-updating one.

**NOTES 0.22.1**

- `src/loader.user.js`, copied to `dist/` by the build. It asks `api.github.com/repos/Ziro2/bnb-playmates/commits/main` (Accept `application/vnd.github.sha`) for the newest commit and runs `dist/bnb-playmates.user.js` from `raw.githubusercontent.com/<sha>/`, which sidesteps the 5-minute cache on `/main/`. It keeps `{ sha, code }` in localStorage key `BnBPlaymatesLoader`, reused while the sha is unchanged and used as the offline fallback. If the API is unreachable (or over its 60/hour limit) it falls back to `/main/` with a cache-buster. It runs the code from an inline `<script>` and, if that's blocked, an indirect `eval`. `window.BnBPlaymatesLoader.from` says where the copy came from.
- The loader has its own version (1.0.0) and update URL. It only needs reinstalling if the loader itself changes, which should be rare.
- Tests: `tests/loader.mjs`.

## 0.22.0 — 2026-12-10

Game toys in the Remote app.

- **Drive the game's own vibrators from the phone.** The Remote app has a new **Game toys** section. Pick yourself or anyone in the room who is wearing a vibrator (an egg, bullet, vibrating panties and so on), pick the item, then set its intensity (Off, Low, Medium, High, Maximum). Simple vibrators also get Random, Tease, Escalate, Edge and Deny. The game announces each change in chat the usual way. The other person doesn't need Playmates.
- **It can't do more than the game would let you.** It checks the game's own item permissions (`ServerChatRoomGetAllowItem` and `InventoryBlockedOrLimited`) before touching anything and tells you why when something is blocked. A Playmates user who has paused remote control (their safeword) is left alone. It's vibration only for now: no shocks, orgasm settings or chastity shields.
- Switch the section off with Narration → Game toys in the Remote app.
- `tests/gametoys.mjs` covers it against the fake game. **It hasn't been run against the live game**: the item properties and the chat action names were modelled on how the game's own vibrator remote and the Liko TRC plugin write them, so please try it on a real egg first.

**NOTES 0.22.0**

- `physical/34-gametoys.js`. `toysOf(C)` lists vibrating items (`AllowEffect` has Vibrating or Egged); `setVibe(C, group, asset, {level|mode})` writes `Property.Mode / Intensity / Effect / TypeRecord` (`TypeRecord.vibrating` uses the game's order Off, Low, Medium, High, Maximum, Random, Tease, Escalate, Deny, Edge; items with `TypeRecord.i` use intensity + 1) and sends `ChatRoomCharacterItemUpdate`, then a `VibeModeAction…` chat action. The buttons use `data-gt` (not `data-key`, which the Remote app already uses for toys).

## 0.21.0 — 2026-12-09

The live Remote app and real toys (Lovense, XToys) from the other 0.19.0 build, merged into 0.20.

- **The Remote app updates by itself.** People arriving or leaving, their toys, and what they allow now show up within a second or two, with no need to close and reopen it. Opening the app also asks everyone in the room to say hello again, and leaving the room clears the list straight away (it used to linger for up to 15 minutes).
- **Lovense app and XToys app** on the phone, linked from a new "Real toys" section in the Remote app. Switch on **Real toys**, switch on the app you use, type your connection (Lovense: nothing on a computer, or the Local IP the phone app shows; XToys: the webhook id) and use **Try it** (10 / 25 / 50 / 100 %) and **Stop**.
- **In-game toys move your real toy.** When one of your in-game toys buzzes, thrusts, pumps or climaxes on you, your real toy runs for a few seconds. **Other players' remote acts move it too only if you separately switch that on** (off by default). A **strongest level** cap (default 50 %) and a **longest run** cap (default 10 s) always apply. The **safeword** and the Stop button stop it at once, and nothing is sent while remote control is paused.
- **My buttons here also work my in-game toy** (optional): pressing Try it also buzzes your in-game toy.
- The lock screen, mood wallpaper, Do not disturb and What's new from that build were already in 0.20, so 0.20's versions are kept.
- Tests: `tests/irl.mjs`.

**NOTES 0.21.0**

- `communication/33-irl.js`: drivers `lovense()` (POST `https://<ip-dashed>.lovense.club:30010/command`, `Function` with `Vibrate:<0-20>`, `timeSec` at least 2, `apiVer` 1) and `xtoys()` (GET `https://webhook.xtoys.app/<id>?action=bnbplaymates&level=<0-100>&seconds=<n>`). `irlFromToy()` is called at the end of `toyAct()`; `irlStop(true)` runs on the safeword.
- `22-remote.js` exports `remoteSig()` (a fingerprint of what the app shows) and `rcPaused()`; `23-phone.js` redraws the Remote app from `phoneSync()` when the fingerprint changes and calls `hello(true)` (at most every 20 s) when it opens. `99-start.js` clears `peers` when you leave a room.
- **Not checked against real hardware.** The userscript runs with `@grant none`, so these are ordinary page requests: the browser may block them (CORS / mixed content). The XToys request shape is a guess. If either fails, `@grant GM_xmlhttpRequest` plus `@connect` lines is the next step.

## 0.20.0 — 2026-12-09

Phone polish and a What's new app.

- **Lock screen.** The phone opens on a lock screen: the time, the date, and whatever is waiting for you (new messages, a remote request, your pet, a finished key timer). Tap a note to go straight to that app, or Unlock for the home screen. Switch it off with Narration → Phone lock screen to open straight on the home screen.
- **Mood wallpaper.** The home and lock screens take the colour of your mood: soft pink for Sweet, rose for Dirty, deep red for Rough. Narration → Mood wallpaper turns it off.
- **Do not disturb follows your scene.** While a scene is going on, the phone stays quiet: no message pop-ups or sounds, no pet notes, no key-timer note. Red dots and the lock screen still show what's waiting, and the lock screen says Do not disturb. Choose Off, During scenes (the default) or Always in Narration → Do not disturb.
- **What's new app.** Keeps the last five changelog entries the update checker has seen, so you can reread them any time, even offline. A red dot shows when there's a version you haven't looked at, and a button checks for updates right now. Developer notes never appear.
- `tests/phonelock.mjs` and `tests/news.mjs` cover these. The test harness now starts each game with the lock screen off (pass `settings: { phoneLock: true }` to turn it on).

**NOTES 0.20.0**

- `dndOn()` lives in 18-scene-achievements.js and is used by 24-messages.js (`ring`), 25-pet.js (`note`) and 30-key.js. The lock screen is `app === "lock"` in 23-phone.js, shown when the phone is created (`openPhone`) unless `S.phoneLock === false`; the wallpaper is `data-mood` on `#pm-phone`.
- `27-update.js` calls `keepNews()` on every successful check and saves `ST.news` (cleaned again on load in 01-settings.js). The app is `communication/32-news.js`.

## 0.19.0 — 2026-12-09

Tetris: a room leaderboard, and playing for a stake.

- **Room leaderboard.** Your best score now travels in the hidden hello message other Playmates players in your room already get (the same way Pet works). The Tetris start and game-over screens list the best scores in the room, you included. Nothing else about your game is shared.
- **Play for a stake.** Off until you switch it on. On the Tetris start screen the **Stake** button cycles Off, Mood, Toy; the goal to beat is a setting (default 1000). If a game that started with a stake ends below the goal, the thing you picked happens to *you*: **Mood** changes your mood to a different one, **Toy** buzzes one of your own toys that can buzz (nothing happens, and it says so, if you have none). Beat the goal and nothing happens. A stake can't be changed during a game. Settings (Narration page): Tetris stake, Tetris goal.
- `tests/tetscore.mjs` covers the leaderboard between two players, the stake buttons, a lost and a won stake, and the no-toy case.

**NOTES 0.19.0**

- `26-tetris.js` stays light (01-settings imports it), so what it needs from the rest of the script is handed over by `tetrisHooks({board, consequence, onBest})` in `core/99-start.js`. `tetSummary()` / `cleanTet()` build and check the `tet: {b}` field of `hello` (09-room.js). The game object gets `g.stake = {kind, goal}` when a game starts and `g.result` when it ends.

## 0.18.1 — 2026-12-09

The 0.16.2 items update (settings panel on the item screen, picture fixes), merged into 0.18.

- **A settings panel on the game's own item screen.** Open the penis slot in the game's item screen and a small panel appears with the Cock Milker's settings: **Wear it / Take it off**, **Milk / Empty jar** (with the jar level), **Line it up** (arrows, smaller / bigger, Reset) and **Over clothes**. Same controls as the Items page. **Settings panel on the item screen** on the Items page switches it off.
- **Pictures: tracking down why the menu icon and the worn picture didn't show.** The pictures are now drawn *before* the item is added, so they exist the first time the game asks for them. If the page won't load generated `data:` pictures, they're offered as `blob:` pictures instead (`/pm item`'s Details say which one worked, or that both failed). The Items page now **shows both pictures** (the menu icon and the worn picture, the same ones the game is given), lists the **addresses the game has asked for** (flagging any we don't recognise) and counts how often the game asked for the worn picture and for the menu icon. If the pictures still don't show in the game, send me that page (or `/pm item`).
- `tests/items.mjs`: the panel, the picture previews and the addresses list.

**NOTES 0.16.2**

- `game/29-items.js`: `panelTick()` runs every 600 ms and shows `#pm-itembox` while `Player.FocusGroup.Name` is the item's slot (`IT.group`). `usable()` probes a picture by loading it and falls back from `data:` to `blob:`; blob URLs are revoked when the art is redrawn. `rewrite()` records every address containing `BnbMilker` (`IT.seen`) and counts served requests (`IT.hits` for the worn picture, `IT.hitsPrev` for the menu icon). `itemsInit()` is async: hook, then pictures, then `AssetAdd`.
- Not verified against the real game: that `Player.FocusGroup` is what the game sets on the item screen.

## 0.18.0 — 2026-12-09

The Key app now locks you in for real: a chastity item that goes on, and only comes off when the time is up or your keyholder gives you the key.

- **Lock yourself in.** In the Key app pick what to wear (a **chastity belt** if you have a pussy, a **chastity cage** if you have a cock; both if you have both), how long (1 h to 7 days) or **No time** (only your keyholder can open it), and your keyholder. **Lock me in…** asks you to confirm first, and says exactly what it means.
- **The keyholder has to run Playmates.** They have to be in the room with you when you ask, and they have to **accept** in their own Key app before anything is locked. Nobody can be made a keyholder without agreeing.
- **A real item.** The game's own chastity belt or cage goes on, marked as a crafted item ("Chastity belt (Playmates lock)") and padlocked so only the keyholder's key opens it, if this game version lets the script do that. The rest of Playmates already treats chastity items as chastity (leaks, cum and so on).
- **It stays on.** If it comes off any other way, it goes back on within seconds. It comes off when the **time is up**, when the **keyholder gives you the key**, or with the **safeword** (a button in the Key app, `/pm safeword`, and the Safeword button in the main window). Nothing can stop the safeword.
- **The keyholder's side.** "Keys you hold" in the Key app lists the people whose key you have, with the time left: **Give the key** (tap twice), **+1 h / +6 h / +1 day** (on a no-time lock, +1 h sets a 1 hour timer). A red dot shows when someone asks you to hold their key. Commands work in the room or from another room (as a hidden message or a friend beep the game is asked to hide), and are retried until they arrive. Only the person who accepted can send them.
- The Key timer follows the lock, so the desire score keeps climbing while you're locked (for a no-time lock it builds over 7 days). Begging for the key still works and goes to your keyholder. A new setting **Hold other people's keys** (Narration page) lets you refuse all requests.
- `/pm key` opens the Key app. `tests/klock.mjs` covers the confirm, cancel, the accept, the item and its marking, putting it back, wrong commands, adding time, the time running out, giving the key, a no, the safeword in all its forms, and the beep route.
- **Not checked in the real game.** The test uses a fake game. The script finds the belt and cage by searching the game's item list (it looks for a belt in the pelvis slot and a cage in the penis slot), so if your game version names them differently the lock says "I can't find a chastity belt" and nothing is worn. Send me what it says.

**NOTES 0.18.0**

- `src/physical/31-chastity.js`. State: `ST.klock = {id, gear, group, asset, holder, holderName, start, end (0 = no time)}`; `ST.kholds[mn] = {id, name, gear, start, end, seen, pend, pendAt, ok}`; `ST.kreqs[mn] = {id, name, gear, ms, at}` (all cleaned on load: `klockClean`, `kholdsClean`, `kreqsClean` in 01-settings.js). `ST.key` gets `lock` and `open` flags.
- Messages (room: `kReq kAck kOpen kAdd kState`; beep: `BeepType "BnBPMKey"`, `Message "BnBPMKey:{json}"`). A request carries a random id; every later command must carry it and come from the keyholder who accepted. The wearer sends `kState` after every change; the keyholder retries `kOpen`/`kAdd` every 30 s until a `kState` comes back, and drops a hold that never confirmed after 5 minutes.
- Gear lookup (`findGear`) searches `Asset` for preferred names, then by effect `Chaste` and name. Wearing: `InventoryWear(..., craft)`, then `Craft` is set again and `InventoryLock(C, item, "MetalPadlock", holderMemberNumber)` is tried (guarded). `klockTick()` runs from the Key app's clock (`keyTick`).

## 0.17.0 — 2026-12-09

The Key app on the phone: a timer for chastity sessions, and a way to beg for the key.

- **Key timer.** Pick a length (1 h to 7 days), watch the time left and a progress bar, add time (+1 h, +6 h, +1 day) or end early (tap twice). It's a promise between you and your keyholder: it can't lock or unlock the game's items. When it runs out you get a note and a red dot on the phone until you clear it.
- **The clock raises your desire.** While the timer runs, your desire score climbs by up to 25 points the closer it gets to the end, and stays at the top once time is up. The app shows how much it's adding. Switch it off with Narration → Key timer raises desire.
- **Beg for the key.** Pick a keyholder from your friends (or leave it as whoever holds your remote lock) and one button sends them a message through Messages, worded by your current desire tier (polite when calm, desperate when frantic) and mentioning the time left. It counts your pleas, and you can only send one every 15 minutes (Beg limit setting).
- **Developer notes:** `src/communication/30-key.js` holds it; state is `ST.key` (cleaned on load by `keyClean`). `msgSendTo()` in 24-messages.js sends a message without the chat box, `lockHolder()` in 22-remote.js says who holds the remote lock, and `desire()` returns `keyBoost`. `tests/key.mjs` covers it.

## 0.16.1 — 2026-12-08

- **The cock milker can't be hidden under clothes any more.** Things in the vulva slot are normally drawn *under* underwear and clothes, so a worn milker could be there and still invisible. It now draws **over clothes** by default. **Draw over clothes** on the Items page (or `/pm item top on|off`) switches it back to the game's usual order.
- **`/pm item` and the Items page tell you whether the game is drawing it:** "the game has asked for its picture N times". If you're wearing it and that stays at 0, the game isn't drawing it at all (send me that line). If it climbs but you still can't see it, nudge it with Line it up.
- **The cock milker moved to the penis slot (ItemPenis)**, where the cages and cock rings are, and it's now **in the game's own item menu** for that slot (with its picture), so you can pick it like any other item. It's added to your menu locally only, every time the game loads; your saved account inventory isn't touched. Wear it from there, from Items (Wear it) or with `/pm item wear`. A game that has no penis slot gets it in the vulva slot instead.

## 0.16.0 — 2026-12-08

The cock milker, as a real item.

- **A real item in the game: the Cock Milker.** Playmates adds it to the game itself, so you can wear it like any other item. It's a clear cylinder with a soft sleeve, hung from a belt with a control pod. Only people running Playmates have it and can see it. To everyone else it isn't there. It goes in the same spot as vibrators and toys (ItemVulva).
- **The Items page** (More, Items): Wear it, Take it off, and **Line it up** with the arrow buttons and Smaller / Bigger if it sits in the wrong spot on the body. `/pm item` does the same: `/pm item wear`, `/pm item remove`, `/pm item move <x> <y>`, `/pm item size <percent>`, `/pm item reset`, `/pm item retry`.
- **Milking.** Wearing it gives you **Milk** and **Empty jar** on the Toys page (anyone you allow can work it from the Remote too). Milk draws cum out of your balls into the jar: a bit less each time they're empty, nothing once they're dry. The jar holds 1 L, and the Toys page shows the machine with its jar filling. Milked cum is counted on the Stats page ("Milked by a machine").
- A crafted toy can still do the same: put `cock milker`, `penis milker`, `milking sleeve` or `stroker` in the name or description (`jar 500ml` sets the jar size). A plain "milking machine" worn down there by someone with a cock milks the cock; breast pumps stay breast pumps.
- If this version of the game has no way to add items, or any step fails, nothing is added and `/pm item` says which step failed. **Custom items** on the Items page switches it all off (reload the game after changing it).
- **The source is now in folders** (`core`, `game`, `interaction`, `physical`, `ui`, `advanced`, `communication`, `management`), the way `src/main.js` already listed them. Every file moved there with its imports fixed; the three half-moved files in `core/` and `game/` were replaced by the real ones. Nothing in the code changed. The old `src/parts/` folder is gone.
- `tests/items.mjs` and `tests/milker.mjs`.

**NOTES 0.16.0**

- `game/29-items.js`: (1) an `HTMLImageElement.src` hook swaps `.../BnbMilker.png` and `.../Preview/BnbMilker.png` for our own PNGs (it covers the normal canvas and WebGL, since both set `img.src`); (2) `AssetAdd(AssetGroupGet("Female3DCG","ItemVulva"), { Name: "BnbMilker", Value: -1, ... })`, then `Description`; (3) the worn picture is a transparent 500 x 1000 PNG with the machine painted at `itemX, itemY, itemSize` (so it doesn't depend on the group's drawing origin), re-rendered when you nudge it, and the game's picture caches (`DrawCacheImage`, `GLDrawImageCache`) are cleared for it. Wearing is `InventoryWear` + `ChatRoomCharacterUpdate`; it refuses a blocked spot or a locked item. Not added to the account's inventory on purpose. The art is `ui/28-milker-art.js`.
- `physical/06-toys.js`: `myToys()` also takes the worn `BnbMilker` asset (no craft needed) and turns it into a cock-milker toy; `jars()` keeps each milker's jar in `ST.jars` by slot.
- Not verified against the real game yet: the exact `AssetAdd` behaviour of the current Bondage Club version and the body position (hence the Line it up buttons). The fake game in the tests has a small asset system (`player: { noAssets: true }` leaves out `AssetAdd`).

## 0.15.2 — 2026-12-08

Tetris works on the real game page.

- **Fix:** on the game's own page the board was squashed and its Play button, Hold and Next boxes floated over the buttons. The game page styles every `<canvas>` as absolutely positioned, which pulled the board and the side boxes out of the layout. Tetris's canvases now ignore the page's rules (position, size, margins, max sizes), so the layout holds whatever the page says.
- `tests/tetris.mjs` now loads a hostile `canvas{position:absolute; width:10px; max-width:50%}` rule and checks the board, Hold, Next and the overlay stay in place. The earlier tests passed because the test page had no such rule, which is why 0.15.1 looked fine here and broken in the game.
- The update notice from 0.15.0 works: a beep and a chat note said "updated to 0.15.1" with the change list.

**NOTES 0.15.2**

- If a part of the phone ever looks different in the game than in the tests, suspect a host-page rule: the page styles bare element names (`canvas`, probably `button` and others), and the tests' fake page doesn't. Use `#pm-phone .something` selectors with `!important` for anything the layout depends on.

## 0.15.1 — 2026-12-08

Tetris fits small windows.

- **Fix:** in a short or narrow window the Tetris board was squashed and its side panel overlapped the buttons. The board, side panel and buttons now size themselves to the phone's screen (see 0.15.0, "Fits any window"). This only bumps the version so you can tell the fixed build from the first 0.15.0.

## 0.15.0 — 2026-12-08

Tetris on your phone, and update notices.

- **New Tetris app** on the phone home screen (also `/pm tetris`). The normal game: a 10 × 20 board, the seven pieces dealt from a shuffled bag, a **Next** box, **Hold**, a **ghost** outline showing where the piece will land, soft drop and hard drop. Clear lines to score (100 / 300 / 500 / 800 for 1 to 4 lines, times your level) and speed up every 10 lines.
- **Keys:** ← → move, ↑ or X turn, Z turn back, ↓ soft drop, Space hard drop, C or Shift hold, P or Esc pause, Enter starts. **Buttons** do the same for touch screens: ◀ ▶ ↻ ▼ (hold ◀ ▶ ▼ to repeat), Drop, Hold, Pause, New.
- **Fits any window:** the board, side panel and buttons size themselves to the phone's screen, and the key hints hide when the window is short, so nothing overlaps. In a very short window the screen scrolls.
- **Keys stay in the game:** while Tetris is open the arrow keys and Space never reach Bondage Club.
- **It never runs behind your back:** leaving the app, closing the phone or switching browser tabs pauses it, and coming back shows it paused where you left it.
- **Update notices:** the script now tells you when a newer version is on GitHub. A **game beep** (the banner at the top, and an entry in your friend list's beeps) says which version is out and gives a short change list: the headline and the names of the new things. A longer note in chat lists the news for every version you're missing and how to update. After Violentmonkey has updated the script you get one more beep, "updated to 0.15.0", with what changed. Each version beeps once. `/pm update` checks right now and says what it found. It reads two small files from `raw.githubusercontent.com` (package.json and CHANGELOG.md) every 6 hours and sends nothing about you; the **Update notices** setting (BnB link page) turns it off.
- **Updating without reinstalling:** the script header already had `@updateURL` and `@downloadURL`, so Violentmonkey replaces the script by itself (it checks about once a day) whenever `@version` on GitHub is higher than yours. For it to work, each release needs a new version in `package.json` and a rebuilt `dist/` pushed together. To update right away: Violentmonkey dashboard, the refresh icon on BnB Playmates, then reload the game.
- **Best score** (plus total lines and games played) is saved with your account. The game in progress is not.
- `tests/update.mjs` fakes GitHub and covers the automatic beep, the change list, `/pm update`, being up to date, and GitHub being unreachable.
- `tests/tetris.mjs` covers opening it, short windows, the keys and buttons, gravity, hold, pause, hard drop, clearing 1 and 4 lines, the level, game over and the best score, pausing on leaving, `/pm tetris`, and keys not leaking out.

**NOTES 0.15.0**

- `26-tetris.js`. The game is one plain object `g` (`board`, `cur`, `next`, `hold`, `score`, `lines`, `level`, `state`: ready, play, pause, over). The board is a canvas the file draws itself. The phone calls `tetrisMount(box)` after every redraw of the screen while the app is open (it re-attaches the buttons, restarts the 33 ms timer and focuses the board) and `tetrisStop()` when you leave or close, so state lives in the module and survives redraws.
- `fit()` picks the cell size `C` (8 to 16 px) from the size of `.ph-body` and runs on every mount and window resize. `.tt` and its children are `flex: none` because `.ph-body` is a flex column that would otherwise squash them.
- Buttons use `data-tet="left|right|rot|soft|drop|hold|pause|new|start"`. The pad acts on `pointerdown` (so it feels instant and can repeat); the Play and Resume buttons on the board act on `click`. A keyboard-triggered click has `detail === 0`.
- Turning tries eight small wall-kick offsets, not the full SRS tables. A piece on the floor locks after 450 ms, and moving it resets that up to 12 times.
- `27-update.js`. `updateCheck()` fetches `package.json` and `CHANGELOG.md` from `raw.githubusercontent.com/Ziro2/bnb-playmates/main/` with `cache: "no-store"` (GitHub's CDN still caches for about 5 minutes). `sections()` turns the changelog into `{v, head, items}`: the first plain line under `## x.y.z` is the headline, each `- **Bold lead-in**` bullet gives one short title, and everything from `**NOTES` on is skipped, so write bullets that start with a bold title. The beep calls the game's own `ServerAccountBeep` with your own member number (so it also lands in the friend list's beep log); the chat note waits until you're in a room. Settings: `updCheck`, and `updTold` / `updSeen` (the last version announced and the last version seen running, so each only beeps once; a first install says nothing).
- `ST.tetris = {best, lines, games}`, cleaned on load by `tetrisClean()`. The test reaches the game through `board.__game()`, an expando on the board element.

## 0.14.1 — 2026-12-07

Messages: notifications clear properly, and you can see when your message was read.

- **Fix:** the pop-up and the red dot now disappear when you open that person's chat. They used to stay if you had left the chat open and closed the phone: a new message rang, and reopening Messages showed the chat but didn't count it as seen. An open chat now counts as seen the moment you look at it, whichever way you got there.
- **Sent / Read:** under your latest message in a chat it says **Sent**, then **Read 14:32** once the other person has opened the chat. It only works when they run Playmates too (without it you just see Sent).
- **How it works:** every message carries an invisible tag with a message number. When someone opens the chat, their phone tells yours "read up to number N", as a hidden message if you're in the same room, otherwise as a friend beep that the game is asked to hide. Turn it off with **Read receipts** on the Consent page: your messages then go out as plain text, you send no receipts, and you don't see anyone's.
- `tests/receipts.mjs` covers both notification paths, Sent and Read, both receipt routes, the tag staying invisible, and the setting.

**NOTES 0.14.1**

- Outgoing text is `text + U+2063 + 16 zero-width bits (U+200B = 0, U+200C = 1) + U+2063` (`encodeId`/`decodeId` in `24-messages.js`). The number counts per chat (`thread.seq`), the newest incoming one is `thread.lastIn = {id, sent}`, and my own messages get `{id, st, read}`.
- Receipt routes: room message `msgRead {id}` (09-room) when the sender is in my room, else `AccountBeep` with `BeepType "BnBPMRead"` and `Message "BnBPMRead:<id>"`. `onBeep` handles the beep before the usual "ignore anything with a BeepType"; a hook on `ServerAccountBeep` stops the game showing it. Not checked on the real game server: if a receipt shows up as a visible beep, switch Read receipts off and tell me.

## 0.14.0 — 2026-12-07

The Pet app: a Tamagotchi on your phone.

- **Adopt an egg** (pick one of 6 colours and name it). It hatches a few minutes later, then grows **baby → child → teen → adult** in real time (6 hours, 1 day, 3 days), **even while the game is closed**. How well you looked after it decides whether it grows up sweet, plain or scruffy.
- **Look after it:** Meal, Treat, Play, Clean, Lights off/on, Cuddle and Medicine. It gets hungry and lonely, makes a mess an hour or so after eating, gets tired and sleeps on its own, and gets sick if it's left dirty or hungry for too long. Cleaning and medicine work while it sleeps; feeding, playing and cuddling don't.
- **Play:** five rounds of "which way will it look?".
- **It can't die.** Needs never drop to zero, and any pet comes back with care.
- **A red dot** on the Pet app and the phone button when it needs you, and an optional reminder in chat (at most once every 2 hours per need).
- **Pets nearby:** other Playmates players' pets in your room are listed, with a **Say hi** button that makes both pets happier (once a minute per person). Turn it off with Pet: say hi.
- `/pm pet` opens it. New settings on the Consent page: Pet: red dot, Pet: reminders in chat, Pet: say hi.
- `tests/pet.mjs` covers adopting, hatching, feeding, the mess, sleep, the game, growing, getting sick and being cured, the red dot, saying hi between two players, and saying goodbye.

**NOTES 0.14.0**

- `25-pet.js`. The pet is `ST.pet` (synced with the account, about 300 bytes; `petCleanSaved()` checks it on load): `{name, kind, stage, born, hatchAt, food, joy, energy, clean, health, mess, digestAt, sleeping, sick, badMin, care, forms, lastTick, ...}`. `petTick()` runs from `phoneSync()` every ~5 s; it catches up on time away, at most 10 hours at a go. The stage comes from real age, so a long absence can skip stages.
- Sprites are text grids (`GRID`) drawn as SVG rectangles, with face pixels in `face()` and looks in `accessory()`. `petSig()` tells the phone when to redraw the Pet screen so the animation doesn't restart for nothing.
- `hello` carries `pet: {n, k, s, f}` (name, kind, stage, look). New message: `petHi {n}`.

## 0.13.1 — 2026-12-07

- **Messages: a message no longer disappears when the game complains while sending.** Before, if the game (or another add-on watching the game) threw an error after handing the beep over, the phone showed "That didn't send" and dropped your message even though it had gone out. Now your message always shows in the chat, and if the game did report an error, a small note under the chat shows the reason.

## 0.13.0 — 2026-12-07

Messages.

- **A Messages app on the phone:** chat with your friends like an instant messenger. The home screen shows it first, with a red dot for unread messages. Online friends are listed first (with the room they're in), then the rest. Tap one to open the chat, type, and press Enter or Send.
- **It rings.** A new message plays a **tune** (Chime, Bubbles, Purr, Marimba or Classic, with a volume), **shakes** the phone and its button, **buzzes** a real phone if the browser allows it, and shows a **pop-up preview** you can tap to open the chat. All of it can be switched off, and **Do not disturb** keeps messages arriving quietly with just the red dot.
- Messages travel as the game's own friend beeps, so they follow the game's friend rules: they reach friends who are **online**. People on your blacklist or ghost list are ignored. Chats are saved **in this browser only**, never in your synced settings. "Delete all chats" asks twice.
- New settings on the Consent page: Messages, Do not disturb, Message tune, Tune, Tune volume, Vibrate, Pop-up preview.
- `tests/messages.mjs` covers the list, sending, receiving, the red dots, the tune, the buzz, the pop-up, Do not disturb, blocked senders and the settings.

**NOTES 0.13.0**

- `24-messages.js` listens on `ServerSocket` for `AccountBeep` and `AccountQueryResult` and sends with `ServerSend("AccountBeep" | "AccountQuery")`. Only beeps with an empty `BeepType` and a text `Message` count. The fake game in the tests now has a `ServerSocket` with `emit`, plus `FriendNames`, `BlackList` and `GhostList`.
- Chats live in `localStorage` under `BnBPlaymates:msgs:<member number>` (`MS.data`), not in `ST`, because `ST` is synced to the account. Max 40 chats of 120 messages.
- The phone shell got `phoneState()`, a `foot` area under an app's body (the message box) and a per-app back button; `drawPhone()` keeps a half-typed message and the scroll position.

## 0.12.0 — 2026-12-07

The phone.

- **A phone on the game screen.** A small round button opens it. **Drag the button anywhere** and it stays there. Turn the button off with **Phone button** on the Consent page (next to "Playmates on"); `/pm phone` still opens it.
- **Home screen** with a clock, a "right now" card (your desire level and who may work your toys) and the apps.
- **Remote app:** the old Remote window now lives inside the phone (`/pm remote` opens the phone straight on it). A **red dot** with a number shows on the button and on the app when someone is waiting for an answer (access requests and lock requests).
- **The bar at the bottom of the phone** goes back Home when an app is open, and closes the phone when you're on the home screen. There's no separate close button.
- **Settings app:** opens the whole Playmates window. The full window has a **Phone** button in its header to get back.
- Chat messages about requests now point at the phone.
- `tests/phone.mjs` covers the button, the apps, the red dot, dragging and the setting.

**NOTES 0.12.0**

- `23-phone.js` is the shell: `APPS` lists the apps, `appBody()` draws an app's screen, `phoneSync()` runs from the main clock (outside `tick()`, so the button works even with Playmates switched off). Settings: `phoneBtn`, `phoneBtnPos` (fractions of the window).
- The Remote app's content is `remoteBody()` in `22-remote.js`, inside `<div id="pm-remote">` (the tests still look for that id). `openRemote`, `closeRemote` and `drawRemote` kept their names and now call the phone.

## 0.11.1 — 2026-12-07

- **Remote window, controller side:** while you hold someone's lock you can now also set **who may work their toys** (Nobody, Owner and lovers, Whitelist, Friends, Everyone) and switch **forced orgasm** on or off, next to the presets. The wearer gets the change straight away and the window updates at once.
- **Headpats, kisses and hugs** now get their own lines (`act_headpat`, `act_kiss`, `act_hug`) when there's no scene to give aftercare for. They no longer start a scene, which had made the next kiss count as aftercare. This was the cause of three failing checks in `tests/desire.mjs`.
- `tests/remote.mjs` covers the new buttons.

## 0.11.0 — 2026-12-07

Remote control, and some fixes.

- **Remote control:** other players can work your crafted toys, only as far as you allow. New **Remote control** page (Rules) and a small **Remote window** (`/pm remote`) you can leave open during a scene.
  - You choose who (nobody, owner and lovers, whitelist, friends, everyone), which actions (vibrate, thrust, inflate, deflate, squirt, pump, leak, forced orgasm), which toys, how many commands a minute, and people to always or never allow. Forced orgasm is off until you switch it on.
  - **Asking:** someone asks for access; you answer 30 min, 2 hours, until you take it back, or no.
  - **Locks:** your owner, a lover or a whitelisted person can ask to lock these settings and you have to accept. **Normal:** you can take control back any time. **Hardcore:** starts 7 days after you accept (you can still back out until then); after that you can't take control back unless they allow it (24 hours at a time) or release you.
  - The person holding the lock can change your settings (presets: Look only, Gentle, All but orgasm, Everything) from their Remote window.
  - **The safeword always works:** it pauses all remote control for an hour and clears timed access, whatever the lock says. A lock is a game rule between players, not a security feature: it lives in your own saved settings.
- **Consent fix:** being fisted, spanked or penetrated by someone your consent settings don't allow no longer makes you sore, stretches you or raises your arousal. They are still narrated. (`tests/consent.mjs`)
- **Safer saving:** if the saved data ever gets very large, the oldest history is trimmed first.
- **GitHub Actions:** the build and tests now really run on every push (`.github/workflows/ci.yml`). The 0.8.0 notes said they did; the workflow file was missing.
- Includes the 0.10 update (below).

**NOTES 0.11.0**

- Saved state: `ST.remote = { lock: {by, byName, mode, at, activeAt, resetOkUntil}, pending, holds: {mn: {name, mode, at, activeAt}}, grants: {mn: until | 1}, asks, pauseUntil }`. New settings: `remoteWho, remoteActs, remoteAllow, remoteDeny, remoteToyOff, remoteCrafter, remoteMax, remoteLockFrom`.
- New network messages: `rcAsk, rcAnswer, rcLockReq, rcLockAck, rcSet, rcRelease, rcResetOk, rcEnd`. `hello` now carries `rc: {a, who, lock, paused}`. Everything is decided on the wearer's side in `remoteCan()` (`22-remote.js`); `allowed(mn, mode)` takes an optional mode.
- `toyNo` reasons: consent, act, toy, paused, rate, off, none, cant.

## 0.10.0

Desire lines, headpats, a Toys tab and UI polish. (`21-desire.js`)

## 0.9.0 — 2026-12-06

A new settings window, built from the Claude Design mock.

- **New look:** one dark plum window with a grain texture, Bricolage Grotesque headings and Hanken Grotesk text. Stats are dotted-leader rows ("Belly ........ 120 mL"), gauges are tape measures, choices are pill buttons.
- **Overview page (first):** a dress form that fills with your belly, with milk, belly stage and plugs labelled beside it. A headline sentence ("You're a third full, a little tender, and nothing is plugged."). The numbers that matter: belly, next load, soreness, milk, pregnancy, chastity, mood. Who can use you, as four plain options (Cautious, Trusted, Friends only, Open). Your next achievement with a progress ruler, and the last few things that happened.
- **Grouped sidebar:** Now (Overview, Scene and mood, Partners), My body (Body and belly, Stretch and soreness, Breasts and breeding), Rules (Consent, Giving and toys), More (Achievements, All stats, Narration, BnB link). The 14 old tabs are merged into these 12 pages, and each page shows its stats next to its settings.
- **Find a setting:** type in the sidebar to search every setting by name or description. Each result says which page it's on.
- **Header:** a Sweet / Dirty / Rough mood slider, a **Safeword** button (asks first) and Close, on every page.
- **Achievements page:** all 28 with a progress ruler for the ones that count up.
- **Phones and small windows:** the figure hides below 980px wide; below 760px the window fills the screen.
- New setting **Page fonts** (BnB link page): turn it off to use system fonts and not load anything from Google Fonts.

## 0.8.0 — 2026-12-05

The rest of the spec (v0.7) and the social features (v0.8), in one release.

**More of the RP**
- **Lines for every kind of touch, not just penetration:** fingering, handjobs, fisting, eating out, blowjobs, rimming, spanking, nipple and breast play, belly rubs and pokes. They're all in one table (`ACTIONS`), so adding an action is one entry plus its lines. The giver's script narrates; when the giver doesn't run Playmates, the receiver's script does. Fisting and fingering stretch you, spanking makes your ass cheeks sore, and everything raises arousal.
- **Moods: Sweet, Dirty or Rough.** Pick one with `/pm mood sweet|dirty|rough`, on the Narration tab or on the Stats tab. A scene uses whichever of the two players picked last, so changing yours changes the narration on both sides. Penetration, touching, climax and aftercare lines all have mood versions. Rough also makes soreness build faster (and hurt less); Sweet slower.
- **Different climaxes:** cumming while someone fingers, fists, licks, sucks, strokes, spanks or plays with your nipples gets its own line.
- **Pull out or stay in:** when you're close while inside someone, chat shows buttons: *Inside*, *Inside + plug them*, *Face*, *Chest*, *Belly/Back*. `/pm in`, `/pm out [area]` and `/pm plug` do the same.
- **Plugging someone after you cum:** their hole is sealed for a while (their "Plug stays in" setting), so nothing leaks. When it comes out, it gushes. `/pm unplug` takes it out early.
- **Balls that refill:** cumming empties them. Cum again soon and the load is small (down to 15%), with its own "drained" lines. They refill over 6 hours (setting). The Stats tab shows how full they are and when they'll be full again.
- **Soreness and aftercare:** rough use, fisting, toys bigger than you're used to, and spanking make your ass, pussy, throat or ass cheeks sore, from 0 to 10. Sore holes get their own lines and give less pleasure (unless the mood is Rough). It heals over time. Aftercare (petting, hugs, cuddles, kisses after a scene) heals three times faster for half an hour, and gets a line. `/pm sore`.
- **Belly reactions:** rubbing or poking a full, huge or pregnant belly gets a line about it sloshing, gurgling or kicking. Poking a stuffed, unplugged belly can make it spill.

**Social and progress**
- **Scene recaps:** a scene ends after 8 minutes with nothing happening, and you get a short summary: who, how long, what was done how often, loads in and out, who came, how far you were stretched, how sore you are, and whether there was aftercare. Each Playmates player gets their own recap. `/pm recap` shows the scene so far. An optional setting posts it to the room.
- **Achievements:** 28 of them, such as *Strap Happy* (peg someone), *Bottomless* (1 L in one scene), *Popular* (10 different partners), *Gaping*, *Dairy Queen*, *Milked Dry* and *Mood Setter*. A note appears when you unlock one; they're all on the Stats tab. `/pm ach`.
- **Partner cards:** a new Partners tab with a card per person: your relationship (owner, lover, friend…), whether your consent settings let them use you, how many times, first and last time, favourite holes, how much cum went each way, what you do most, and Whitelist / Block / Forget buttons.
- **Stats tab:** new Soreness, Touching (with mood buttons), Scenes and Achievements cards. The Balls card is real now.

**For developers**
- The parts are real ES modules now (`import`/`export`), bundled by **esbuild** from `src/main.js`. Nothing in game changes because of this.
- **GitHub Actions** builds and runs every test on each push and pull request, and commits a rebuilt `dist/` on `main` if it's out of date.
- **More tests:** `tests/features.mjs` covers everything above. `tests/two-players.mjs` runs two Playmates players in two browser pages, relaying messages the way the server does: hello, mood, load + plug, no double loads, balls, aftercare, washing, scenes.

**NOTES 0.8.0**

- Saved state `ST.v = 3`. New: `sore {butt, vulva, throat, cheeks}`, `careUntil`, `balls` (0–1), `seal {hole: {until, by}}`, `ach {id: time}`, `met` (member numbers ever played with), `lastRecap`, `recaps`, `moodsUsed`, `dryOnce`. New stats: `fisted, fingered, licked, spanked, bellyRubs, aftercareGot, aftercareGiven, scenes, bestSceneMl`. Partner entries gained `first, holes, acts, mlIn, mlOut`. `loadStore()` fills all of these in for old saves.
- New network messages: `mood {mood, at}`. `hello` carries `mood, moodAt`, and `load` can carry `plug: true`. Old versions ignore both.
- Moods: `moodWith(mn)` = whichever of us picked last (`S.moodAt` vs the peer's `moodAt`). Lines: `mkey(key, mood)` uses `key_sweet` / `key_rough` when they exist; the plain key is "dirty".
- A virtual plug is `sealed(hole)`, which `plugged()` checks for the player, so leaking, held-in lines and the gush when it comes out (`plugWatch`) all just work.
- Variables that more than one module assigns have setters (`setNextFinish`, `setSdk`, `setTraceLive`, `setLastOut`, `setScene`, `setLastStage`, `setLastPregStage`), because an imported binding can't be assigned.
- Two installed copies: `DUPLICATE` in `00-core.js`; `99-start.js` doesn't boot the second one.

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

