import { clamp } from "../core/00-core.js";
import { S, keyBlocks, save } from "../core/01-settings.js";
import { me } from "../game/02-game-helpers.js";
import { myToys, toyAct } from "../physical/06-toys.js";
import { local } from "../interaction/03-talking.js";
import { esc } from "../ui/14-page.js";
import { rcPaused } from "./22-remote.js";
import { drawPhone } from "./23-phone.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  REAL TOYS (0.19): the Lovense and XToys apps on the phone. Nothing is sent anywhere but your own toy app.
//   Lovense: the Lovense Remote app's "Game Mode" on your own network (Remote app → Discover → Game Mode → Enable LAN).
//     PC Remote: https://127-0-0-1.lovense.club:30010/command. Phone Remote: https://<its IP with dashes>.lovense.club:30010/command.
//   XToys:   an "External Webhook" trigger in XToys (you paste its id). We call https://webhook.xtoys.app/<id>?action=…&level=…
//            (what your XToys script does with those is up to the script; the Test button shows what XToys answers).
//  Safety, in order: it's off until you switch it on; a level cap and a time cap; your in-game toys move your real toy only if you
//  allow it; other players' remote acts move it only if you separately allow that; the safeword and the Stop button stop it at once.
//  The game never reads your real toy; nothing flows back from it.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const IP = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const ID = /^[A-Za-z0-9_-]{4,64}$/;
const cap = () => clamp(Number(S.irlCap) || 50, 10, 100);
const maxSec = () => clamp(Number(S.irlSec) || 10, 2, 120);
const host = () => { const m = IP.exec(String(S.irlLovIp || "").trim()); if (!m || m.slice(1).some((x) => Number(x) > 255)) return "127-0-0-1.lovense.club"; return m.slice(1).map(Number).join("-") + ".lovense.club"; };
const ST_ = { lov: { s: "idle", msg: "" }, xt: { s: "idle", msg: "" } };
let stopT = 0, inMirror = false;

async function post(url, init) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = ctl ? setTimeout(() => ctl.abort(), 4000) : 0;
  try { const r = await fetch(url, Object.assign({}, init, ctl ? { signal: ctl.signal } : {})); return { ok: r.ok, status: r.status, text: (await r.text().catch(() => "")).slice(0, 120) }; }
  finally { if (to) clearTimeout(to); }
}
const lovense = (level, sec) => post("https://" + host() + ":30010/command", { method: "POST", headers: { "Content-Type": "application/json", "X-platform": "BnB Playmates" },
  body: JSON.stringify(level > 0 ? { command: "Function", action: "Vibrate:" + clamp(Math.round(level / 5), 1, 20), timeSec: Math.max(2, Math.round(sec)), apiVer: 1 } : { command: "Function", action: "Stop", timeSec: 0, apiVer: 1 }) });
const xtoys = (level, sec) => post("https://webhook.xtoys.app/" + String(S.irlXtId).trim() + "?action=bnbplaymates&level=" + Math.round(level) + "&seconds=" + Math.round(sec), { method: "GET" });
const DRV = { lov: [() => S.irlLov && S.irlOn, lovense], xt: [() => S.irlXt && S.irlOn && ID.test(String(S.irlXtId || "").trim()), xtoys] };

function report(k, p) {
  p.then((r) => { ST_[k] = r.ok ? { s: "ok", msg: "Answered (" + r.status + ")" + (r.text ? ": " + r.text.replace(/[<>]/g, "") : "") } : { s: "error", msg: "Answered with an error (" + r.status + ")" }; drawPhone(); },
    (e) => { ST_[k] = { s: "error", msg: e && e.name === "AbortError" ? "No answer within 4 seconds. Is the app open and on the same network?" : "Couldn't reach it. The browser may have blocked the request, or the app isn't running." }; drawPhone(); });
}
// send a level (0-100, before the cap) for a number of seconds to every toy app that is switched on. Returns false when nothing was sent.
function irlSend(level, sec) {
  if (!S.irlOn || rcPaused()) return false;
  const l = Math.min(clamp(Math.round(level), 0, 100), cap()), s = Math.min(Math.max(1, sec || 5), maxSec());
  let sent = false;
  for (const k of Object.keys(DRV)) if (DRV[k][0]()) { sent = true; try { report(k, DRV[k][1](l, s)); } catch (e) { ST_[k] = { s: "error", msg: "Couldn't send." }; } }
  clearTimeout(stopT); if (sent && l > 0) stopT = setTimeout(() => irlStop(true), s * 1000 + 1500);   // a safety stop in case the app's own timer never fires
  return sent;
}
function irlStop(quiet) {
  clearTimeout(stopT);
  for (const k of Object.keys(DRV)) if (S.irlOn && DRV[k][0]()) { try { report(k, DRV[k][1](0, 0)); } catch (e) { /* nothing to stop */ } }
  if (!quiet) local("Real toys: stop sent.");
}
// called by toyAct() after an in-game toy did something to you. `by` is who made it happen (0 / you = yourself).
const MAP = { buzz: [35, 6], thrust: [60, 5], pump: [40, 6], climax: [100, 8] };
function irlFromToy(act, t, by, myMn) {
  if (!S.irlOn || !MAP[act] || inMirror) return;
  const other = by && by !== myMn;
  if (other ? !S.irlRemote : S.irlSync === false) return;
  const p = Math.max(0.3, Math.min(1, Number(t && t.power) || 0.5));
  irlSend(MAP[act][0] * (0.6 + 0.8 * p), MAP[act][1]);
}

// ── the two apps ──
const kind = { lov: { name: "Lovense", on: "irlLov" }, xt: { name: "XToys", on: "irlXt" } };
function irlBody(k) {
  const d = kind[k], st = ST_[k], b = (label, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(label)}</button>`, tg = (label, key, on) => b(label + ": " + (on ? "on" : "off"), `data-irl="tog" data-k="${key}"`, on ? "" : "dim");
  const conn = k === "lov"
    ? `<small>Lovense Remote → Discover → Game Mode → Enable LAN. On a computer leave this empty. On a phone type the Local IP it shows (like 192.168.1.20).</small><div><input id="pm-irl-in" data-irl-in="lov" value="${esc(S.irlLovIp || "")}" placeholder="Local IP (empty = this computer)" maxlength="15" autocomplete="off" aria-label="Lovense local IP">${b("Save", 'data-irl="save" data-k="lov"')}</div>`
    : `<small>In XToys add an External Webhook trigger and paste its id here.</small><div><input id="pm-irl-in" data-irl-in="xt" value="${esc(S.irlXtId || "")}" placeholder="Webhook id" maxlength="64" autocomplete="off" aria-label="XToys webhook id">${b("Save", 'data-irl="save" data-k="xt"')}</div>`;
  const tryIt = [10, 25, 50, 100].map((n) => b(n + "%", `data-irl="go" data-n="${n}"`)).join("");
  return `<div class="rc-s"><h4>${d.name}</h4><small>${st.s === "ok" ? "✓ " : st.s === "error" ? "✗ " : ""}${esc(st.msg || (S[d.on] ? "Not tested yet." : "Not switched on."))}</small>
    <div>${tg("Real toys", "irlOn", S.irlOn)}${tg("Use " + d.name, d.on, S[d.on])}</div></div>
    <div class="rc-s"><h4>Connect</h4>${conn}</div>
    <div class="rc-s"><h4>Try it</h4><small>Sends that strength for 3 seconds, never above your cap (${cap()}%).</small><div>${tryIt}${b("Stop", 'data-irl="stop"', "red")}</div></div>
    <div class="rc-s"><h4>When it moves</h4>
      <div>${tg("My in-game toys move my real toy", "irlSync", S.irlSync !== false)}</div>
      <div>${tg("Other players' remote acts move it too", "irlRemote", S.irlRemote)}</div><small>Off by default. Only what the Remote app already lets them do on your in-game toys counts. The safeword stops everything.</small>
      <div>${tg("My buttons here also work my in-game toy", "irlMirror", S.irlMirror)}</div>
      <div><small>Strongest level</small>${[25, 50, 75, 100].map((n) => b(n + "%", `data-irl="cap" data-n="${n}"`, cap() === n ? "" : "dim")).join("")}</div>
      <div><small>Longest single run</small>${[5, 10, 30, 60].map((n) => b(n + " s", `data-irl="sec" data-n="${n}"`, maxSec() === n ? "" : "dim")).join("")}</div></div>
    <div class="rc-s"><small>Nothing comes back from your real toy, so in-game toys follow the real one only through the buttons here. Browsers can block these requests; if Test says it couldn't reach the app, tell me what you see.</small></div>`;
}
function mirror() { const t = myToys().find((x) => x.a && x.a.vibe); if (t) toyAct(t, "buzz", me()); }   // my button also buzzes my in-game toy (that does not send anything to the real toy again if it is the same press: toyAct would, so it is guarded below)
function irlClick(d, app) {
  const k = app === "xtoys" ? "xt" : "lov";
  // 0.26: a keyholder can lock these settings and your own toys while you're locked in (Stop always works)
  if (["tog", "save", "cap", "sec"].includes(d.irl) && keyBlocks("set")) { ST_[k] = { s: "error", msg: "Your keyholder has locked these settings while you're locked in." }; drawPhone(); return; }
  if (d.irl === "go" && keyBlocks("toys")) { ST_[k] = { s: "error", msg: "Your keyholder doesn't let you play with your own toys while you're locked in." }; drawPhone(); return; }
  if (d.irl === "tog") { if (["irlOn", "irlLov", "irlXt", "irlSync", "irlRemote", "irlMirror"].includes(d.k)) { S[d.k] = d.k === "irlSync" ? S.irlSync === false : !S[d.k]; if (!S.irlOn) irlStop(true); save(); } }
  else if (d.irl === "save") {
    const el = document.getElementById("pm-irl-in"), v = el ? String(el.value).trim() : "";
    if (d.k === "lov") { if (v && (!IP.test(v) || v.split(".").some((x) => Number(x) > 255))) { ST_.lov = { s: "error", msg: "That doesn't look like an IP address (like 192.168.1.20)." }; drawPhone(); return; } S.irlLovIp = v; }
    else { if (v && !ID.test(v)) { ST_.xt = { s: "error", msg: "A webhook id is letters, numbers, - and _ (4 to 64)." }; drawPhone(); return; } S.irlXtId = v; }
    ST_[d.k] = { s: "idle", msg: "Saved." }; save();
  }
  else if (d.irl === "cap") { S.irlCap = clamp(Number(d.n) || 50, 10, 100); save(); }
  else if (d.irl === "sec") { S.irlSec = clamp(Number(d.n) || 10, 2, 120); save(); }
  else if (d.irl === "stop") irlStop();
  else if (d.irl === "go") {
    if (!S.irlOn || !S[kind[k].on]) ST_[k] = { s: "error", msg: "Switch on “Real toys” and “Use " + kind[k].name + "” first." };
    else if (rcPaused()) ST_[k] = { s: "error", msg: "Remote control is paused (safeword). Resume it in the Remote app." };
    else { ST_[k] = { s: "idle", msg: "Sending…" }; const only = k === "lov" ? "irlXt" : "irlLov"; const keep = S[only]; S[only] = false; irlSend(Number(d.n) || 10, 3); S[only] = keep; if (S.irlMirror) { inMirror = true; try { mirror(); } finally { inMirror = false; } } }
  }
  drawPhone();
}
const irlLine = () => (S.irlOn ? [S.irlLov && "Lovense", S.irlXt && "XToys"].filter(Boolean).join(" + ") || "On, no app" : "Off");
export { irlBody, irlClick, irlSend, irlStop, irlFromToy, irlLine, host as irlHost };
