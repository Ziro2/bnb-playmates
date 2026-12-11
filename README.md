# BnB Playmates

Player-to-player RP add-on for [Bondage Club](https://www.bondageeurope.com/R134/BondageClub/) (R134). It rides on
[BnB Farms](https://github.com/Laynie667/BnBfarms)' **Farmhand Companion** (and, if you have it, the **Farmhand's
Dispensary**) for the drawn belly, breasts and messes, without loading any of their code a second time.

> Adults only. Everything that changes another player goes through that player's own consent settings.

## What it does

- **Fucking, pegging and toys get narrated.** The act gets a line when a scene starts and on rough thrusts. Your body gets
  lines while it goes on. Lines know about cages, chastity belts, plugs, clothes, how stretched, sore and full you are.
  If your partner doesn't run Playmates, your script narrates their side too.
- **So does everything else:** fingering, handjobs, fisting, oral, rimming, spanking, nipple and breast play, belly rubs and
  pokes, aftercare, and different climaxes for each.
- **Moods: Sweet, Dirty or Rough.** Pick one and the narration changes for both of you (`/pm mood`).
- **Pull out or stay in.** When you're close, chat asks where it goes: inside, inside and plug them, or on their face, chest or
  belly. Balls empty when you cum and refill over a few hours.
- **Soreness and aftercare.** Rough use makes you sore for a while; aftercare after a scene heals it faster.
- **Cum inside and on.** From a real cock, or a strap-on/toy crafted with cum words ("cum 200ml"). Loads fill your belly and
  leak back out: through your panties, around a belt, or past a cage. Only a plug holds it in.
- **Squirting, milk, breeding and pregnancy**, with your belly and breasts drawn by BnB's Companion.
- **Stretching.** Holes open with use and toys, train bigger over time and recover with rest. The belly stretches with overfilling.
- **Crafted toys.** Keywords in a crafted item's name or description make it expand, squirt, move, vibrate and more.
- **Body detection.** Pussy, cock, both (futa) and flat chest, from the game body, crafted items ("futa", "real cock") or
  your own setting. Every line, stat and mechanic uses it.
- **Stats page.** Belly, ass, pussy, throat, cock, balls, breasts, breeding, soreness, touching, scenes, messes, partners and
  a history of what happened.
- **Scene recaps, achievements and partner cards.** A short summary when a scene ends, 28 achievements to unlock, and a
  card for everyone you play with (how often, favourite holes, whether your consent settings let them use you).
- **Washing.** `/pm wash` takes off BnB's drawn goo and the game's splatters at once.
- **Settings** live in the game's *Preferences → Extensions → BnB Playmates*, like other mods.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/) (or Tampermonkey).
2. Install BnB Farms' **Farmhand Companion** the way its repo describes (optional but recommended; it draws the body
   and the messes). The **Dispensary** is optional too.
3. Click **[install BnB Playmates (auto-updating)](https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.loader.user.js)**.
   This small script loads the newest Playmates from GitHub every time you open the game, so a new version is there on
   your next reload with nothing to reinstall. If GitHub can't be reached it runs the last copy it saw.
   Prefer a fixed copy? **[Install the regular script](https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.user.js)**
   instead (Violentmonkey checks it about once a day; the refresh icon in its dashboard updates it now). Install one or
   the other, not both: with both, the regular copy starts first and the auto-updating one stands aside. The game also beeps you when a
   newer version is out, with a short list of what's new; turn that off with **Update notices** on the BnB link page.
4. Log in to Bondage Club. You'll see *"BnB Playmates vX is running"* in chat.

If you had an older copy that you pasted in by hand, remove it first so you don't run two.

## Using it

Open **Preferences → Extensions → BnB Playmates**. The first page, **Overview**, shows your body at a
glance: how full you are, what's plugged, how sore, who can use you, and your next achievement. The mood slider and the
**Safeword** button are always at the top. Type in **Find a setting** to jump to any setting. Set your **Body type** on
**Body and belly** if Auto gets it wrong. **Consent** decides who can do what to you.

| Command | What it does |
|---|---|
| `/pm` | list of commands |
| `/pm stats` | short stat summary in chat |
| `/pm body [auto\|pussy\|cock\|both]` | show or set what your body has |
| `/pm mood [sweet\|dirty\|rough]` | show or set the mood (a scene uses whichever of you picked last) |
| `/pm in` · `/pm out [area]` · `/pm plug` | where your next load goes: inside, on them, or inside and plug them |
| `/pm unplug` | take out a plug someone put in you |
| `/pm sore` | how sore you are, and whether aftercare is helping |
| `/pm recap` | the scene so far, or the last one |
| `/pm ach` | achievements |
| `/pm wash` · `/pm rinse` · `/pm wash <name>` | wash yourself, rinse a little, or wash someone who allows it |
| `/pm toys` | your crafted toys and what their keywords do |
| `/pm trace` · `/pm trace live` | the last actions Playmates saw and what it did with each (for bug reports) |
| `/pm debug` | everything useful for a bug report |
| `/pm safeword` | empties you and stops everything |

## Reporting a bug

Open an [issue](https://github.com/Ziro2/bnb-playmates/issues) with what you did, what you expected, and the output of
`/pm trace` and `/pm debug`.

## Working on it

```bash
npm install          # esbuild (the build) and Playwright (the tests)
npm run build        # src/ → dist/bnb-playmates.user.js
npm run watch        # rebuild on every save
npm test             # build + all tests: smoke, features, two players
```

The code is in `src/`, split into folders (`core/`, `game/`, `interaction/`, `physical/`, `ui/`, `advanced/`,
`communication/`, `management/`), one ES module per file, bundled by esbuild from `src/main.js` into one userscript.
GitHub Actions builds and tests every push and pull request, and only a push that passes moves the `release` branch
that the auto-updating loader reads. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [docs/HANDOFF.md](docs/HANDOFF.md) for how
everything works: the BnB bridge, the data model, the network messages and the lines.

## License

[MIT](LICENSE)
