import { HOUR, MIN, now } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { local } from "../interaction/03-talking.js";
import { scene } from "../advanced/18-scene-achievements.js";
import { remotePause } from "../communication/22-remote.js";
import { irlStop } from "../communication/33-irl.js";
import { klockAlert } from "../physical/31-chastity.js";
import { W } from "../core/00-core.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  SAFETY (0.25): a one-tap pause and an optional check-in timer.
//   Pause: remote control stops for an hour (nobody can work your toys, grants and asks are cleared), real toys get a Stop, and your
//   keyholders are told. It does NOT open a lock (the safeword does that) and it costs nothing.
//   Check-in: while something can affect you (a key lock, remote control, or a scene) it asks "are you OK?" every so often. If you don't
//   answer in time it does the same as the pause and tells your keyholders you didn't answer. Off until you switch it on.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const EVERY = [[30, "30 min"], [60, "1 h"], [120, "2 h"]], GRACE = [[3, "3 min"], [5, "5 min"], [10, "10 min"]];
let next = 0, asked = 0;
const exposed = () => !!ST.klock || !!(ST.remote && (Object.keys(ST.remote.holds || {}).length || Object.keys(ST.remote.grants || {}).length)) || !!scene;
const every = () => (Number(S.ckEvery) || 60) * MIN, grace = () => (Number(S.ckGrace) || 5) * MIN;
const beep = (text) => { try { if (typeof W.ServerAccountBeep === "function" && W.Player) W.ServerAccountBeep({ MemberNumber: W.Player.MemberNumber, MemberName: "BnB Playmates", BeepType: "", Message: text, ChatRoomName: null, ChatRoomSpace: "", Private: false, BeepTimer: Date.now() }); } catch (e) { /* a beep is a bonus */ } };

function safetyPause(why) {
  remotePause(); irlStop(true);
  const told = klockAlert(why === "missed" ? "missed" : "pause");
  local(why === "missed" ? "🛟 No answer to the check-in, so everything is paused for an hour." : "🛟 Paused for an hour: nobody can work your toys, and real toys got a Stop." , "#9fe0c0");
  if (told) local("Your keyholder" + (told > 1 ? "s were" : " was") + " told. The lock itself is still on; the safeword opens it.", "#9fe0c0");
  next = now() + every(); asked = 0;
}
function safetyOk() {
  if (!asked) { local("🛟 Nothing was waiting. Next check-in " + (S.ckOn ? "in about " + Math.round(every() / MIN) + " min." : "is off.")); return; }
  asked = 0; next = now() + every(); local("🛟 Thanks. Next check-in in about " + Math.round(every() / MIN) + " min.", "#9fe0c0");
}
// called every second from the main clock
function safetyTick() {
  if (!S.ckOn || !exposed()) { next = 0; asked = 0; return; }
  const t = now();
  if (!next) next = t + every();
  if (!asked && t >= next) { asked = t; const m = "Safety check-in: are you OK? Tap I'm OK in the Remote app or type /pm ok within " + Math.round(grace() / MIN) + " min, or everything pauses and your keyholder is told."; local("🛟 " + m, "#ffd27a"); beep(m); }
  else if (asked && t - asked > grace()) safetyPause("missed");
}
const safetyDue = () => !!asked;
function safetyLine() {
  if (!S.ckOn) return "Check-in is off.";
  if (!exposed()) return "Check-in is on and waits until a lock, remote control or a scene is active.";
  if (asked) return "Are you OK? Answer within " + Math.max(1, Math.ceil((asked + grace() - now()) / MIN)) + " min.";
  return "Next check-in in about " + Math.max(1, Math.ceil((next - now()) / MIN)) + " min.";
}
function safetyClick(d) { if (d === "skPause") safetyPause("pause"); else if (d === "skOk") safetyOk(); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// the card shown in the Remote app (phone) and on the Safety page; `cls` is the button class of the host
function safetyCard(cls) {
  return `<div class="rc-s pm-card"><h4>Safety</h4><small>${esc(safetyLine())}</small><div>${asked ? `<button class="${cls || ""}" data-do="skOk">I'm OK</button>` : ""}<button class="${cls || ""} red" data-do="skPause">Pause everything for 1 h</button></div></div>`;
}
export { safetyPause, safetyOk, safetyTick, safetyClick, safetyCard, safetyLine, safetyDue, EVERY, GRACE, HOUR };
