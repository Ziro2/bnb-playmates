# Contributing

This applies to people and AI assistants alike. Read [docs/HANDOFF.md](docs/HANDOFF.md) first; it explains how
everything fits together.

## Setup

You need Node 18 or newer.

```bash
git clone https://github.com/Ziro2/bnb-playmates.git
cd bnb-playmates
npm install                      # esbuild (build) and Playwright (tests)
npx playwright install chromium  # once
```

## The loop

1. Edit the files in `src/`, in the folders `core/`, `game/`, `interaction/`, `physical/`, `ui/`, `advanced/`,
   `communication/` and `management/` (table below), and `src/header.txt` for the userscript header. **Never edit
   `dist/` by hand.**
2. `npm run build` (or `npm run watch`).
3. `npm test`. All checks must pass: `tests/smoke.mjs` (the basics), `tests/features.mjs` (actions, moods, soreness,
   finishing, scenes, achievements, partners) and `tests/two-players.mjs` (two Playmates players talking to each other), plus `desire`, `consent`, `remote`, `phone`, `messages`, `receipts` and `pet` (`npm test` runs them all).
   GitHub Actions (`.github/workflows/ci.yml`) runs the same on every push and pull request, and first checks that the
   committed `dist/` is exactly what `src/` builds to.
4. Try it in game: install `dist/bnb-playmates.user.js` in Violentmonkey (drag the file in, or use *Install from URL* with a
   local server), then test with two accounts in a private room. `/pm trace live` shows what Playmates sees.
5. Commit `src/` **and** `dist/` together. `dist/` is committed on purpose: it's what players install and what
   auto-updates point at. If you forget, CI fails with "dist/ doesn't match src/" and nothing is released. Build with the
   esbuild version pinned in `package.json` (`npm install` takes care of that), or `dist/` won't match.

## Where things go

| File (in `src/`) | What lives there |
|---|---|
| `core/00-core.js` | version, constants, tiny helpers (`clamp`, `rnd`, `pick`, `now`) |
| `core/01-settings.js` | `DEFAULTS`, `freshState()`, `freshStats()`, saving and loading (and old-save migration) |
| `game/02-game-helpers.js` | reading the game: characters, items, pronouns, chastity, plugs, **`anatomy()`**, consent, stat helpers |
| `interaction/03-talking.js` | room narration, local notes, hidden messages, error notes and the activity trace |
| `interaction/04-lines.js` | every narration line (`LINES`) and `line()`, which fills in names and pronouns |
| `physical/05-body.js` | belly fullness, stretch, milk, pregnancy, what's sent to BnB, leak lines (`leakLine`, `leakSoon`) |
| `physical/06-toys.js` | crafted toy keywords and what they do |
| `interaction/07-receiving.js` | loads in/on you, squirts on you, milking, conceiving |
| `physical/08-stretch-and-clock.js` | hole stretching and the 5-second clock (draining, drips, milk, pregnancy, toys) |
| `physical/09-room.js` | reading activities and orgasms, penetration, act/body lines, your climax and theirs, talking to other Playmates |
| `physical/10-washing.js` | washing (game splatters and BnB's drawn messes) |
| `game/11-bridge.js` | the `window.FarmhandDispensary` getter that feeds BnB's Companion |
| `game/12-hooks.js` | mod SDK hooks |
| `ui/13-commands.js` | `/pm` commands and `/pm debug` |
| `ui/14-page.js` | the settings window: CSS, header, grouped sidebar + search, rows, every page (`NAV`, `pageHtml`) |
| `ui/15-stats-page.js` | the stat cards (used on most pages and on All stats) |
| `advanced/16-moods-actions.js` | moods and **the action table** (`ACTIONS`): touching lines, belly reactions, mood versions of lines |
| `advanced/17-sore-balls-finish.js` | soreness and aftercare, balls that refill, the finish buttons, plugging someone after |
| `advanced/18-scene-achievements.js` | scenes, recaps and achievements (`ACH`) |
| `ui/19-partners-page.js` | the Partners page |
| `advanced/20-overview.js` | the Overview page (figure, headline, consent options, next achievement) and the Achievements page |
| `advanced/21-desire.js` | desire levels (Calm to Frantic), escalating ambient lines and reactions to touch |
| `communication/22-remote.js` | remote control: locks, presets, forged-message checks |
| `communication/23-phone.js` | the phone: button, home screen and the app list (`APPS`) |
| `communication/24-messages.js` | the Messages app: friend chat over beeps, tunes, read receipts |
| `advanced/25-pet.js` | the Pet app: a Tamagotchi that grows in real time |
| `advanced/26-tetris.js` | the Tetris app: the game rules, the canvas, keys and buttons |
| `management/27-update.js` | update notices: checks GitHub for a newer version and beeps with a short change list |
| `ui/28-milker-art.js` | the milking machine picture (`milkerSvg`), used on the Toys page and by 29-items.js |
| `game/29-items.js` | the wearable milking machine item: adds it to the game and swaps in its pictures |
| `communication/30-key.js` | the Key app: the chastity-session timer and begging your keyholder for the key |
| `physical/31-chastity.js` | the chastity lock: finding the belt or cage, locking, timers and the safeword |
| `communication/32-news.js` | the What's new app (reads CHANGELOG.md from GitHub) |
| `communication/33-irl.js` | real toys: the Lovense and XToys apps and their drivers |
| `physical/34-gametoys.js` | the game's own vibrating items: listing them and setting their mode |
| `physical/40-lock-tiers.js` | the five Playmate Locks tiers, their options, prices and helpers (`tierHas`, `owned`, `padAsset`) |
| `core/99-start.js` | the public `window.BnBPlaymates`, boot and the clock loop |
| `management/35-safety.js` | the Safety page: pause, check-in, self test and settings backup entry points |
| `management/36-backup.js` | saving and loading your settings as a file (never ids or locks that belong to someone else) |
| `management/37-selftest.js` | `/pm selftest`: checks which game functions each feature needs |
| `communication/38-store.js` | the Store app: which apps are installed (per player) and the app catalog |
| `communication/39-locks.js` | the Playmate Locks app: Lockshop (buy tiers with game money) and Keyring (what you own, wear and hold) |
| `game/41-lock-items.js` | our real lock items (Role Latch, Cipher Padlock): adding them to the game, putting them on, their settings, who may open them |
| `game/42-lock-screen.js` | the lock screen: the full page that opens from "Inspect the lock", with the pages each lock tier has |
| `loader.user.js` | the auto-updating loader, copied to `dist/` as it is (not part of the bundle) |

**Modules.** Every file is an ES module: it imports what it uses from other files and exports what it defines.
`src/main.js` imports all of them in number order (the folder doesn't change the order), and esbuild bundles them. Parts only *define* things; `99-start.js`
starts the script. Two rules:
- An imported variable can't be assigned (`nextFinish = x` fails in another module). The owning part exports a setter
  (`setNextFinish(x)`); add one if you need it.
- Code that runs while the script loads (like `Object.assign(LINES, …)`) may only use things from files that load first.
  Inside functions anything goes.

**Adding an action** (say, tickling feet): add an entry to `ACTIONS` in `16-moods-actions.js` (zone, activity names,
line key, effects) and write its lines: `act_tickle` (at least 4), and optionally `act_tickle_sweet` / `act_tickle_rough`.
No other code. Check the activity name with `/pm trace live` in game.

## Rules that keep it working

- **Never load or patch BnB.** Read BnB, feed it through the bridge and the `farmhand-dispensary` event, and that's all.
- **Consent first.** Anything that changes another player goes through their consent settings. A player without
  Playmates is only ever narrated about, never changed.
- **Don't spam the room.** Keep the 20-second room cooldown and the per-partner cooldowns. Use `{ ambient: true }` for
  lines that can fall back to a local note.
- **Nothing fails silently.** Wrap handlers in `try { } catch (e) { oops("where", e); }`.
- **Old saves must keep working.** New saved fields get a default in `freshState()`/`freshStats()` and a merge in
  `loadStore()`.
- **New lines:** at least 4 per key (mood versions `_sweet` / `_rough` can have fewer). Start with `{n}` or a name and never depend on pronoun verb agreement (or add the verb
  to `THEY_VERBS`).

## Releasing

1. Bump `version` in `package.json`. That's the only place the version lives.
2. Add a section at the top of `CHANGELOG.md`: what players notice, then **Notes** for developers if anything works in a
   non-obvious way.
3. `npm test`, then commit `src/`, `dist/`, `package.json` and `CHANGELOG.md` together and push to `main`.
4. GitHub Actions builds and tests it. **Only when everything passes** does it move the `release` branch to that commit
   and tag it `vX.Y.Z`. The auto-updating loader reads `release`, so its users get the update on their next reload; a
   push that fails never reaches them. (Users of the regular script get it from `main` when Violentmonkey checks.)
5. Something broke anyway? Revert the commit on `main` and push: `release` moves forward to the revert once it passes.
   Never push to `release` by hand; the workflow refuses to move it if it has commits main doesn't.

**Protect `release`** (once, in the repo's Settings → Rules → Rulesets): target branch `release`, restrict updates and
deletions, and only let GitHub Actions bypass. Then even someone who gets hold of your GitHub login can't push straight
to what every loader runs without also getting past the tests.
