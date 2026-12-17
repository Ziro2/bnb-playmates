# Adaptive narration

## What changes during play

Action lines still describe the game activity and use the selected scene mood. The wearer can also get a separate body reaction as soreness rises or the same action continues in one scene. Reactions move through tender, sore, and overwhelmed bands; they can mention easing up, slowing down, or pausing. The reaction cooldown is 35 seconds per pair and body area.

The **Adaptive body reactions** setting changes when those reactions appear. Quiet waits longer; Adaptive uses the middle thresholds; Expressive reacts earlier. Thresholds are `[tender, sore, overwhelmed]` and a band is reached by either the wearer's soreness score or the same action's count in the current scene:

| Style | Soreness | Repeated actions |
|---|---:|---:|
| Quiet | 6 / 8 / 10 | 7 / 10 / 14 |
| Adaptive | 3 / 5 / 8 | 4 / 7 / 10 |
| Expressive | 2 / 4 / 7 | 2 / 5 / 8 |

Soreness itself remains per body area and recovers through the existing rest and aftercare behavior. Disabling Soreness prevents soreness from increasing, but repeated-action reactions can still appear according to the selected style.

## Mood, intensity, and consent

Mood chooses the tone of a scene. Roughness comes from the game action name or penetration mode, and controls rough-action soreness separately. A Rough mood alone no longer increases soreness or suppresses the reduced-pleasure response at high soreness.

Adaptive body effects and wearer reactions run on the wearer's client and remain behind the existing consent check. Reactions are chat narration only: they do not stop Bondage Club actions or override a safeword. The setting is saved with the player's normal Playmates settings.

## Extending the lines

- Add `react_tender`, `react_sore`, and `react_overwhelmed` arrays in `src/advanced/17-sore-balls-finish.js` for general wearer reactions. These lines receive `{n}` as the wearer, `{t}` as the other player, plus `{area}` and `{act}`.
- Add `fuckin_<hole>_tender` or `fuckin_<hole>_overwhelmed` for a physical reaction specific to penetration in that hole. Existing `_sore` arrays remain the middle-band fallback.
- `line()` in `src/interaction/04-lines.js` avoids choosing the same variant twice in a row for the same key and player pair.
- Action lines now avoid the most recent five choices for that key and player pair when the pool has enough variants. A line pool with fewer than six entries cycles through all available alternatives before repeating.
- Desire touch reactions cover headpats, kisses, hugs, aftercare, hand and finger play, oral, spanking, breast and nipple play, belly touch, tickling, foot play, stepping and penetration. The normal desire tier chance and per-giver cooldown still apply.
- Desire uses the game's active arousal meter as its strongest signal (60% of its 0–100 progress scale). Time since release, continuous lock time and the Key timer add context; recent orgasms lower the score. If the game meter is disabled, the contextual signals still work. At 90% arousal the tier remains Needy; a near-full meter can reach Desperate by itself.
- At calm desire, gentle belly touch, tickling, foot massage, headpats, kisses and hugs can produce content or playful reactions without needing high arousal.
- **Random heat surges** is enabled by default. It checks every few minutes while desire is Needy or higher, and only sometimes adds one short ambient line. Disable it in **Narration**; disabling Desire lines also disables surges. A surge delays the next regular desire line briefly to avoid stacking them.
- Keep gameplay effects in the existing consent-gated paths in `src/advanced/16-moods-actions.js` and `src/physical/09-room.js`; a narration line must not grant consent or change another player's body.

