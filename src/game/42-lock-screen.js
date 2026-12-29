import { W, now, warn } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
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
const TABS = [["overview", "Overview", "🔒"], ["access", "Keyholders", "👥"], ["code", "Code", "🔢"], ["timer", "Lock & timer", "⏳"], ["protection", "Protection", "🛡️"], ["setup", "Setup", "⌛"], ["history", "History", "▤"], ["note", "Note", "📝"]];
const TITLE = { overview: "Overview", access: "Keyholders", code: "Code", timer: "Lock & timer", protection: "Lock protection", setup: "Setup window", history: "Lock history", note: "Note" };
// Match the Playmates settings window: wine-black canvas, rose accents, gold focus and divider lines.
const CSS = `#pm-lockbox{--bg:#1d0e15;--ink:#f7e9ec;--text:#ead3d8;--muted:#d9bcc3;--dim:#a98893;--soft:#c9a7b1;--line:#3d1d29;--line2:#4a2430;--dot:#6a3a47;--pink:#f2b5c4;--rose:#c8566f;--wine:#7d1f3a;--gold:#e8c86a;--sel:#2e1520;--red:#b44a5f;--redink:#ffc2c2;position:fixed;inset:0;z-index:2147483000;color:var(--ink);font:15px/1.45 'Hanken Grotesk',system-ui,sans-serif;background:#000b;backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center}
#pm-lockbox *{box-sizing:border-box}
#pm-lockbox .ls-shell{position:relative;display:flex;width:min(1180px,96vw);height:min(760px,94vh);overflow:hidden;border:1px solid var(--line2);border-radius:22px;background:var(--bg);box-shadow:0 18px 60px #000c}
#pm-lockbox .ls-shell:after{content:"";position:absolute;inset:8px;border:1px dashed #5a2f3b;border-radius:16px;pointer-events:none}
#pm-lockbox .ls-side{width:236px;flex:none;border-right:1px solid var(--line);padding:14px 14px 20px 20px;overflow:auto;background:linear-gradient(145deg,#211019,var(--bg))}
#pm-lockbox .ls-who{display:flex;gap:10px;align-items:center;padding:4px 6px 16px;border-bottom:1px solid var(--line);margin-bottom:9px}#pm-lockbox .ls-img{width:44px;height:44px;object-fit:contain;padding:4px;border:1px solid var(--line2);border-radius:11px;background:#2a1019}
#pm-lockbox .ls-who b{display:block;font:700 17px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;letter-spacing:-.02em;color:#fff}#pm-lockbox .ls-who small{display:block;color:var(--dim);font-size:12px;margin-top:3px;line-height:1.35}
#pm-lockbox .ls-nav button{all:unset;display:flex;align-items:center;gap:10px;position:relative;width:100%;margin:0 0 2px;padding:8px 10px;border-radius:6px;color:var(--text);font:15px 'Hanken Grotesk',system-ui,sans-serif;cursor:pointer;box-sizing:border-box;white-space:nowrap;transition:background .15s,color .15s}
#pm-lockbox .ls-nav button.on{color:#fff;font-weight:600;background:var(--sel)}#pm-lockbox .ls-nav button.on:before{content:"";position:absolute;left:0;top:9px;width:3px;height:16px;background:var(--gold);border-radius:2px}#pm-lockbox .ls-nav button:hover{background:#26111a;color:#fff}
#pm-lockbox .ls-ic{width:20px;display:grid;place-items:center;font-size:14px;color:var(--soft);flex:none}#pm-lockbox .ls-nav button.on .ls-ic{color:var(--pink)}
#pm-lockbox .ls-main{flex:1;min-width:0;overflow:auto;padding:28px 40px 42px 32px;position:relative;background:var(--bg)}
#pm-lockbox .ls-in{max-width:880px;margin:0 auto}
#pm-lockbox h1{margin:0 48px 20px 0;padding-bottom:13px;border-bottom:1px solid var(--line);font:700 30px/1.1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;letter-spacing:-.02em;color:#fff}
#pm-lockbox .ls-x{position:absolute;top:17px;right:28px;width:36px;height:36px;border-radius:999px;border:1.5px solid var(--dot);background:transparent;color:var(--text);font-size:16px;cursor:pointer}#pm-lockbox .ls-x:hover{border-color:var(--pink);color:#fff;background:#26111a}
#pm-lockbox .lb-h{margin:22px 0 5px 0;font:700 19px/1.2 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;letter-spacing:-.01em;color:#fff}
#pm-lockbox .lb-c{background:transparent;border:0;border-top:1px solid var(--line);border-radius:0;overflow:visible}
#pm-lockbox .lb-r{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line);min-height:42px}#pm-lockbox .lb-r:first-child{border-top:0}
#pm-lockbox .lb-r .k{color:var(--text)}#pm-lockbox .lb-r .v{color:#fff;text-align:right;min-width:0}#pm-lockbox .lb-r.dim .k{color:var(--dim)}
#pm-lockbox .lb-r.col{display:block}#pm-lockbox .lb-sub{color:var(--muted);font-size:13px;margin-top:3px}
#pm-lockbox .yes{color:#a8e0b8;font-weight:700}#pm-lockbox .no{color:var(--dim)}
#pm-lockbox input,#pm-lockbox select{max-width:60%;min-width:140px;padding:5px 2px;border-radius:0;background:transparent;color:#fff;border:0;border-bottom:1.5px solid var(--dot);font:14px 'Hanken Grotesk',system-ui,sans-serif}
#pm-lockbox select option{background:var(--bg);color:var(--ink)}#pm-lockbox input:focus,#pm-lockbox select:focus{outline:none;border-bottom-color:var(--gold)}#pm-lockbox input[type=checkbox]{accent-color:var(--rose)}
#pm-lockbox .lb-r.col input{max-width:100%;width:100%;margin-top:6px}#pm-lockbox input[type=checkbox]{min-width:0;width:20px;height:20px}
#pm-lockbox .lb-btn{display:block;width:100%;margin:8px 0;padding:8px 16px;border:1.5px solid var(--dot);border-radius:999px;background:transparent;color:var(--text);font:600 14px 'Hanken Grotesk',system-ui,sans-serif;text-align:center;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
#pm-lockbox .lb-btn:first-child{border-top:1.5px solid var(--dot)}#pm-lockbox .lb-btn:hover:not(:disabled){border-color:var(--pink);color:#fff;background:var(--sel)}#pm-lockbox .lb-btn:disabled{opacity:.5;cursor:default}#pm-lockbox .lb-btn.red{border-color:var(--red);color:var(--redink)}#pm-lockbox .lb-btn.save{border-color:var(--rose);color:var(--pink)}
#pm-lockbox .lb-toast{margin:0 0 14px;padding:11px 14px;border-radius:12px;background:#2e1520;border:1px solid var(--rose);color:var(--ink)}
#pm-lockbox .lb-code{font:700 17px ui-monospace,monospace;letter-spacing:.12em}
#pm-lockbox button:focus-visible,#pm-lockbox input:focus-visible,#pm-lockbox select:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@media (max-width:760px){#pm-lockbox{align-items:stretch;justify-content:stretch;background:var(--bg)}#pm-lockbox .ls-shell{width:100%;height:100%;border:0;border-radius:0}#pm-lockbox .ls-shell:after{display:none}#pm-lockbox .ls-side{width:auto;padding:10px 16px 6px;border-right:0;border-bottom:1px solid var(--line)}#pm-lockbox .ls-who{padding-bottom:8px;margin-bottom:5px}#pm-lockbox .ls-nav{display:flex;flex-wrap:wrap;gap:2px}#pm-lockbox .ls-nav button{width:auto;padding:6px 10px;font-size:14px}#pm-lockbox .ls-nav button.on:before{display:none}#pm-lockbox .ls-main{padding:14px 20px 28px}#pm-lockbox .ls-x{right:18px}}
@media (max-width:430px){#pm-lockbox .ls-nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}#pm-lockbox .ls-nav button{flex:none;padding:6px 8px;font-size:12px;gap:6px}#pm-lockbox .ls-ic{width:17px}#pm-lockbox .lb-r{align-items:flex-start;flex-wrap:wrap}#pm-lockbox .lb-r .v{margin-left:auto}#pm-lockbox input,#pm-lockbox select{max-width:100%;min-width:120px}}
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
const tabsFor = (t) => TABS.filter(([id]) => id === "overview" || (id === "access" && (tierHas(t, "roles") || tierHas(t, "holders") || tierHas(t, "sole"))) || (id === "code" && tierHas(t, "code")) || (id === "timer" && tierHas(t, "timer")) || (id === "protection" && tierHas(t, "guard")) || (id === "setup" && tierHas(t, "setup")) || (id === "history" && tierHas(t, "log")) || (id === "note" && tierHas(t, "note")));
function draftOf(f, w) {
  // 0.34: a brand-new placement (the wearer's own lock, nothing saved yet) defaults its anti-removal guard ON. ST.plocks
  // only ever lives on the wearer's device, so the check is scoped to w.self — a placer editing a lock they set on
  // someone else keeps the real (relayed) guard value instead of being forced to true.
  if (!LS.draft) { const s = w.s; const fresh = w.self && !(ST.plocks && ST.plocks[pkey(f.mn, f.g)]); LS.draft = { note: s.note, roleMin: s.roleMin, nums: s.nums.join(", "), ctype: s.ctype || "pin", newCode: "", clearCode: false, pen: s.pen, hrs: null, hide: s.hide, hideSettings: s.hideSettings, guard: fresh ? true : s.guard, tamperPenalty: s.tamperPenalty, tamperAlert: s.tamperAlert }; }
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
// 0.34: padlock presets (S.plpresets) — named drafts of the lock screen's editable fields, local only. Shown on the
// editable tabs; "apply" fills LS.draft (then you review it and press "Save changes" like any edit).
function plPresetsRow() {
  const list = S.plpresets || [];
  return head("Presets") + card((list.length ? list.map((p, i) => `<button data-lb="plapply" data-i="${i}" title="Fill the settings with this preset">${esc(p.name)}</button><button class="dim" data-lb="pldel" data-i="${i}" title="Delete this preset" aria-label="Delete ${esc(p.name)}">✕</button>`).join("") : `<div class="lb-r col"><span class="lb-sub">None saved yet. Fill in the settings, give them a name, and save them as a preset.</span></div>`) + `<div class="lb-r col"><span class="k">Save what's filled in as a preset</span><input id="lb-presave" maxlength="40" placeholder="Preset name" autocomplete="off"><button data-lb="plpsave">Save preset</button></div>`);
}
function editable(f, w, what) {
  const d = draftOf(f, w), t = w.tier, k = pkey(f.mn, f.g), pl = (ST.plcodes && ST.plcodes[k]) || "";
  const sel = (key, opts, cur) => `<select data-d="${key}">${opts.map(([v, n]) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${n}</option>`).join("")}</select>`;
  let h = "";
  if (what === "access" || what === "code" || what === "timer" || what === "protection" || what === "note") h += plPresetsRow();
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
  } else if (what === "protection") {
    h += head("Anti-removal") + card((w.isPlacer ? ctl("Restore the lock if it is removed", `<input type="checkbox" data-d="guard"${d.guard ? " checked" : ""}>`) : kv("Restore if removed", d.guard ? "Enabled" : "Disabled")) + '<div class="lb-r col"><span class="lb-sub">The wearer’s Playmates client checks the lock and puts it back if it disappears. This is best-effort client-side protection; the safeword still opens it.</span></div>');
    if (tierHas(t, "punish")) h += head("Tamper consequences") + card((w.canManageProtection ? (tierHas(t, "timer") ? ctl("Add to an active timer", sel("tamperPenalty", PEN_OPTS, d.tamperPenalty)) : kv("Timer penalty", "This lock has no countdown timer")) + ctl("Alert keyholders when it is restored", `<input type="checkbox" data-d="tamperAlert"${d.tamperAlert ? " checked" : ""}>`) : kv("Timer penalty", d.tamperPenalty ? d.tamperPenalty + " minutes when an active timer is set" : "None") + kv("Keyholder alert", d.tamperAlert ? "On" : "Off")) + '<div class="lb-r col"><span class="lb-sub">Only authorized keyholders can change these consequences. Alerts go to the placer and keyholders currently in the room.</span></div>');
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
  if (what === "protection") return head("Lock protection") + card(kv("Restore if removed", s.guard ? "Enabled" : "Disabled") + (tierHas(w.tier, "punish") ? kv("Timer penalty", s.tamperPenalty ? s.tamperPenalty + " minutes" : "None") + kv("Keyholder alert", s.tamperAlert ? "On" : "Off") : ""));
  return head("Note") + card(`<div class="lb-r col">${s.note ? "“" + esc(s.note) + "”" : "No note."}</div>`);
}
function html() {
  const f = LS.f, w = who(f), tabs = tierHas(w.tier, "hidden") && w.s.hideSettings && !w.isPlacer ? TABS.filter(([id]) => id === "overview" || (id === "note" && tierHas(w.tier, "note"))) : tabsFor(w.tier), name = f.C.Name || nameOf(f.C.MemberNumber);
  if (!tabs.some(([id]) => id === LS.tab)) LS.tab = "overview";
  const body = LS.tab === "overview" ? overview(f, w) : (w.isPlacer || (LS.tab === "timer" && w.canManageTimer) || (LS.tab === "protection" && w.canManageProtection)) ? editable(f, w, LS.tab) : readonly(w, LS.tab);
  const msg = LI.msg && now() - LI.msgAt < 15000 ? `<div class="lb-toast" role="status">${esc(LI.msg)}</div>` : "";
  const who0 = w.self ? "You (" + f.mn + ")" : esc(name) + " (" + f.mn + ")";
  return `<div class="ls-shell"><aside class="ls-side"><div class="ls-who"><img class="ls-img" src="${esc(f.lock.art)}" alt=""><div><b>${esc(f.lock.desc)}</b><small>${who0} · ${esc(itemName(f))}</small></div></div>
    <nav class="ls-nav" aria-label="Lock pages">${tabs.map(([id, n, ic]) => `<button data-lb="tab" data-t="${id}" class="${LS.tab === id ? "on" : ""}"><span class="ls-ic">${ic}</span>${n}</button>`).join("")}</nav></aside>
    <main class="ls-main"><button class="ls-x" data-lb="close" aria-label="Close">✕</button><div class="ls-in"><h1>${TITLE[LS.tab]}</h1>${msg}${body}</div></main></div>`;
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
    else if (a === "plpsave") { const inp = document.getElementById("lb-presave"); const pname = inp ? String(inp.value || "").trim().slice(0, 40) : ""; if (!pname) { LI.msg = "Give the preset a name first."; LI.msgAt = now(); } else { const list = S.plpresets || (S.plpresets = []); if (list.length >= 8) { LI.msg = "Eight presets is the max — delete one first."; LI.msgAt = now(); } else { const dr = draftOf(f, w); list.push({ name: pname, note: String(dr.note || "").slice(0, 140), roleMin: dr.roleMin || "", nums: String(dr.nums || "").split(/[^0-9]+/).filter(Boolean).map(Number), ctype: dr.ctype === "pw" ? "pw" : "pin", pen: Number(dr.pen) || 0, hrs: dr.hrs == null ? 0 : Number(dr.hrs), hide: !!dr.hide, guard: !!dr.guard, tamperPenalty: Number(dr.tamperPenalty) || 0, tamperAlert: dr.tamperAlert !== false }); save(); LI.msg = "Saved the preset " + pname + "."; LI.msgAt = now(); } } LS.key = ""; render(); }
    else if (a === "plapply") { const p = (S.plpresets || [])[Number(b.dataset.i)]; if (p) { const cur = LS.draft; LS.draft = { note: p.note || "", roleMin: p.roleMin || "", nums: (p.nums || []).join(", "), ctype: p.ctype || "pin", newCode: "", clearCode: false, pen: p.pen || 0, hrs: p.hrs != null ? Number(p.hrs) : null, hide: !!p.hide, hideSettings: cur ? !!cur.hideSettings : !!(w && w.s && w.s.hideSettings), guard: !!p.guard, tamperPenalty: p.tamperPenalty || 0, tamperAlert: p.tamperAlert !== false }; LI.msg = "Applied the preset " + p.name + ". Check it, then press Save changes."; LI.msgAt = now(); } LS.key = ""; render(); }
    else if (a === "pldel") { const list = S.plpresets || []; const i = Number(b.dataset.i); if (list[i]) { list.splice(i, 1); save(); } LS.key = ""; render(); }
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
