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

1. Edit files in `src/parts/` (and `src/header.txt` for the userscript header). **Never edit `dist/` by hand.**
2. `npm run build` (or `npm run watch`).
3. `npm test`. All checks must pass: `tests/smoke.mjs` (the basics), `tests/features.mjs` (actions, moods, soreness,
   finishing, scenes, achievements, partners) and `tests/two-players.mjs` (two Playmates players talking to each other), plus `desire`, `consent`, `remote`, `phone`, `messages`, `receipts` and `pet` (`npm test` runs them all).
   GitHub Actions runs the same on every push and pull request.
4. Try it in game: install `dist/bnb-playmates.user.js` in Violentmonkey (drag the file in, or use *Install from URL* with a
   local server), then test with two accounts in a private room. `/pm trace live` shows what Playmates sees.
5. Commit `src/` **and** `dist/` together. `dist/` is committed on purpose: it's what players install and what
   auto-updates point at. (If you forget, the GitHub Action rebuilds `dist/` on `main` and commits it.)

## Where things go

| Part | What lives there |
|---|---|
| `00-core.js` | version, constants, tiny helpers (`clamp`, `rnd`, `pick`, `now`) |
| `01-settings.js` | `DEFAULTS`, `freshState()`, `freshStats()`, saving and loading (and old-save migration) |
| `02-game-helpers.js` | reading the game: characters, items, pronouns, chastity, plugs, **`anatomy()`**, consent, stat helpers |
| `03-talking.js` | room narration, local notes, hidden messages, error notes and the activity trace |
| `04-lines.js` | every narration line (`LINES`) and `line()`, which fills in names and pronouns |
| `05-body.js` | belly fullness, stretch, milk, pregnancy, what's sent to BnB, leak lines (`leakLine`, `leakSoon`) |
| `06-toys.js` | crafted toy keywords and what they do |
| `07-receiving.js` | loads in/on you, squirts on you, milking, conceiving |
| `08-stretch-and-clock.js` | hole stretching and the 5-second clock (draining, drips, milk, pregnancy, toys) |
| `09-room.js` | reading activities and orgasms, penetration, act/body lines, your climax and theirs, talking to other Playmates |
| `10-washing.js` | washing (game splatters and BnB's drawn messes) |
| `11-bridge.js` | the `window.FarmhandDispensary` getter that feeds BnB's Companion |
| `12-hooks.js` | mod SDK hooks |
| `13-commands.js` | `/pm` commands and `/pm debug` |
| `14-page.js` | the settings window: CSS, header, grouped sidebar + search, rows, every page (`NAV`, `pageHtml`) |
| `15-stats-page.js` | the stat cards (used on most pages and on All stats) |
| `16-moods-actions.js` | moods and **the action table** (`ACTIONS`): touching lines, belly reactions, mood versions of lines |
| `17-sore-balls-finish.js` | soreness and aftercare, balls that refill, the finish buttons, plugging someone after |
| `18-scene-achievements.js` | scenes, recaps and achievements (`ACH`) |
| `19-partners-page.js` | the Partners page |
| `20-overview.js` | the Overview page (figure, headline, consent options, next achievement) and the Achievements page |
| `21-desire.js` | desire levels (Calm to Frantic), escalating ambient lines and reactions to touch |
| `22-remote.js` | remote control: locks, presets, forged-message checks |
| `23-phone.js` | the phone: button, home screen and the app list (`APPS`) |
| `24-messages.js` | the Messages app: friend chat over beeps, tunes, read receipts |
| `25-pet.js` | the Pet app: a Tamagotchi that grows in real time |
| `26-tetris.js` | the Tetris app: the game rules, the canvas, keys and buttons |
| `27-update.js` | update notices: checks GitHub for a newer version and beeps with a short change list |
| `99-start.js` | the public `window.BnBPlaymates`, boot and the clock loop |

**Modules.** Every part is an ES module: it imports what it uses from other parts and exports what it defines.
`src/main.js` imports all of them in number order, and esbuild bundles them. Parts only *define* things; `99-start.js`
starts the script. Two rules:
- An imported variable can't be assigned (`nextFinish = x` fails in another module). The owning part exports a setter
  (`setNextFinish(x)`); add one if you need it.
- Code that runs while the script loads (like `Object.assign(LINES, …)`) may only use things from parts that load first.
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
   Violentmonkey/Tampermonkey users get the update automatically.
