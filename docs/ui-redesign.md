# Playmates dashboard redesign

## Overview and design goals

The Overview is a dashboard for the state that matters now: body volume, consent, mood, chastity, desire, and recent progress. It replaces the former single column of summary rows with a stable physical-state panel and scannable cards. Every displayed value is read from existing Playmates state; the dashboard does not invent a second copy of gameplay settings.

The design follows the supplied burgundy dashboard reference while keeping the existing vanilla JavaScript settings window. It does not add a framework or macOS-style window controls.

## Color, typography, and spacing tokens

The page-level CSS custom properties live on `#pm-page` in `src/ui/14-page.js`:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#1d0e15` | Main canvas |
| card | `#1f1218` | Dashboard cards |
| border | `#352029` | Subtle card and field edges |
| `--rose` | `#c8566f` | Focus, selection, and accent |
| active route | `#e13b5c` | Sidebar and selected permission |
| `--pink` | `#f2b5c4` | Body fill and secondary highlight |
| `--gold` | `#e8c86a` | Existing warning and focus accent |

Cards use a 13px radius; compact inputs and permission cards use 8–10px; badges use pill or 6px radii. Hanken Grotesk is the body face and Bricolage Grotesque is used for headings. Values, volumes, stages, percentages, and timestamps use `font-variant-numeric: tabular-nums` so changing values stay aligned.

## Navigation and information architecture

The persistent sidebar preserves the current route IDs and settings pages:

| Group | Routes |
|---|---|
| **NOW** | Overview, Scene & Mood, Partners |
| **MY BODY** | Body & Belly, Stretch & Soreness, Breasts & Breeding |
| **RULES** | Consent, Remote Control, Safety & Backup, Giving, Toys |
| **MORE** | Items, Achievements, All Stats, Narration, BnB Link |

The active route has a rose left rail and highlighted background. MORE can collapse to reclaim navigation space.

The header search indexes setting labels, help text, and setting keys. It shows up to ten matching settings with their owning route; choosing a result opens that route, scrolls the matching control into view, and focuses it. `/` focuses search unless a text control is being edited. `Ctrl+K` and `Cmd+K` do the same. `Enter` opens the first result and `Escape` clears the query.

## Dashboard state and component contract

The implementation is rendered by `overviewHtml(silhouetteMode)` in `src/advanced/20-overview.js`. It reads:

- `S.consentMode` for the four real permission choices (`owner`, `whitelist`, `friends`, `everyone`). The existing radio controls continue to save through `onBoxChange`.
- `moodWith(0)` and `desire()` for the current mood and desire label. Mood buttons call the existing `setMood` pathway so the room sync and narration stay in step.
- `bellyFrac()`, `liquidTotal()`, `airTotal()`, `bellyCap()`, and `ourBellyStage()` for the silhouette and volume gauges.
- `milkCap()` and saved breast state for the milk callout; body detection decides when it applies.
- `chastity()`, `plugged()`, `soreMax()`, `ST.stretch`, `ballsLevel()`, and `ballsEta()` for current lock, plug, soreness, stretch, and next-load values.
- `nextAch()` and recent `ST.log` entries for the achievement and activity cards.

The header Mood selector uses the same mood state and handler as the Scene & Mood page. `silhouetteMode` is presentation-only UI state: `subtle` leaves the figure decorative, while `interactive` enables keyboard-focusable SVG callouts for body, stretch, and breast pages. Changing the mode never modifies body state.

Missing or inapplicable values remain explicit: absent milk anatomy omits its callout; no cock shows “Not applicable” for next load; an empty history explains that it has no entries; zero/full volumes show numeric values and an accurately bounded meter; no plugs is displayed as “None.” Permission descriptions remain visible in every card.

## Interactive states and responsive behavior

- On desktop, navigation stays in a left rail, the physical-state panel occupies the left dashboard column, and status and permission cards use the right column.
- Below 1024px, the panel and cards stack and navigation becomes a wrapping route bar.
- Below 640px, the header wraps, volume metrics become two columns, permission options remain selectable cards in two columns, and the bottom cards stack.
- Focus rings are visible for keyboard controls. Search exposes `aria-expanded`, its results list is labelled, mood controls keep radio semantics, and SVG callouts gain a focus label only in Interactive mode.
- Safeword stays visually separated from Phone and Close and retains the existing confirmation prompt and safeword implementation. Close never triggers safeword behavior.
- The four access cards are the existing consent choices. Selecting one continues through the normal settings save path; the dashboard does not bypass the consent gate or change another player's data.

## Accessibility and safety guardrails

Secondary text uses the existing readable muted palette instead of low-opacity text. Interactive items are real buttons or keyboard-focusable SVG groups, state is reflected with `aria-pressed`/`aria-expanded`, and tabular digits reduce visual jitter without encoding meaning by color alone. Safeword and Close remain separate controls, and all actions that affect a wearer continue to use that wearer's consent state.


