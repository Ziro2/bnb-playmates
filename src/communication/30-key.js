import { DAY, HOUR, MIN, clamp, now, pick } from "../core/00-core.js";
import { dndOn } from "../advanced/18-scene-achievements.js";
import { S, ST, save } from "../core/01-settings.js";
import { local } from "../interaction/03-talking.js";
import { desire } from "../advanced/21-desire.js";
import { esc } from "../ui/14-page.js";
import { lockHolder } from "./22-remote.js";
import { msgFriends, msgName, msgSendTo } from "./24-messages.js";
import { drawPhone } from "./23-phone.js";
import { klockBadge, klockBody, klockLine, klockTick } from "../physical/31-chastity.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE KEY APP (0.17): a countdown for chastity sessions, and a way to beg your keyholder for the key.
//   · The timer is a promise between you and your keyholder. It can't lock or unlock the game's items.
//   · While it runs, your desire goes up the closer it gets to the end (up to +25 points on the Desire score, see desire()
//     in 21-desire.js). When it runs out the phone shows a red dot until you clear it, and the boost stays at its highest.
//   · "Beg for the key" sends one message to your keyholder through the Messages app, worded by your current desire tier.
//     The keyholder is whoever you pick here, or else whoever holds your remote lock. At most one begging message per
//     "Beg limit" minutes, so nobody gets flooded.
//   State: ST.key = { start, end, begs, lastBeg, notified } or null (cleaned on load by keyClean in 01-settings.js). The chosen keyholder lives in S.keyHolder / S.keyHolderName.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const PRESETS = [["1 h", HOUR], ["4 h", 4 * HOUR], ["12 h", 12 * HOUR], ["1 day", DAY], ["3 days", 3 * DAY], ["7 days", 7 * DAY]];
const MAXLEN = 30 * DAY;
// begging lines by desire tier (0 calm ... 4 frantic); {h} = the keyholder's name
const BEG = [
  ["Hi {h}, just checking in. Is there any chance of an early peek at the key?", "Hello {h}, thinking of you. Any news about my key?", "{h}, how is my key doing today?", "Hey {h}, I'm curious how long you plan to keep me locked up."],
  ["{h}, I'm starting to get a little restless. Could we talk about my key?", "Hi {h}, I can't stop thinking about the key. Any chance?", "{h}, a little warm and a lot distracted here. Would you consider letting me out?", "Hey {h}, I've been good. Is the key still far away?"],
  ["{h}, please, I'm getting really needy. Can I have the key?", "I can't sit still, {h}. Please think about letting me out.", "{h}, I'm squirming over here. What would it take to get the key?", "Please, {h}, I'm aching. I'll be good, I promise."],
  ["{h}, please, I'm begging. I can barely think straight.", "I'm trembling, {h}. Please, please let me have the key.", "{h}, I'll do anything. I'm so desperate I can't focus on anything else.", "Please {h}, I can't take much more of this."],
  ["{h}, PLEASE. I'm out of my mind. The key, I'm begging you.", "I'm shaking and I can't stop. Please, {h}, please let me out.", "{h}... please... I'll promise anything. Anything. Please.", "I'm completely wrecked, {h}. Please, please, please."],
];
const TAIL_RUN = ["I still have {left} to go.", "There's {left} left on my timer.", "{left} left, and it feels like forever."];
const TAIL_DONE = ["My timer has run out.", "The time is up now.", "My time ran out a while ago."];

const dur = (ms) => {
  const m = Math.max(1, Math.ceil(ms / MIN));
  if (m >= 2880) return Math.floor(m / 1440) + " days " + Math.round((m % 1440) / 60) + " h";
  if (m >= 60) return Math.floor(m / 60) + " h " + (m % 60) + " min";
  return m + " min";
};
const keyOn = () => !!ST.key;
const keyDone = () => !!ST.key && !ST.key.open && now() >= ST.key.end;
const keyLeft = () => (ST.key ? Math.max(0, ST.key.end - now()) : 0);
const holderMn = () => Number(S.keyHolder) || lockHolder() || 0;
const holderName = () => { const mn = holderMn(); return !mn ? "" : (Number(S.keyHolder) === mn && S.keyHolderName) || msgName(mn); };
const keyBadge = () => (S.keyBadge !== false && keyDone() ? 1 : 0) + klockBadge();
const keyLine = () => klockLine() || (!ST.key ? "No timer" : keyDone() ? "Time's up" : dur(keyLeft()) + " left");
const keyTitle = () => "Key";

let sigLast = "", confirmUntil = 0, info = "", styled = false;
// called every few seconds from the phone's clock: says "time's up" once, and tells the phone whether the screen changed
function keyTick() {
  const lk = klockTick(), K = ST.key;
  if (K && !K.open && now() >= K.end && !K.notified) { K.notified = true; save(); try { if (!dndOn()) local("Your key timer is up. Open the Key app on your phone."); } catch (e) { /* fine */ } }
  const s = K ? Math.floor(keyLeft() / MIN) + "|" + keyDone() : "-";
  const ch = s !== sigLast || lk; sigLast = s; return ch;
}
function startTimer(ms) {
  ms = clamp(Number(ms) || 0, MIN, MAXLEN); if (!ms) return;
  ST.key = { start: now(), end: now() + ms, begs: 0, lastBeg: 0, notified: false }; save();
}
function extend(ms) {
  const K = ST.key; if (!K) return;
  if (now() >= K.end) { K.end = now() + ms; K.notified = false; }   // a finished timer starts again from now
  else K.end = Math.min(K.end + ms, now() + MAXLEN);
  save();
}
function beg() {
  const mn = holderMn(); if (!mn) return "Pick a keyholder first.";
  const gap = clamp(Number(S.keyBegEvery) || 15, 1, 720) * MIN, K = ST.key, last = K ? K.lastBeg : Number(S.keyLastBeg) || 0;
  if (now() - last < gap) return "Give them a moment: you can beg again in " + dur(gap - (now() - last)) + ".";
  let tier = 0; try { tier = clamp(desire().tier, 0, 4); } catch (e) { /* not in game yet */ }
  let x = pick(BEG[tier]).replace(/\{h\}/g, holderName() || "you");
  if (K) x += " " + (keyDone() ? pick(TAIL_DONE) : pick(TAIL_RUN).replace("{left}", dur(keyLeft())));
  const r = msgSendTo(mn, x);
  if (!r.ok) return r.why || "That didn't send.";
  if (K) { K.begs++; K.lastBeg = now(); } else S.keyLastBeg = now();
  save(); return "Sent to " + (holderName() || "your keyholder") + (r.why ? " (the game reported a problem, it may not have arrived)." : ".");
}
function keyClick(d) {
  const a = d.kt;
  if (ST.klock && a !== "beg" && a !== "holder" && a !== "lockholder") return;   // the lock runs the timer while you are locked in
  if (a === "start") startTimer(Number(d.ms));
  else if (a === "add") extend(Number(d.ms));
  else if (a === "clear") { ST.key = null; save(); }
  else if (a === "end") { if (now() < confirmUntil) { ST.key = null; confirmUntil = 0; save(); } else { confirmUntil = now() + 5000; } }
  else if (a === "holder") { S.keyHolder = Number(d.mn) || 0; S.keyHolderName = S.keyHolder ? msgName(S.keyHolder) : ""; save(); }
  else if (a === "lockholder") { S.keyHolder = 0; S.keyHolderName = ""; save(); }
  else if (a === "beg") info = beg();
  if (a !== "beg") info = "";
  drawPhone();
}

// ── the screen ──
const CSS = `#pm-phone .ky-big{font:700 30px/1.1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .ky-bar{height:8px;border-radius:5px;background:#ffffff14;overflow:hidden;margin:6px 0 4px}
#pm-phone .ky-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--pink),var(--rose));border-radius:5px}
#pm-phone .ky-note{color:var(--dim);font-size:12px}#pm-phone .ky-info{color:var(--gold);font-size:13px;margin-top:6px}`;
function keyBody() {
  if (!styled) { styled = true; if (!document.getElementById("pm-key-style")) { const s = document.createElement("style"); s.id = "pm-key-style"; s.textContent = CSS; document.head.appendChild(s); } }
  const K = ST.key, presets = PRESETS.map(([l, ms]) => `<button data-kt="start" data-ms="${ms}">${l}</button>`).join("");
  let timer;
  if (!K) timer = `<div class="rc-s"><h4>Timer</h4><div class="ky-note">No session running. Start one:</div>${presets}<small>A promise between you and your keyholder. It can't lock or unlock your items.</small></div>`;
  else {
    const done = keyDone(), frac = clamp((now() - K.start) / (K.end - K.start), 0, 1);
    let boost = 0; try { boost = Math.round(desire().keyBoost || 0); } catch (e) { /* fine */ }
    const adds = [["+1 h", HOUR], ["+6 h", 6 * HOUR], ["+1 day", DAY]].map(([l, ms]) => `<button data-kt="add" data-ms="${ms}">${l}</button>`).join("");
    timer = `<div class="rc-s"><h4>Timer</h4><div class="ky-big">${done ? "Time's up" : esc(dur(keyLeft())) + " left"}</div>
      <div class="ky-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><i style="width:${Math.round(frac * 100)}%"></i></div>
      <div class="ky-note">${done ? "Ended " + esc(new Date(K.end).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })) : "Ends " + esc(new Date(K.end).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }))}${S.keyDesire === false ? "" : " · Desire +" + boost + " from the clock"}</div>
      ${adds}${done ? `<button data-kt="clear">Clear timer</button>` : `<button class="red" data-kt="end">${now() < confirmUntil ? "Tap again to end" : "End early"}</button>`}
      ${done ? `<div class="ky-note" style="margin-top:6px">Another round:</div>${presets}` : ""}</div>`;
  }
  const mn = holderMn(), lh = lockHolder();
  const friends = (msgFriends() || []).slice(0, 10).map((f) => `<button data-kt="holder" data-mn="${f.mn}" class="${f.mn === mn ? "" : "dim"}">${esc(f.name)}${f.on ? " ·" : ""}</button>`).join("") || `<div class="ky-note">No friends to pick from yet.</div>`;
  const who = `<div class="rc-s"><h4>Keyholder</h4><div>${mn ? esc(holderName()) + (Number(S.keyHolder) ? "" : " <span class=\"ky-note\">(holds your remote lock)</span>") : "<span class=\"ky-note\">Nobody picked</span>"}</div>${friends}${lh && Number(S.keyHolder) ? `<button data-kt="lockholder">Use my remote lock holder</button>` : ""}</div>`;
  const begs = K && K.begs ? `<div class="ky-note">You have begged ${K.begs} time${K.begs === 1 ? "" : "s"} this session.</div>` : "";
  const bg = `<div class="rc-s"><h4>Beg for the key</h4><div class="ky-note">Sends your keyholder a message, worded by how needy you are right now.</div><button data-kt="beg" ${mn ? "" : "disabled"}>Beg for the key</button>${begs}${info ? `<div class="ky-info" role="status">${esc(info)}</div>` : ""}</div>`;
  const kl = klockBody();
  return kl.locked ? kl.html + bg : kl.html + timer + who + bg;
}
export { keyBadge, keyLine, keyTitle, keyBody, keyClick, keyTick, keyOn, keyDone, keyLeft, startTimer, extend, beg, BEG };
