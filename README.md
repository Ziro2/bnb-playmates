# BnB Playmates

A player-to-player roleplay add-on for [Bondage Club](https://www.bondageeurope.com/R134/BondageClub/) (R134). It narrates what you and your partners do, tracks what happens to your body, and adds a phone with apps, toys, chastity locks and keyholders.

It works with [BnB Farms](https://github.com/Laynie667/BnBfarms)' **Farmhand Companion** (and the **Dispensary**, if you have it) to draw bellies, breasts and messes. It never loads their code a second time.

> **Adults only.** Anything that affects another player goes through *that player's* consent settings. The **safeword** always works.

---

## Get started in 3 minutes

1. Install [Violentmonkey for Firefox](https://addons.mozilla.org/en-US/firefox/addon/violentmonkey/) (or Tampermonkey) in your browser.
2. Click **[Install BnB Playmates (auto-updating)](https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.loader.user.js)** and confirm the install prompt.
3. Open Bondage Club and log in. Chat says **"BnB Playmates vX is running"**.

That's it. The auto-updating version loads the newest Playmates every time you open the game, so you never reinstall.

**Testing the beta branch?** Disable or remove the stable **BnB Playmates (auto-updating)** script first, then install [BnB Playmates Beta (auto-updating)](https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.beta-loader.user.js). The beta loader follows only `beta`; the stable loader follows `release` or `main` and will stay on the stable version. Keep only one loader enabled.

**Optional but recommended:** install BnB Farms' **Farmhand Companion** the way its page describes. Without it, Playmates still works, but your belly, breasts and messes aren't drawn.

<details>
<summary>Other ways to install, and if updates don't arrive</summary>

- **The installer link opened source code in a tab?** That is only the raw script file; it has not been installed. Check that Violentmonkey or Tampermonkey is installed and enabled. If it still doesn't intercept the link, open the manager's dashboard, choose **Install from URL**, paste `https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.loader.user.js`, and confirm.
- **On the beta branch?** Use [the beta auto-updater](https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.beta-loader.user.js), and disable the stable loader. The stable loader deliberately does not follow beta.
- **Fixed copy:** [install the regular script](https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.user.js) instead. Violentmonkey checks it about once a day.
- **Install one, not both.** If both are installed, the regular copy starts first and the auto-updating one steps aside, so you'd stay on the old version. In Violentmonkey's dashboard, keep only *"BnB Playmates (auto-updating)"*.
- **Pasted a copy in by hand once?** Remove it, or you'll run two.
- To check what you're running, type `/pm debug` in chat. It says *"auto-updating, from GitHub …"* or *"installed copy"*.

</details>

---

## Find your way around

| Where | What's there |
|---|---|
| **Settings window**: *Preferences → Extensions → BnB Playmates* | Everything configurable. Start on **Overview**: your body at a glance, the mood slider and the **Safeword** button. Use *Find a setting* to jump to anything. |
| **Phone button**: the round button on the game screen (drag it where you like) | Your phone with apps: messages, remote control, keys, locks, games. |
| **Chat commands**: type `/pm` | Quick actions and diagnostics (list below). |

First things worth doing: set your **Body type** on *Body and belly* if *Auto* guesses wrong, and look at **Consent** to decide who can do what to you.

---

## What it does

### Scenes and narration
- Sex, pegging, toys, fingering, handjobs, fisting, oral, rimming, spanking, breast and belly play and aftercare all get **narrated lines**, different for each climax. They know about cages, belts, plugs, clothes, and how stretched, sore and full you are. Tickling, foot massage and stepping also get contextual reactions; switch these extra categories on or off under **Narration → More action responses**.
- If your partner doesn't run Playmates, your copy narrates their side too.
- **Moods: Sweet, Dirty or Rough.** Pick one and the narration changes for both of you.
- **Adaptive body reactions.** Repeated use and soreness can shift your responses from tender to sore to asking for a pause. Choose Quiet, Adaptive or Expressive under **Narration → Adaptive body reactions**; these lines never override consent or stop game actions. See [the narration notes](docs/narration-dynamics.md).
- **More varied RP lines.** Tracked actions have larger narration pools, and the same line is kept out of the next five choices for that action and player pair where possible. Desire follows the game's arousal meter, with lock time, time since release and Key timers adding context; it also has calm, content reactions for gentle touch. Optional random heat surges add occasional ambient lines at Needy desire or higher. Turn them off under **Narration → Random heat surges**.
- **Pull out or stay in.** When you're close, chat asks where it goes: inside, inside and plug them, or on their face, chest or belly.
- A short **scene recap** when a scene ends, **28 achievements**, and a **partner card** for everyone you play with.

### Your body

The **Overview** settings page is a live dashboard for body volume, mood, chastity, soreness, consent, achievements and recent activity. Its interactive body callouts jump to the related setting, and **Find a setting** supports `/`, `Ctrl+K` and `Cmd+K`. See [the dashboard UI notes](docs/ui-redesign.md) for its layout, state and responsive behavior.

- **Cum inside and on, squirting, milk, breeding and pregnancy.** Loads fill your belly and leak back out (through panties, around a belt, past a cage). Only a plug holds it in.
- **Stretching and soreness.** Holes open with use, train over time and recover with rest. Rough use makes you sore, and aftercare heals it faster.
- **Body detection.** Pussy, cock, both, or flat chest, read from the game body or crafted items, with your own override.
- **Stats page** for belly, holes, balls, breasts, breeding, soreness, scenes, messes and partners. **Washing** with `/pm wash`.

### Toys
- **Crafted toys:** put keywords in a crafted item's name or description and it expands, squirts, vibrates, moves and more (`/pm toys` lists them).
- **Game toys** (the game's own vibrators) can be controlled from the Remote app.
- **Real toys:** the *Lovense* and *XToys* apps can run a physical toy from what happens in game. They're off until you switch them on, with a strength cap and a time cap. *(Browsers can block these connections, so they may need tweaking.)*

### Chastity, keys and locks
- **Key app:** lock yourself in a real chastity belt or cage from the game, with a timer and a keyholder who must be in the room and running Playmates.
- **Keyholders** can add or remove time, hide the timer, choose which chastity you wear (belts for a pussy, cages for a cock), and decide whether you may play with your own toys. They can add deputies who can open it too. Penalties and a 6-digit code are optional.
- **Playmate Locks app:** buy locks with your game money in the **Lockshop** (five tiers: Role Latch, Cipher Padlock, Chrono Padlock, Sole-Key Padlock and Sovereign Vault), and track them in the **Keyring**. A lock goes on as a real game padlock and is used up. Inspect a lock in game to open its per-lock settings. Every tier can opt into best-effort client-side relocking if the lock is removed. Sole-Key and Vault keyholders can configure tamper alerts and history; Vault can add a chosen penalty to an active timer. The safeword always opens Playmates locks. This protection runs in the wearer’s browser and cannot guarantee enforcement if the add-on is disabled or modified.
- **Rules while you're locked in:** your key, remote-control and real-toy settings are locked, and your own toys are blocked if your keyholder says so. **The safeword always opens everything.**

### Phone apps
New players start with **Messages**, the **Store** and **Settings** (players from before the Store keep all their apps). Install the rest from the **Store** and remove any you don't want.

| App | What it's for |
|---|---|
| **Messages** | Private messages with other Playmates users, with read receipts. |
| **Remote** | Let other players work your toys, only as far as you allow. Set who, which toys and which acts. |
| **Key** | Chastity timer, locking yourself in, and holding keys for others. |
| **Playmate Locks** | Lockshop and Keyring (see above). |
| **Lovense / XToys** | Link a real toy. |
| **Pet** | A little Tamagotchi on your phone. |
| **Arcade** | Tic-Tac-Toe vs the phone (easy/hard), pass-and-play or room invites; Snake; Codebreaker with three difficulties and a daily puzzle; Memory; optional Prompt Dice. Scores are saved. Prompts never execute game actions. |
| **Tetris** | Play alone, or on a room leaderboard, optionally for a stake. |
| **What's new** | What changed in each update. |

---

## Safety and consent

- **Consent decides everything.** *Who can use me* (everyone, friends+, whitelist+, owner and lovers), plus a blacklist, apply to anything that changes your body, toys or remote control. People it doesn't allow are still narrated, but nothing happens to you.
- **Safeword:** the red button on *Overview*, or `/pm safeword`. It empties you, stops everything, **opens any lock** and switches real toys off.
- **Pause:** `/pm pause` (or the pause button on *Safety and backup*) stops remote control for an hour, stops real toys and tells your keyholders. It doesn't open a lock; the safeword does.
- **Check-in:** an optional reminder to say you're OK.
- **Backup:** save your settings to a file and load them again. A *Setup* file is safe to share, because it holds only taste settings and never anything about who may touch you.
- **Self-test:** `/pm selftest` checks that the game functions each feature needs are actually there.
- Everything runs in **your own browser**. Playmates makes it hard to cheat but can't make it impossible. Don't lock yourself in with someone you don't trust.

---

## Chat commands

Type these in any chat. `/pm` on its own shows the list.

| Command | What it does |
|---|---|
| `/pm` | list of commands |
| `/pm stats` | short stat summary |
| `/pm body [auto\|pussy\|cock\|both]` | show or set what your body has |
| `/pm mood [sweet\|dirty\|rough]` | show or set the mood |
| `/pm in` · `/pm out [area]` · `/pm plug` | where your next load goes |
| `/pm unplug` | take out a plug someone put in you |
| `/pm sore` | how sore you are, and whether aftercare is helping |
| `/pm recap` · `/pm ach` | scene recap · achievements |
| `/pm actions` | recognized game actions and the number of narration variants configured for each |
| `/pm wash` · `/pm rinse` · `/pm wash <name>` | wash yourself, rinse a little, or wash someone who allows it |
| `/pm toys` | your crafted toys and what their keywords do |
| `/pm phone` · `/pm arcade` · `/pm remote` · `/pm key` · `/pm pet` · `/pm tetris` | open the phone, or one of its apps |
| `/pm pause` | pause remote control and real toys for an hour |
| `/pm safeword` | empties you, opens locks and stops everything |
| `/pm update` | check GitHub for a newer version |
| `/pm selftest` | check the game functions Playmates needs |
| `/pm debug` · `/pm trace` · `/pm trace live` | information for a bug report |

---

## Something wrong?

| Problem | Try this |
|---|---|
| It doesn't update | You probably have the regular script *and* the auto-updating one. Keep only the auto-updating one. See *Other ways to install* above. |
| Belly, breasts or messes aren't drawn | Install BnB Farms' Farmhand Companion, then check `/pm debug` says it was found. |
| A feature does nothing | Run `/pm selftest`. It names any missing game function and the feature it breaks. |
| Lines are missing for an action | `/pm trace` shows what Playmates saw and what it did with it. |
| A real toy doesn't respond | Check the app is switched on, then use **Try it**. Browsers can block these connections. |

**Reporting a bug:** open an [issue](https://github.com/Ziro2/bnb-playmates/issues) with what you did, what you expected, and the output of `/pm debug` and `/pm trace`.

---

## For developers

```bash
npm install          # esbuild (the build) and Playwright (the tests)
npm run build        # src/ → dist/bnb-playmates.user.js
npm run watch        # rebuild on every save
npm test             # build + every test
```

The code is in `src/`, one ES module per file in folders (`core/`, `game/`, `interaction/`, `physical/`, `ui/`, `advanced/`, `communication/`, `management/`), bundled by esbuild from `src/main.js` into one userscript. `dist/` is committed on purpose, because it's what players install.

- [CONTRIBUTING.md](CONTRIBUTING.md): the workflow, the file map and how to release.
- [docs/HANDOFF.md](docs/HANDOFF.md): how it all works (the BnB bridge, the data model, network messages, the lines).
- [docs/phone-arcade.md](docs/phone-arcade.md): phone game rules, saved state and room Tic-Tac-Toe messages.
- [CHANGELOG.md](CHANGELOG.md): every version.

## License

[MIT](LICENSE)

