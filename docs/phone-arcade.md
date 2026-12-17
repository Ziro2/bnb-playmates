# Phone Arcade

Arcade is an optional Store app. It keeps records in the player's saved `ST.arcade` state and does not change character state, consent, items, or actions.

## Games

- **Tic-Tac-Toe:** play against easy or minimax hard AI, pass the phone between two local players, or invite another Playmates user in the current room. Room play uses host-authoritative moves over the existing hidden room-message protocol.
- **Snake:** keyboard arrows/WASD or on-screen controls; personal best score is saved.
- **Codebreaker:** unique three-, four-, or five-digit codes with increasing guess limits, plus one four-digit daily puzzle per account and date.
- **Memory:** solo matching game with a saved best move count.
- **Prompt Dice:** rerolls an optional four-part scene spark. Each part can be ignored; prompts never execute a game action.
- **Pet pattern:** repeat a short color sequence to earn a small joy reward. The existing direction guessing game remains available.

## Phone integration

`src/advanced/27-arcade.js` owns game state, rendering and game rules. `src/communication/23-phone.js` owns app navigation, keyboard routing and canvas lifecycle; `src/communication/38-store.js` registers Arcade as an installable app. Room Tic-Tac-Toe uses the `arcade` message type routed by `src/physical/09-room.js`; messages are rate-limited and validated against the current game ID, room opponent and move state.

Scores are bounded numeric counters in `ST.arcade`; transient boards, guesses, invitations and snake position are deliberately not persisted. Removing the phone app hides it without deleting its records. Build output is the standard userscript bundle.

## Commands

- `/pm arcade` opens the app if installed; otherwise the phone directs the player to the Store.
- `/pm actions` reports recognized action IDs and the configured narration-line count for each. `/pm trace` remains the way to verify what the running game client actually exposes for a particular item action.

