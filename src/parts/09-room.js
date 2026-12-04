  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  HEARING THE ROOM: activities, orgasms, and other Playmates scripts
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const peers = new Map();             // member number → { ver, at, toys, stage, cups, name }
  let lastOut = null;                  // what I'm doing to someone: { target, hole, strap, kind, ml, potent, at }
  const lastIn = new Map();            // who's doing it to me: mn → { hole, cum, strap, kind, ml, at }
  const mouthOnMe = new Map();         // mn → when they last licked/kissed my vulva
  const pendingInfer = new Map();      // mn → timeout
  let nextFinish = null;               // { mode: "on", area } set by command

  const PEN_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach" };
  const CUM_TOY = /cum|ejaculat|squirt|breed|seed|load|spurt/;
  // the game's own penetrating assets (same list as BnB's shared/holes.js USE_ASSET) and words that make a crafted item one
  const PEN_ASSETS = { Penis: 3, SmallDildo: 2, LargeDildo: 4, StraponPanties: 3, StrapOnSmooth: 3, StrapOnStuds: 3, Tentacles: 4, UnicornHorn: 3, DildocornHorn: 4, GrilledSausage: 2, DildoGag: 3 };
  const PEN_WORD = /dildo|strap ?on|phallus|\bcock\b|penis|tentacle|vibrator|\bknot/;
  function dictGet(D, k) { const e = (Array.isArray(D) ? D : []).find((x) => x && x[k] != null); return e ? e[k] : null; }
  const dictTag = (D, tag, field) => { const e = (Array.isArray(D) ? D : []).find((x) => x && x.Tag === tag); return e ? e[field] : null; };
  function activityFacts(data) {
    const D = Array.isArray(data.Dictionary) ? data.Dictionary : [];
    // the usual shape is { ActivityName }, { SourceCharacter }, { TargetCharacter }, { FocusGroupName }; older tagged entries
    // and the message text ("ChatOther-ItemButt-PenetrateSlow") are read as a fallback
    const cm = /^Chat(?:Other|Self)-(\w+)-(\w+)/.exec(String(data.Content || ""));
    const name = String(dictGet(D, "ActivityName") || dictTag(D, "ActivityName", "Text") || (cm ? cm[2] : "") || "");
    const src = Number(dictGet(D, "SourceCharacter")) || Number(dictTag(D, "SourceCharacter", "MemberNumber")) || Number(data.Sender) || 0;
    let tgt = Number(dictGet(D, "TargetCharacter")) || Number(dictTag(D, "TargetCharacter", "MemberNumber")) || 0;
    if (!tgt && cm && /^ChatSelf/.test(String(data.Content))) tgt = src;
    const grp = String(dictGet(D, "FocusGroupName") || (cm ? cm[1] : "") || "");
    const A = D.find((x) => x && x.Tag === "ActivityAsset");
    return { name, src, tgt, grp, assetName: A ? String(A.AssetName || "") : "", assetGroup: A ? String(A.GroupName || "") : "", craftName: A ? String(A.CraftName || "") : "" };
  }
  // what's penetrating: a real penis, a strap-on, a toy or a tentacle (a crafted one with cum words can cum too)
  function penOf(f) {
    const hole = PEN_HOLE[f.grp]; if (!hole) return null;
    const byName = /^(?:Penetrate|Insert|Thrust|Fuck|Peg)/i.test(f.name);
    const a = f.assetName, C = a ? charOf(f.src) : null;
    const it = C && (C.Appearance || []).find((i) => i && i.Asset && i.Asset.Name === a && (!f.assetGroup || (i.Asset.Group && i.Asset.Group.Name === f.assetGroup)));
    const t = it ? craftText(it) || f.craftName.toLowerCase() : f.craftName.toLowerCase();
    const toyish = !!a && a !== "Penis" && (!!PEN_ASSETS[a] || PEN_WORD.test(t) || PEN_WORD.test(a.toLowerCase()));
    // a held toy used on a pussy or ass (MasturbateItem and friends) counts too
    const byToy = !byName && toyish && hole !== "stomach" && /^(?:MasturbateItem|Masturbate(?!Hand|Tongue|Fist)|Push|Slide|Pump|Stuff|Plunge)/i.test(f.name);
    if (!byName && !byToy) return null;
    const rough = /Fast|Rough|Hard/i.test(f.name);
    if (!a || a === "Penis") return { hole, tool: "cock", cum: true, strap: false, kind: "cum", ml: 0, potent: true, rough, size: Number(S.cockSize) || 4, label: "cock" };
    const tool = /tentacle/i.test(a + " " + t) ? "tentacle" : /strap/i.test(a + " " + t) || f.assetGroup === "ItemPelvis" ? "strap" : "toy";
    const label = String((it && it.Craft && it.Craft.Name) || f.craftName || (tool === "strap" ? "strap-on" : tool === "tentacle" ? "tentacle" : (it && it.Asset && it.Asset.Description ? String(it.Asset.Description).toLowerCase() : /dildo/i.test(a) ? "dildo" : "toy"))).slice(0, 40);
    const size = it ? toySize(it).size : PEN_ASSETS[a] || 3;
    const base = { hole, tool, strap: tool !== "tentacle", rough, size, label };
    if (!CUM_TOY.test(t)) return Object.assign(base, { cum: false });
    return Object.assign(base, { cum: true, kind: kindOf(t), ml: parseAmount(t, 250), potent: TOY_WORDS.breed.test(t) });
  }
  const fuckNext = {}, actSeen = {}, actRoughNext = {};
  function fuckedNow() { let best = 0, at = 0; for (const [mn, v] of lastIn) if (now() - v.at < 60000 && v.at > at && charOf(mn)) { best = mn; at = v.at; } return best; }
  // the act line: {n} = the giver, {t} = the receiver. phase: "first" | "rough" | ""
  function actText(giver, receiver, pen, phase) {
    const G = charOf(giver), caged = G && hasPenis(G) && chastity(G).cage, tool = pen.tool || (pen.strap ? "strap" : "cock"), c = [];
    if (pen.hole === "stomach") c.push("act_throat_" + tool + "_" + phase, "act_throat_" + tool, "act_throat_" + phase, "act_throat");
    if (tool === "strap" && caged && phase === "first") c.push("act_strap_caged");
    c.push("act_" + tool + "_" + phase, "act_" + tool, "act_toy_" + phase, "act_toy");
    const key = c.find((k) => k && !/_$/.test(k) && LINES[k]); if (!key) return "";
    return line(key, giver, { t: receiver, hole: pen.hole, toy: pen.label });
  }
  // the body line for whoever is being fucked (me, or someone without Playmates)
  function bodyKey(R, pen, isMe) {
    const pe = hasPenis(R), cg = chastity(R);
    let key = "fuckin_" + pen.hole + (pen.hole === "butt" && pe ? (cg.cage ? "_cage" : "_free") : "");
    if (isMe && S.gapeOn && (pen.hole === "butt" || pen.hole === "vulva") && ST.gape[pen.hole]) {
      const o = ST.gape[pen.hole].open, v = o >= 7 ? "_loose" : o <= 3 ? "_tight" : "";
      if (v && (!(pen.hole === "butt" && pe) || Math.random() < 0.5)) key = "fuckin_" + pen.hole + v;
    }
    return LINES[key] ? key : LINES["fuckin_" + pen.hole] ? "fuckin_" + pen.hole : "";
  }
  // stats for the start of a penetration scene (once per partner + hole every 3 min)
  function sceneStats(giver, receiver, pen) {
    const hs = holeStat(pen.hole), sz = Number(pen.size) || 0;
    if (receiver === me()) {
      ST.stats.uses[hs] = (ST.stats.uses[hs] || 0) + 1;
      if (sz > (ST.stats.biggest[hs] || 0)) ST.stats.biggest[hs] = sz;
      partnerHit(giver, (pen.tool === "cock" ? "fucked your " : pen.tool === "strap" ? "pegged your " : "toyed your ") + holeWord(pen.hole));
      statLog(nameOf(giver) + (pen.tool === "cock" ? " started fucking your " : pen.tool === "strap" ? " started pegging your " : " put a " + (pen.label || "toy") + " in your ") + holeWord(pen.hole));
    } else if (giver === me()) {
      if (pen.tool === "cock") ST.stats.fucked++; else if (pen.tool === "strap") ST.stats.pegged++; else ST.stats.toyed++;
      partnerHit(receiver, (pen.tool === "cock" ? "you fucked their " : pen.tool === "strap" ? "you pegged their " : "you toyed their ") + holeWord(pen.hole));
      statLog("You started " + (pen.tool === "cock" ? "fucking " : pen.tool === "strap" ? "pegging " : "toying ") + nameOf(receiver) + "'s " + holeWord(pen.hole));
    }
    save();
  }
  const due = (map, k, ms) => { if (now() < (map[k] || 0)) return false; map[k] = now() + ms; return true; };
  const fuckGap = () => clamp(Number(S.fuckEvery) || 40, 8, 600) * 1000 * rnd(0.8, 1.3);
  // one penetration seen: works out which lines to say. Returns what it did (for the trace).
  function penLines(giver, receiver, pen) {
    if (!S.on || !S.fuckLines) return "lines off (Narration → Lines while being fucked)";
    const k = giver + ":" + receiver + ":" + pen.hole, iGive = giver === me(), iTake = receiver === me();
    const first = now() - (actSeen[k] || 0) > 3 * MIN; actSeen[k] = now();
    if (first) sceneStats(giver, receiver, pen);
    const other = iGive ? receiver : giver, otherHasPM = peers.has(other);
    // the act: the giver's script says it; if the giver has no Playmates, the receiver's script does
    const sayAct = iGive || (iTake && !otherHasPM);
    let act = "", phase = "";
    if (sayAct && first) phase = "first";
    else if (sayAct && pen.rough && due(actRoughNext, k, 25000)) phase = "rough";
    if (phase) act = actText(giver, receiver, pen, phase);
    // the body: the receiver's script says it; if the receiver has no Playmates, the giver's script does
    let body = "", bodyNote = "";
    const bodyMine = iTake || (iGive && !otherHasPM);
    if (bodyMine && due(fuckNext, "in:" + k, fuckGap())) {
      const R = charOf(receiver), key = R ? bodyKey(R, pen, iTake) : "";
      if (key) body = line(key, receiver, { t: giver, hole: pen.hole });
      bodyNote = key;
    } else if (iGive && !act && due(fuckNext, "out:" + k, fuckGap())) {
      body = line(pen.strap ? "fuckout_strap" : "fuckout_cock", me(), { t: receiver, hole: pen.hole }); bodyNote = "giver line";
    }
    if (iTake) { addArousal(pen.rough ? 4 : 3); if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3); }
    else if (iGive) addArousal(2);
    const text = [act, body].filter(Boolean).join(" ");
    if (!text) return "penetration " + pen.hole + " by " + pen.tool + ": no line (cooldown " + Math.max(0, Math.round(((fuckNext["in:" + k] || 0) - now()) / 1000)) + "s)";
    say(text, { ambient: !act || phase === "rough" });
    return "penetration " + pen.hole + " by " + pen.tool + (act ? ", act " + phase : "") + (body ? ", body " + bodyNote : "");
  }
  function onActivity(data) {
    const f = activityFacts(data); if (!f.name) return;
    let what = "ignored";
    try { what = onActivityBody(f) || "ignored"; } catch (e) { what = "ERROR: " + String((e && e.message) || e).slice(0, 60); oops("activity", e); }
    traceAdd(f, what);
  }
  // returns a short "what I did" string for /pm trace. Keep that when adding actions.
  function onActivityBody(f) {
    const pen = penOf(f);
    if (f.src === me() && f.tgt && f.tgt !== me()) {
      if (!pen) return "mine, not penetration";
      lastOut = Object.assign({ target: f.tgt, at: now() }, pen);
      return "I give: " + penLines(me(), f.tgt, pen);
    }
    if (f.tgt !== me()) return pen ? "not me (" + pen.tool + " in " + pen.hole + ")" : "not me";
    if (!f.src || f.src === me()) return "on myself";
    let what = "";
    if (pen) {
      lastIn.set(f.src, Object.assign({ at: now() }, pen));
      gapeUse(pen.hole, pen.tool === "cock" ? Number(S.cockSize) || 4 : pen.size || 3);
      what = "I take: " + penLines(f.src, me(), pen);
    }
    if (f.grp === "ItemVulva" && /Lick|Kiss|Suck|Tongue/.test(f.name)) { mouthOnMe.set(f.src, now()); what = what || "mouth on my pussy (noted for squirting)"; }
    // milking by mouth
    if ((f.grp === "ItemNipples" || f.grp === "ItemBreast") && /Suck|Lick|Nibble|Milk/.test(f.name) && ST.breast.milk > 10 && S.allowMilking && allowed(f.src)) {
      const took = Math.min(ST.breast.milk, rnd(30, 90));
      ST.breast.milk -= took; ST.stats.milked += took; ST.stats.milkedTimes++; partnerHit(f.src, "drank from you"); say(line("milked", me(), { t: f.src })); save(); bridgeNudge();
      what = "milked " + Math.round(took) + " mL";
    }
    return what || "no Playmates action for this";
  }

  // ── MY climax ──
  function pentUpX() { if (!S.pentUp || !ST.lastClimax) return 1; const h = (now() - ST.lastClimax) / HOUR; return clamp(1 + h / 24, 1, 3) * (chastity(P()).cage ? 1.25 : 1); }
  function onMyClimax() {
    if (!S.on) return;
    const C = P(), c = chastity(C), ruined = !!W.ActivityOrgasmRuined;
    ST.stats.orgasms++; if (ruined) ST.stats.ruined++;
    const out = lastOut && now() - lastOut.at < 90000 && charOf(lastOut.target) ? lastOut : null;
    const strapCum = out && out.strap && out.cum;
    const fk = fuckedNow();
    // penis (or a cum-capable strap-on in someone)
    if ((hasPenis(C) && !c.cage) || strapCum) {
      const ml = Math.round((strapCum ? out.ml : Number(S.loadMl) || 120) * (strapCum ? 1 : pentUpX()) * (ruined ? 0.3 : 1));
      if (out && out.cum) {
        let mode = nextFinish ? "on" : S.finish === "random" ? (Math.random() < 0.5 ? "in" : "on") : S.finish === "outside" ? "on" : "in";
        const area = (nextFinish && nextFinish.area) || ({ stomach: "face", vulva: "tummy", butt: "back" })[out.hole] || "tummy";
        nextFinish = null;
        ST.stats.loadsGiven++; ST.stats.mlGiven += ml;
        partnerHit(out.target, mode === "in" ? "you came in their " + holeWord(out.hole) : "you came on them");
        statLog("You came " + (mode === "in" ? "in " + nameOf(out.target) + "'s " + holeWord(out.hole) : "on " + nameOf(out.target)) + ", " + amountSay(ml));
        if (peers.has(out.target)) send("load", { hole: out.hole, ml, kind: out.kind || "cum", mode, areas: [area], strap: !!out.strap, potent: out.potent !== false, name: nameOfC(C) }, out.target);   // they narrate the result
        else say(line(mode === "in" ? (out.strap ? "cum_in_strap" : "cum_in") : "cum_on", me(), { t: out.target, hole: out.hole, ml, area: areaWord(area) }));
      } else if (hasPenis(C)) { say(line(ruined ? "cum_ruined" : fk ? "cum_fucked_free" : plugged(C, "butt") ? "cum_self_plug" : "cum_self", me(), { t: fk, plug: plugLabel(C, "butt") })); leakMess("cum", ["tummy", "thighs"], clamp(ml / 150, 0.6, 2)); }
    } else if (hasPenis(C) && c.cage) { say(line(fk ? "cum_fucked_cage" : plugged(C, "butt") ? "cum_cage_plug" : "cum_cage", me(), { t: fk, plug: plugLabel(C, "butt") })); leakMess("cum", ["thighs"], 0.6); }
    // pussy
    if (hasVagina(C) && S.squirt && !ruined) {
      const mouth = [...mouthOnMe.entries()].find(([mn, at]) => now() - at < 60000 && charOf(mn));
      ST.stats.squirts++;
      if (mouth && !c.belt) {
        ST.stats.squirtFaces++; partnerHit(mouth[0], "you squirted in their face");
        if (peers.has(mouth[0])) send("splash", { areas: ["face"], kind: "cum", ml: S.squirtMl, name: nameOfC(C) }, mouth[0]);
        say(line("squirt_face", me(), { t: mouth[0] }));
      } else { say(line(c.belt ? "squirt_belt" : plugged(C, "vulva") ? "squirt_plug" : fk ? "squirt_fucked" : "squirt", me(), { t: fk, plug: plugLabel(C, "vulva") })); leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5)); }
    }
    if (!ST.log.length || now() - ST.log[ST.log.length - 1][0] > 5000) statLog(ruined ? "Your orgasm was ruined" : "You came" + (fk ? " while " + nameOf(fk) + " was inside you" : ""));
    ST.lastClimax = now();
    save();
  }
  const areaWord = (a) => ({ face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" })[a] || a;

  // ── SOMEONE ELSE's climax ──
  function onOtherClimax(mn) {
    const pin = lastIn.get(mn);
    if (!pin || now() - pin.at > 90000 || !pin.cum || !charOf(mn)) return;
    // if they run Playmates, wait for their "load" message; otherwise we work it out ourselves
    clearTimeout(pendingInfer.get(mn));
    pendingInfer.set(mn, setTimeout(() => {
      pendingInfer.delete(mn);
      const ml = pin.strap ? pin.ml : Number(S.loadMl) || 120;
      handleLoad(mn, { hole: pin.hole, ml, kind: pin.kind || "cum", mode: "in", areas: [], strap: pin.strap, potent: pin.potent !== false }, true);
    }, peers.has(mn) ? 4000 : 1200));
  }
  const rateAt = new Map();
  const rateOk = (from, type, ms) => { const k = type + ":" + from, t = now(); if (t - (rateAt.get(k) || 0) < ms) return false; rateAt.set(k, t); return true; };
  const TOY_ACTS_OK = /^(?:inflate|deflate|squirt|buzz|thrust|pump|leak|climax)$/;
  const cleanToys = (a) => (Array.isArray(a) ? a : []).slice(0, 12).filter((t) => t && typeof t === "object").map((t) => ({
    key: String(t.key || "").slice(0, 40), label: String(t.label || "").slice(0, 40),
    acts: (Array.isArray(t.acts) ? t.acts : []).map(String).filter((x) => TOY_ACTS_OK.test(x)).slice(0, 8) }));
  const cleanAreas = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === "string").map((x) => x.slice(0, 16)).slice(0, 4);
  function handleLoad(from, m, inferred) {
    clearTimeout(pendingInfer.get(from)); pendingInfer.delete(from);
    if (!S.on) return;
    if (!rateOk(from, "load", 1500)) return;   // nobody cums that fast; stops message floods
    const maxMl = Math.max(10, Number(S.maxLoadMl) || 5000);
    const hole = HOLES.includes(m.hole) ? m.hole : "stomach", ml = clamp(Number(m.ml) || 100, 1, maxMl), kind = typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum";
    const ok = allowed(from);
    let mode = m.mode === "on" ? "on" : "in";
    if (mode === "in" && (!ok || !S.allowInside)) mode = "on";
    if (mode === "on" && (!ok || !S.allowOn)) {
      // not allowed at all: they still came, we just don't change your body
      say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }).replace(/inside|deep into|into/, "into"), { private: true });
      return;
    }
    partnerHit(from, mode === "in" ? "came in your " + holeWord(hole) : "came on you");
    statLog(nameOf(from) + (mode === "in" ? " came in your " + holeWord(hole) + ", " + amountSay(ml) : " came on you") + (m.strap ? " (strap-on)" : "") + (inferred ? "" : ""));
    if (mode === "in") {
      say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }));
      receiveInside(hole, ml, from, kind, { quiet: true, potent: m.potent !== false && (!m.strap || m.potent), sireName: nameOf(from) });
    } else {
      const areas = cleanAreas(m.areas).length ? cleanAreas(m.areas) : ["tummy"];
      say(line("cum_on", from, { t: me(), area: areaWord(areas[0]) }));
      receiveOn(areas, ml, kind);
    }
    if (inferred) log("inferred load from", from);
  }

  // ── messages from other Playmates ──
  function onMsg(m) {
    const from = m.from; if (!from || from === me()) return;
    const p = peers.get(from) || {};
    p.at = now(); p.name = nameOf(from); peers.set(from, p);
    switch (m.t) {
      case "hello": Object.assign(p, { ver: String(m.ver || "").slice(0, 16), toys: cleanToys(m.toys), stage: clamp(m.stage | 0, 0, 4), cups: clamp(m.cups | 0, 0, 8), preg: !!m.preg,
          ana: m.ana && typeof m.ana === "object" ? { o: ["auto", "pussy", "cock", "both"].includes(m.ana.o) ? m.ana.o : "auto", b: ["auto", "yes", "no"].includes(m.ana.b) ? m.ana.b : "auto" } : null,
          sum: typeof m.sum === "string" ? m.sum.slice(0, 400) : "" }); anaCache.delete(from); if (m.ask) helloSoon(true); refreshPage(); break;
      case "load": handleLoad(from, m, false); break;
      case "splash": if (allowed(from) && S.allowOn && rateOk(from, "splash", 1500)) { const ar = cleanAreas(m.areas); receiveOn(ar.length ? ar : ["face"], clamp(Number(m.ml) || 100, 1, Math.max(10, Number(S.maxLoadMl) || 5000)), typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum"); } break;
      case "wash": {
        if (!rateOk(from, "wash", 3000)) break;
        if (!S.allowWash || !allowed(from)) { send("toyNo", { why: "wash" }, from); local(nameOf(from) + " tried to wash you (not allowed by your settings)."); break; }
        washBody(m.mode === "rinse" ? "rinse" : "wash", from); break;
      }
      case "toy": {
        if (!rateOk(from, "toy", 1000)) break;
        const ty = myToys().find((x) => x.key === m.key) || myToys().find((x) => toyActs(x).includes(m.act));
        if (!ty) { send("toyNo", { why: "none" }, from); break; }
        if (!S.allowToys || !(allowed(from) || from === ty.crafter)) { send("toyNo", { why: "consent" }, from); local(nameOf(from) + " tried to use your " + ty.label + " (not allowed by your settings)."); break; }
        if (!toyAct(ty, String(m.act), from)) send("toyNo", { why: "cant" }, from);
        break;
      }
      case "toyNo": local("Couldn't: " + ({ none: "they have no toy that does that", consent: "their settings don't allow you", cant: "the toy can't do that right now", wash: "their settings don't let you wash them" })[m.why] || "no"); break;
    }
  }
  let helloT = null, lastHello = 0;
  function helloSoon(force) {
    clearTimeout(helloT);
    helloT = setTimeout(() => hello(false), force ? 300 + Math.random() * 1200 : 2500);
  }
  function hello(ask) {
    if (!inRoom() || !S.on) return;
    lastHello = now();
    send("hello", { ver: VERSION, ask: !!ask, stage: ourBellyStage(), cups: ourCups(), preg: !!ST.preg && pregStage() >= 1,
      ana: { o: S.anatomy || "auto", b: S.breasts || "auto" }, sum: S.shareStats ? statSummary() : null,
      toys: myToys().map((t) => ({ key: t.key, label: t.label, acts: toyActs(t) })) });
  }

