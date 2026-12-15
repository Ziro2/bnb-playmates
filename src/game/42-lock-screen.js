import { W, now, warn } from "../core/00-core.js";
import { ST } from "../core/01-settings.js";
import { ROLE_NAME, tierHas } from "../physical/40-lock-tiers.js";
import { nameOf } from "./02-game-helpers.js";
import { esc } from "../ui/14-page.js";
import { ITEMS, LI, focusNow, getS, left, pkey, saveFor, unlockNow, who } from "./41-lock-items.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE LOCK SCREEN (0.33): the big window for one of our locks, in the spirit of the Divine Padlock mod's lock editor (our own code).
//  It opens from the game's "Inspect the lock" button (41-lock-items.js hooks it). A header with the lock and where it is, a menu down the side, and one
//  page at a time: Overview (status, who can open it, Unlock), and for the lock's own options only: Access (roles, member numbers), Code (PIN or password,
//  penalty), Timer, Note. The one who placed the lock edits; everyone else reads. Edits are kept in a draft and saved together with "Save changes".
//  Which pages a lock has comes from its tier (tierHas in 40-lock-tiers.js), so a Role Latch never shows a code and a Cipher Padlock never shows roles.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const LS = { f: null, tab: "overview", draft: null, conf: 0, key: "", dis: "" };
const ROLE_OPTS = [["", "Nobody by role"], ["anyone", "Anyone running Playmates"], ["friend", "Friends and closer"], ["whitelist", "Whitelisted people and closer"], ["family", "Family and closer"], ["lover", "Lovers and closer"], ["owner", "Only my owner"]];
const PEN_OPTS = [[0, "No penalty"], [5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"]];
const HRS = [[0, "No timer"], [1, "1 hour"], [2, "2 hours"], [4, "4 hours"], [8, "8 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"], [168, "7 days"]];
// [id, label, icon colour, icon]: the menu down the side
const TABS = [["overview", "Overview", "#8a5a2b", "🔒"], ["access", "Keyholders", "#2f7fe0", "👥"], ["code", "Code", "#7d4fd0", "🔢"], ["timer", "Lock & timer", "#f09a1a", "⏳"], ["setup", "Setup", "#b66b36", "⌛"], ["history", "History", "#766c5c", "▤"], ["note", "Note", "#e6b800", "📝"]];
const TITLE = { overview: "Overview", access: "Keyholders", code: "Code", timer: "Lock & timer", setup: "Setup window", history: "Lock history", note: "Note" };
// the look: a parchment page with a menu on the left and cards of label/value rows, like a settings app
const CSS = `#pm-lockbox{position:fixed;inset:0;z-index:2147483000;color:#2c281f;font:15px/1.5 'Hanken Grotesk',system-ui,sans-serif;background:rgba(20,18,16,.68);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:24px}
#pm-lockbox *{box-sizing:border-box}
#pm-lockbox .ls-side,#pm-lockbox .ls-main{height:min(820px,calc(100vh - 48px));box-shadow:0 24px 80px rgba(0,0,0,.38)}
#pm-lockbox .ls-side{width:236px;flex:none;border:1px solid #5b5140;border-right:0;border-radius:18px 0 0 18px;padding:18px 13px;overflow:auto;background:linear-gradient(160deg,#292a26,#20211f);color:#ede2ca}
#pm-lockbox .ls-who{display:flex;gap:11px;align-items:center;padding:3px 5px 18px;border-bottom:1px solid #4d473b;margin-bottom:12px}#pm-lockbox .ls-img{width:48px;height:48px;object-fit:contain;padding:5px;border:1px solid #756442;border-radius:13px;background:#353229}
#pm-lockbox .ls-who b{display:block;font:700 16px/1.2 Georgia,'Times New Roman',serif;color:#f0d99d}#pm-lockbox .ls-who small{display:block;color:#b9ae96;font-size:11px;margin-top:5px;line-height:1.35}
#pm-lockbox .ls-nav button{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 4px;padding:9px 10px;border:1px solid transparent;border-radius:10px;background:none;color:#d9d2c2;font:600 14px 'Hanken Grotesk',system-ui,sans-serif;text-align:left;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
#pm-lockbox .ls-nav button.on{background:#3a382f;border-color:#665a3e;color:#ffe4a3;box-shadow:inset 3px 0 #d4a84e}#pm-lockbox .ls-nav button:hover{background:#34342f;color:#fff}
#pm-lockbox .ls-ic{width:25px;height:25px;border-radius:8px;display:grid;place-items:center;font-size:13px;color:#fff;flex:none;box-shadow:0 2px 6px #0004}
#pm-lockbox .ls-main{flex:1;min-width:0;max-width:860px;overflow:auto;padding:30px 34px 42px;position:relative;border:1px solid #bcae91;border-radius:0 18px 18px 0;background:linear-gradient(145deg,#f5efdf,#e9dfc9)}
#pm-lockbox .ls-in{max-width:780px;margin:0 auto}
#pm-lockbox h1{margin:0 44px 24px 0;padding-bottom:15px;border-bottom:1px solid #d8cbb1;font:700 27px Georgia,'Times New Roman',serif;color:#332c20}
#pm-lockbox .ls-x{position:absolute;top:17px;right:18px;width:36px;height:36px;border-radius:11px;border:1px solid #d5c7aa;background:#eee4ce;color:#554b39;font-size:16px;cursor:pointer}#pm-lockbox .ls-x:hover{background:#e4d4b5;border-color:#b99a5c}
#pm-lockbox .lb-h{margin:22px 0 8px 3px;font:700 10px 'Hanken Grotesk',system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#897342}
#pm-lockbox .lb-c{background:rgba(255,253,247,.74);border:1px solid #d8cbb1;border-radius:13px;overflow:hidden;box-shadow:0 3px 10px rgba(91,69,32,.05)}
#pm-lockbox .lb-r{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:12px 14px;border-top:1px solid #e8dfce;min-height:48px}#pm-lockbox .lb-r:first-child{border-top:0}
#pm-lockbox .lb-r .k{color:#393226}#pm-lockbox .lb-r .v{color:#514632;text-align:right;min-width:0}#pm-lockbox .lb-r.dim .k{color:#9a8a68}
#pm-lockbox .lb-r.col{display:block}#pm-lockbox .lb-sub{color:#82785f;font-size:13px;margin-top:4px}
#pm-lockbox .yes{color:#367744;font-weight:700}#pm-lockbox .no{color:#9c4a3d}
#pm-lockbox input,#pm-lockbox select{max-width:60%;min-width:140px;padding:8px 11px;border-radius:9px;background:#fffdf7;color:#332c20;border:1px solid #cfc1a3;font:14px 'Hanken Grotesk',system-ui,sans-serif;box-shadow:inset 0 1px 2px #4a35130d}
#pm-lockbox .lb-r.col input{max-width:100%;width:100%;margin-top:6px}#pm-lockbox input[type=checkbox]{min-width:0;width:20px;height:20px}
#pm-lockbox .lb-btn{display:block;width:100%;padding:13px 14px;border:0;border-top:1px solid #e8dfce;background:none;color:#705523;font:700 14px 'Hanken Grotesk',system-ui,sans-serif;text-align:left;cursor:pointer;transition:background .15s}
#pm-lockbox .lb-btn:first-child{border-top:0}#pm-lockbox .lb-btn:hover:not(:disabled){background:#f2ead8}#pm-lockbox .lb-btn:disabled{opacity:.5;cursor:default}#pm-lockbox .lb-btn.red{color:#9b332c}#pm-lockbox .lb-btn.save{color:#32683b}
#pm-lockbox .lb-toast{margin:0 0 14px;padding:11px 14px;border-radius:11px;background:#f4e7c1;border:1px solid #d6bd78;color:#5b4822}
#pm-lockbox .lb-code{font:700 17px ui-monospace,monospace;letter-spacing:.12em}
#pm-lockbox button:focus-visible,#pm-lockbox input:focus-visible,#pm-lockbox select:focus-visible{outline:3px solid #b7832c;outline-offset:2px}
@media (max-width:700px){#pm-lockbox{flex-direction:column;padding:10px}#pm-lockbox .ls-side,#pm-lockbox .ls-main{width:100%;height:auto;box-shadow:0 16px 40px #0004}#pm-lockbox .ls-side{border:1px solid #5b5140;border-radius:14px 14px 0 0;padding:9px 10px 6px}#pm-lockbox .ls-who{padding:0 3px 8px;margin-bottom:6px}#pm-lockbox .ls-img{width:38px;height:38px}#pm-lockbox .ls-nav{display:flex;gap:4px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}#pm-lockbox .ls-nav button{white-space:nowrap;width:auto;flex:none;margin:0;padding:7px 9px}#pm-lockbox .ls-ic{width:22px;height:22px}#pm-lockbox .ls-main{flex:1;min-height:0;border-radius:0 0 14px 14px;padding:18px 15px 28px}#pm-lockbox h1{font-size:23px;margin-bottom:18px;padding-bottom:11px}#pm-lockbox .ls-x{top:12px;right:12px;width:32px;height:32px}}
@media (max-width:430px){#pm-lockbox{padding:5px}#pm-lockbox .ls-nav button{font-size:12px;padding:6px 7px;gap:6px}#pm-lockbox .ls-ic{width:20px;height:20px;font-size:11px}#pm-lockbox .lb-r{align-items:flex-start;flex-wrap:wrap}#pm-lockbox .lb-r .v{margin-left:auto}#pm-lockbox input,#pm-lockbox select{max-width:100%;min-width:120px}}
@media (prefers-reduced-motion:reduce){#pm-lockbox *,#pm-lockbox *::before,#pm-lockbox *::after{transition:none!important}}`;
const fkey = (f) => f.mn + ":" + f.g;
const itemName = (f) => (f.it.Asset && (f.it.Asset.Description || f.it.Asset.Name)) || "item";

function openLockScreen(f) {
  LS.f = f; LS.tab = "overview"; LS.draft = null; LS.conf = 0; LS.key = ""; LS.dis = ""; LI.msg = ""; LI.shown++;
  const doc = W.document; if (!doc.getElementById("pm-lockbox-style")) { const st = doc.createElement("style"); st.id = "pm-lockbox-style"; st.textContent = CSS; doc.head.appendChild(st); }
  let el = doc.getElementById("pm-lockbox");
  if (!el) {
    el = doc.createElement("div"); el.id = "pm-lockbox"; wire(el); doc.body.appendChild(el);
  }
  render();
}
function closeLockScreen(fromFallback) {
  const f = LS.f; LS.f = null; LS.draft = null; if (f && fromFallback) LS.dis = fkey(f);
  const el = W.document.getElementById("pm-lockbox"); if (el) el.remove();
  // the game's own (blank) screen for our lock, if it was the one that was up
  if (f && focusNow() && typeof W.DialogLeaveFocusItem === "function") { LS.dis = fkey(f); try { W.DialogLeaveFocusItem(); } catch (e) { warn("leave focus:", e); } }
}
const tabsFor = (t) => TABS.filter(([id]) => id === "overview" || (id === "access" && (tierHas(t, "roles") || tierHas(t, "holders") || tierHas(t, "sole"))) || (id === "code" && tierHas(t, "code")) || (id === "timer" && tierHas(t, "timer")) || (id === "setup" && tierHas(t, "setup")) || (id === "history" && tierHas(t, "log")) || (id === "note" && tierHas(t, "note")));
function draftOf(f, w) {
  if (!LS.draft) { const s = w.s; LS.draft = { note: s.note, roleMin: s.roleMin, nums: s.nums.join(", "), ctype: s.ctype || "pin", newCode: "", clearCode: false, pen: s.pen, hrs: null, hide: s.hide, hideSettings: s.hideSettings }; }
  return LS.draft;
}
// card pieces
const card = (rows) => `<div class="lb-c">${rows}</div>`;
const head = (t) => `<div class="lb-h">${t}</div>`;
const kv = (k, v, cls) => `<div class="lb-r${cls ? " " + cls : ""}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
const ctl = (k, control, hint) => `<div class="lb-r"><span class="k">${k}${hint ? `<div class="lb-sub">${hint}</div>` : ""}</span><span class="v">${control}</span></div>`;
const roleText = (w) => w.s.roleMin ? esc(ROLE_NAME[w.s.roleMin] || w.s.roleMin) + (w.s.roleMin === "anyone" ? "" : " and closer") : "Only the placer";
const nm = (n) => esc(nameOf(n) || "#" + n);
function overview(f, w) {
  const sure = now() < LS.conf, name = f.C.Name || nameOf(f.C.MemberNumber), L = ST.klock, t = w.tier, s = w.s;
  const hasTimer = tierHas(t, "timer"), hasCode = tierHas(t, "code");
  let rows = kv("Placed by", w.placer ? nm(w.placer) + " (" + w.placer + ")" : "Unknown") + kv("Lock", esc(f.lock.desc));
  if (tierHas(t, "roles")) rows += kv("Role with the key", roleText(w));
  const hidden = tierHas(t, "hidden") && s.hideSettings && !w.isPlacer;
  if (hidden) rows = kv("Placed by", w.placer ? nm(w.placer) + " (" + w.placer + ")" : "Unknown") + kv("Lock", esc(f.lock.desc)) + kv("Settings", "Hidden by the placer");
  if (!hidden && tierHas(t, "holders") && s.nums.length) rows += kv("Keyholders", s.nums.map((n) => "#" + n).join(", "));
  if (!hidden && hasTimer) rows += kv("Unlock time", s.hide && !w.isPlacer ? "Hidden" : s.end ? left(Math.max(0, s.end - now())) + " left" : "No timer");
  if (!hidden && hasCode) rows += kv("Combination", s.hasCode ? (s.ctype === "pw" ? "Password" : "6-digit PIN") : "None") + (s.hasCode && s.pen ? kv("Penalty", "A wrong try adds " + s.pen + " min") : "");
  if (w.self && L && !w.viaKey) rows += kv("Key held by", esc(L.holderName || "Your keyholder") + " (Key app)");
  let h = head("Status") + card(rows);
  let ways = kv("With the key", w.key || w.byRole ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', w.key || w.byRole ? "" : "dim");
  if (hasTimer) ways += kv("When the timer ends", s.end ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', s.end ? "" : "dim");
  if (hasCode) ways += kv("With the combination", s.hasCode ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', s.hasCode ? "" : "dim");
  h += head("Ways to unlock") + card(ways);
  if (s.note) h += head("Note") + card(`<div class="lb-r col">“${esc(s.note)}”</div>`);
  let act = "";
  if (w.key) act += `<button class="lb-btn ${sure ? "red" : ""}" data-lb="open">${sure ? "Tap again to unlock" : "Unlock"}</button>`;
  else if (w.byRole) act += `<button class="lb-btn ${sure ? "red" : ""}" data-lb="open">${sure ? "Tap again to ask" : "Ask to unlock"}</button><div class="lb-r col"><span class="lb-sub">${esc(name)}'s game checks whether you're close enough.</span></div>`;
  if (w.byCode && !w.isPlacer) act += `<div class="lb-r col"><span class="k">${s.ctype === "pw" ? "Password" : "6-digit PIN"}</span><input id="lb-code" autocomplete="off" maxlength="32" placeholder="${s.ctype === "pw" ? "the password" : "000000"}"></div><button class="lb-btn" data-lb="opencode">Unlock with the code</button>`;
  if (!act) act = `<div class="lb-r col">${w.self ? "You can't open this yourself. " + (w.placer ? nm(w.placer) : "Whoever placed it") + " can, and the safeword (/pm safeword) always frees you." : "You don't hold the key to this one."}</div>`;
  return h + head("Unlock") + card(act);
}
function editable(f, w, what) {
  const d = draftOf(f, w), t = w.tier, k = pkey(f.mn, f.g), pl = (ST.plcodes && ST.plcodes[k]) || "";
  const sel = (key, opts, cur) => `<select data-d="${key}">${opts.map(([v, n]) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${n}</option>`).join("")}</select>`;
  let h = "";
  if (what === "access") {
    if (tierHas(t, "sole")) h += head("Sole key") + card(ctl("Who may open it", "Only the person who placed it and the wearer's owner") + '<div class="lb-r col">If the placer is not on the wearer’s whitelist, the wearer must accept when the placer asks to open it.</div>');
    if (tierHas(t, "roles")) h += head("Role with the key") + card(ctl("Who may open it", sel("roleMin", ROLE_OPTS, d.roleMin))) + `<div class="lb-sub" style="margin:6px 4px 0">The wearer's game checks how close they are to the wearer: friend, whitelist, family, lover, then owner.</div>`;
    if (tierHas(t, "holders")) h += head("Keyholders") + card(`<div class="lb-r col"><span class="k">Member numbers who also hold the key (commas, up to 10)</span><input data-d="nums" value="${esc(d.nums)}" placeholder="12345, 67890"></div>`);
  } else if (what === "code") {
    h += head("Combination") + card(ctl("Kind of code", sel("ctype", [["pin", "6-digit PIN"], ["pw", "Password (6 to 32 characters)"]], d.ctype)) +
      `<div class="lb-r col"><span class="k">${w.s.hasCode ? "A new code (leave empty to keep the current one)" : "The code"}</span><input data-d="newCode" autocomplete="off" maxlength="32" value="${esc(d.newCode)}"></div>` +
      (w.s.hasCode ? `<div class="lb-r col">Current code: ${pl ? `<span class="lb-code">${esc(pl)}</span>` : "set earlier (only you can see it, on the game where you set it)"}</div>` + ctl("Remove the code", `<input type="checkbox" data-d="clearCode"${d.clearCode ? " checked" : ""}>`) : ""));
    h += head("Penalty") + card(ctl("Penalty time after a wrong try", sel("pen", PEN_OPTS, d.pen)));
  } else if (what === "timer") {
    h += head("Timer") + card(ctl("Counted from when you save", sel("hrs", [["", "Keep it as it is" + (w.s.end ? " (" + left(Math.max(0, w.s.end - now())) + " left)" : "")]].concat(HRS), d.hrs === null ? "" : d.hrs)) +
      (tierHas(t, "retime") ? ctl("Hide the timer from the wearer", `<input type="checkbox" data-d="hide"${d.hide ? " checked" : ""}>`) : "") + (tierHas(t, "hidden") ? ctl("Hide lock settings from the wearer", `<input type="checkbox" data-d="hideSettings"${d.hideSettings ? " checked" : ""}>`) : ""));
  } else if (what === "setup") h += head("Setup window") + card('<div class="lb-r col">When you place this lock on yourself, finish setup within five minutes.</div>');
  else if (what === "history") h += head("Recent changes") + card('<div class="lb-r col">' + ((w.s.log || []).slice().reverse().map((e) => esc(e.s)).join("<br>") || "No changes recorded yet.") + '</div>');
  else h += head("Note") + card(`<div class="lb-r col"><span class="k">Shown to anyone who looks at the lock</span><input data-d="note" maxlength="140" value="${esc(d.note)}"></div>`);
  if (what === "access" && tierHas(t, "sole") && !tierHas(t, "roles") && !tierHas(t, "holders")) return h;
  return h + head("") + card(`<button class="lb-btn save" data-lb="save">Save changes</button>`);
}
function readonly(w, what) {
  const s = w.s;
  if (what === "access") return tierHas(w.tier, "sole") ? head("Sole key") + card(kv("Who may open it", "Only the person who placed it and the wearer's owner") + '<div class="lb-r col">If the placer is not on the wearer’s whitelist, the wearer must accept when the placer asks to open it.</div>') : head("Role with the key") + card(kv("Who may open it", roleText(w))) + (s.nums.length ? head("Keyholders") + card(kv("Member numbers", s.nums.map((n) => "#" + n).join(", "))) : "");
  if (what === "code") return head("Combination") + card(kv("Code", s.hasCode ? (s.ctype === "pw" ? "Password" : "6-digit PIN") : "None") + (s.hasCode ? kv("Penalty", s.pen ? "A wrong try locks them out for " + s.pen + " min" : "None") : ""));
  if (what === "timer") return head("Timer") + card(kv("Unlock time", s.end ? (s.hide ? "Hidden" : left(Math.max(0, s.end - now())) + " left") : "No timer"));
  if (what === "setup") return head("Setup window") + card('<div class="lb-r col">' + (s.setupAt && now() < s.setupAt + 5 * 60000 ? "Setup is open." : "The 5-minute setup window is closed.") + '</div>');
  if (what === "history") return head("Recent changes") + card('<div class="lb-r col">' + ((s.log || []).slice().reverse().map((e) => esc(e.s)).join("<br>") || "No changes recorded yet.") + '</div>');
  return head("Note") + card(`<div class="lb-r col">${s.note ? "“" + esc(s.note) + "”" : "No note."}</div>`);
}
function html() {
  const f = LS.f, w = who(f), tabs = tierHas(w.tier, "hidden") && w.s.hideSettings && !w.isPlacer ? TABS.filter(([id]) => id === "overview" || (id === "note" && tierHas(w.tier, "note"))) : tabsFor(w.tier), name = f.C.Name || nameOf(f.C.MemberNumber);
  if (!tabs.some(([id]) => id === LS.tab)) LS.tab = "overview";
  const body = LS.tab === "overview" ? overview(f, w) : (w.isPlacer || (LS.tab === "timer" && w.canManageTimer)) ? editable(f, w, LS.tab) : readonly(w, LS.tab);
  const msg = LI.msg && now() - LI.msgAt < 15000 ? `<div class="lb-toast" role="status">${esc(LI.msg)}</div>` : "";
  const who0 = w.self ? "You (" + f.mn + ")" : esc(name) + " (" + f.mn + ")";
  return `<aside class="ls-side"><div class="ls-who"><img class="ls-img" src="${esc(f.lock.art)}" alt=""><div><b>${esc(f.lock.desc)}</b><small>${who0} · ${esc(itemName(f))}</small></div></div>
    <nav class="ls-nav" aria-label="Lock pages">${tabs.map(([id, n, col, ic]) => `<button data-lb="tab" data-t="${id}" class="${LS.tab === id ? "on" : ""}"><span class="ls-ic" style="background:${col}">${ic}</span>${n}</button>`).join("")}</nav></aside>
    <main class="ls-main"><button class="ls-x" data-lb="close" aria-label="Close">✕</button><div class="ls-in"><h1>${TITLE[LS.tab]}</h1>${msg}${body}</div></main>`;
}
function render() {
  const el = W.document.getElementById("pm-lockbox"); if (!el || !LS.f) return;
  const h = html(); if (h === LS.key) return; el.innerHTML = h; LS.key = h;
}
function wire(el) {
  el.addEventListener("click", (e) => {
    if (e.target === el) { closeLockScreen(); return; }
    const b = e.target.closest ? e.target.closest("button") : null; if (!b || b.disabled || !LS.f) return;
    const f = LS.f, a = b.dataset.lb, w = who(f);
    if (a === "close") closeLockScreen();
    else if (a === "tab") { LS.tab = String(b.dataset.t); LS.key = ""; render(); }
    else if (a === "save") { const bad = saveFor(f, draftOf(f, w)); if (bad) { LI.msg = bad; LI.msgAt = now(); } else LS.draft = null; LS.key = ""; render(); }
    else if (a === "open") { if (now() < LS.conf) { LS.conf = 0; unlockNow(f, ""); } else LS.conf = now() + 5000; LS.key = ""; render(); }
    else if (a === "opencode") { const c = el.querySelector("#lb-code"); unlockNow(f, c ? c.value : ""); LS.key = ""; render(); }
  });
  const upd = (e) => {
    const t = e.target, k = t && t.dataset && t.dataset.d; if (!k || !LS.f) return;
    const d = draftOf(LS.f, who(LS.f));
    d[k] = t.type === "checkbox" ? t.checked : k === "hrs" ? (t.value === "" ? null : Number(t.value)) : k === "pen" ? Number(t.value) : t.value;
    if (k === "clearCode" || k === "ctype") { LS.key = ""; render(); }
  };
  el.addEventListener("input", upd); el.addEventListener("change", upd);
  el.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && e.target && e.target.id === "lb-code") { e.preventDefault(); const b = el.querySelector('[data-lb="opencode"]'); if (b) b.click(); } else if (e.key === "Escape") closeLockScreen(); });
  for (const ev of ["keyup", "keypress", "wheel", "mousedown", "pointerdown"]) el.addEventListener(ev, (x) => x.stopPropagation());
}
// every 0.6 s: keep the screen true to the game (the lock may have been opened), and open it as a fallback if the game's own screen for our lock is up
function lockScreenTick() {
  const doc = W.document;
  if (LS.f) {
    const f = LS.f, C = f.C, it = typeof W.InventoryGet === "function" ? W.InventoryGet(C, f.g) : f.it;
    if (!it || !it.Property || !ITEMS.some((x) => x.name === it.Property.LockedBy)) { LS.f = null; LS.draft = null; const el = doc.getElementById("pm-lockbox"); if (el) el.remove(); return; }
    f.it = it; f.lock = ITEMS.find((x) => x.name === it.Property.LockedBy) || f.lock;
    const el = doc.getElementById("pm-lockbox"), ae = doc.activeElement;
    if (el && !(ae && el.contains(ae) && /INPUT|SELECT/.test(ae.tagName))) render();
    return;
  }
  const f = focusNow();
  if (!f || !f.lock) { LS.dis = ""; return; }
  if (LS.dis === fkey(f)) return;
  openLockScreen(f);
}
export { lockScreenTick, openLockScreen };
