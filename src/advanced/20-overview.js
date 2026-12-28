import { HOUR, clamp, now } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { P, amountSay, anatomy, chastity, holeWord, nameOf, plugLabel, plugged } from "../game/02-game-helpers.js";
import { bridge, realDispensary } from "../game/11-bridge.js";
import { bellyCap, bellyFrac, lactating, liquidTotal, airTotal, milkCap, ourBellyStage, pregProgress } from "../physical/05-body.js";
import { pentUpX } from "../physical/09-room.js";
import { esc } from "../ui/14-page.js";
import { ago, dur } from "../ui/15-stats-page.js";
import { MOOD_NAME, moodWith } from "./16-moods-actions.js";
import { SORE_RECOVER, ballsEta, ballsLevel, loadFactor, sealed, soreMax } from "./17-sore-balls-finish.js";
import { ACH, achCount } from "./18-scene-achievements.js";
import { desire } from "./21-desire.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  OVERVIEW AND ACHIEVEMENTS PAGES (0.9.0): the dress form, one sentence about you, the few numbers that matter now
// ════════════════════════════════════════════════════════════════════════════════════════════════
// how far along a locked achievement is (0-1), with a short "3 so far" text. Achievements not listed have no progress.
const ACH_PROGRESS = {
  ten_partners: (s, st) => [(st.met || []).length / 10, (st.met || []).length + " so far"],
  gallon: (s) => [s.mlTaken / 3785, amountSay(s.mlTaken) + " so far"],
  litre_scene: (s) => [(s.bestSceneMl || 0) / 1000, "best " + amountSay(s.bestSceneMl || 0)],
  stretched: (s, st) => [Math.max(st.gape.butt.trained, st.gape.vulva.trained) / 6, "trained " + Math.max(st.gape.butt.trained, st.gape.vulva.trained).toFixed(1)],
  gaping: (s, st) => [Math.max(st.gape.butt.trained, st.gape.vulva.trained) / 8.5, "trained " + Math.max(st.gape.butt.trained, st.gape.vulva.trained).toFixed(1)],
  dairy_queen: (s) => [s.milked / 5000, amountSay(s.milked) + " so far"],
  caged_day: (s) => [s.ms.cage / (24 * HOUR), dur(s.ms.cage) + " so far"],
  plugged_day: (s) => [s.ms.plug / (24 * HOUR), dur(s.ms.plug) + " so far"],
  ruined: (s) => [s.ruined / 5, s.ruined + " so far"],
  hundred: (s) => [s.orgasms / 100, s.orgasms + " so far"],
  spanked: (s) => [(s.spanked || 0) / 50, (s.spanked || 0) + " spanks so far"],
  caregiver: (s) => [(s.aftercareGiven || 0) / 5, (s.aftercareGiven || 0) + " so far"],
  stud: (s) => [s.loadsGiven / 25, s.loadsGiven + " so far"],
  throat: (s) => [s.uses.throat / 25, s.uses.throat + " so far"],
  scenes: (s) => [(s.scenes || 0) / 10, (s.scenes || 0) + " so far"],
  mood: (s, st) => [(st.moodsUsed || []).length / 3, (st.moodsUsed || []).length + " of 3 moods"],
};
function achProgress(id) {
  const f = ACH_PROGRESS[id]; if (!f) return null;
  try { const [p, t] = f(ST.stats, ST); return [clamp(Number(p) || 0, 0, 1), t]; } catch (e) { return null; }
}
// the locked achievement you're closest to
function nextAch() {
  let best = null;
  for (const [id, title, how] of ACH) {
    if (ST.ach[id]) continue;
    const p = achProgress(id); if (!p) continue;
    if (!best || p[0] > best.p) best = { id, title, how, p: p[0], text: p[1] };
  }
  return best;
}
const ruler = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;

// ── words for the headline ──
function fullWord(f) {
  return f < 0.03 ? "empty" : f < 0.2 ? "a little full" : f < 0.42 ? "a third full" : f < 0.62 ? "half full" : f < 0.85 ? "very full" : f <= 1.02 ? "full to the brim" : "overfilled";
}
function soreWords(v) { return v < 1 ? "not sore" : v < 4 ? "a little tender" : v < 6 ? "a little sore" : v < 8 ? "sore" : "aching"; }
function headline() {
  const C = P(), f = bellyFrac(), a = anatomy(C);
  const plugs = ["butt", "vulva"].filter((h) => (h === "butt" || a.pussy) && plugged(C, h));
  const parts = [ST.preg ? "pregnant" + (f >= 0.2 ? " and " + fullWord(f) : "") : fullWord(f), soreWords(soreMax())];
  const last = plugs.length ? "your " + plugs.map(holeWord).join(" and ") + (plugs.length > 1 ? " are" : " is") + " plugged" : "nothing is plugged";
  return "You're " + parts.join(", ") + ", and " + last + ".";
}
// how long until soreness is gone
function soreFade() {
  const m = soreMax(); if (m < 0.05) return "";
  const r = (SORE_RECOVER[S.soreRecover] || 1.2) * (now() < (ST.careUntil || 0) ? 3 : 1);
  return dur(m / r * HOUR);
}
const litres = (ml) => (ml >= 1000 ? (ml / 1000).toFixed(ml >= 10000 ? 0 : 1) + " L" : Math.round(ml) + " mL");

// ── the dress form: torso outline, belly filled to how full you are, a tape measure in litres ──
const TORSO = "M118 62C100 66 70 78 62 100C56 130 70 170 92 215C104 240 108 262 104 290C98 330 70 362 66 400C64 420 80 432 150 432C220 432 236 420 234 400C230 362 202 330 196 290C192 262 196 240 208 215C230 170 244 130 238 100C230 78 200 66 182 62C172 70 128 70 118 62Z";
function figureSvg(interactive = false) {
  const C = P(), a = anatomy(C), cap = bellyCap(), held = liquidTotal() + airTotal(), f = bellyFrac();
  // the belly fills the lower torso: empty sits at the hips (y 432), full reaches the waist (y 250), overfull goes higher
  const top = 432 - clamp(f, 0, 1.25) * 182, wave = `M40 ${top}C80 ${top - 8} 110 ${top + 8} 150 ${top}C190 ${top - 8} 220 ${top + 8} 260 ${top}V440H40Z`;
  // the tape: 0 at y 408 to the capacity at y 270, a long tick and a label every third
  const ty = (ml) => 408 - (ml / cap) * 138;
  let ticks = "", labels = "";
  for (let i = 0; i <= 12; i++) { const y = 408 - i * 11.5; ticks += `M258 ${y.toFixed(1)}h${i % 4 === 0 ? 12 : 6}`; }
  for (let i = 1; i <= 3; i++) labels += `<text x="290" y="${(ty(cap * i / 3) + 4).toFixed(1)}">${esc(litres(cap * i / 3))}</text>`;
  const arrowY = clamp(ty(Math.min(held, cap * 1.1)), 262, 408);
  const pl = ["butt", "vulva"].filter((h) => (h === "butt" || a.pussy) && plugged(C, h)).map((h) => holeWord(h) + (sealed(h) ? "" : " (" + plugLabel(C, h) + ")"));
  const fill = f > 1 ? "#ff9aa8" : ST.preg ? "#cdb7f6" : "#f2b5c4";
  // labels left of the form: a name and a value on two short lines, with a leader line to the body
  const notes = [];
  if (a.breasts) notes.push([150, "Milk", amountSay(ST.breast.milk) + " of " + amountSay(milkCap()), "M0 184H60L96 176", "breasts"]);
  notes.push([318, ST.preg ? "Pregnant" : "Belly", ST.preg ? Math.round(pregProgress() * 100) + "% along" : "Stage " + ourBellyStage() + " of 4", "M0 344H52L" + (top > 400 ? 84 : 96) + " " + Math.round(clamp(top + 6, 300, 420)), "belly", litres(held) + " of " + litres(cap)]);
  notes.push([440, "Plugs", pl.join(", ") || "none", "", "gape"]);
  return `<svg viewBox="0 0 370 560" width="370" height="560" class="pm-form ${interactive ? "pm-form--interactive" : ""}" role="img" aria-label="Dress form with the belly ${esc(fullWord(f))} and a tape measure beside it">
    <defs>
      <clipPath id="pm-torso"><path d="${TORSO}"></path></clipPath>
      <linearGradient id="pm-form-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#421626"></stop><stop offset=".52" stop-color="#26121c"></stop><stop offset="1" stop-color="#50182e"></stop></linearGradient>
      <filter id="pm-form-glow" x="-45%" y="-35%" width="190%" height="180%"><feGaussianBlur stdDeviation="3.5" result="glow"></feGaussianBlur><feMerge><feMergeNode in="glow"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge></filter>
    </defs>
    <g transform="translate(30,16)">
      <ellipse cx="150" cy="38" rx="20" ry="9" fill="none" stroke="#ed7895" stroke-width="1.5" filter="url(#pm-form-glow)"></ellipse>
      <path d="${TORSO}" fill="url(#pm-form-fill)" stroke="#f06b8c" stroke-width="1.7" filter="url(#pm-form-glow)"></path>
      <g clip-path="url(#pm-torso)"><path d="${wave}" fill="${fill}" opacity=".88"></path></g>
      <path d="M150 62V250M104 290C130 300 170 300 196 290" stroke="#6a3a47" stroke-width="1" stroke-dasharray="3 4" fill="none"></path>
      <path d="M150 432V500M96 512L150 500L204 512" stroke="#ed7895" stroke-width="1.5" fill="none"></path>
      <rect x="258" y="270" width="26" height="138" rx="2" fill="#e8c86a"></rect>
      <path d="${ticks}" stroke="#1d0e15" stroke-width="1.2"></path>
      <g font-family="Hanken Grotesk,system-ui,sans-serif" font-size="11" fill="#e8c86a" font-weight="600">${labels}</g>
      <path d="M250 ${arrowY.toFixed(1)}H236" stroke="#f2b5c4" stroke-width="1.5"></path>
      <text x="258" y="424" font-family="Hanken Grotesk,system-ui,sans-serif" font-size="12" fill="#fff" font-weight="600">${esc(litres(held))} now</text>
      <g font-family="Hanken Grotesk,system-ui,sans-serif" font-size="12.5">${notes.map(([y, t, v, p, route, detail]) => `<g ${interactive ? `data-tab="${route}" role="button" tabindex="0" aria-label="Open ${esc(t)} settings"` : ""}>${p ? `<path d="${p}" stroke="#c64f70" fill="none"></path>` : ""}<text x="0" y="${y}" fill="#e194a8">${esc(t)}</text><text x="0" y="${y + 17}" fill="#fff" font-weight="600">${esc(v)}</text>${detail ? `<text x="0" y="${y + 33}" fill="#f0c3ce" font-size="11.5">${esc(detail)}</text>` : ""}<rect x="-4" y="${y - 16}" width="164" height="${detail ? 56 : 40}" fill="transparent"></rect></g>`).join("")}</g>
    </g></svg>`;
}

const CONSENT_OPTS = [
  ["owner", "Cautious.", "Only your owner and lovers."],
  ["whitelist", "Trusted.", "Your whitelist, owner and lovers."],
  ["friends", "Friends only.", "Friends, whitelist, owner and lovers. Everyone else is narrated but nothing changes on your body."],
  ["everyone", "Open.", "Everyone except people you have blocked."],
];
// the consent choice as a list of options (Overview and Consent pages)
function consentOpts() {
  return `<div class="pm-opts">${CONSENT_OPTS.map(([v, t, d]) => `<label class="pm-opt ${S.consentMode === v ? "sel" : ""}"><input type="radio" name="pm-consentMode" data-k="consentMode" value="${v}" ${S.consentMode === v ? "checked" : ""}><i></i><div><b>${t}</b> ${esc(d)}</div></label>`).join("")}</div>`;
}
function leader(label, value) { return `<div class="pm-lead"><span>${esc(label)}</span><u></u><b>${esc(value)}</b></div>`; }

// 0.34.31: theming for the prominent Overview mood banner — a colour, tint, glow and one-line blurb per mood.
// The hue follows the header slider's pink→rose→wine language, lightened so the big name stays readable on the dark card.
const MOOD_THEME = {
  sweet: { c: "#f2b5c4", bg: "rgba(242,181,196,.10)", line: "rgba(242,181,196,.45)", glow: "rgba(242,181,196,.40)", blurb: "Slow, tender and caring." },
  dirty: { c: "#ff7189", bg: "rgba(225,59,92,.13)", line: "rgba(255,113,137,.50)", glow: "rgba(255,113,137,.45)", blurb: "Flirty and explicit — the default." },
  rough: { c: "#d4536e", bg: "rgba(125,31,58,.24)", line: "rgba(212,83,110,.55)", glow: "rgba(190,70,100,.50)", blurb: "Hard and fast. Soreness builds faster, hurts less." },
};

// ── 0.34.32: the Farm Dispensary card ──
// What the farm's Dispensary has you on right now, read live through the bridge (whatever the real Dispensary
// exposes — doses() hands out { id, left } and parasites() { kind, label, by, until }). The dose names below mirror
// the Dispensary's own labels because doses() only gives ids; anything a newer Dispensary adds shows prettified
// until it's mapped here. Everything is defensive: a missing method, a wrong shape or a throw just means fewer tags.
const DOSE_LABEL = {
  denial: "Denial Serum", sedative: "Sedative", needy: "Needy Nectar", hairtrigger: "Hair Trigger", bitterroot: "Bitterroot",
  moo: "Moo Juice", hiccup: "Hiccup Fizz", feather: "Featherlight", heat: "Heat", suggestible: "Suggestible",
  letdown: "Let-Down", fillout: "Fill-Out", airhead: "Airhead Elixir", kit: "Kit", tongue: "Animal Tongue",
  babble: "Babble Brew", deepthroat: "Deep Throat Drops", rut: "Rut", tender: "Tender", honey: "Honey Tongue",
  golden: "Golden Hour", musk: "Blue Ribbon Musk", echo: "Echo Elixir", growcup: "Udder Growth", growass: "Booty Growth",
  gape: "Ass Growth", growcock: "Cock Growth", growballs: "Balls Growth", reducing: "Reducing Serum", weakknees: "Weak Knees",
  surecatch: "Sure-Catch Serum", seed: "Seed", purge: "Purge",
};
const doseLabel = (id) => (typeof DOSE_LABEL[id] === "string" ? DOSE_LABEL[id] : String(id || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())) || "Dose";
const timeLeft = (ms) => (ms > 0 ? dur(ms) : "any moment");
function dispensaryCard() {
  if (!realDispensary()) return "";
  const d = bridge.real;
  let doses = [], paras = [];
  try { const r = typeof d.doses === "function" ? d.doses() : null; doses = (Array.isArray(r) ? r : []).filter((x) => x && x.id != null).slice(0, 8); } catch (e) { /* stand-in or odd build */ }
  try { const r = typeof d.parasites === "function" ? d.parasites() : null; paras = (Array.isArray(r) ? r : []).filter((x) => x && typeof x === "object").slice(0, 8); } catch (e) { /* no Dispensary */ }
  const doseTags = doses.map((x) => {
    let part = "";
    try { const one = typeof d.dose === "function" ? d.dose(String(x.id)) : null; if (one && one.p) part = one.p === "cup" ? "tits" : String(one.p).slice(0, 12); } catch (e) { /* part is a nicety */ }
    return `<span class="pm-tag">${esc(doseLabel(String(x.id)) + (part ? " (" + esc(part) + ")" : ""))} · ${esc(timeLeft(Number(x.left) || 0))} left</span>`;
  }).join("");
  const paraTags = paras.map((x) => {
    const by = Number(x.by) > 0 ? " · from " + esc(nameOf(Number(x.by))) : "";
    return `<span class="pm-tag">${esc(String(x.label || x.kind || "Parasite").slice(0, 40))}${by} · ${esc(timeLeft((Number(x.until) || 0) - now()))} left</span>`;
  }).join("");
  const cell = (label, tags, empty) => `<div><span style="font-size:11px;color:var(--muted)">${esc(label)}</span><div style="margin-top:6px">${tags || `<span class="pm-muted">${esc(empty)}</span>`}</div></div>`;
  return `<section class="pm-dash-card pm-card"><div class="pm-access-head"><div><h3>Farm Dispensary</h3><p>What the farm has you on, read live</p></div><button class="pm-text-link" data-tab="bnb">BnB link ↗</button></div>
    <div class="pm-vibe" style="grid-template-columns:1fr 1fr;margin-top:10px">${cell("Doses", doseTags, "Nothing dosed right now.")}${cell("Parasites", paraTags, "No parasites in you.")}</div></section>`;
}

function overviewHtml(silhouetteMode = "subtle") {
  const C = P(), a = anatomy(C), cg = chastity(C), held = liquidTotal() + airTotal();
  const capacity = bellyCap(), fraction = clamp(held / Math.max(1, capacity), 0, 1);
  const lvl = ballsLevel(), eta = ballsEta(), load = a.cock ? Math.round((Number(S.loadMl) || 120) * pentUpX() * loadFactor(lvl)) : 0;
  const sore = soreMax(), mood = moodWith(0), wish = desire();
  const mt = MOOD_THEME[mood] || MOOD_THEME.dirty;
  const chastityLabel = cg.cage ? "Caged" + (cg.belt ? " + belted" : "") : cg.belt ? "Belted" : "Free";
  const plugs = ["butt", "vulva"].filter((h) => (h === "butt" || a.pussy) && plugged(C, h)).map((h) => holeWord(h) + (sealed(h) ? "" : " (" + plugLabel(C, h) + ")"));
  const na = nextAch();
  const earlier = ST.log.slice(-3).reverse();
  const stage = ST.preg ? Math.round(pregProgress() * 100) + "%" : ourBellyStage() + " of 4";
  const access = consentOpts();
  return `<div class="pm-dashboard">
    <section class="pm-physical pm-card" aria-label="Physical state">
      <div class="pm-card-head"><h3>Physical State</h3><div class="pm-mode" role="group" aria-label="Silhouette mode"><button class="${silhouetteMode === "subtle" ? "on" : ""}" data-figure-mode="subtle" aria-pressed="${silhouetteMode === "subtle"}">Subtle view</button><button class="${silhouetteMode === "interactive" ? "on" : ""}" data-figure-mode="interactive" aria-pressed="${silhouetteMode === "interactive"}">Interactive</button></div></div>
      <div class="pm-figure-wrap">${figureSvg(silhouetteMode === "interactive")}</div>
      ${silhouetteMode === "interactive" ? `<p class="pm-interactive-hint">Select a highlighted callout to open its settings.</p>` : ""}
    </section>
    <div class="pm-dashboard-main">
      <section class="pm-mood-banner" data-tab="room" role="button" tabindex="0" aria-label="Current mood: ${esc(MOOD_NAME[mood] || "Dirty")}. Open Scene and Mood to change it." style="--mood:${mt.c};--moodbg:${mt.bg};--moodline:${mt.line};--moodglow:${mt.glow}">
        <div class="pm-mood-orb" aria-hidden="true"><i></i></div>
        <div class="pm-mood-copy"><span class="pm-mood-kicker">Current mood</span><b class="pm-mood-name">${esc(MOOD_NAME[mood] || "Dirty")}</b><small class="pm-mood-blurb">${esc(mt.blurb)}</small></div>
        <span class="pm-mood-cta" aria-hidden="true">Change ↗</span>
      </section>
      <section class="pm-status-banner pm-card"><div class="pm-status-head"><i aria-hidden="true"></i><h3>${esc(headline())}</h3></div><div class="pm-status-pills"><button data-tab="belly">◉ Belly</button><button data-tab="giving">↗ Next load</button><button data-tab="room">◌ ${esc(MOOD_NAME[mood] || "Dirty")}</button><button data-tab="narration">✳ ${esc(wish.name)}</button></div></section>
      <section class="pm-dash-card pm-card"><h3>Vitals &amp; Volume</h3><div class="pm-vitals">
        <button class="pm-vital pm-vital-belly" data-tab="belly"><span>Belly</span><strong class="pm-numeric">${esc(litres(held))} / ${esc(litres(capacity))}</strong><i class="pm-meter"><b style="width:${Math.round(fraction * 100)}%"></b></i><small>Stage ${esc(stage)}</small></button>
        <button class="pm-vital" data-tab="giving"><span>Next load</span><strong class="pm-numeric">${load ? esc(amountSay(load) + (eta ? ", full in " + dur(eta) : ", ready")) : "Not applicable"}</strong><small>${load ? "Estimated refill time" : "No cock detected"}</small></button>
        <button class="pm-vital" data-tab="gape"><span>Soreness</span><strong>${esc(sore < 0.05 ? "None" : sore < 4 ? "Mild" : sore < 8 ? "Sore" : "Aching")}</strong><small>${esc(sore < 0.05 ? "Calm and comfortable" : "Fades in " + soreFade())}</small></button>
        <button class="pm-vital" data-tab="gape"><span>Stretching Room</span><strong class="pm-numeric">+${esc(amountSay(ST.stretch || 0))}</strong><small>Earned through play</small></button>
      </div></section>
      <section class="pm-dash-card pm-card"><h3>Status &amp; Vibe</h3><div class="pm-vibe">
        <button data-tab="belly"><span>Chastity</span><b class="pm-chip pm-chip-free">${esc(chastityLabel)}</b></button>
        <button data-tab="room"><span>Current Mood</span><b class="pm-chip pm-chip-mood">${esc(MOOD_NAME[mood] || "Dirty")}</b></button>
        <button data-tab="narration"><span>Desire</span><b class="pm-chip pm-chip-desire">${esc(wish.name)}</b></button>
      </div></section>
      ${dispensaryCard()}
      <section class="pm-dash-card pm-card pm-access"><div class="pm-access-head"><div><h3>Access &amp; Permission</h3><p>Who can use you</p></div><button class="pm-text-link" data-tab="consent">Consent settings ↗</button></div>${access}</section>
      <div class="pm-bottom-grid">
        <section class="pm-dash-card pm-card"><h3>Next Achievement</h3>${na ? `<div class="pm-ach-title">${esc(na.title)}</div><p>${esc(na.text)} completed</p>${ruler(na.p, "rose")}` : `<div class="pm-ach-title">${achCount()} achievements unlocked</div><p>You've completed every achievement.</p>`}<button class="pm-text-link" data-tab="ach">View achievements →</button></section>
        <section class="pm-dash-card pm-card"><div class="pm-access-head"><h3>Recent Activity</h3><button class="pm-text-link" data-tab="stats">View History →</button></div>${earlier.length ? earlier.slice(0, 2).map(([t, x]) => `<div class="pm-lg"><span>${esc(x)}</span><time class="pm-numeric">${esc(ago(t))}</time></div>`).join("") : `<p class="pm-empty-activity">No activity yet. Your scene and achievements will appear here.</p>`}</section>
      </div>
    </div>
  </div>`;
}

function achHtml() {
  const rows = ACH.map(([id, title, how]) => {
    const got = ST.ach[id], p = got ? null : achProgress(id);
    return `<div class="pm-ach ${got ? "got" : ""}"><div class="pm-ach-t"><b>${got ? "🏆 " : ""}${esc(title)}</b><span>${got ? esc(ago(got)) : p ? esc(p[1]) : "locked"}</span></div><div class="pm-sub">${esc(how)}</div>${p ? ruler(p[0], "gold") : ""}</div>`;
  });
  return `<div class="pm-hl" style="font-size:28px">${achCount()} of ${ACH.length} unlocked.</div><div class="pm-sub" style="margin:6px 0 14px">A note appears in chat when you unlock one (Narration → Achievement notes). <code>/pm ach</code> lists them too.</div><div class="pm-achs">${rows.join("")}</div><div style="margin-top:14px"><button class="pm-b sm" data-reset="ach">Reset achievements</button></div>`;
}

export { ACH_PROGRESS, achProgress, nextAch, headline, figureSvg, consentOpts, overviewHtml, achHtml, CONSENT_OPTS };

