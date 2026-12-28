import { VERSION, W, warn } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { me } from "../game/02-game-helpers.js";
import { local } from "../interaction/03-talking.js";

// ═══════════════════════════════════════════════════════════════════════════════
//  UPDATE NOTICES (0.15): tells you when a newer version is on GitHub, and what's new in it, as a game beep
//  (the little banner at the top and an entry in your friend list's beeps) plus a longer note in chat.
//  It also tells you once, after Violentmonkey has updated the script, what changed.
//  It reads two small files from raw.githubusercontent.com (package.json for the version, CHANGELOG.md for the news)
//  and sends nothing about you. Turn it off with "Update notices" on the BnB link page.
//  The update itself is Violentmonkey's job: the script header has @updateURL / @downloadURL pointing at dist/ on GitHub,
//  and Violentmonkey replaces the script when @version there is higher than yours.
//  A release only counts as a release once package.json AND dist/ on GitHub both have the new version.
// ═══════════════════════════════════════════════════════════════════════════════
// Which branch this build came from. tools/build.mjs stamps __CHANNEL__ into the bundle (default "beta"); run straight from
// src/ and the literal stays, so the check below falls back to "beta" — the channel this source tree ships on. Version and
// changelog are read from this channel, so a beta install gets beta's news instead of main's (which can lag behind).
const CHANNEL = /^(beta|main)$/.test("__CHANNEL__") ? "__CHANNEL__" : "beta";
const RAW = "https://raw.githubusercontent.com/Ziro2/bnb-playmates/" + CHANNEL + "/";
const WEB = "https://github.com/Ziro2/bnb-playmates/blob/" + CHANNEL + "/CHANGELOG.md";
const EVERY = 6 * 3600 * 1000;
const U = { remote: "", news: [], pending: null, checking: false, at: 0, err: "" };

const parse = (v) => { const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v || "").trim()); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
const cmp = (a, b) => { const x = parse(a), y = parse(b); if (!x || !y) return 0; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
const clean = (t, n) => String(t || "").replace(/[\u0000-\u001f\u007f​-‏⁠-⁤]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// CHANGELOG.md → [{ v, head, items: ["Tetris app", ...] }] newest first. Each "## x.y.z" section has a headline sentence and bullets;
// a bullet's bold lead-in ("- **New Tetris app** on the phone…") is its short title. The "NOTES" part for developers is skipped, and
// so is any "- Developer note:" bullet (0.34.33): those are for readers on GitHub, never for the phone's news list.
function sections(md) {
  const out = []; let cur = null, notes = false;
  for (const raw of String(md || "").replace(/\r/g, "").split("\n")) {
    const h = /^##\s+(\d+\.\d+\.\d+)\b/.exec(raw);
    if (h) { cur = { v: h[1], head: "", items: [] }; out.push(cur); notes = false; continue; }
    if (!cur || notes) continue;
    if (/^\*\*NOTES/.test(raw)) { notes = true; continue; }
    const b = /^-\s+(.*)$/.exec(raw);
    if (b) { if (/^developer note\b/i.test(b[1])) continue; const t = /^\*\*(.+?)\*\*/.exec(b[1]); cur.items.push(clean(t ? t[1].replace(/[:.]\s*$/, "") : b[1].split(/[.:]/)[0], 60)); }
    else if (!cur.head && raw.trim() && !/^#/.test(raw)) cur.head = clean(raw.replace(/\*\*/g, "").replace(/\.$/, ""), 90);
  }
  return out;
}
// the sections after `from` up to and including `to`, newest first
const between = (secs, from, to) => secs.filter((s) => cmp(s.v, from) > 0 && cmp(s.v, to) <= 0);

function shortText(list) {
  const first = list[0]; if (!first) return "";
  const items = list.flatMap((s) => s.items).filter(Boolean).slice(0, 4);
  return clean((first.head ? first.head + ". " : "") + items.join(" · "), 230);
}
function longText(list) {
  return list.slice(0, 3).map((s) => s.v + (s.head ? ": " + s.head : "") + (s.items.length ? "\n  • " + s.items.slice(0, 6).join("\n  • ") : "")).join("\n");
}
function beep(text) {
  try {
    if (typeof W.ServerAccountBeep !== "function" || !me()) return false;
    W.ServerAccountBeep({ MemberNumber: me(), MemberName: "BnB Playmates", BeepType: "", Message: text, ChatRoomName: null, ChatRoomSpace: "", Private: false, BeepTimer: Date.now() });
    return true;
  } catch (e) { warn("update beep:", e); return false; }
}
// show it: the beep now, the chat note as soon as you're in a room
function announce(title, list, how) {
  const body = shortText(list);
  const sent = beep(title + (body ? "\n" + body : ""));
  U.pending = { text: title + "\n" + longText(list) + (how ? "\n" + how : "") + "\nFull list: " + WEB };
  flush();
  return sent;
}
function flush() { if (U.pending && local(U.pending.text, "#9fe0c0")) U.pending = null; }

async function get(file) {
  const r = await fetch(RAW + file, { cache: "no-store" });
  if (!r.ok) throw new Error(file + " " + r.status);
  return r.text();
}
// asks GitHub what's new. Safe to call any time; it does its own rate limiting and never throws.
// the What's new app (32-news.js) rereads these: the newest few entries, cleaned, saved with your settings
function keepNews(secs, remote) {
  const mine = secs.filter((s) => cmp(s.v, remote) <= 0).slice(0, 5).map((s) => ({ v: clean(s.v, 12), head: clean(s.head, 220), items: (s.items || []).slice(0, 8).map((x) => clean(x, 180)) }));
  if (mine.length && JSON.stringify(mine) !== JSON.stringify(ST.news)) { ST.news = mine; save(); }
}
async function updateCheck(force) {
  if (U.checking || (!force && S.updCheck === false)) return U;
  if (!force && Date.now() - U.at < EVERY - 60000) return U;
  U.checking = true; U.at = Date.now(); U.err = "";
  try {
    const pkg = JSON.parse(await get("package.json")), remote = String(pkg.version || "");
    if (!parse(remote)) throw new Error("no version");
    U.remote = remote;
    const secs = sections(await get("CHANGELOG.md"));
    keepNews(secs, remote);
    if (cmp(remote, VERSION) > 0) {
      U.news = between(secs, VERSION, remote);
      if (force || S.updTold !== remote) {
        S.updTold = remote; save();
        announce("BnB Playmates " + remote + " is out (you have " + VERSION + ")", U.news.length ? U.news : [{ v: remote, head: "", items: [] }], (W.BnBPlaymatesLoader ? "Reload the game to get it." : "Violentmonkey updates it by itself within a day. To get it now: Violentmonkey dashboard, the refresh icon on BnB Playmates, then reload the game. Or install the auto-updating version: github.com/Ziro2/bnb-playmates"));
      }
    } else {
      U.news = secs.filter((s) => s.v === VERSION);
      if (S.updSeen !== VERSION) {
        const first = !S.updSeen; S.updSeen = VERSION; save();
        if (!first && U.news.length) announce("BnB Playmates updated to " + VERSION, U.news, "");   // a brand-new install says nothing
      }
    }
  } catch (e) { U.err = String((e && e.message) || e).slice(0, 80); }
  U.checking = false;
  return U;
}
const updateStatus = () => (U.err ? "Couldn't reach GitHub (" + U.err + ")." : !U.remote ? "Not checked yet." : cmp(U.remote, VERSION) > 0 ? "Version " + U.remote + " is out; you have " + VERSION + "." : "You're up to date (" + VERSION + ").");
let timer = 0;
function updateStart() {
  if (timer) return;
  timer = 1;
  setTimeout(() => { updateCheck(false); setInterval(() => { updateCheck(false); }, EVERY); }, 20000);
  setInterval(flush, 15000);
}

export { updateStart, updateCheck, updateStatus, U as updateState, sections, between, cmp };
