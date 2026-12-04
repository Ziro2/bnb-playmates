  // ── STATS PAGE (0.6.0): everything Playmates tracks, one card per body part; cards for parts you don't have are hidden ──
  const dur = (ms) => { const m = Math.round((Number(ms) || 0) / MIN); return m < 60 ? m + " min" : m < 1440 ? (m / 60).toFixed(1).replace(/\.0$/, "") + " h" : (m / 1440).toFixed(1).replace(/\.0$/, "") + " days"; };
  const ago = (t) => { const s = Math.max(0, (now() - t) / 1000); return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago"; };
  const ballsFull = () => clamp(ST.lastClimax ? (now() - ST.lastClimax) / (12 * HOUR) : 1, 0, 1);
  const wetness = () => { const A = arousal(); return A ? clamp((Number(A.Progress) || 0) / 100, 0, 1) : 0; };
  const AREA_NAME = { face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" };
  function statRow(label, value, sub) { return `<div class="pm-row pm-srow"><div class="pm-l"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div><span>${esc(value)}</span></div>`; }
  function statCard(title, inner, reset) { return `<div class="pm-card"><h3 style="display:flex;align-items:center">${esc(title)}${reset ? `<button class="pm-b sm" style="margin-left:auto" data-reset="${reset}">reset</button>` : ""}</h3>${inner}</div>`; }
  function holeStatsHtml(h, hs) {
    const g = ST.gape[h], s = ST.stats;
    return (g ? meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "") + statRow("Stretch now", g.open.toFixed(1) + " / 10 · " + gapeLabel(g.open)) + statRow("Trained size", g.trained.toFixed(1) + " · " + gapeLabel(g.trained), "Your usual size; use pushes it up, rest brings it back.") : "") +
      statRow("Times used", String(s.uses[hs] || 0), "Scenes: a new one starts after 3 minutes with nothing from that person.") +
      statRow("Biggest taken", s.biggest[hs] ? s.biggest[hs].toFixed(0) + " / 10" : "-") +
      (h !== "stomach" ? statRow("Holding now", amountSay(ST.belly[h].ml) + (plugged(P(), h) ? " · plugged" : "")) : statRow("Swallowed", amountSay(s.swallowed), "Everything that went down your throat."));
  }
  function statsHtml() {
    const C = P(), a = anatomy(C), s = ST.stats, cg = chastity(C), pr = pronouns(C), f = bellyFrac(), mc = milkCap();
    const cards = [];
    cards.push(statCard("Body", statRow("Body", anaWord(a), "From " + a.source + (a.source === "setting" ? "" : ". Change it below if it's wrong.")) +
      statRow("Pronouns", pr.he + "/" + pr.him) +
      statRow("Chastity", cg.cage ? "caged" + (cg.belt ? " + belt" : "") : cg.belt ? "belted" : "free") +
      statRow("Plugs in", ["butt", "vulva"].filter((h) => plugItem(C, h) && (h === "butt" || a.pussy)).map((h) => holeWord(h) + " (" + plugLabel(C, h) + ")").join(", ") || "none") +
      statRow("Arousal", arousal() ? Math.round(wetness() * 100) + "%" : "meter off") +
      statRow("Orgasms", s.orgasms + (s.ruined ? " · " + s.ruined + " ruined" : ""), ST.lastClimax ? "Last " + ago(ST.lastClimax) : "None yet") +
      statRow("Time caged / belted / plugged", dur(s.ms.cage) + " / " + dur(s.ms.belt) + " / " + dur(s.ms.plug)) +
      ROWS.body.map(rowHtml).join(""), "body"));
    cards.push(statCard("Belly", meter(f, f > 1 ? "over" : "") +
      statRow("Fullness", Math.round(f * 100) + "% · stage " + ourBellyStage() + " of 4", amountSay(liquidTotal() + airTotal()) + " of " + amountSay(bellyCap())) +
      statRow("Inside", (a.pussy ? "pussy " + amountSay(ST.belly.vulva.ml) + " · " : "") + "ass " + amountSay(ST.belly.butt.ml) + " · stomach " + amountSay(ST.belly.stomach.ml) + (airTotal() ? " · toys " + amountSay(airTotal()) : "")) +
      statRow("Stretched", "+" + amountSay(ST.stretch), "Extra room earned by overfilling.") +
      statRow("Loads taken", s.loadsIn + " · " + amountSay(s.mlTaken)) + statRow("Overfills", String(s.overfills)) +
      statRow("Sent to BnB", "belly stage " + bridgeStageOut()), "belly"));
    cards.push(statCard("Ass", holeStatsHtml("butt", "butt") + statRow("Ass size sent to BnB", ourAssStep() + " / 3", "BnB's drawn body doesn't show ass size yet."), "butt"));
    if (a.pussy) cards.push(statCard("Pussy", holeStatsHtml("vulva", "vulva") + statRow("Wetness", Math.round(wetness() * 100) + "%") + statRow("Squirts", s.squirts + (s.squirtFaces ? " · " + s.squirtFaces + " in someone's face" : "")), "vulva"));
    cards.push(statCard("Throat", holeStatsHtml("stomach", "throat"), "throat"));
    if (a.cock) cards.push(statCard("Cock", statRow("State", cg.cage ? "locked in a cage" : "free") +
      statRow("Loads given", s.loadsGiven + " · " + amountSay(s.mlGiven)) +
      statRow("People fucked / pegged / toyed", s.fucked + " / " + s.pegged + " / " + s.toyed, "Scenes you started.") +
      statRow("Load size", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX())), "Your setting × pent-up right now."), "cock"));
    else if (s.pegged || s.toyed) cards.push(statCard("Giving", statRow("People pegged / toyed", s.pegged + " / " + s.toyed), "cock"));
    if (a.cock) cards.push(statCard("Balls", meter(ballsFull(), "milk") + statRow("Full", Math.round(ballsFull() * 100) + "%", "Refill over about 12 h after you cum.") + statRow("Pent-up", "×" + pentUpX().toFixed(2)), ""));
    if (a.breasts || ST.breast.milk > 0) cards.push(statCard("Breasts", meter(ST.breast.milk / mc, "milk") +
      statRow("Milk", amountSay(ST.breast.milk) + " / " + amountSay(mc) + (lactating() ? " · lactating" : "")) +
      statRow("Cups added", "+" + ourCups() + " (stretch +" + ST.breast.stretchCups.toFixed(1) + ")") +
      statRow("Milked", amountSay(s.milked) + " · " + s.milkedTimes + " times"), "breasts"));
    if (a.pussy || s.bred || s.births) cards.push(statCard("Breeding", (ST.preg ? meter(pregProgress(), "preg") + statRow("Pregnant", "by " + ST.preg.sireName + " · " + Math.round(pregProgress() * 100) + "%", "Due " + new Date(ST.preg.due).toLocaleString() + (ST.preg.n > 1 ? " · " + ST.preg.n + " babies" : "")) : statRow("Pregnant", "no", S.allowBreed && S.fertile && !S.contraception ? "Fertile" : "Not breedable (Consent / Breeding tabs)")) +
      statRow("Times bred / births", s.bred + " / " + s.births), "breed"));
    const areas = Object.entries(s.byArea).sort((x, y) => y[1] - x[1]).map(([k, v]) => (AREA_NAME[k] || k) + " " + v).join(", ");
    cards.push(statCard("Mess & wash", statRow("Loads on you", s.loadsOn + " · " + amountSay(s.mlOn), areas || "No areas yet") +
      statRow("Drawn messes on you now", String(drawnMessCount())) + statRow("Washes", s.washes + (s.washedBy ? " · " + s.washedBy + " by someone else" : "")), "mess"));
    const pl = Object.entries(ST.partners).sort((x, y) => y[1].n - x[1].n).slice(0, 6);
    cards.push(statCard("Partners", pl.length ? pl.map(([mn, p]) => statRow(p.name + " #" + mn, p.n + "×", "Last: " + p.what + ", " + ago(p.last))).join("") : `<div class="pm-muted">Nobody yet.</div>`, "partners"));
    cards.push(statCard("History", ST.log.length ? ST.log.slice().reverse().map(([t, x]) => statRow(x, ago(t))).join("") : `<div class="pm-muted">Nothing yet. Things that happen to you show up here.</div>`, "log"));
    return `<div class="pm-muted" style="margin:0 0 10px">Counting since ${new Date(s.since || now()).toLocaleDateString()}. <code>/pm stats</code> prints a short version in chat.</div><div class="pm-sgrid">${cards.join("")}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="resetStats">Reset all stats</button></div>`;
  }
  function resetCard(k) {
    const s = ST.stats, f = freshStats();
    if (k === "body") { s.orgasms = 0; s.ruined = 0; s.ms = f.ms; }
    else if (k === "belly") { s.loadsIn = 0; s.mlTaken = 0; s.overfills = 0; }
    else if (k === "butt" || k === "vulva" || k === "throat") { s.uses[k] = 0; s.biggest[k] = 0; if (k === "throat") s.swallowed = 0; if (k === "vulva") { s.squirts = 0; s.squirtFaces = 0; } }
    else if (k === "cock") { s.loadsGiven = 0; s.mlGiven = 0; s.fucked = 0; s.pegged = 0; s.toyed = 0; }
    else if (k === "breasts") { s.milked = 0; s.milkedTimes = 0; }
    else if (k === "breed") { s.bred = 0; s.births = 0; }
    else if (k === "mess") { s.loadsOn = 0; s.mlOn = 0; s.byArea = {}; s.washes = 0; s.washedBy = 0; }
    else if (k === "partners") ST.partners = {};
    else if (k === "log") ST.log = [];
  }
  // one line for others (Room tab, when "Share my stats" is on) and a few for /pm stats
  function statSummary() {
    const s = ST.stats, a = anatomy(P());
    return [anaWord(a), "belly " + Math.round(bellyFrac() * 100) + "%", "ass used " + s.uses.butt + "×", a.pussy ? "pussy used " + s.uses.vulva + "×" : "", "throat " + s.uses.throat + "×",
      s.loadsIn ? s.loadsIn + " loads taken" : "", a.cock && s.loadsGiven ? s.loadsGiven + " loads given" : "", ST.preg ? "pregnant" : "", s.births ? s.births + " births" : ""].filter(Boolean).join(" · ");
  }
  function statsText() {
    const s = ST.stats, a = anatomy(P());
    return ["Body: " + anaWord(a) + " (from " + a.source + ")",
      "Belly " + Math.round(bellyFrac() * 100) + "% (stage " + ourBellyStage() + ") · loads taken " + s.loadsIn + " (" + amountSay(s.mlTaken) + ") · swallowed " + amountSay(s.swallowed) + " · overfills " + s.overfills,
      "Ass: used " + s.uses.butt + "×, biggest " + (s.biggest.butt || "-") + ", trained " + ST.gape.butt.trained.toFixed(1) + (a.pussy ? " · Pussy: used " + s.uses.vulva + "×, biggest " + (s.biggest.vulva || "-") + ", squirts " + s.squirts : "") + " · Throat: used " + s.uses.throat + "×",
      (a.cock ? "Cock: " + s.loadsGiven + " loads given (" + amountSay(s.mlGiven) + ") · " : "") + "fucked/pegged/toyed " + s.fucked + "/" + s.pegged + "/" + s.toyed + " · orgasms " + s.orgasms + (s.ruined ? " (" + s.ruined + " ruined)" : ""),
      "Breasts: " + amountSay(ST.breast.milk) + " milk, milked " + amountSay(s.milked) + " · bred " + s.bred + ", births " + s.births + " · loads on you " + s.loadsOn + " · washes " + s.washes,
      "Caged " + dur(s.ms.cage) + " · belted " + dur(s.ms.belt) + " · plugged " + dur(s.ms.plug) + " · the full list is on the Stats tab"].join("\n");
  }

