import { PROTO, TAG, W, now, warn } from "../core/00-core.js";
import { S } from "../core/01-settings.js";
import { inRoom, me, nameOf } from "../game/02-game-helpers.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  TALKING: narration to the room, notes only you see, hidden messages between Playmates scripts
// ════════════════════════════════════════════════════════════════════════════════════════════════
function local(text, color) {
  try {
    if (typeof W.ChatRoomSendLocal !== "function" || W.CurrentScreen !== "ChatRoom") return false;
    const d = document.createElement("div");
    d.style.cssText = "color:" + (color || "#e8a0c8") + ";white-space:pre-wrap";
    d.textContent = "💦 " + text;
    W.ChatRoomSendLocal(d.outerHTML);
    return true;
  } catch (e) { return false; }
}
// ── errors and the activity trace (/pm trace, /pm debug): nothing fails silently any more ──
const TRACE = [], ERRS = [];
let traceLive = false, errShown = 0;
const hookState = { sdk: false, room: false, orgasm: false };
function oops(where, e) {
  const msg = String((e && e.message) || e).slice(0, 160);
  ERRS.push(new Date().toLocaleTimeString() + " " + where + ": " + msg); if (ERRS.length > 10) ERRS.shift();
  warn(where + ":", e);
  if (errShown < 3 && local("Playmates hit an error (" + where + "): " + msg + ". /pm debug lists the last ones.", "#ff8fa3")) errShown++;
}
const traceFmt = (e) => new Date(e.at).toLocaleTimeString() + " " + (e.name || "?") + " · " + (e.src === me() ? "me" : (nameOf(e.src) || "?") + "#" + e.src) + " → " +
  (e.tgt === me() ? "me" : e.tgt ? (nameOf(e.tgt) || "?") + "#" + e.tgt : "-") + " @" + (e.grp || "-") + (e.asset ? " [" + e.asset + "]" : "") + " ⇒ " + e.what;
function traceAdd(f, what) {
  const e = { at: now(), name: f.name, src: f.src, tgt: f.tgt, grp: f.grp, asset: (f.assetName || "") + (f.craftName ? " \"" + f.craftName + "\"" : ""), what: what || "ignored" };
  TRACE.push(e); if (TRACE.length > 100) TRACE.shift();
  if (traceLive) local(traceFmt(e), "#9fc8e8");
  return e;
}
// the room sees it as narration without a name in front (the same message shape BnB's Dispensary uses)
function roomAction(text) {
  if (!inRoom() || !text) return false;
  try {
    W.ServerSend("ChatRoomChat", { Content: "Beep", Type: "Action", Dictionary: [
      { Tag: "Beep", Text: "msg" }, { Tag: "发送私聊", Text: "msg" }, { Tag: "Biep", Text: "msg" }, { Tag: "Sonner", Text: "msg" },
      { Tag: "msg", Text: String(text).slice(0, 900) },
    ] });
    return true;
  } catch (e) { return false; }
}
let lastRoomLine = 0;
// say(): narration, obeying your "Narration" setting. private: always only-you.
function say(text, opts) {
  if (!text || !S.on) return;
  const o = opts || {};
  if (S.narrate === "off" && !o.force) return;
  if (o.private || S.narrate === "local") { local(text); return; }
  if (o.ambient && now() - lastRoomLine < 20000) { local(text); return; }   // never spam the room
  lastRoomLine = now();
  roomAction(text);
}
function send(type, data, target) {
  if (!inRoom()) return false;
  const m = { Content: TAG, Type: "Hidden", Dictionary: [{ BnBPM: Object.assign({ v: PROTO, t: type }, data || {}) }] };
  if (target) m.Target = target;
  try { W.ServerSend("ChatRoomChat", m); return true; } catch (e) { return false; }
}
function readMsg(data) {
  if (!data || data.Type !== "Hidden" || data.Content !== TAG || !Array.isArray(data.Dictionary)) return null;
  const d = data.Dictionary[0] && data.Dictionary[0].BnBPM;
  return d && typeof d === "object" && typeof d.t === "string" ? Object.assign({}, d, { from: data.Sender }) : null;
}

export function setTraceLive(v) { traceLive = v; }

export { local, TRACE, ERRS, traceLive, errShown, hookState, oops, traceFmt, traceAdd, roomAction, lastRoomLine, say, send, readMsg };
