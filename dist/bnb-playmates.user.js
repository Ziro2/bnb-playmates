// ==UserScript==
// @name         BnB Playmates (RP add-on for BnB Farms)
// @namespace    bnbplaymates
// @version      0.34.34
// @description  Player-to-player RP for Bondage Club: narrated sex and touching with moods, cum inside/on, squirting, breeding, belly and breast fullness, stretching, soreness and aftercare, crafted toys, scene recaps, achievements. Piggybacks on BnB Farms' Companion and Dispensary for the drawn body and messes.
// @author       Ziro2
// @homepageURL  https://github.com/Ziro2/bnb-playmates
// @supportURL   https://github.com/Ziro2/bnb-playmates/issues
// @updateURL    https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.user.js
// @downloadURL  https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.user.js
// @match        *://*.bondageprojects.elementfx.com/*
// @match        *://bondageprojects.elementfx.com/*
// @match        *://*.bondage-europe.com/*
// @match        *://bondage-europe.com/*
// @match        *://*.bondageprojects.com/*
// @match        *://bondageprojects.com/*
// @match        *://*.bondage-asia.com/*
// @match        *://bondage-asia.com/*
// @match        *://*.bondageeurope.com/*
// @match        *://bondageeurope.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==
//
// HOW IT RIDES ON BnB FARMS (nothing of theirs is loaded twice; we only talk to what they already put on the page)
//  • Drawn belly + breasts: BnB's Farmhand Companion redraws your body every few seconds by asking
//    window.FarmhandDispensary for seedBelly() (0-4) and grow().cup (extra cups), and it tells every other Companion in
//    the room. We put a getter on that window slot. It hands the Companion the real Dispensary (if installed) with our
//    belly stage and cups merged in, or a small stand-in if the Dispensary isn't installed. It works whichever loads first.
//  • Messes: the Companion paints cum/milk on you when it hears a "farmhand-dispensary" event { type: "leak" }.
//    We fire that event for cum on you, drips and milk leaks (Companion → "Farm can mark my body" must be on).
//  • The game's mod SDK (window.bcModSdk, which BnB already brings): our hooks join theirs instead of patching twice.
//  • Without the Companion everything still works (lines, stats, breeding, toys); you just don't get the drawing.
//
// BUILT FILE: don't edit this. The source is the ES modules in src/ at https://github.com/Ziro2/bnb-playmates (npm run build).
// What changed in each version: CHANGELOG.md. How it all works: docs/HANDOFF.md.

(() => {
  // src/core/00-core.js
  var W = window;
  var VERSION = "0.34.34";
  var DUPLICATE = !!W.__bnbPlaymates;
  if (!DUPLICATE) W.__bnbPlaymates = VERSION;
  var MOD = "BnBPlaymates";
  var KEY = "BnBPlaymates";
  var TAG = "BnBPMMsg";
  var PROTO = 1;
  var MIN = 6e4;
  var HOUR = 36e5;
  var DAY = 864e5;
  var log = (...a2) => console.log("[Playmates]", ...a2);
  var warn = (...a2) => console.warn("[Playmates]", ...a2);
  var clamp = (v, a2, b) => Math.max(a2, Math.min(b, v));
  var rnd = (a2, b) => a2 + Math.random() * (b - a2);
  var pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  var now = () => Date.now();

  // src/physical/40-lock-tiers.js
  var SETUP_MS = 2 * 6e4;
  var ROLE_RANK = { anyone: 0, friend: 1, whitelist: 2, family: 3, lover: 4, owner: 5 };
  var ROLE_NAME = { anyone: "Anyone running Playmates", friend: "Friends", whitelist: "Whitelisted people", family: "Family", lover: "Lovers", owner: "Owner" };
  function roleRankOf(mn) {
    const me2 = W.Player;
    mn = Number(mn);
    if (!me2 || !mn) return 0;
    const has2 = (l) => Array.isArray(l) && l.some((x) => Number(x && typeof x === "object" ? x.MemberNumber : x) === mn);
    let r = 0;
    if (has2(me2.FriendList)) r = Math.max(r, 1);
    if (has2(me2.WhiteList)) r = Math.max(r, 2);
    const them = (Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).find((c) => c && c.MemberNumber === mn);
    if (them && them.Ownership && (me2.Ownership && them.Ownership.MemberNumber === me2.Ownership.MemberNumber || them.Ownership.MemberNumber === me2.MemberNumber)) r = Math.max(r, 3);
    if (has2(me2.Lovership)) r = Math.max(r, 4);
    if (me2.Ownership && Number(me2.Ownership.MemberNumber) === mn) r = 5;
    return r;
  }
  var OPT_LABEL = {
    roles: "Role keyholders (friend, whitelist, family, lover, owner)",
    holders: "Keyholders by member number",
    code: "6-digit PIN or a long password",
    timer: "Countdown timer",
    retime: "Keyholders can extend, shorten or hide the timer",
    pen: "Penalty time for failed attempts",
    note: "Inspectable note",
    hidden: "Hide settings from the wearer (placer stays visible)",
    log: "Action history on the lock",
    setup: "2-minute setup window when you lock yourself",
    guard: "Optional anti-removal relock",
    punish: "Configurable tamper punishments for the Sole-Key and Vault",
    sole: "Only the placer opens it (the wearer's owner can as a safety)"
  };
  var TIERS = [
    {
      id: "role",
      name: "Role Latch",
      price: 20,
      bc: "MetalPadlock",
      opts: ["roles", "holders", "note", "guard"],
      blurb: "The key goes to whoever fits a role, or to member numbers you pick. Optional: relock if removed.",
      t: { ms: 4 * 36e5, pen: 0, hideOk: false, pin: false }
    },
    {
      id: "cipher",
      name: "Cipher Padlock",
      price: 40,
      bc: "IntricatePadlock",
      opts: ["holders", "code", "pen", "note", "guard"],
      blurb: "Opens with a code too. Wrong tries trigger the penalty time. Optional: relock if removed.",
      t: { ms: 4 * 36e5, pen: 10, hideOk: false, pin: true }
    },
    {
      id: "chrono",
      name: "Chrono Padlock",
      price: 40,
      bc: "ExclusivePadlock",
      opts: ["holders", "timer", "retime", "note", "guard"],
      blurb: "A countdown the keyholders can stretch, cut or hide. Optional: relock if removed.",
      t: { ms: DAYS(1), pen: 0, hideOk: true, pin: false }
    },
    {
      id: "sole",
      name: "Sole-Key Padlock",
      price: 60,
      bc: "ExclusivePadlock",
      opts: ["sole", "note", "guard", "punish", "log"],
      blurb: "Only the placer or the wearer's owner can open it. Optional relocking, tamper alerts, penalties and history. A placer who isn't whitelisted needs the wearer to accept.",
      t: { ms: 0, pen: 0, hideOk: false, pin: false }
    },
    {
      id: "vault",
      name: "Sovereign Vault",
      price: 150,
      bc: "HighSecurityPadlock",
      opts: ["roles", "holders", "code", "timer", "retime", "pen", "note", "hidden", "log", "setup", "guard", "punish"],
      blurb: "Roles, keyholders, code, timer, retiming, penalties, note, hidden settings, history, optional relocking and configurable tamper punishments. Self-locks have a 2-minute setup window.",
      t: { ms: DAYS(7), pen: 30, hideOk: true, pin: true }
    }
  ];
  function DAYS(n) {
    return n * 864e5;
  }
  var tierOf = (id) => TIERS.find((x) => x.id === id) || null;
  var tierName = (id) => (tierOf(id) || { name: "Plain lock" }).name;
  var tierHas = (id, opt) => {
    const t = tierOf(id);
    return t ? t.opts.includes(opt) : opt !== "sole";
  };
  var have = (id) => Number((S.locksOwned || {})[id]) || 0;
  var owned = (id) => !id || !tierOf(id) || have(id) > 0;
  var padAsset = (id) => {
    const own = lockItemFor(id);
    if (own) return own;
    const t = tierOf(id), n = t && t.bc;
    return n && Array.isArray(W.Asset) && W.Asset.some((a2) => a2 && a2.Name === n) ? n : "MetalPadlock";
  };

  // src/interaction/03-talking.js
  function local(text, color) {
    try {
      if (typeof W.ChatRoomSendLocal !== "function" || W.CurrentScreen !== "ChatRoom") return false;
      const d = document.createElement("div");
      d.style.cssText = "color:" + (color || "#e8a0c8") + ";white-space:pre-wrap";
      d.textContent = "💦 " + text;
      W.ChatRoomSendLocal(d.outerHTML);
      return true;
    } catch (e) {
      return false;
    }
  }
  var TRACE = [];
  var ERRS = [];
  var traceLive = false;
  var errShown = 0;
  var hookState = { sdk: false, room: false, orgasm: false };
  function oops(where, e) {
    const msg = String(e && e.message || e).slice(0, 160);
    ERRS.push((/* @__PURE__ */ new Date()).toLocaleTimeString() + " " + where + ": " + msg);
    if (ERRS.length > 10) ERRS.shift();
    warn(where + ":", e);
    if (errShown < 3 && local("Playmates hit an error (" + where + "): " + msg + ". /pm debug lists the last ones.", "#ff8fa3")) errShown++;
  }
  var traceFmt = (e) => new Date(e.at).toLocaleTimeString() + " " + (e.name || "?") + " · " + (e.src === me() ? "me" : (nameOf(e.src) || "?") + "#" + e.src) + " → " + (e.tgt === me() ? "me" : e.tgt ? (nameOf(e.tgt) || "?") + "#" + e.tgt : "-") + " @" + (e.grp || "-") + (e.asset ? " [" + e.asset + "]" : "") + " ⇒ " + e.what;
  function traceAdd(f, what) {
    const e = { at: now(), name: f.name, src: f.src, tgt: f.tgt, grp: f.grp, asset: (f.assetName || "") + (f.craftName ? ' "' + f.craftName + '"' : ""), what: what || "ignored" };
    TRACE.push(e);
    if (TRACE.length > 100) TRACE.shift();
    if (traceLive) local(traceFmt(e), "#9fc8e8");
    return e;
  }
  function roomAction(text) {
    if (!inRoom() || !text) return false;
    try {
      W.ServerSend("ChatRoomChat", { Content: "Beep", Type: "Action", Dictionary: [
        { Tag: "Beep", Text: "msg" },
        { Tag: "发送私聊", Text: "msg" },
        { Tag: "Biep", Text: "msg" },
        { Tag: "Sonner", Text: "msg" },
        { Tag: "msg", Text: String(text).slice(0, 900) }
      ] });
      return true;
    } catch (e) {
      return false;
    }
  }
  var lastRoomLine = 0;
  function say(text, opts) {
    if (!text || !S.on) return;
    const o = opts || {};
    if (S.narrate === "off" && !o.force) return;
    if (o.private || S.narrate === "local") {
      local(text);
      return;
    }
    if (o.ambient && now() - lastRoomLine < 2e4) {
      local(text);
      return;
    }
    lastRoomLine = now();
    roomAction(text);
  }
  function send(type, data2, target) {
    if (!inRoom()) return false;
    const m = { Content: TAG, Type: "Hidden", Dictionary: [{ BnBPM: Object.assign({ v: PROTO, t: type }, data2 || {}) }] };
    if (target) m.Target = target;
    try {
      W.ServerSend("ChatRoomChat", m);
      return true;
    } catch (e) {
      return false;
    }
  }
  function readMsg(data2) {
    if (!data2 || data2.Type !== "Hidden" || data2.Content !== TAG || !Array.isArray(data2.Dictionary)) return null;
    const d = data2.Dictionary[0] && data2.Dictionary[0].BnBPM;
    return d && typeof d === "object" && typeof d.t === "string" ? Object.assign({}, d, { from: data2.Sender }) : null;
  }
  function setTraceLive(v) {
    traceLive = v;
  }

  // src/game/12-hooks.js
  var sdk = null;
  function hook(fn, prio, cb) {
    if (sdk) {
      try {
        return sdk.hookFunction(fn, prio, cb);
      } catch (e) {
        warn("hook " + fn + ":", e);
        return null;
      }
    }
    const orig = W[fn];
    if (typeof orig !== "function") return null;
    W[fn] = function(...args) {
      return cb(args, (a2) => orig.apply(this, a2));
    };
    return true;
  }
  function installHooks() {
    hookState.room = !!hook("ChatRoomMessage", 5, (args, next2) => {
      try {
        const data2 = args[0];
        if (data2 && data2.Type === "Activity") {
          if (/^Orgasm\d$/.test(String(data2.Content || "")) && typeof data2.Sender === "number" && data2.Sender !== me()) onOtherClimax(data2.Sender);
          else onActivity(data2);
        } else if (data2 && data2.Type === "Hidden") {
          const m = readMsg(data2);
          if (m) onMsg(m);
        }
      } catch (e) {
        oops("room", e);
      }
      return next2(args);
    });
    hookState.orgasm = !!hook("ActivityOrgasmStart", 3, (args, next2) => {
      try {
        const C2 = args[0];
        if (C2 && typeof C2.IsPlayer === "function" && C2.IsPlayer()) setTimeout(onMyClimax, 350);
      } catch (e) {
      }
      return next2(args);
    });
  }
  function setSdk(v) {
    sdk = v;
  }

  // src/interaction/04-lines.js
  var HOLE_WORD = { vulva: ["pussy", "cunt", "slit"], butt: ["ass", "hole", "rear"], stomach: ["throat", "mouth", "throat"] };
  var LINES = {
    precum_cage: ["{n}'s penis leaks from {his} chastity, dripping down {his} balls.", "A slow string of precum oozes through the bars of {n}'s cage and drips onto the floor.", "{n}'s caged cock throbs uselessly, a wet bead welling at the tip of {his} chastity."],
    precum_free: ["{n}'s cock twitches, a clear drop of precum beading at the tip.", "Precum drools from {n}'s stiff cock, glistening down the shaft.", "{n}'s cock leaks steadily, slick and eager."],
    wet_belt: ["Slick seeps out around the edges of {n}'s chastity belt.", "{n} squirms in {his} belt, wetness trickling down {his} thighs from under the steel."],
    wet_free: ["{n}'s pussy glistens, slick running down {his} inner thighs.", "A wet sheen coats {n}'s swollen lips, {his} arousal impossible to hide."],
    cum_in: ["{n} buries {himself} deep in {t}'s {hole} and cums, pumping {amt} of hot seed inside.", "{n} groans and floods {t}'s {hole}, thick ropes of cum filling {t_him} up.", "With a final thrust {n} empties {his} balls into {t}'s {hole}, holding there until every drop is in."],
    // 0.34.34: a load into a hole that is ALREADY plugged — the {plug} holds every drop in. Every line still says cums/floods/empties (tests/bnb-breed.mjs scans for those words).
    cum_in_plug: ["{n} cums deep into {t}'s plugged {hole}, the {plug} already holding the first ropes inside.", "{n} floods every drop into {t}'s blocked {hole}; the {plug} keeps everything exactly where it lands.", "{n} empties into {t}'s sealed {hole}, the load with nowhere to go but to stay.", "{n} grinds deep and cums, {amt} of seed packed in behind the {plug} waiting in {t_his} {hole}."],
    cum_in_strap: ["{n}'s strap-on twitches and pumps {amt} of warm fake cum deep into {t}'s {hole}.", "{n} grinds in deep and the strap-on gushes, flooding {t}'s {hole}."],
    cum_on: ["{n} pulls out and paints {t}'s {area} with thick ropes of cum.", "{n} strokes {himself} over {t} and splatters {t_his} {area} with hot seed.", "{n} pulls free just in time, cum spurting across {t}'s {area}."],
    cum_self: ["{n} cums hard, splattering {his} own belly and thighs.", "{n} shudders as {his} cock spurts across {his} own stomach."],
    cum_cage: ["{n}'s caged cock dribbles a ruined load through the bars, cum oozing down {his} balls.", "{n} shudders in {his} chastity as cum leaks pathetically from the cage, no relief at all."],
    squirt: ["{n} squirts hard, a gush splashing down {his} thighs.", "{n} cries out as {his} pussy gushes, soaking everything beneath {him}.", "{n}'s thighs shake as {he} squirts, again and again."],
    squirt_belt: ["{n} cums inside {his} belt, squirt seeping out around the steel and running down {his} legs."],
    squirt_face: ["{n} squirts right into {t}'s face, drenching {t_him}.", "{n} grinds down and gushes all over {t}'s mouth and chin."],
    filled: ["{n} moans as warmth floods {his} {hole}.", "{n} feels {amt} of cum pump into {his} {hole}, belly tightening."],
    full1: ["{n}'s belly has a soft, sloshing curve to it now."],
    full2: ["{n}'s stomach is visibly rounded, sloshing with every movement."],
    full3: ["{n}'s belly is taut and swollen, stuffed full of cum."],
    full4: ["{n}'s belly is grotesquely bloated, skin drum-tight, gurgling with every breath."],
    overfill_plug: ["{n} whimpers, belly straining against the plug, nowhere for it all to go.", "{n}'s plugged belly strains, stretching to make room."],
    overfill_spill: ["Cum gushes out of {n}'s overfilled {hole}, splattering {his} thighs.", "{n} can't hold any more; it spills out of {his} {hole} in a thick stream."],
    stretch: ["{n}'s belly gives a little more, stretched out by the abuse. It'll hold more next time.", "{n} feels {his} insides stretch, permanently a little roomier."],
    drip: ["Cum drips steadily from {n}'s {hole}, running down {his} thighs.", "A thick dribble of cum leaks out of {n}'s used {hole}.", "{n} clenches, but cum still oozes from {his} {hole}."],
    slosh: ["{n}'s full belly sloshes audibly as {he} moves.", "A wet gurgle comes from {n}'s stuffed belly."],
    milk_full: ["{n}'s breasts are swollen and heavy, aching with milk.", "{n}'s nipples are stiff and beading with milk, breasts tight and full."],
    milk_leak: ["Milk leaks from {n}'s nipples, running down {his} chest.", "{n}'s overfull breasts drip milk in steady drops."],
    milked: ["{t} drinks from {n}'s breast, warm milk flowing into {t_his} mouth.", "{t} suckles at {n}'s nipple, drawing out a rich stream of milk."],
    conceive: ["A warm flutter settles deep in your belly. Something has taken."],
    preg1: ["{n}'s belly has started to round out, just a soft swell."],
    preg2: ["{n}'s pregnant belly is obvious now, round and firm."],
    preg3: ["{n}'s belly is heavily swollen with child."],
    preg4: ["{n} is enormously pregnant, belly huge and heavy, ready to pop."],
    birth: ["{n} gasps and strains, and after a long, sweaty struggle, gives birth. {his_cap} belly slowly softens, breasts swelling with milk."],
    toy_inflate: ["{n}'s {toy} pumps up, swelling inside {him} and pushing {his} belly out.", "With a hiss, {n}'s {toy} inflates bigger, stretching {him} wide."],
    toy_deflate: ["{n}'s {toy} hisses and deflates, letting {his} belly ease back."],
    toy_squirt: ["{n}'s {toy} spurts {amt} of {kind} deep inside {him}.", "{n} squeals as {his} {toy} floods {him} with {amt} of warm {kind}."],
    toy_buzz: ["{n}'s {toy} buzzes to life, making {him} squirm.", "{n}'s {toy} vibrates hard, {his} hips jerking."],
    toy_thrust: ["{n}'s {toy} starts thrusting, pumping in and out of {him}.", "{n}'s {toy} pounds into {him} relentlessly."],
    toy_pump: ["{n}'s {toy} sucks rhythmically, drawing milk from {his} nipples.", "{n}'s {toy} pumps, milk spraying into the cups."],
    toy_milk: ["{n}'s {toy} hums to life and draws out {amt}, the jar filling with a soft, steady rhythm.", "{n} gasps as the {toy} settles into a patient pull, milking {amt} out of {him} and into the jar.", "The {toy} works {n} in a slow, relentless rhythm until {amt} has collected in the jar.", "{n} squirms as the {toy} keeps up its tireless rhythm, {amt} slowly filling the jar.", "{n}'s {toy} pulses and draws, mechanical and patient, and {amt} runs down the hose."],
    toy_milk_dry: ["{n}'s {toy} keeps working, but there is nothing left to take, only a helpless, aching tremble.", "The {toy} hums on, wringing {n} dry; {n}'s knees shake from the overstimulation.", "{n} whimpers as the {toy} keeps pulling at nothing, empty and oversensitive."],
    toy_milk_full: ["The jar on {n}'s {toy} is full to the brim. The machine whirs to a stop until it's emptied.", "{n}'s {toy} clicks off; the collection jar is full."],
    toy_empty: ["{n} unscrews the jar on {his} {toy} and empties out {amt}.", "{n} pours out the jar from {his} {toy}, {amt} in all, and screws it back on."],
    toy_by: [" ({by} set it off.)"],
    wash_self: ["{n} scrubs {himself} clean, washing the sticky mess off {his} skin.", "{n} rinses down under warm water until every streak of cum is gone.", "{n} wipes {himself} down, cleaning off the dried mess."],
    wash_by: ["{t} washes {n} down, wiping the cum and mess from {his} skin.", "{t} scrubs {n} clean with a warm, soapy cloth.", "{t} rinses {n} off, rubbing the dried mess away."],
    rinse_self: ["{n} splashes some water over {himself}, rinsing off part of the mess.", "{n} wipes off the worst of it, though some still clings to {him}."],
    rinse_by: ["{t} wipes some of the mess off {n}, though not all of it.", "{t} rinses part of the mess off {n}."]
  };
  Object.assign(LINES, {
    // ── leaking / precum, aware of cage and plug ──
    precum_cage_plug: ["The {plug} in {n}'s ass presses {his} prostate and {his} caged cock drools through the bars, helpless.", "{n} clenches around {his} {plug}; precum runs down the bars of {his} cage and drips from {his} balls.", "Every little shift grinds the {plug} against {n}'s sweet spot, and {his} caged cock dribbles precum."],
    precum_free_plug: ["{n}'s cock leaks steadily, the {plug} filling {his} ass and pressing against {his} prostate.", "Precum drools from {n}'s stiff cock while {he} clenches around {his} {plug}."],
    wet_plug: ["{n} squirms around the {plug} in {his} pussy, slick seeping out around the base and down {his} thighs.", "{n}'s pussy clenches on {his} {plug}, wetness dripping off the base.", "Slick glistens around the {plug} stuffed in {n}'s pussy, {his} thighs shaking."],
    wet_butt_plug: ["{n} shifts on the {plug} in {his} ass, {his} pussy soaking wet and dripping down {his} thighs."],
    drip_cage: ["Cum leaks from {n}'s used {hole} while {his} caged cock hangs useless and dripping.", "{n} clenches, but cum still oozes from {his} {hole}, {his} locked-up cock twitching in its cage."],
    held: ["{n} clenches around {his} {plug}, every drop of cum held deep inside, belly sloshing.", "The {plug} keeps {n} sealed up tight, {his} belly gurgling with all that cum.", "{n} whimpers, desperate to let go, but the {plug} holds all of it inside."],
    held_cage: ["{n}'s caged cock drips pitifully while the {plug} keeps every drop of cum sealed inside {his} {hole}."],
    plug_in: ["{n} whimpers as the {plug} sinks into {his} {hole}, sealing it shut.", "The {plug} slides into {n}'s {hole} and stays, stopping up every drop."],
    plug_out: ["{n} gasps as the {plug} slips free and cum floods out of {his} {hole}, spattering {his} thighs.", "The {plug} pops out of {n}'s {hole} and a thick, hot gush of cum runs down {his} legs.", "{n} shudders as {his} {plug} comes out, {his} {hole} gaping and spilling cum."],
    // ── being fucked (my body, my reactions) ──
    fuckin_butt: ["{t} pushes deep into {n}'s ass, each thrust rocking {him} forward.", "{n} moans as {t} pounds {his} ass, deep and slow.", "{t} grips {n}'s hips and fucks {his} ass hard, the slap of skin echoing.", "{n}'s ass clenches around {t} as {he} takes every inch."],
    fuckin_butt_cage: ["{t} fucks {n}'s ass and every thrust milks a string of precum from {his} caged cock.", "{n}'s cage clinks with each thrust while {t} pounds {his} ass, precum dripping from the bars.", "{t} drives into {n}'s ass, rubbing {his} prostate until {his} locked-up cock leaks helplessly."],
    fuckin_butt_free: ["{t} fucks {n}'s ass, {n}'s hard cock bouncing and dripping precum with every thrust.", "{n}'s cock leaks all over {his} belly as {t} pounds {his} prostate."],
    fuckin_vulva: ["{t} thrusts into {n}'s pussy, slick sounds filling the room.", "{n} gasps as {t} fills {his} pussy, hips rocking to meet each thrust.", "{t} fucks {n} deep, {n}'s wetness running down {his} thighs."],
    fuckin_stomach: ["{t} slides into {n}'s throat, {n} gagging around every inch.", "{n} chokes and drools around {t}, eyes watering."],
    fuckout_cock: ["{n} grinds deep into {t} with a groan, {his} cock throbbing and leaking inside.", "{n} fucks into {t} harder, {his} balls tightening with every thrust."],
    fuckout_strap: ["{n} drives the strap-on into {t}, {his} hips snapping forward.", "{n} fucks {t} with the strap-on, steady and deep."],
    // ── orgasms ──
    cum_self_plug: ["{n} arches and cums, the {plug} in {his} ass milking {him} as cum spurts across {his} belly."],
    cum_ruined: ["{n}'s cock twitches and spills a weak, ruined dribble, no relief at all.", "{n} whimpers as the orgasm is ruined, cum dribbling out uselessly."],
    cum_fucked_free: ["{n} cums untouched as {t} pounds {his} prostate, cum spurting over {his} belly.", "{n} shudders and cums hard while {t} keeps fucking {him}, ropes of cum landing across {his} chest."],
    cum_fucked_cage: ["{n} cums while {t} fucks {him}, {his} caged cock spasming and dribbling through the bars."],
    cum_cage_plug: ["{n} cums with a muffled cry, the {plug} milking {him} as cum oozes helplessly from {his} cage.", "The {plug} grinds {n}'s prostate and {his} caged cock dribbles out a ruined orgasm."],
    squirt_plug: ["{n} squirts around the {plug}, slick running out past the base and down {his} thighs.", "{n}'s pussy clamps on the {plug} and gushes, soaking {his} thighs."],
    squirt_fucked: ["{n} clamps down on {t} and cums, squirting around the cock inside {him}.", "{n} cries out and gushes while {t} keeps fucking {him}, soaking them both."],
    // ── toys ──
    toy_leak: ["{n}'s {toy} leaks {kind}, dripping down {his} thighs.", "A slow drizzle of {kind} oozes out around {n}'s {toy}."],
    toy_climax: ["{n}'s {toy} drives {him} over the edge, {his} body locking up in a helpless orgasm.", "{n} cries out as {his} {toy} forces a climax out of {him}."]
  });
  var more = (k, a2) => {
    LINES[k] = (LINES[k] || []).concat(a2);
  };
  more("precum_cage", ["A glistening thread of precum slips through the bars of {n}'s cage and swings from the tip.", "{n}'s caged cock swells against the steel, a wet bead sliding down between the bars.", "Precum pools inside {n}'s cage, trickling out in a slow, helpless drip.", "{n} shifts and the cage clinks; {his} trapped cock leaks a clear string onto {his} thigh."]);
  more("precum_free", ["{n}'s hard cock bobs, a long string of precum stretching from the tip as {he} squirms.", "A bead of precum slides down the head of {n}'s cock and drips off.", "{n}'s cock is rock hard and dripping, {his} thighs trembling with need."]);
  more("wet_belt", ["{n} rocks {his} hips in {his} belt, slick leaking out around the steel and shining on {his} thighs."]);
  more("wet_free", ["{n} squeezes {his} thighs together, but the wetness running down them gives {him} away."]);
  more("cum_self", ["{n} arches and cums, thick ropes landing across {his} chest and belly.", "{n} groans as {his} cock jerks and shoots, cum spilling over {his} fingers."]);
  more("cum_cage", ["{n}'s caged cock spasms behind the bars, cum dribbling out in a slow, unsatisfying ooze.", "{n} cries out as {he} cums in {his} cage, a messy trickle running down {his} balls."]);
  more("squirt", ["{n}'s orgasm hits and {he} squirts hard, spraying {his} thighs and the floor."]);
  Object.assign(LINES, {
    gape_fit_tight: ["{n}'s {hole} takes the {plug} easily, snug and sealed around it.", "The {plug} slides into {n}'s {hole} with barely a stretch, held in tight."],
    gape_fit_stretch: ["{n} groans as the {plug} stretches {his} {hole} wide, a deep, full stretch.", "{n}'s {hole} spreads around the {plug}, stretched and stuffed."],
    gape_fit_hard: ["{n}'s {hole} strains around the {plug}, aching as it is forced to open.", "{n} whimpers, {his} {hole} stretched to the limit around the {plug}."],
    gape_fit_hurts: ["{n} cries out as the oversized {plug} forces {his} {hole} open; it hurts.", "The {plug} is far too big for {n}'s {hole}, and {n} shakes, stretched past what {he} can take."],
    gape_ache: ["{n} shifts uncomfortably, {his} {hole} aching around the {plug}.", "The {plug} is too much for {n}'s {hole}; every movement aches."],
    gape_up: ["{n}'s {hole} has been stretched wider; it stays a little looser now.", "{n} feels {his} {hole} give for good, a size roomier than before."],
    gape_out: ["{n}'s {hole} stays stretched open after the {plug} comes out, slowly clenching shut.", "{n}'s {hole} winks open around nothing, gaping where the {plug} was."],
    gape_closed: ["{n}'s {hole} has tightened back up, snug again."],
    gape_idle: ["{n}'s well-used {hole} still gapes slightly, clenching shut a little at a time."],
    gape_idle_leak: ["{n}'s gaping {hole} winks open and shut, cum oozing out of it.", "Cum trickles from {n}'s stretched-out {hole}, which can't quite close."],
    fuckin_butt_tight: ["{t} has to work to push into {n}'s tight ass, {n} gasping as it gives way.", "{n}'s tight ass grips {t} like a vise with every thrust."],
    fuckin_butt_loose: ["{t} slides easily into {n}'s stretched ass, wet sounds filling the room.", "{n}'s loose ass takes {t} to the hilt without a struggle."],
    fuckin_vulva_tight: ["{t} pushes into {n}'s tight pussy, {n} gasping as it gives way.", "{n}'s tight pussy squeezes {t} with every thrust."],
    fuckin_vulva_loose: ["{t} sinks easily into {n}'s stretched pussy, slick sounds filling the room.", "{n}'s loose pussy takes {t} deep without a struggle."]
  });
  Object.assign(LINES, {
    act_cock_first: ["{n} lines up behind {t} and slowly pushes {his} cock into {t_his} {hole}.", "{n} presses the head of {his} cock against {t}'s {hole}, then sinks in inch by inch.", "{n} grabs {t}'s hips and slides {his} cock deep into {t_his} {hole} in one long push.", "{n} rubs {his} cock against {t}'s {hole} until it gives, then buries {himself} inside."],
    act_cock: ["{n} keeps fucking {t}'s {hole}, steady and deep.", "{n} rolls {his} hips, cock sliding in and out of {t}'s {hole}.", "{n} works {his} cock into {t}'s {hole} again and again."],
    act_cock_rough: ["{n} slams {his} cock into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} without mercy, hips slapping against {t_him}.", "{n} grips {t} tight and fucks {t_his} {hole} rough and fast.", "{n} picks up the pace, ramming {t}'s {hole} until {t} can barely keep up."],
    act_strap_first: ["{n} buckles {his} strap-on tight and eases it into {t}'s {hole}.", "{n} presses the tip of {his} {toy} to {t}'s {hole} and slowly pegs {t_him}.", "{n} spreads {t} open and pushes {his} {toy} deep into {t_his} {hole}.", "{n} grinds {his} {toy} against {t}'s {hole} until it slips inside."],
    act_strap: ["{n} pegs {t} with long, slow strokes of {his} {toy}.", "{n} rocks {his} hips, the {toy} sliding in and out of {t}'s {hole}.", "{n} keeps {t} stuffed with {his} {toy}, thrusting steadily."],
    act_strap_rough: ["{n} pegs {t} hard, slamming {his} {toy} into {t_his} {hole}.", "{n} fucks {t}'s {hole} fast and rough with {his} {toy}.", "{n} grabs {t} by the hips and drives {his} {toy} in to the base, again and again."],
    act_strap_caged: ["{n}, caged and useless, straps on a {toy} instead and pushes it into {t}'s {hole}.", "{n}'s own cock stays locked away while {he} pegs {t}'s {hole} with a {toy}."],
    act_toy_first: ["{n} presses a {toy} against {t}'s {hole} and slowly works it inside.", "{n} slides the {toy} into {t}'s {hole}, twisting it in deeper.", "{n} teases {t}'s {hole} with the tip of a {toy}, then pushes it in."],
    act_toy: ["{n} fucks {t}'s {hole} with the {toy}, slow and deep.", "{n} pumps the {toy} in and out of {t}'s {hole}.", "{n} twists the {toy} inside {t}'s {hole}, working it around."],
    act_toy_rough: ["{n} rams the {toy} into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} with the {toy} until {t} squirms.", "{n} jackhammers the {toy} into {t}'s {hole} without slowing down."],
    act_tentacle_first: ["A slick tentacle curls up {t}'s thigh and pushes into {t_his} {hole}.", "{n}'s tentacle prods at {t}'s {hole} and wriggles its way inside."],
    act_tentacle: ["The tentacle squirms deep in {t}'s {hole}, pulsing and twisting.", "{n}'s tentacle thrusts in and out of {t}'s {hole}, slick and relentless."],
    act_tentacle_rough: ["The tentacle swells and pounds {t}'s {hole} brutally fast.", "{n}'s tentacle forces itself deeper into {t}'s {hole}, thrashing."],
    act_throat_cock_first: ["{n} holds {t}'s head and slides {his} cock past {t_his} lips and down {t_his} throat.", "{n} pushes {his} cock into {t}'s mouth, all the way to the back of {t_his} throat."],
    act_throat_cock: ["{n} fucks {t}'s mouth, slow and deep.", "{n} slides {his} cock in and out of {t}'s throat."],
    act_throat_cock_rough: ["{n} grips {t}'s hair and fucks {t_his} throat hard, {t} gagging around {him}.", "{n} face-fucks {t} roughly, drool running down {t_his} chin."],
    act_throat_first: ["{n} pushes the {toy} past {t}'s lips and deep into {t_his} throat.", "{n} feeds {t} the {toy} inch by inch until {t} gags."],
    act_throat: ["{n} works the {toy} in and out of {t}'s mouth.", "{n} pushes the {toy} deeper down {t}'s throat."],
    act_throat_rough: ["{n} thrusts the {toy} down {t}'s throat roughly, {t} choking around it."],
    // ── leaking: bare (drip/drip_cage), clothed, belted ──
    drip_clothed: ["A dark wet patch spreads across {n}'s panties as cum seeps out of {his} {hole}.", "{n} shifts uncomfortably; cum is soaking through {his} clothes from {his} used {hole}.", "Cum leaks from {n}'s {hole} into {his} underwear, a sticky trickle running down {his} thigh.", "{n}'s clothes cling wetly between {his} legs as cum keeps oozing out of {him}."],
    drip_belt: ["Cum seeps out around the edges of {n}'s chastity belt and trickles down {his} thighs.", "{n} squirms in {his} belt as cum oozes out past the steel.", "A slow stream of cum leaks from under {n}'s chastity belt, glistening on {his} legs."],
    leak_after: ["{n} clenches, but a warm trickle of cum still escapes {his} {hole} and runs down {his} thigh.", "A thick dribble of fresh cum oozes back out of {n}'s {hole}.", "{n} shifts and cum starts leaking out of {his} freshly filled {hole}.", "{n}'s {hole} twitches, letting a slow string of cum spill out."],
    leak_after_clothed: ["A wet spot blooms on {n}'s clothes as the fresh load starts leaking out of {his} {hole}.", "{n} feels the cum seep out into {his} panties, warm and sticky.", "Cum soaks through {n}'s underwear only moments after {he} was filled."],
    leak_after_belt: ["Fresh cum leaks out around the edges of {n}'s chastity belt.", "{n}'s belt can't hold it all; cum seeps out from under the steel."]
  });
  var THEY_VERBS = {
    shakes: "shake",
    squirts: "squirt",
    cums: "cum",
    squirms: "squirm",
    takes: "take",
    clenches: "clench",
    moves: "move",
    groans: "groan",
    gasps: "gasp",
    whimpers: "whimper",
    asks: "ask",
    needs: "need",
    wants: "want",
    pegs: "peg",
    was: "were",
    feels: "feel",
    shifts: "shift",
    is: "are",
    has: "have",
    moans: "moan",
    cries: "cry",
    arches: "arch",
    melts: "melt",
    leans: "lean",
    pushes: "push",
    slides: "slide",
    sighs: "sigh",
    purrs: "purr",
    giggles: "giggle",
    yelps: "yelp",
    tries: "try",
    wiggles: "wiggle",
    winces: "wince",
    blushes: "blush",
    grinds: "grind",
    sinks: "sink",
    rubs: "rub",
    relaxes: "relax",
    owns: "own",
    means: "mean",
    gushes: "gush",
    spurts: "spurt",
    sits: "sit"
  };
  var THEY_RE = new RegExp("\\bthey (" + Object.keys(THEY_VERBS).join("|") + ")\\b", "gi");
  var RECENT_LINE = /* @__PURE__ */ new Map();
  function variedLine(key, arr) {
    if (arr.length < 2) return arr[0] || "";
    const history = RECENT_LINE.get(key) || [], depth = Math.min(5, arr.length - 1);
    const recent = new Set(history.slice(-depth)), available = arr.map((_, i2) => i2).filter((i2) => !recent.has(i2));
    const i = pick(available.length ? available : arr.map((_, j) => j));
    const next2 = history.concat(i).slice(-depth);
    RECENT_LINE.delete(key);
    RECENT_LINE.set(key, next2);
    if (RECENT_LINE.size > 256) RECENT_LINE.delete(RECENT_LINE.keys().next().value);
    return arr[i];
  }
  function fixThey(text, pr) {
    if (pr.he !== "they") return text;
    return text.replace(THEY_RE, (m, v) => m.slice(0, 5) + THEY_VERBS[v.toLowerCase()]);
  }
  function line(key, who2, extra) {
    const arr = LINES[key];
    if (!arr) return "";
    const C2 = charOf(who2) || P(), pr = pronouns(C2), x = extra || {};
    const T = x.t ? charOf(x.t) : null, tp = T ? pronouns(T) : { his: "their", him: "them" };
    const self = { he: "himself", she: "herself", they: "themself" }[pr.he] || "themself";
    const pairKey = key + ":" + (Number(C2.MemberNumber) || 0) + ":" + (Number(T && T.MemberNumber || x.t) || 0);
    return fixThey(variedLine(pairKey, arr).replace(/\{n\}/g, nameOfC(C2)).replace(/\{himself\}/g, self).replace(/\{his_cap\}/g, pr.his.charAt(0).toUpperCase() + pr.his.slice(1)).replace(/\{his\}/g, pr.his).replace(/\{him\}/g, pr.him).replace(/\{he\}/g, pr.he).replace(/\{t\}/g, T ? nameOfC(T) : x.tName || "someone").replace(/\{t_his\}/g, tp.his).replace(/\{t_him\}/g, tp.him).replace(/\{hole\}/g, x.hole ? pick(HOLE_WORD[x.hole] || [x.hole]) : "hole").replace(/\{amt\}/g, x.ml ? amountSay(x.ml) : "a load").replace(/\{area\}/g, x.area || "body").replace(/\{plug\}/g, x.plug || "plug").replace(/\{toy\}/g, x.toy || "toy").replace(/\{kind\}/g, x.kind || "cum").replace(/\{by\}/g, x.by || "someone").replace(/\{act\}/g, x.act || "play"), pr);
  }
  more("cum_in", ["{n} growls low and cums hard, seed jetting deep into {t}'s {hole} in heavy spurts.", "{n} holds {t_him} close and floods {t}'s {hole}, warming it with rope after rope of cum.", "The last thrust sinks deep and {n} empties {his} balls into {t}'s {hole}, hips locked, breeding {t_him} thoroughly.", "{n} shudders once, twice, and cums again, painting the inside of {t}'s {hole} white."]);
  more("cum_on", ["{n} finishes with a groan, cum patterning across {t}'s {area} in thick, hot splatters.", "{n} grips {t_him} and shoots, messy ropes landing on {t_his} {area} and dripping.", "{n} comes over {t}'s {area}, thick ropes of cum hitting skin and sliding down."]);
  more("cum_self", ["{n} spills over, ropes of cum hitting {his} own thigh with a wet slap.", "{n} bucks once and holds, cum spurting in heavy jets down {his} stomach.", "{n} groans at the ceiling and cums, twitching as the last drops stretch."]);
  more("cum_cage", ["Behind the bars, {n}'s cock shakes and drips; the cage catches everything and gives nothing back.", "{n} grinds hips against the unforgiving steel, cum leaking from the bars in a slow, ruining trickle.", "The cage does its job: {n} comes and gets nothing, thick cum pooling inside the bars."]);
  more("cum_self_bound", ["{n} cums with {his} hands pinned, hips snapping against the restraints; it spills down {his} belly with nowhere to be caught.", "Bound fast, {n} shudders through {his} orgasm unable to touch a single thing, and just rides it out, shaking.", "{n} comes with a strained groan against the ropes; cum lands on {his} own skin because {his} hands cannot catch any of it.", "The orgasm wracks {n} helplessly; with {his} hands bound there is nothing to hold and nothing to steer it, wave after wave.", "{n} cums hard against the restraints, breath caught, cum splattering {his} thighs while {his} arms stay exactly where they are."]);
  more("squirt", ["{n} goes taut with a gasp and gushes, hips lifting off the floor as the first wave hits.", "Warmth floods out of {n} in waves, a puddle spreading beneath {his} hips.", "{n} squeezes {his} thighs together, too late; slick keeps running down {his} legs."]);
  more("filled", ["{n} goes quiet and heavy, warmth settling deep in {his} {hole}.", "{n} breathes shallow, slow to believe how full {his} {hole} feels."]);
  more("fuckin_butt", ["Each thrust of {t}'s drives a gasp out of {n}; {his} ass clenches and holds.", "{n} bounces on {t}, ass gripped tight, the slap of skin keeping the rhythm.", "{t} pulls almost out and slams back in; {n}'s head falls back and {his} ass takes it."]);
  more("fuckin_vulva", ["{n} arches as {t} bottoms out, pussy clenching hard around {t_him}.", "{n} meets each thrust halfway, wet sounds sharpening with every stroke.", "{t} keeps a slow, brutal pace while {n}'s lips slick themselves around {t_him}."]);
  more("fuckout_cock", ["{n} fucks into {t} with heavy, deliberate strokes, cock hot and leaking inside.", "{n} grinds slow circles against {t}, balls full and tight, cock straining."]);
  more("fuckout_strap", ["{n} pegs {t} with long drags, hips flat against {t_his} backside.", "{n} works the strap-on deep, steady and possessive, never quite letting go."]);
  more("precum_cage", ["The cage gleams while {n}'s cock drips behind it, a slow varnish of precum on the bars.", "Precum soaks the hair at the base of {n}'s caged cock, drop by helpless drop."]);
  more("precum_free", ["{n}'s cock gleams wet, a clear bead growing at the tip and not falling yet.", "Precum runs down {n}'s shaft in a thin, eager line, soaking more with every twitch."]);
  more("drip", ["Every time {n} moves, cum sloshes and escapes from {his} used {hole}.", "A fat drip lands on the floor beside {n}'s thigh; {his} hole keeps betraying {him}."]);
  more("leak_after", ["Fresh cum can't stay: it churns inside {n}'s {hole} and starts leaking again at once.", "{n} shifts and the fresh load churning inside {him} finds the way out."]);
  more("milked", ["{t} milks {n}'s nipple, rhythm steady, milk running down {t_his} chin.", "Milk flows in a thick stream from {n}'s breast into {t}'s mouth; {t_his} throat works around it."]);
  more("held", ["Cum churns slowly inside {n}, held past the point of comfort by the {plug}.", "{n} shifts, the {plug} holding everything in, belly tight and insistent."]);
  more("plug_in", ["The {plug} seats itself with a soft, final pop; {n}'s {hole} gives up on closing around it.", "{n} gasps as the last of the {plug} slides home, every drop trapped deep inside."]);
  more("plug_out", ["{n} shudders as the {plug} slides out, {his} {hole} gaping for a second before it remembers."]);
  more("toy_climax", ["The {toy} keeps its rhythm through {n}'s orgasm, milking the climax out of {him}, wave after wave."]);
  more("toy_squirt", ["Warmth erupts around the base of the {toy}; {n} cries out as {his} thighs soak."]);
  more("wet_plug", ["Slick keeps escaping around the {plug}, down {n}'s inner thighs, a slow betrayal."]);
  more("cum_self_plug", ["{n} comes around the {plug}, hips stuttering, cum churning inside instead of spilling."]);
  more("cum_cage_plug", ["The {plug} grinds {n}'s prostate with every pulse; cum oozes from the cage in a thin, ruined thread."]);
  more("squirt_plug", ["Slick floods past the {plug} in waves, soaking {n}'s thighs."]);
  more("toy_leak", ["The {toy} keeps leaking, a slow shine spreading beneath {n}."]);
  more("toy_buzz", ["The {toy} hums against {n}'s insides, the buzz turning {his} knees weak."]);
  more("toy_thrust", ["The {toy} pumps in and out on its own, {n}'s hips jerked along with every stroke."]);
  more("toy_inflate", ["{n}'s {toy} swells another size, {his} belly rounding out with a taut, glossy sheen."]);
  more("cum_on", ["{n} finishes with a grunt, cum patterning in thick ropes across {t}'s {area}.", "{n} keeps {t_him} pinned and shoots, messy seed sliding down {t_his} {area}.", "Warm cum spatters over {t}'s {area}, {n} groaning into the crook of {t_his} neck."]);
  more("cum_self", ["{n} comes with a shaky breath, cum dotting {his} own stomach and thighs.", "{n} spurs once and holds it, rope after rope landing on {his} belly.", "{n} shudders through the last drops, cum splashing {his} thighs and dripping off."]);
  more("cum_cage", ["{n} cries out as {his} caged cock spasms, cum leaking through the bars in a thin, ruined trickle.", "The cage holds firm: {n} comes and gets nothing, seed pooling hot behind the steel.", "{n} grinds {his} hips against the unforgiving bars and drips, denied all the way through."]);
  more("squirt", ["{n} gasps and gushes, slick flooding down {his} thighs in wave after wave.", "Warmth erupts from {n}'s pussy, soaking {his} legs and pooling on the floor beneath {him}.", "{n} buckles as the squirt hits, hips lifting, slick spraying all beneath {him}."]);
  more("fuckin_butt", ["{n} whimpers as {t} works into {his} ass, every thrust sending a shiver through {him}.", "{n}'s ass clenches and holds around {t}, rocking with each deep stroke.", "{t} sets a brutal pace; {n}'s ass answers with wet, slapping sounds."]);
  more("fuckin_vulva", ["{n} moans into {t_his} shoulder as {t} fills {his} pussy and drags back out.", "{n}'s pussy squeezes around {t}, slick running down {his} thighs.", "{t} fucks into {n} deep and {n} meets every stroke with a shaky gasp."]);
  more("act_cock", ["{n} fucks {t}'s {hole} with long, heavy strokes, {his} cock slapping high.", "{n} grips {t_his} ass and drives {his} cock into {t_his} {hole}, deep and rough.", "{n} works {t}'s {hole} into a slick, slopping mess, {his} cock never slowing down."]);
  more("act_strap", ["{n} pegs {t} with hard, driving strokes of {his} {toy}.", "{n} keeps {t_him} stuffed, the {toy} slamming home every time.", "{n} rocks {his} hips, the {toy} dragging out then pounding back in."]);
  more("act_throat_cock", ["{n} sets a slow pace, {his} cock working {t_his} throat over and over.", "{n} pulls almost out, then sinks {his} cock back down {t_his} throat."]);
  more("act_throat", ["{n} keeps the {toy} moving, in and out of {t}'s mouth.", "{n} twists the {toy} deep, holding it at the back of {t_his} throat."]);
  more("drip", ["Cum runs down {n}'s thigh in a slow, steady line from {his} worked-over {hole}.", "{n} takes one step and cum follows, dripping from {his} {hole}.", "A fat drop lands and another; {n}'s {hole} can't hold what's inside."]);
  more("held", ["The {plug} does its job: nothing escapes, {n}'s belly tight and sloshing.", "{n} bounces lightly on the {plug}, held full and aching and leaking nothing.", "Every drop stays put behind the {plug}; {n} whimpers with the weight of it."]);
  more("filled", ["{n} goes soft and heavy, warmth settling deep in {his} {hole}.", "{n} rests a palm on {his} belly, already aware of the weight inside."]);
  more("full2", ["{n} shifts and {his} belly sloshes, round and heavy."]);
  more("full3", ["{n}'s stuffed belly gurgles audibly, tight and full."]);
  more("slosh", ["{n}'s belly sloshes loudly with every move, stuffed with cum."]);
  more("leak_after", ["Cum slides back out of {n}'s {hole} almost at once, a warm trickle down {his} leg."]);
  Object.assign(LINES, {
    cum_fucked_free_sweet: ["{n} sighs and comes softly as {t} keeps moving inside {his} prostate.", "{n} melts into a gentle orgasm with {t}'s rhythm, warm spill across {his} belly."],
    cum_fucked_free_rough: ["{n} barks and cums hard while {t} pounds {his} prostate, cum splashing {his} gut.", "{n} is jerked off inside by {t}'s brutal pace, coming helplessly over {his} own stomach."],
    cum_self_plug_sweet: ["{n} comes gently around the {plug}, cum churning warm inside instead of spilling.", "{n} sighs through a soft orgasm, the {plug} holding everything in."],
    cum_self_plug_rough: ["{n} barks and cums around the {plug}, hips stuttering, nothing let go.", "{n} is squeezed off by the {plug}, orgasm wracking {him} with nowhere to spill."],
    fuckin_stomach_sweet: ["{n} takes {t} slowly, eyes wet and gasping soft around {him}.", "{n} whimpers as {t} works {t_his} throat, tender about it."],
    fuckin_stomach_rough: ["{n} gags as {t} hammers {t_his} throat, no pause between the thrusts.", "{n} chokes and drools, fucked down hard with no let-up."]
  });

  // src/advanced/17-sore-balls-finish.js
  var SORE_SPOTS = ["butt", "vulva", "throat", "cheeks"];
  var SORE_NAME = { butt: "ass", vulva: "pussy", throat: "throat", cheeks: "ass cheeks" };
  var SORE_RECOVER = { slow: 0.5, normal: 1.2, fast: 3 };
  var soreOf = (spot) => S.soreOn && ST.sore ? Number(ST.sore[spot]) || 0 : 0;
  var soreMax = () => Math.max(0, ...SORE_SPOTS.map(soreOf));
  var soreSpot = (hole) => hole === "stomach" ? "throat" : hole;
  function sorenessBand(spot) {
    const v = soreOf(spot);
    return v >= 8 ? "overwhelmed" : v >= 5 ? "sore" : v >= 3 ? "tender" : "";
  }
  function reactionBand(spot, repeats = 0) {
    const style = ["quiet", "adaptive", "expressive"].includes(S.reactionStyle) ? S.reactionStyle : "adaptive";
    const limits = style === "quiet" ? { sore: [6, 8, 10], repeat: [7, 10, 14] } : style === "expressive" ? { sore: [2, 4, 7], repeat: [2, 5, 8] } : { sore: [3, 5, 8], repeat: [4, 7, 10] };
    const v = soreOf(spot), n = Number(repeats) || 0;
    if (v >= limits.sore[2] || n >= limits.repeat[2]) return "overwhelmed";
    if (v >= limits.sore[1] || n >= limits.repeat[1]) return "sore";
    if (v >= limits.sore[0] || n >= limits.repeat[0]) return "tender";
    return "";
  }
  function soreAdd(spot, x) {
    if (!S.soreOn || !SORE_SPOTS.includes(spot) || !(x > 0)) return;
    if (spot === "vulva" && !hasVagina(P())) return;
    const before = soreOf(spot), after = clamp(before + x, 0, 10);
    ST.sore[spot] = after;
    if (scene) scene.soreMax = Math.max(scene.soreMax || 0, after);
    if (before < 4 && after >= 4 || before < 8 && after >= 8) say(line("sore_" + spot + (after >= 8 ? "_bad" : ""), me(), { hole: spot === "cheeks" ? "butt" : spot === "throat" ? "stomach" : spot }), { ambient: true });
  }
  function soreTick(dtH) {
    if (!ST.sore) return;
    const r = (SORE_RECOVER[S.soreRecover] || 1.2) * (now() < (ST.careUntil || 0) ? 3 : 1);
    for (const k of SORE_SPOTS) if (ST.sore[k] > 0) ST.sore[k] = Math.max(0, ST.sore[k] - r * dtH);
  }
  function soreAmbient() {
    if (!S.soreOn) return [];
    return SORE_SPOTS.filter((k) => soreOf(k) >= 5 && LINES["sore_idle_" + k]).map((k) => ["sore_idle_" + k, { hole: k === "cheeks" ? "butt" : k === "throat" ? "stomach" : k }]);
  }
  function aftercareGot(from) {
    ST.careUntil = now() + 30 * MIN;
    for (const k of SORE_SPOTS) if (ST.sore[k] > 0) ST.sore[k] = Math.max(0, ST.sore[k] - 1.5);
    ST.stats.aftercareGot = (Number(ST.stats.aftercareGot) || 0) + 1;
    partnerHit(from, "gave you aftercare", { act: "care" });
    if (scene) scene.care = (scene.care || 0) + 1;
    addArousal(-3);
  }
  var soreWord = (v) => v < 1 ? "fine" : v < 4 ? "a little tender" : v < 6 ? "sore" : v < 8 ? "very sore" : "aching";
  var ballsLevel = () => S.ballsOn ? clamp(Number(ST.balls), 0, 1) : 1;
  var loadFactor = (lvl2) => 0.15 + 0.85 * clamp(lvl2, 0, 1);
  function ballsTick(dtH) {
    if (ST.balls < 1) ST.balls = Math.min(1, (Number(ST.balls) || 0) + dtH / clamp(Number(S.ballsRefill) || 6, 0.25, 72));
  }
  function ballsDrain(ruined) {
    const lvl2 = ballsLevel();
    if (S.ballsOn) ST.balls = clamp(lvl2 * (ruined ? 0.6 : 0.15), 0, 1);
    return lvl2;
  }
  var ballsEta = () => {
    const left3 = 1 - ballsLevel();
    return left3 <= 0.01 ? 0 : left3 * clamp(Number(S.ballsRefill) || 6, 0.25, 72) * HOUR;
  };
  var asked = {};
  function finishPrompt(target, pen) {
    if (!S.finishAsk || !pen || !pen.cum || nextFinish) return;
    const A = arousal();
    if (!A || Number(A.Progress) < 80) return;
    if (now() - (asked[target] || 0) < 3 * MIN) return;
    asked[target] = now();
    try {
      if (typeof W.ChatRoomSendLocal !== "function" || W.CurrentScreen !== "ChatRoom") return;
      const d = document.createElement("div");
      d.style.cssText = "color:#e8a0c8";
      d.textContent = "💦 You're close, inside " + nameOf(target) + ". Where does it go? ";
      const opts = [["in", "Inside"], ["plug", "Inside + plug them"], ["face", "Face"], ["chest", "Chest"], [pen.hole === "butt" ? "back" : "tummy", pen.hole === "butt" ? "Back" : "Belly"]];
      for (const [v, l] of opts) {
        const b = document.createElement("button");
        b.textContent = l;
        b.setAttribute("data-pm-finish", v);
        b.setAttribute("data-pm-t", String(target));
        b.style.cssText = "margin:2px 4px 0 0;font:inherit;font-size:12px;cursor:pointer;border-radius:6px;border:1px solid #7a4a6b;background:#33232f;color:#f6dbe9;padding:1px 8px";
        d.appendChild(b);
      }
      W.ChatRoomSendLocal(d.outerHTML);
    } catch (e) {
    }
  }
  function finishPick(v) {
    if (v === "in") setNextFinish({ mode: "in" });
    else if (v === "plug") setNextFinish({ mode: "in", plug: true });
    else if (["face", "chest", "tummy", "back", "thighs", "hair", "forehead"].includes(v)) setNextFinish({ mode: "on", area: v });
    else return false;
    local(nextFinish.mode === "in" ? "Staying in" + (nextFinish.plug ? " and plugging them after" : "") + "." : "Pulling out onto their " + areaWord(v) + ".");
    return true;
  }
  var finishClick = false;
  function finishClicks() {
    if (finishClick) return;
    finishClick = true;
    document.addEventListener("click", (e) => {
      const b = e.target && e.target.closest ? e.target.closest("[data-pm-finish]") : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (finishPick(b.getAttribute("data-pm-finish"))) b.parentElement && b.parentElement.querySelectorAll("button").forEach((x) => {
        x.disabled = true;
        x.style.opacity = x === b ? "1" : ".4";
      });
    }, true);
  }
  var sealed = (hole) => !!(ST.seal && ST.seal[hole] && ST.seal[hole].until > now());
  function sealHole(hole, by) {
    if (hole !== "vulva" && hole !== "butt") return false;
    ST.seal[hole] = { until: now() + clamp(Number(S.sealMin) || 20, 1, 1440) * MIN, by: nameOf(by) };
    return true;
  }
  function unseal(hole) {
    for (const h of hole ? [hole] : ["vulva", "butt"]) delete ST.seal[h];
  }
  function sealTick() {
    for (const h of Object.keys(ST.seal || {})) if (!(ST.seal[h].until > now())) delete ST.seal[h];
  }
  Object.assign(LINES, {
    sore_butt: ["{n} shifts gingerly; {his} ass is getting sore.", "{n}'s ass throbs, tender from all the use.", "A dull throb keeps {n}'s ass in {his} thoughts, however far {his} mind wanders.", "{n} rolls {his} hips carefully; the soreness is a heavy, persistent ache."],
    sore_butt_bad: ["{n}'s ass is raw and aching; even sitting hurts now.", "{n} winces at every movement, {his} ass well and truly sore.", "{n} cannot find a comfortable position; the raw soreness makes even small movements a mistake.", "Every shift sends a fresh flare of pain through {n}'s well-used ass."],
    sore_vulva: ["{n}'s pussy is starting to feel tender and swollen.", "{n} presses {his} thighs together; {his} pussy is getting sore.", "A tender, swollen heat settles between {n}'s thighs, impossible to ignore.", "{n} keeps checking; the soreness is still there, soft and demanding."],
    sore_vulva_bad: ["{n}'s pussy is swollen and aching, used raw.", "{n} whimpers; {his} pussy is so sore it throbs.", "{n}'s pussy throbs with a raw, overused heat; even sitting down is a negotiation.", "Every little touch finds {n}'s swollen pussy already flinching away."],
    sore_throat: ["{n}'s voice has gone hoarse, {his} throat sore.", "{n} swallows carefully, {his} throat tender.", "{n}'s voice comes out rough and cautious; the throat is sore from all that work.", "A careful swallow makes {n} wince; the raw scratch is still there."],
    sore_throat_bad: ["{n} can barely talk, {his} throat raw and aching.", "{n} coughs, throat fucked raw.", "{n} can barely whisper; the throat is scraped raw and protesting loudly.", "Every swallow is a small punishment; {n}'s ruined throat aches with it."],
    sore_cheeks: ["{n}'s ass cheeks are pink and stinging.", "{n} rubs {his} warm, stinging ass.", "A warm sting spreads across {n}'s cheeks, pink and sensitive.", "{n} shifts, then shifts again; the stinging cheeks refuse to settle."],
    sore_cheeks_bad: ["{n}'s ass is glowing red and covered in handprints.", "{n} can't sit still, {his} ass burning from the spanking.", "{n}'s cheeks burn red and hot, the handprints raised like a map.", "Even air moving across {n}'s sore cheeks stings."],
    sore_idle_butt: ["{n} shifts carefully, {his} sore ass still throbbing.", "{n} winces as {he} sits down, {his} ass tender.", "{n} stands too slow, {his} sore ass reminding {him} of every thrust.", "Every shift of {n}'s weight keeps {his} worked-over ass aching.", "{n} eases down carefully, wincing at the stretch across {his} sore ass."],
    sore_idle_vulva: ["{n} squirms, {his} well-used pussy still swollen and sore.", "{n} walks a little bow-legged, pussy aching.", "{n} keeps pressing {his} thighs together; the swollen ache won't settle.", "A tender, warm heaviness keeps pulling {n}'s attention between {his} thighs.", "{n} moves slow and careful, {his} overworked pussy too sensitive to ignore."],
    sore_idle_throat: ["{n} clears {his} sore throat, voice still rough.", "{n} sips some water for {his} aching throat.", "{n} wets {his} lips first; even that leaves the throat scraping.", "Every swallow is something {n} has to think about now.", "{n} keeps {his} voice low and rough, the rawness slow to fade."],
    sore_idle_cheeks: ["{n} rubs {his} red, stinging ass.", "{n}'s ass still burns, handprints fading slowly.", "{n} can't find a seat that doesn't press {his} stinging cheeks.", "The burn flares over {n}'s cheeks with every careful move.", "{n} reaches back hesitantly, then hisses at the sting of {his} own touch."],
    react_tender: ["{n} winces as the repeated {act} leaves {his} {area} tender; {he} asks {t} to ease up.", "{n} takes a breath and shifts {his} {area}; the {act} is starting to catch up with {him}.", "A flinch escapes {n} with every {act}; {his} {area} is starting to complain about the treatment.", "{n} goes careful under the continued {act}, wincing at each new round."],
    react_sore: ["The {act} has left {n}'s {area} sore, and {he} asks {t} for a slower pace.", "{n} tries to keep going, but {his} {area} aches; {he} asks for a breather.", "The soreness in {n}'s {area} is impossible to ignore now, and the pace suffers for it.", "{n} leans away from the next {act}, wincing; even this much is rubbing sore nerves raw."],
    react_overwhelmed: ["That's enough for a moment: {n} asks {t} to pause while {his} {area} settles.", "{n} pulls back with a wince and clearly asks for a break from the {act}.", "{n} cannot take another round; the {act} has {his} {area} screaming for a break.", "A shaky, honest plea escapes {n}: hands off {his} {area}, at least for a minute."],
    fuckin_butt_tender: ["{n} tenses as {t} pushes into {his} tender ass; {he} asks {t} to take it slower.", "{n} bites {his} lip as {t} moves; {his} tender ass grips hard around it.", "A breathless warning escapes {n}: slow, or the soreness wins."],
    fuckin_butt_overwhelmed: ["{n} winces and asks {t} to stop for a moment; {his} ass needs a chance to settle.", "{n} presses {his} hands over {his} ass, unable to hide how much it hurts.", "Every thrust wrings a flinch out of {n}; {his} ass is done for the night."],
    fuckin_vulva_tender: ["{n}'s tender pussy tightens as {t} moves; {he} asks for a gentler pace.", "{n} goes still under {t}'s pace, wincing at the stretch; the tenderness shows all over {his} face.", "A soft, shaky breath escapes {n} as {t} moves; {his} swollen pussy aches with every shift."],
    fuckin_vulva_overwhelmed: ["{n} catches {t}'s arm and asks for a pause; {his} pussy is aching too much to continue comfortably.", "{n} cannot hide the flinch now; {his} raw pussy clamps around {t} on instinct alone.", "Tears gather at {n}'s eyes as the pace continues; {his} pussy is past tender and into hurt."],
    fuckin_stomach_tender: ["{n} coughs between breaths as {t} moves; {he} asks {t} to slow down for {his} sore throat.", "{n} coughs, hand at {his} throat; the raw scratch makes every thrust harder to take.", "A hoarse, broken sound escapes {n} as {t} keeps that pace."],
    fuckin_stomach_overwhelmed: ["{n} pulls back, throat raw, and asks {t} to pause so {he} can catch {his} breath.", "{n} turns {his} head away with a whine; the raw throat cannot take another round.", "{n}'s coughing turns helpless; the wrecked throat is done for the night."],
    plug_after: ["{n} pulls out and pushes a plug into {t}'s {hole} before a drop can escape.", "{n} slides a plug into {t}'s freshly filled {hole}, sealing every drop inside.", "{n} keeps {t} full, working a plug into {t_his} dripping {hole}.", "Before {t} can leak, {n} plugs {t_his} {hole} shut."]
  });

  // src/advanced/21-desire.js
  var DESIRE_NAME = ["Calm", "Warm", "Needy", "Desperate", "Frantic"];
  var D_LINES = {
    // ── ambient wanting: want_[cock|pussy|cage|belt]_[tier 1-4] ──
    want_cock_1: ["{n} fidgets, a low warmth settling in that keeps pulling {his} thoughts away.", "{n} catches {himself} staring at nothing, lost in a pleasant, restless heat.", "A slow flush creeps up {n}'s neck as {his} mind wanders somewhere warm.", "{n} shifts {his} weight and bites {his} lip, a little distracted."],
    want_cock_2: ["{n} can't sit still, shifting around as the ache grows.", "{n} lets out a shaky breath, clearly needing more than this.", "Every brush of fabric makes {n} twitch; {his} body is getting impatient.", "{n} squirms, cheeks flushed, eyes flicking hopefully toward anyone nearby."],
    want_cock_3: ["{n} is trembling with need, breath coming in short, desperate bursts.", "{n} whines under {his} breath, so wound up that standing still is hard.", "{n} can barely string a thought together; every bit of {his} focus is on the ache.", "{n} rocks {his} hips helplessly, begging with {his} eyes for someone to take pity."],
    want_cock_4: ["{n} is frantic with need, shaking all over and begging for release.", "{n} gasps out a pleading whimper, completely unravelled by how badly {his} body wants to finish.", "{n} is a trembling mess, mindless with wanting, ready to promise anything for relief.", "Nothing exists for {n} except the need; {his} whole body is strung tight and aching."],
    want_pussy_1: ["{n} presses {his} thighs together, a warm flush spreading as {his} thoughts wander.", "{n} shifts restlessly, a soft heat building low in {his} belly.", "{n} traces absent circles on {his} thigh, cheeks pink.", "{n} sighs, distracted by a gentle, growing warmth."],
    want_pussy_2: ["{n} rocks {his} hips slightly, squeezing {his} thighs together, wanting far more than this.", "{n} is visibly flustered, the ache between {his} legs impossible to ignore.", "{n} lets out a restless sigh, every shift of {his} clothes a tease.", "{n} fans {himself}, flushed and fidgety."],
    want_pussy_3: ["{n}'s thighs tremble as {n} shifts, need coiling tight and low.", "{n} whimpers softly, so wound up that {his} whole body feels sensitive.", "{n} is breathless and flushed, hungry for any touch at all.", "{n} grinds {his} thighs together, whining, desperate for attention."],
    want_pussy_4: ["{n} is shaking with need, pleading for someone, anyone, to touch {him}.", "{n} is overwhelmed, trembling and teary, so on edge that {his} whole body aches.", "{n} sobs out a begging whimper, completely lost to the need.", "{n} writhes in place, so desperate that nothing else exists."],
    want_cage_1: ["{n} tugs at {his} chastity, suddenly aware of the cage keeping everything locked away.", "{n} shifts, very aware of how snug and unyielding {his} cage is.", "{n} gives {his} cage a small, absent-minded adjustment, a flush rising.", "The cage reminds {n} with every movement that nothing is allowed to happen."],
    want_cage_2: ["{n} squirms in {his} cage, every flutter of excitement turning into a frustrated ache.", "{n} presses against the steel and sighs; there's nowhere for this feeling to go.", "Each time {n}'s thoughts drift, the cage makes the point: no relief, not yet.", "{n} flushes as {his} cage grows uncomfortably snug, {his} body wanting more than the steel allows."],
    want_cage_3: ["{n} whimpers, hips shifting against the unforgiving cage, desperate for relief that stays out of reach.", "{n} claws at the edge of {his} chastity, shaking, so wound up it hurts.", "{n} begs under {his} breath for the key, every second in the cage stretching longer.", "The cage has {n} trembling and teary-eyed, a frustrated whimper escaping with each breath."],
    want_cage_4: ["{n} sobs out a pleading whimper, completely undone by the cage and the ache behind it.", "{n} is wrecked with frustration, shaking in {his} chastity, ready to beg anyone who'll listen.", "{n} can think of nothing but the key, whispering please, please, please into the air.", "Locked tight and shaking, {n} is a desperate, whining mess, utterly at the mercy of {his} cage."],
    want_belt_1: ["{n} fidgets with {his} chastity belt, the steel a constant, teasing reminder.", "{n} shifts in {his} belt, a little flushed at how firmly it holds everything in place.", "The belt's cool steel makes {n} very aware of what {his} body is wishing for.", "{n} smooths {his} hands over the belt, distracted and a bit breathless."],
    want_belt_2: ["{n} squirms in {his} belt, thighs pressing together to no effect.", "{n} lets out a frustrated little huff; the belt won't give {him} an inch.", "{n} rocks {his} hips against the steel, wanting touch the belt refuses to allow.", "Heat pools under the locked belt, and {n} can do nothing but fidget."],
    want_belt_3: ["{n} whines, tugging uselessly at {his} belt, the need growing unbearable.", "{n} presses {his} palms to the steel, trembling, wishing it would simply disappear.", "{n}'s breath hitches with every shift; the belt keeps all that heat locked in.", "{n} pleads quietly to nobody, shaking in {his} belt and unable to get any relief."],
    want_belt_4: ["{n} is wrecked by {his} belt, shaking and desperate, begging for even a moment of mercy.", "{n} trembles from head to toe, the belt turning every thought into a pleading ache.", "{n} is past all pride now, whimpering for anyone with a key to take pity.", "Locked in and on the edge, {n} can only whimper and plead, unable to do anything for {himself}."],
    // ── how long you've been locked up: lock_[1-4] (1-4 h, 4-12 h, 12-48 h, 48 h+) ──
    lock_1: ["{n} has gotten used to the weight of the lock, but not to the way it keeps {him} on edge.", "An hour or two locked up, and {n} is already catching {himself} thinking about the key.", "{n} taps the lock idly; it's only just sinking in how long this could go.", "The novelty of the chastity is wearing off, replaced by a steady, simmering want."],
    lock_2: ["Hours in chastity have {n} restless and snappish, the want never quite leaving.", "{n} has been locked up so long that every little thing feels like a tease.", "{n} aches in {his} chastity, the day dragging on with that constant need underneath.", "The lock hasn't budged all day, and {n} is starting to bargain with {himself} for relief."],
    lock_3: ["{n} has lost count of the hours locked away, and {his} patience is long gone.", "Day after day in chastity has {n} trembling at the slightest thing, hopelessly pent up.", "{n} is so desperate after all this time locked up that even a stray thought makes {him} shiver.", "{n} is soft-voiced and shaky, worn thin by how long {his} chastity has gone on."],
    lock_4: ["{n} has been locked away so long that need has become {his} whole world.", "After days of denial, {n} is mindless with it, begging for release with every breath.", "Days locked up have {n} so sensitive that everything, even a breeze, feels unbearable.", "{n} is thoroughly broken down by the denial: desperate, dazed, and ready to promise anything."],
    // ── how long since you last came (not locked): wait_[1-3] (3-12 h, 12-36 h, 36 h+) ──
    wait_1: ["It's been a while, and {n} is beginning to feel it, a restless hum under {his} skin.", "{n} realizes how long it's been and shivers, the thought alone warming {him} up.", "{n} is getting a little needy, the hours since the last release catching up with {him}.", "A familiar ache settles in for {n}, a reminder it's been a while."],
    wait_2: ["{n} has been wound up for the better part of a day and it shows, every touch making {him} twitch.", "The longer {n} goes without release, the harder it is to think about anything else.", "{n} is jittery and flushed, so pent up that {his} whole body hums.", "{n} squirms, painfully aware it's been far too long since {his} last release."],
    wait_3: ["{n} has gone so long without release that {his} whole body is on a hair trigger.", "{n} is almost shaking, so pent up that concentrating is hopeless.", "Days without relief have {n} dazed, aching, and begging for anyone to help.", "{n} is overwhelmed by how long it's been, thighs trembling, mind completely fogged."],
    // ── after cumming again and again (2, 3, 4+ in the last hour) ──
    after_2: ["{n} is still catching {his} breath, so sensitive that every little touch makes {him} jump.", "{n} shivers in the afterglow, oversensitive and giggly from that second round.", "{n} melts, boneless and warm, still twitching from the last wave.", "{n} lets out a breathless laugh, flushed and a little dizzy."],
    after_3: ["{n} is trembling, overstimulated, every nerve raw after cumming again and again.", "{n} gasps at the faintest touch, too sensitive to handle more and not wanting it to stop either.", "{n} has gone a bit glassy-eyed, limbs shaking, thoroughly worn out and oversensitive.", "{n} squirms away from every touch, overwhelmed, yet hovering right at the edge again."],
    after_4: ["{n} is completely wrecked, a shivering, overstimulated mess that can barely speak.", "{n} is spent, dazed, and limp, twitching helplessly with every little aftershock.", "After so many, {n} is boneless and trembling, begging for a break and for more in the same breath.", "{n} has been pushed far past the limit, whimpering at every touch, utterly drained."],
    spent: ["{n} lies there in a daze, twitching with aftershocks.", "{n} breathes slowly, still tingling all over, utterly spent.", "{n} flops back, limbs heavy and warm, content in a worn-out haze.", "{n} gives a weak, blissful sigh, too tired to move."],
    // ── reactions to being touched ({t} = who): react_[tier], react_[cage|belt]_[tier] ──
    react_1: ["{n} shivers at {t}'s touch, a pleased little flush rising.", "{n} leans into {t}, breath catching.", "{n} bites {his} lip as {t} touches {him}, warm all over."],
    react_2: ["{n} squirms under {t}'s touch, eager for more.", "{n} lets out a needy little sound as {t} touches {him}.", "{n} arches into {t}, cheeks flushed, not even trying to hide the want."],
    react_3: ["{n} whimpers at {t}'s touch, trembling, so sensitive from the long wait.", "{n} clutches at {t}, begging with {his} eyes for more.", "Every touch from {t} makes {n} shake; {n} is so close to losing it."],
    react_4: ["{n} cries out at {t}'s touch, wound so tight that it's almost too much.", "{n} sobs {t}'s name, shaking and begging, ready to fall apart at any moment.", "{n} clings to {t}, utterly desperate, pleading for release with every shaky breath."],
    react_cage_1: ["{n} gasps as {t} touches {him}, the cage making every sensation feel trapped.", "{n} shivers under {t}'s hands, very aware of the steel keeping it all contained.", "{n} flushes at {t}'s touch, the cage turning every tingle into a tease.", "{n} bites {his} lip as {t} touches {him}, the cage allowing only so much."],
    react_cage_2: ["{n} whines as {t} teases {him}, the cage allowing nothing but frustration.", "{n} squirms under {t}'s touch, pressed hopelessly against the steel.", "{n} lets out a frustrated sigh as {t} touches {him}; the cage swallows every bit of it.", "{n} shifts under {t}'s hands, the steel pinching with every twitch."],
    react_cage_3: ["{n} whimpers, shaking in {his} cage as {t}'s touch winds {him} higher with nowhere to go.", "{n} begs {t} for mercy, locked up tight and trembling.", "{n} whines {t}'s name, hips jerking against the cage, nowhere for the feeling to go.", "{n} trembles under {t}'s touch, each caress winding {him} tighter inside the cage."],
    react_cage_4: ["{n} sobs and pleads for the key as {t}'s touch pushes {him} to the edge of madness.", "{n} is a shaking, desperate mess in {his} cage, every touch from {t} pure torture.", "{n} begs {t} for the key, shaking so hard the cage rattles.", "{n} is a sobbing, helpless wreck in {his} cage, {t}'s touch pushing {him} past all reason."],
    react_belt_1: ["{n} shivers at {t}'s touch, aware of the steel keeping everything out of reach.", "{n} flushes as {t} touches {him}, the belt a firm reminder of the rules.", "{n} sighs at {t}'s touch, the belt turning every tingle into a tease.", "{n} fidgets under {t}'s hands, very aware of the steel in the way."],
    react_belt_2: ["{n} squirms as {t} touches {him}, the belt making it all tantalizingly out of reach.", "{n} huffs and wriggles under {t}'s hands, frustrated by the belt.", "{n} presses into {t}'s touch, the belt giving {him} nothing but frustration.", "{n} lets out a needy whimper as {t} teases {him}, the belt in the way of everything."],
    react_belt_3: ["{n} whines, pressing into {t}'s hands, desperate against the unyielding belt.", "{n} shakes as {t} teases {him}, begging with every breath for the belt to come off.", "{n} clutches at {t}, trembling, the belt keeping every bit of relief out of reach.", "{n} whimpers {t}'s name, grinding against the steel, wishing it would just disappear."],
    react_belt_4: ["{n} pleads with {t}, trembling and wrecked, begging for the belt to come off.", "{n} is shaking and tearful under {t}'s touch, utterly at the mercy of {his} belt.", "{n} sobs and clings to {t}, begging for the key with every shaky breath.", "{n} is frantic under {t}'s hands, the belt turning every touch into sweet torture."],
    // soft touches react even when calm: headpats, kisses and hugs (tier 0-4)
    react_pat_0: ["{n} smiles and leans into {t}'s hand, content.", "{n} closes {his} eyes and hums happily at the headpats.", "{n} beams, soaking up the attention from {t}."],
    react_belly_0: ["{n} relaxes under {t}'s warm hand, content with the gentle belly rub.", "{n} gives a happy sigh and settles into {t}'s soothing touch.", "{n} smiles as {t} rubs slow, comforting circles."],
    react_tickle_0: ["{n} bursts into easy giggles as {t} finds a ticklish spot.", "{n} squirms away with a playful laugh, then edges back toward {t}.", "{n} laughs and tries to catch {t}'s hand before the next tickle."],
    react_foot_0: ["{n} relaxes as {t} gives {his} foot a gentle, soothing massage.", "{n} wiggles {his} toes and smiles at {t}'s careful attention.", "{n} lets out a content sigh as {t} rubs away the tension."],
    react_pat_1: ["{n} melts a little under {t}'s head pats, cheeks warming.", "{n} leans into {t}'s palm, a soft, flustered sound escaping.", "{n} is pleasantly flushed by the gentle pats, a bit too warm."],
    react_pat_2: ["{n} squirms at {t}'s headpats, so on edge that even this feels like too much.", "{n} lets out a needy sigh and nuzzles into {t}'s hand, wanting far more.", "{n} blushes hard under the pats, clearly craving something else entirely."],
    react_pat_3: ["{n} trembles under {t}'s hand; even a headpat sends a shiver through {him}.", "{n} whimpers into {t}'s palm, so wound up that gentle pats feel torturous.", "{n} leans into {t}'s hand with a desperate little whine, begging to be touched properly."],
    react_pat_4: ["{n} nearly breaks down at {t}'s headpats, shaking, desperate for anything more.", "{n} clings to {t}'s hand, whimpering, so wound up that even this much affection is overwhelming.", "{n} dissolves under the headpats, a pleading, shivering mess."],
    react_kiss_0: ["{n} smiles into {t}'s kiss, warm and content.", "{n} kisses {t} back, soft and unhurried.", "{n} hums happily against {t}'s lips."],
    react_kiss_1: ["{n} melts into {t}'s kiss, a flush creeping up {his} cheeks.", "{n} sighs against {t}'s lips, a little breathless.", "{n} kisses {t} back with a shy, warm eagerness."],
    react_kiss_2: ["{n} kisses {t} hungrily, clearly wanting much more than a kiss.", "{n} whimpers into {t}'s mouth, clinging closer.", "{n} presses against {t}, the kiss turning needy and unhurried no more."],
    react_kiss_3: ["{n} trembles into {t}'s kiss, so wound up that it's almost too much.", "{n} gasps against {t}'s lips, pleading without words.", "{n} kisses {t} desperately, hands shaking, aching for more."],
    react_kiss_4: ["{n} comes apart in {t}'s kiss, shaking and desperate for more.", "{n} clings to {t}, sobbing a needy breath between kisses.", "{n} melts completely against {t}, a pleading, trembling mess."],
    react_hug_0: ["{n} sinks into {t}'s hug with a happy sigh.", "{n} hugs {t} back, content and warm.", "{n} nuzzles into {t}'s shoulder, smiling."],
    react_hug_1: ["{n} melts into {t}'s arms, cheeks warming.", "{n} holds on to {t} a little longer than usual, flushed.", "{n} leans into the hug, breath catching softly."],
    react_hug_2: ["{n} presses close to {t}, squirming, wanting a lot more than a hug.", "{n} clings to {t}, a restless sigh escaping.", "{n} burrows into {t}'s arms, flushed and fidgety."],
    react_hug_3: ["{n} trembles in {t}'s arms, so wound up that even a hug feels like too much.", "{n} whimpers against {t}'s shoulder, holding on tight.", "{n} shakes in the hug, begging quietly to be touched properly."],
    react_hug_4: ["{n} nearly collapses into {t}'s arms, shaking and desperate.", "{n} clings to {t}, sobbing a needy breath into {t_his} shoulder.", "{n} dissolves into the hug, a trembling, pleading mess."],
    // sex acts: react_[oral|pen|spank]_[tier 1-4]
    react_oral_1: ["{n} sighs happily as {t}'s mouth gets to work, warm and relaxed.", "{n} lets out a soft breath as {t} focuses on {him}, relaxed and warm.", "{n} settles back with a pleased hum under {t}'s attention."],
    react_oral_2: ["{n} squirms and whimpers as {t} teases {him} with {t_his} mouth, hips shifting eagerly.", "{n} gasps, fingers curling, trying not to rush {t}.", "{n} lets out a needy moan, hips rolling toward {t}'s mouth."],
    react_oral_3: ["{n} shakes as {t}'s mouth works {him}, so sensitive that every flick is torture and bliss.", "{n} whines {t}'s name, thighs trembling, begging {t_him} not to stop.", "{n} grips the nearest thing and cries out, so close it hurts."],
    react_oral_4: ["{n} is shaking apart under {t}'s mouth, begging, nearly sobbing, so close that everything blurs.", "{n} cries out, gripping anything in reach, completely lost to {t}'s attention.", "{n} babbles pleas to {t}, wound so tight that one more touch could end it."],
    react_pen_1: ["{n} sighs and sinks into the rhythm with {t}, warm and willing.", "{n} lets out a low, content breath as {t} sets the pace.", "{n} moves along with {t}, flushed and relaxed."],
    react_pen_2: ["{n} gasps, moving along with {t}, wanting more with every motion.", "{n} shifts eagerly with {t}, breath coming a little faster.", "{n} clings to {t}, a needy whimper escaping with every move."],
    react_pen_3: ["{n} cries out, trembling, every movement from {t} pushing {him} higher.", "{n} whines breathlessly, gripping {t} as the pace builds.", "{n} shakes with every motion, so sensitive it's almost too much."],
    react_pen_4: ["{n} is shaking and breathless, so desperate that {t} has {him} hanging by a thread.", "{n} gasps and trembles, barely holding onto {himself} as {t} pushes {him} right to the edge.", "{n} sobs {t}'s name, wound up so tight that {his} whole body is begging."],
    react_spank_1: ["{n} yelps and flushes at {t}'s spanking, not entirely displeased.", "{n} squirms a little at the sting from {t}, cheeks warming.", "{n} bites {his} lip at the smack, a flush spreading."],
    react_spank_2: ["{n} squirms under {t}'s hand, wiggling for more despite the sting.", "{n} gasps softly, shifting {his} hips right back into {t}'s hand.", "{n} whines at the smack, eager and flushed."],
    react_spank_3: ["{n} whimpers at each smack from {t}, the sting blurring into a need that makes {him} shake.", "{n} shivers and whines, caught between the sting and how badly {his} body wants more.", "{n} cries out at each smack, tears pricking, trembling for more."],
    react_spank_4: ["{n} is a quivering mess under {t}'s hand, begging for more through tears and gasps.", "{n} sobs and shivers with every strike from {t}, completely overwhelmed.", "{n} is wrecked by the spanking, pleading and shaking, needing so much more."],
    // Extra action reactions: these are gated by the same wearer consent path and cooldown as the core reactions.
    react_hand_1: ["{n} catches {t}'s hand and leans into the touch, cheeks warm.", "{n} gives a small, pleased shiver as {t}'s hand wanders.", "{n} relaxes into {t}'s touch, a quiet smile crossing {his} face."],
    react_hand_2: ["{n} squirms at {t}'s hand, then edges closer for more.", "{n} lets out a breathy little sound as {t} keeps touching {him}.", "{n}'s breath hitches; that hand is making it hard to think."],
    react_hand_3: ["{n} trembles under {t}'s hand, suddenly sensitive everywhere.", "{n} grips {t}'s wrist, asking for more without quite finding the words.", "{n} squirms and gasps, struggling to keep still for {t}."],
    react_hand_4: ["{n} clings to {t}, shaking as every touch lands too intensely.", "{n} can only whimper as {t}'s hand keeps {him} on edge.", "{n} presses close to {t}, overwhelmed and begging for relief."],
    react_fingers_1: ["{n} tenses for a moment, then slowly relaxes around {t}'s touch.", "{n} gives a quiet, surprised gasp as {t} explores carefully.", "{n} watches {t} closely, then nods for {t} to continue."],
    react_fingers_2: ["{n} squirms and catches {t}'s shoulder, wanting the touch to continue.", "{n} gasps at {t}'s fingers, hips shifting restlessly.", "{n} tries to stay still, but keeps leaning into {t}."],
    react_fingers_3: ["{n} shudders at each movement, breath breaking into needy little gasps.", "{n} clutches {t}, trembling as the sensation builds.", "{n} lets out a shaky whine, too sensitive to hide how much {t} affects {him}."],
    react_fingers_4: ["{n} shakes in {t}'s arms, overwhelmed by every careful movement.", "{n} can barely speak, only clinging to {t} and pleading for release.", "{n} trembles hard, caught between wanting more and needing a moment."],
    react_breasts_1: ["{n} leans into {t}'s hands, enjoying the gentle attention.", "{n} blushes as {t} explores, a pleased hum escaping.", "{n} smiles shyly and lets {t} take {his} time."],
    react_breasts_2: ["{n} arches into {t}'s touch, breathing a little faster.", "{n} squirms as {t}'s hands linger, wanting them to stay.", "{n} gives a needy sigh and presses closer to {t}."],
    react_breasts_3: ["{n} shivers under {t}'s hands, every brush sending a flutter through {him}.", "{n} gasps and clutches {t}, flushed and trembling.", "{n} tries to hold still, but {t}'s touch keeps drawing a soft whimper."],
    react_breasts_4: ["{n} trembles against {t}, breathless and overwhelmed by the attention.", "{n} clings to {t}, shaking as every touch turns overwhelming.", "{n} is left quivering in {t}'s hands, desperate for a pause or more."],
    react_nipples_1: ["{n} gives a small, startled gasp at {t}'s touch, then relaxes.", "{n} flushes and lets {t} explore gently.", "{n} shivers at the attention and leans toward {t}."],
    react_nipples_2: ["{n} squirms as {t} keeps teasing, a breathless laugh escaping.", "{n} gasps and arches into {t}'s hand.", "{n} presses closer, visibly affected by {t}'s attention."],
    react_nipples_3: ["{n} trembles and catches {t}'s arm, breath catching at each touch.", "{n} whimpers softly, flushed and unusually sensitive.", "{n} shudders under {t}'s attention, unable to keep still."],
    react_nipples_4: ["{n} shakes against {t}, every little touch hitting far too hard.", "{n} clings to {t}, caught in a breathless, trembling haze.", "{n} gasps for a moment to breathe, then pulls {t} close again."],
    react_belly_1: ["{n} relaxes as {t} rubs {his} belly, warm and content.", "{n} gives a happy sigh and settles under {t}'s hand.", "{n} leans into the slow, soothing circles."],
    react_belly_2: ["{n} squirms as {t} rubs {his} belly, smiling at the attention.", "{n} giggles and shifts under {t}'s wandering hand.", "{n} catches {t}'s hand and keeps it resting on {his} tummy."],
    react_belly_3: ["{n} shivers at {t}'s touch, suddenly aware of every slow circle.", "{n} lets out a needy little sigh and presses into {t}'s palm.", "{n} trembles softly, the gentle rub feeling surprisingly intense."],
    react_belly_4: ["{n} holds {t}'s hand in place, overwhelmed but unwilling to let go.", "{n} trembles under the gentle touch, needing a moment to collect {himself}.", "{n} curls toward {t}, breathless from a simple, soothing rub."],
    react_tickle_1: ["{n} giggles and squirms away from {t}'s tickling fingers.", "{n} catches {t}'s hand, laughing and trying to guess the next spot.", "{n} kicks lightly and laughs as {t} finds a ticklish place."],
    react_tickle_2: ["{n} twists and laughs, trying to escape {t}'s playful fingers.", "{n} squeals and grabs {t}, still giggling too hard to protest coherently.", "{n} squirms helplessly, laughter breaking into breathless gasps."],
    react_tickle_3: ["{n} laughs until {his} sides ache, then begs {t} for a tiny pause.", "{n} twists away from {t}, breathless and helpless with laughter.", "{n} gasps between giggles, trying to catch {t}'s hands."],
    react_tickle_4: ["{n} is laughing and shaking, finally catching {t}'s hands to ask for a breather.", "{n} curls up against {t}, breathless from the tickling.", "{n} clings to {t}, still giggling as {his} body tries to settle."],
    react_foot_1: ["{n} relaxes as {t} warms {his} foot between gentle hands.", "{n} wiggles {his} toes and smiles at {t}'s attention.", "{n} gives a pleased sigh as {t} massages {his} foot."],
    react_foot_2: ["{n} squirms as {t} works along {his} sole, toes flexing.", "{n} laughs softly and tries not to pull {his} foot away.", "{n} shivers at the attention and lets {t} continue."],
    react_foot_3: ["{n} jolts as {t} finds a sensitive spot, then melts back into the massage.", "{n} squirms and grips {t}, breath catching at each stroke.", "{n} lets out a shaky laugh, foot twitching in {t}'s hands."],
    react_foot_4: ["{n} shakes with a breathless laugh, overwhelmed by {t}'s attention.", "{n} curls {his} toes and clings to {t}, needing a moment.", "{n} gasps and laughs, asking {t} to slow down before leaning back in."],
    react_step_1: ["{n} glances at {t}, then relaxes under the careful pressure.", "{n} braces {himself} and gives {t} a small nod to continue.", "{n} shifts to get comfortable beneath {t}'s steady foot."],
    react_step_2: ["{n} squirms under {t}'s weight, a surprised gasp escaping.", "{n} grips the nearest support and adjusts beneath {t}'s foot.", "{n} arches slightly, reacting to the firm pressure."],
    react_step_3: ["{n} winces and gasps, the pressure catching {him} off guard.", "{n} trembles beneath {t}, asking for a moment to adjust.", "{n} grips {t}'s ankle, breath shaky as the pressure builds."],
    react_step_4: ["{n} shakes beneath {t} and clearly needs a pause to catch {his} breath.", "{n} gasps and signals for {t} to ease up, still trembling.", "{n} clings to {t}, overwhelmed by the sustained pressure."],
    // Occasional extra ambient heat beats; ordinary desire timing stays unchanged.
    flare_cock: ["A sudden warmth curls through {n}, leaving {him} distracted and restless.", "{n} catches {himself} shifting, heat gathering low and hard to ignore.", "A stray thought sends a quick flush through {n}; {his} attention wanders again."],
    flare_pussy: ["A little rush of warmth rolls through {n}, bringing a restless shiver.", "{n}'s thoughts drift and a sudden flush follows, leaving {him} fidgety.", "A spark of heat catches {n} off guard, and {his} thighs press together."],
    flare_cage: ["A sudden wave of heat makes {n} acutely aware of the cage holding {him} in place.", "{n} shifts as a warm pulse meets the unyielding steel, frustration rising with it.", "A stray thought sends a shiver through {n}; the cage makes the feeling linger."],
    flare_belt: ["A sudden warmth spreads beneath {n}'s belt, leaving {him} restless.", "{n} shifts as heat gathers under the steel, the belt a firm reminder of the rules.", "A warm pulse catches {n} off guard, and the belt keeps {him} from doing much about it."]
  };
  for (const [k, v] of Object.entries(D_LINES)) more(k, v);
  more("want_cock_1", ["{n} hums some tune without noticing, the warmth underneath the hum slowly growing.", "{n} catches {himself} biting {his} lip, the day's thoughts all sliding toward warmer ones."]);
  more("want_cock_2", ["{n} is too warm and too still; the two do not agree for long.", "A slow pulse of need moves through {n}, and {he} goes quiet thinking about it."]);
  more("want_cock_3", ["{n} is shaking now, need outweighing reason every which way.", "Every breath {n} takes shivers; the ache has {his} whole body listening for someone to help."]);
  more("want_cock_4", ["{n} is beyond pretense, begging the air itself for relief.", "Need has {n} glowing and desperate, promises forming that {he} does not care who hears."]);
  more("want_pussy_1", ["A soft, warm restlessness settles in {n}, low and patient and impossible to ignore.", "{n} smooths {his} clothes with sudden, unnecessary care, flushed and aware of too much."]);
  more("want_pussy_2", ["{n} cannot settle; the warmth keeps building and {his} thoughts keep agreeing with it.", "A helpless little sound escapes {n}; {his} body has started asking loudly for attention."]);
  more("want_pussy_3", ["{n} is a live wire of need, every shift of {his} hips a small question with an eager answer.", "The hunger between {n}'s legs has {him} seeing in warm pulses, wanting badly."]);
  more("want_pussy_4", ["{n} is shaking, openly needing, past the point where hiding it would matter.", "One more touch and {n} knows {he} will come apart; until then {he} can only tremble and wait."]);
  more("want_cage_bound_1", ["With {his} hands bound behind {him}, {n} can do nothing but squirm; the cage stays exactly where the restraints put it.", "{n} shifts as far as the ropes allow, the cage grinding at exactly the wrong moments and nowhere {he} can reach to adjust it.", "Bound fast, {n} can only rock slowly and let the cage remind {him} of the rules, one helpless shift at a time.", "{n} leans toward {his} cage as far as the restraints allow, then stops; there is no angle that helps."]);
  more("want_cage_bound_2", ["The ache builds and {n} cannot scratch it, cannot adjust the cage, cannot even touch {himself}; all {he} can do is writhe.", "{n} bucks faintly against the restraints; the cage pinches at exactly the wrong moment and there is nowhere to put it.", "Every spasm of need finds the cage unyielding and {n}'s hands nowhere near it.", "Tied solid, {n} grits {his} teeth; the cage is a cruel joke {he} cannot reach."]);
  more("want_cage_bound_3", ["{n} whimpers and strains against the restraints, cage and ropes teasing at once.", "With nowhere to touch and nothing to ease the pressure, {n} shakes; the cage rubs raw where {he} cannot even check.", "{n} begs through the frustration, body arching toward a cage {his} bound hands cannot reach.", "Tight restraints and a tighter cage: {n} trembles, unable to do one single thing about it."]);
  more("want_cage_bound_4", ["{n} sobs against the restraints, shaking; cage and ropes both say no to everything {he} wants.", "Bound and locked, {n} comes apart, begging anyone nearby to deal with both locks at once.", "{n} cannot touch, cannot struggle free, cannot catch a breath; the cage has {him} exactly where it wants.", "Frantic under the restraints, {n} makes small, helpless sounds; the cage grinds with every shift {he} cannot control."]);
  more("want_belt_bound_1", ["{n} shifts in {his} belt, hands bound, the steel every bit as maddening and nowhere closer to giving.", "With {his} wrists tied, {n} can only rock against the belt and let the flush spread.", "{n} strains toward the belt for half a second, then remembers the ropes. It does not help.", "The belt sits firm and {n}'s hands are nowhere near it; {he} might as well be bolted in place."]);
  more("want_belt_bound_2", ["The want builds under the belt and {n} cannot grind back, cannot touch, cannot fix one thing.", "{n} whines softly, bucking a little against the restraints; the belt does not move.", "Every shift of {his} hips only presses new creases into the ropes; the belt offers no mercy.", "Bound hands, locked belt, and a body that keeps asking for a relief neither of them will give."]);
  more("want_belt_bound_3", ["{n} trembles in {his} belt, straining against the restraints with nowhere for it to go.", "{n} begs, small and shaky, aware that not one thing about {his} situation is under {his} control.", "The belt pinches with every desperate squirm; {n}'s bound hands dangle, useless.", "{n} shakes against the steel, ropes biting, need climbing, and nothing about it is fixable."]);
  more("want_belt_bound_4", ["{n} is wrecked in {his} belt, weeping and straining against restraints that only hold {him} tighter.", "Locked, bound and shaking, {n} can only beg — for the key, for the ropes, for mercy of some kind.", "{n} is past pretending: a trembling, bound mess, belt and ropes smug and unyielding.", "Every pleading breath makes the belt creak; {n}'s bound hands shake, and nothing changes."]);
  more("lock_1_bound", ["An hour or two locked up with {his} hands tied, and {n} is already learning how little {he} can do about it.", "The lock is new; the restraints are not forgiving. {n} keeps forgetting {his} hands are not free.", "A couple of hours in, {n} starts to reach for the lock and stops. The ropes win that one.", "The novelty has not worn off, but {n} cannot even tap the lock to feel it; it just hangs there, out of reach."]);
  more("want_pussy_bound_2", ["{n} squirms, thighs pressing together, hands hopelessly bound out of reach of any relief.", "The ache between {n}'s legs grows and {he} cannot fan, cannot touch, cannot so much as scratch; {he} just glares at {his} wrists.", "{n} bites {his} lip; the warmth keeps building with nowhere for it to go."]);
  more("react_1", ["{n} leans into {t}'s touch, a pleased little sound escaping.", "Everywhere {t} lands, {n} warms a shade more, eyes drifting shut.", "{n} melts under {t}'s hand, a slow shiver running the whole length of {him}."]);
  more("react_2", ["{n} cannot settle under {t}'s hands, hips rolling with a mind of {his} own.", "A breathless little whine escapes {n} as {t} keeps {him} waiting.", "{n} goes eager and fidgety, chasing every place {t} touches not to stop."]);
  more("react_3", ["{n} trembles wherever {t} lands, wound so tight that even this is almost too much.", "Each touch from {t} stacks on the last; {n} shakes, breath coming in short, desperate pulls."]);
  more("react_4", ["{n} comes apart at the slightest touch, sobbing and shaking, already past the edge.", "There is nothing left in {n} but need; {t}'s touch wrings broken pleas out of {him}."]);
  more("react_cage_1", ["{n} flushes under {t}'s touch, every tingle trapped along with the ache inside the cage.", "{n} leans in as far as the steel allows, chasing the warmth {t} offers."]);
  more("react_cage_2", ["{n} whines and rocks toward {t}'s hands, the cage refusing to give an inch.", "Each touch builds and stays built; {n} shivers in the cage with nowhere for it to go."]);
  more("react_cage_3", ["{n} jerks {his} hips against the bars, begging in words that never quite arrive.", "{n} trembles, steel and need alike, every caress from {t} winding the spring tighter."]);
  more("react_cage_4", ["{n} sobs against the cage, pleading through every breath as {t}'s touch pushes past all reason.", "Locked, rattling, wrecked: {n} can only shake and beg while {t} keeps {him} right at the edge."]);
  more("react_belt_1", ["{n} sighs under {t}'s hands, aware of the belt and of exactly how little it gives.", "{n} goes pliant and warm, the steel a firm, humbling counterpoint to the touch."]);
  more("react_belt_2", ["{n} squirms toward {t}, the belt teasing with how close relief looks and never being.", "A needy little sound escapes {n}; the belt keeps its rules while {t}'s hands keep asking."]);
  more("react_belt_3", ["{n} presses into {t}'s touch, trembling, the belt an unmovable wall between {him} and mercy.", "Every stroke of {t}'s hand winds {n} tighter against the unyielding steel."]);
  more("react_belt_4", ["{n} is shaking and pleading, belt and rules equally indifferent to {his} need.", "Tears and desperate sounds: {n} comes apart under {t}'s hands with the belt still smugly locked."]);
  more("react_pat_0", ["{n} hums softly under the pats, shoulders melting.", "{n} nuzzles {t}'s palm, eyes drifting shut, completely content."]);
  more("react_pat_1", ["{n} goes pink under {t}'s palm, the pats landing straight to {his} heart.", "{n} leans hard into the hand, a happy little sigh escaping."]);
  more("react_pat_2", ["{n} squirms, half hiding and half leaning in, the pats asking for more than hands can give.", "{n} melts under {t}'s palm, a restless, flushed sigh following it."]);
  more("react_pat_3", ["{n} shivers under the gentle pats, so tight with need that kindness nearly breaks {him}.", "A shaky breath escapes {n}; even headpats send a jolt straight through."]);
  more("react_pat_4", ["{n} dissolves at {t}'s palm, tears and trembles, needing everything and nothing at once.", "{n} clings to the hand that pats, shaking, unable to say any of it properly."]);
  more("react_kiss_0", ["{n} smiles against {t}'s lips, warm and slow.", "{n} tilts into the kiss, content in a way that is hard to hide."]);
  more("react_kiss_1", ["{n} goes breathless at the kiss, hands finding {t}'s shoulders.", "A soft, flustered sigh is all {n} manages as the kiss breaks."]);
  more("react_kiss_2", ["{n} kisses {t} back with no subtlety at all, already wanting more.", "{n} clings to the kiss, hips shifting, warmth building everywhere."]);
  more("react_kiss_3", ["{n} trembles against {t}'s mouth, the kiss turning into something close to desperate.", "A broken little gasp escapes {n} mid-kiss, shaking, so close to the edge already."]);
  more("react_kiss_4", ["{n} pours into the kiss, trembling, pleading without a single word.", "The kiss tips {n} over into tears and shaking; nothing else matters now."]);
  more("react_hug_0", ["{n} wraps {t} up in a hug, happy and boneless.", "{n} rests {his} chin on {t}'s shoulder, sighing contentedly."]);
  more("react_hug_1", ["{n} holds the hug a beat too long, flushed and not apologizing.", "{n} burrows into {t}'s neck, a happy, flustered hum in {his} chest."]);
  more("react_hug_2", ["{n} clings and squirms, the hug nowhere near enough for how {his} body feels.", "{n} presses close and does not let go, a restless heat radiating off {him}."]);
  more("react_hug_3", ["{n} shakes in the hug, wound so tight that comfort is almost too much.", "A muffled, needy whine escapes {n} into {t}'s shoulder."]);
  more("react_hug_4", ["{n} collapses into the hug, sobbing, clutching like the arms are the only solid thing left.", "{n} trembles against {t}, pleading softly into {t_his} shoulder, undone."]);
  more("react_belly_0", ["{n} sighs as {t}'s hand circles {his} belly, all the tension draining out.", "{n} goes pliant under the rub, a happy, drowsy sound in {his} throat."]);
  more("react_belly_1", ["{n} smiles at {t}'s warm palm, belly soft and content under it.", "{n} leans into the rub, chasing the circles with a slow roll of {his} hips."]);
  more("react_belly_2", ["{n} giggles softly as {t}'s hand wanders, squirming just a little.", "{n} catches at the touch, not to stop it, only because it aches to be continued."]);
  more("react_belly_3", ["{n} shivers at every slow circle, suddenly aware of how good the rub feels.", "A needy sigh escapes {n}; the simple rub is turning into too much."]);
  more("react_belly_4", ["{n} trembles under {t}'s hand, overwhelmed by gentleness, unable to ask for it to stop.", "{n} curls toward the warmth, breathless from a handful of soothing circles."]);
  more("react_tickle_0", ["{n} squeals and squirms, the tickle catching {him} completely off guard.", "{n} dissolves into giggles, trying and failing to keep still."]);
  more("react_tickle_1", ["{n} wriggles from the tickling, laughing, already half-surrendering.", "A bright, helpless giggle escapes {n} as {t}'s fingers find the spot again."]);
  more("react_tickle_2", ["{n} squirms hard, laughter breaking into gasps, nowhere to escape to.", "{n} twists and giggles, begging between breathless bursts for mercy that never comes."]);
  more("react_tickle_3", ["{n} laughs until {his} sides ache, squirming helplessly under {t}'s fingers.", "Tears of laughter shine on {n}'s cheeks; the tickle has {him} entirely wrecked."]);
  more("react_tickle_4", ["{n} collapses into giggles and trembling, finally still only when {t} pauses.", "Breathless and squirming, {n} cannot string a single word together."]);
  more("react_foot_0", ["{n} sighs as {t}'s thumbs work along {his} sole.", "{n} wiggles {his} toes, loosening under the slow, careful massage."]);
  more("react_foot_1", ["{n} melts into the foot massage, toes curling, pleased.", "A contented hum escapes {n} as {t} kneads the ache out of {his} arch."]);
  more("react_foot_2", ["{n} squirms, laughing softly, far more sensitive down there than expected.", "{n} bites {his} lip as the massage finds that spot and keeps it."]);
  more("react_foot_3", ["{n} jolts and shivers at every stroke, the footplay running straight on {his} nerves.", "A shaky, breathless laugh escapes {n}; too sensitive, and not wanting it to stop."]);
  more("react_foot_4", ["{n} curls {his} toes and trembles, overwhelmed by the attention on {his} feet.", "{n} gasps and laughs, pleading for a pause that {t} may or may not grant."]);
  more("react_oral_1", ["{n} goes loose and warm under {t}'s mouth, already half-melted.", "A pleased hum starts in {n}'s chest as {t} settles in to work."]);
  more("react_oral_2", ["{n} writhes, hips lifting to meet {t}'s mouth, breath coming faster.", "{n}'s fingers find {t_his} hair, holding on through a growing, needy tremble."]);
  more("react_oral_3", ["{n} shakes, every flick of {t}'s tongue landing like a spark on a raw wire.", "A broken whine escapes {n}; {t}'s mouth has {him} right at the edge and climbing."]);
  more("react_oral_4", ["{n} sobs and shakes under {t}'s attention, one more flick would finish {him}.", "{n} cannot hold on; {t}'s mouth is the whole world and the edge is right there."]);
  more("react_pen_1", ["{n} sinks into the rhythm, warm and pliant under {t}'s pace.", "A low, pleased sound escapes {n} as {t} finds the groove."]);
  more("react_pen_2", ["{n} meets every thrust halfway, need overriding manners by the stroke.", "{n}'s nails scratch light lines down {t_his} back, hips rolling to match."]);
  more("react_pen_3", ["{n} cries out with each drive of {t}'s hips, trembling on a knife's edge.", "Every move stacks up inside {n}; {his} breath comes in short, desperate snaps."]);
  more("react_pen_4", ["{n} clings to {t}, wrecked, one thrust from falling over the edge.", "{n} sobs {t}'s name, every nerve screaming, hanging by a thread on {t}'s rhythm."]);
  more("react_spank_1", ["{n} flushes at the sting of {t}'s hand, more pleased than pained.", "A small yelp escapes {n} at the first smack, then stillness, waiting for more."]);
  more("react_spank_2", ["{n} squirms, the sting blooming hot, hips rocking back toward {t}'s hand.", "Each smack lands and {n} shivers, wanting the next before the first has faded."]);
  more("react_spank_3", ["{n} whimpers through the smacks, the sting blurring into something {his} body demands.", "Tears prick at {n}'s eyes as {t}'s hand keeps its rhythm; trembling, caught between ouch and need."]);
  more("react_spank_4", ["{n} is a sobbing, shaking mess under {t}'s hand, burning and begging at once.", "Every crack of {t}'s palm wrings a cry out of {n}, overwhelmed past sense."]);
  more("react_hand_1", ["{n} goes quiet under {t}'s hand, listening to how good it feels.", "{n} relaxes into the touch, a small, surprised sigh escaping."]);
  more("react_hand_2", ["{n} squirms, the wandering hand making it hard to think straight.", "A breathless sound escapes {n}; {t}'s hand knows exactly where to linger."]);
  more("react_hand_3", ["{n} trembles under {t}'s palm, every brush of fingers landing like a spark.", "{n} cannot hold still; the touch is too much and not enough at the same time."]);
  more("react_hand_4", ["{n} shakes, overwhelmed, clinging to the wrist that keeps touching.", "{n} has no composure left; {t}'s hand wrecks {him} completely."]);
  more("react_fingers_1", ["{n} stills, then yields, breathing through the first careful touches.", "A surprised little gasp escapes {n} as {t}'s fingers settle in."]);
  more("react_fingers_2", ["{n} shifts along {t}'s fingers, wanting the rhythm to keep going.", "Every careful movement draws a shaky breath out of {n}."]);
  more("react_fingers_3", ["{n} shudders, clenching around {t}'s touch, way past comfortable into desperate.", "A needy whine escapes {n}; the fingers have {him} strung tight and shaking."]);
  more("react_fingers_4", ["{n} shakes, overwhelmed, unable to decide between more and a moment.", "Pleas spill out of {n} with every movement, voice gone, knees weak."]);
  more("react_breasts_1", ["{n} shivers as {t}'s hands settle over {his} chest, surprised by how it lands.", "A soft, pleased sound escapes {n}; the attention is gentler than expected."]);
  more("react_breasts_2", ["{n} arches into the touch, breath picking up, already flushed.", "{n} goes warm and restless under {t}'s exploring hands."]);
  more("react_breasts_3", ["{n} gasps, every brush of {t}'s thumbs sending a jolt straight through.", "{n} trembles, unable to look away while {t} keeps {him} breathless."]);
  more("react_breasts_4", ["{n} shakes under the attention, oversensitive to the point of tears.", "A broken plea escapes {n}; every touch lands far past the point of okay."]);
  more("react_nipples_1", ["{n} gives a small, startled gasp, then goes pliant under {t}'s touch.", "A flush spreads at the attention; {n} lets {t} take {his} time."]);
  more("react_nipples_2", ["{n} squirms, a breathless laugh caught somewhere between a giggle and a gasp.", "Each tease of {t}'s fingers pulls a needy little shiver through {n}."]);
  more("react_nipples_3", ["{n} trembles, hand gripping {t_his} arm, far too sensitive to bear the teasing.", "A whine escapes {n} with every twist; the nipple play winds {him} up fast."]);
  more("react_nipples_4", ["{n} shakes, breathless, past the point where teasing is survivable.", "Tears gather at {n}'s eyes; the little touches have {him} quivering past all defense."]);
  more("react_step_1", ["{n} settles beneath {t}'s steady foot, breathing through the surprise.", "A small, surprised sound escapes {n} as the pressure settles in."]);
  more("react_step_2", ["{n} gasps and squirms slightly under the unexpected weight, adjusting.", "{n} braces, then yields to the firm pressure, flush creeping up."]);
  more("react_step_3", ["{n} winces, a sharp breath caught as {t}'s foot presses a little deeper.", "{n} trembles beneath {t}, the sustained weight asking too much all at once."]);
  more("react_step_4", ["{n} shakes, clearly needing a moment beneath {t}, voice thin with overwhelm.", "A strained gasp escapes {n}; the steady weight has {him} breathless and past protest."]);
  more("react_aftercare_1", ["{n} leans into {t}'s care, a soft sound of surprise at how good it feels.", "{n} goes quiet and pliant under the gentle attention, shoulders dropping."]);
  more("react_aftercare_2", ["{n} melts into {t}'s arms, the care landing straight to {his} core.", "{n} nuzzles into {t}'s touch, flushed and impossibly soft."]);
  more("react_aftercare_3", ["{n} trembles despite the gentleness, still too wound up to settle.", "{n} clings to {t}, breathing shakily, the aftercare the first solid thing all day."]);
  more("react_aftercare_4", ["{n} comes apart quietly in {t}'s arms, tears and trembles, too wrecked to speak.", "{n} holds on like the arms are the only thing keeping {him} upright."]);
  more("react_3_bound", ["{n} strains toward {t}'s touch, bound hands pinned fast, begging with {his} eyes for more.", "{n} trembles wherever {t} lands and cannot catch {t_his} wrist, cannot hold on, only shake."]);
  more("react_4_bound", ["{n} cries out at {t}'s touch, bound fast and shaking, with nowhere for any of it to go.", "{n} sobs {t}'s name, wrists tied, utterly desperate, pleading for release with every shaky breath."]);
  more("react_belt_3_bound", ["{n} whines, pressing {his} body into {t}'s hands, bound arms useless against the unyielding belt.", "{n} strains toward {t}, ropes holding {his} hands fast, the belt keeping every bit of relief out of reach."]);
  more("react_belt_4_bound", ["{n} pleads with {t}, trembling and wrecked, bound hands shaking, begging for the belt to come off.", "{n} sobs and strains against the restraints, begging for the key with every shaky breath."]);
  more("react_pat_4_bound", ["{n} nearly breaks down at {t}'s headpats, shaking, bound hands unable to even hold the hand that pats.", "{n} dissolves under the pats, whimpering, unable to catch or keep {t_his} hand, only lean in as far as the ropes allow."]);
  more("react_kiss_1_bound", ["{n} goes breathless at the kiss, bound hands useless, a soft, flustered sigh as it breaks.", "{n} melts into the kiss, unable to touch, leaning in as far as the restraints allow."]);
  more("react_kiss_4_bound", ["{n} comes apart in {t}'s kiss, shaking and desperate, bound arms pinned and useless.", "{n} sobs a needy breath between kisses, unable to hold on, only tremble against {t}."]);
  more("react_hug_2_bound", ["{n} presses close to {t}, squirming, the hug nowhere near enough and {his} bound hands unable to fix it.", "{n} burrows into {t}, a restless sigh escaping, wrists tied and useless for holding on."]);
  more("react_hug_4_bound", ["{n} nearly collapses into {t}'s arms, shaking and desperate, bound hands dangling useless.", "{n} sobs a needy breath into {t_his} shoulder, unable to clutch back, only tremble."]);
  more("react_pen_2_bound", ["{n} meets every thrust halfway, need overriding manners, bound hands pinned out of reach.", "{n} shifts eagerly with {t}, a needy whimper escaping, unable to hold on, only rock."]);
  more("react_pen_3_bound", ["{n} cries out, trembling, every movement from {t} pushing {him} higher with no way to grip or hold.", "{n} shakes with every motion, bound wrists useless, so sensitive it's almost too much."]);
  more("react_pen_4_bound", ["{n} is shaking and breathless, wrecked, one thrust from falling over the edge with nowhere to hold.", "{n} sobs {t}'s name, bound hands pinned, wound so tight that {his} whole body is begging."]);
  more("react_hand_4_bound", ["{n} shakes as every touch lands too intensely, bound hands unable to cling or hold.", "{n} presses close to {t}, overwhelmed and begging for relief, wrists tied and useless."]);
  more("react_fingers_3_bound", ["{n} shudders at each movement, breath breaking into needy little gasps, bound arms unable to clutch or hold.", "{n} lets out a shaky whine, too sensitive to hide how much {t} affects {him}, hands pinned fast."]);
  more("react_fingers_4_bound", ["{n} shakes in {t}'s arms, overwhelmed by every careful movement, bound hands nowhere near.", "{n} can barely speak, only pleading for release, unable to cling, only tremble."]);
  more("react_breasts_3_bound", ["{n} shivers under {t}'s hands, every brush sending a flutter through {him}, bound arms useless.", "{n} gasps and trembles, flushed, unable to clutch or hold, only arch in as far as the ropes allow."]);
  more("react_breasts_4_bound", ["{n} trembles against {t}, breathless and overwhelmed by the attention, bound hands pinned.", "{n} quivers in {t}'s hands, desperate for a pause or more, unable to hold on, only shake."]);
  more("react_nipples_3_bound", ["{n} trembles and strains toward {t}, breath catching at each touch, bound hands unable to catch or hold.", "{n} whimpers softly, flushed and unusually sensitive, wrists tied fast."]);
  more("react_nipples_4_bound", ["{n} shakes against {t}, every little touch hitting far too hard, bound arms useless.", "{n} gasps for a moment to breathe, then leans in again, unable to cling, only tremble."]);
  more("react_belly_2_bound", ["{n} giggles softly as {t}'s hand wanders, squirming just a little, bound hands pinned out of the way.", "{n} shifts under {t}'s wandering hand, wanting it to stay, unable to catch or hold it."]);
  more("react_belly_4_bound", ["{n} trembles under the gentle touch, unable to hold {t_his} hand in place, only curled toward {t}.", "{n} curls toward {t}, breathless from a simple, soothing rub, bound hands useless."]);
  more("react_tickle_0_bound", ["{n} bursts into easy giggles as {t} finds a ticklish spot, bound hands unable to catch or stop them.", "{n} laughs and squirms, unable to catch {t_his} hand, the tickle landing everywhere at once."]);
  more("react_tickle_1_bound", ["{n} giggles and squirms away from {t}'s tickling fingers, bound hands pinned and useless.", "{n} kicks lightly and laughs, unable to catch or guess, the tickle finding {his} spot again."]);
  more("react_tickle_2_bound", ["{n} twists and laughs, still giggling too hard to protest, bound hands unable to grab or catch.", "{n} squirms helplessly, laughter breaking into breathless gasps, wrists tied fast."]);
  more("react_tickle_3_bound", ["{n} laughs until {his} sides ache, unable to catch {t_his} hands, breathless and helpless with laughter.", "{n} twists away from {t}, gasps between giggles, bound arms pinned and useless."]);
  more("react_tickle_4_bound", ["{n} is laughing and shaking, unable to catch {t_his} hands, finally still only when {t} pauses.", "{n} curls up against {t}, breathless from the tickling, bound hands resting useless."]);
  more("react_foot_3_bound", ["{n} jolts as {t} finds a sensitive spot, then melts back into the massage, bound hands pinned.", "{n} lets out a shaky laugh, foot twitching in {t}'s hands, bound arms unable to grip or hold."]);
  more("react_foot_4_bound", ["{n} shakes with a breathless laugh, overwhelmed by the attention on {his} feet.", "{n} curls {his} toes and trembles, needing a moment, bound hands unable to cling, only press closer."]);
  more("react_step_2_bound", ["{n} gasps and squirms slightly under the unexpected weight, bound hands unable to grip or brace.", "{n} arches slightly, reacting to the firm pressure, wrists tied and unable to catch {himself}."]);
  more("react_step_3_bound", ["{n} winces and gasps, the pressure catching {him} off guard, bound hands unable to grip or push.", "{n} trembles beneath {t}'s foot, asking for a moment to adjust, breath shaky, hands pinned fast."]);
  more("react_step_4_bound", ["{n} shakes beneath {t} and clearly needs a pause to catch {his} breath, bound arms useless.", "{n} gasps and signals for {t} to ease up, still trembling under the sustained pressure, unable to cling, only endure."]);
  more("react_oral_2_bound", ["{n} writhes, hips lifting to meet {t}'s mouth, breath coming faster, bound hands pinned.", "{n} gasps, unable to hold on, trying not to rush {t}, bound wrists useless."]);
  more("react_oral_3_bound", ["{n} shakes as {t}'s mouth works {him}, so sensitive that every flick is torture and bliss, bound hands unable to grip.", "{n} whines {t}'s name, thighs trembling, begging {t_him} not to stop, arms pinned fast."]);
  more("react_oral_4_bound", ["{n} is shaking apart under {t}'s mouth, begging, nearly sobbing, bound hands unable to grip anything.", "{n} babbles pleas to {t}, wound so tight that one more touch could end it, wrists tied and useless."]);
  more("react_aftercare_3_bound", ["{n} trembles despite the gentleness, still too wound up to settle, bound arms unable to cling or hold.", "{n} breathes shakily into the care, the aftercare the first solid thing all day, hands pinned fast."]);
  more("react_aftercare_4_bound", ["{n} comes apart quietly in {t}'s arms, tears and trembles, bound hands unable to hold on.", "{n} trembles, too wrecked to speak, the care the only thing keeping {him} upright."]);
  function dstate() {
    let D = ST.desire;
    if (!D || typeof D !== "object" || Array.isArray(D)) D = ST.desire = {};
    if (!Array.isArray(D.climaxes)) D.climaxes = [];
    if (!Number.isFinite(Number(D.chasteSince))) D.chasteSince = 0;
    return D;
  }
  function desire() {
    const C2 = P(), A = arousal(), D = dstate(), t = now(), cg = chastity(C2);
    const prog = A ? clamp(Number(A.Progress) || 0, 0, 100) : 0;
    const hSince = ST.lastClimax ? Math.max(0, (t - ST.lastClimax) / HOUR) : 0;
    const hLocked = cg.any && D.chasteSince ? Math.max(0, (t - D.chasteSince) / HOUR) : 0;
    const recent = D.climaxes.filter((x) => t - x < HOUR).length;
    const K = ST.key, keyBoost = K && S.keyDesire !== false && K.end > K.start ? 25 * clamp((t - K.start) / (K.end - K.start), 0, 1) : 0;
    const score = clamp(prog * 0.6 + Math.min(30, hSince * 2) + Math.min(50, hLocked * 2.5) + keyBoost - recent * 8, 0, 100);
    const tier = score < 18 ? 0 : score < 38 ? 1 : score < 58 ? 2 : score < 78 ? 3 : 4;
    const pe = hasPenis(C2), va = hasVagina(C2);
    const ctx = cg.cage ? "cage" : cg.belt ? "belt" : pe && va ? pick(["cock", "pussy"]) : pe ? "cock" : "pussy";
    const lockLvl = !cg.any || hLocked < 1 ? 0 : hLocked < 4 ? 1 : hLocked < 12 ? 2 : hLocked < 48 ? 3 : 4;
    const waitLvl = cg.any || hSince < 3 ? 0 : hSince < 12 ? 1 : hSince < 36 ? 2 : 3;
    return { score, tier, ctx, prog, hSince, hLocked, recent, lockLvl, waitLvl, keyBoost, name: DESIRE_NAME[tier] };
  }
  var seen = null;
  var nextWant = now() + 4 * MIN;
  var nextFlare = now() + rnd(2, 5) * MIN;
  function desireTick() {
    if (!S.on || !P()) return;
    const D = dstate(), t = now(), cg = chastity(P());
    if (cg.any) {
      if (!D.chasteSince) D.chasteSince = t;
    } else D.chasteSince = 0;
    if (S.desireLines === false) return;
    const oc = Number(ST.stats && ST.stats.orgasms) || 0;
    if (seen === null || oc < seen) seen = oc;
    if (oc > seen) {
      for (let i = 0; i < Math.min(5, oc - seen); i++) D.climaxes.push(t);
      seen = oc;
      D.climaxes = D.climaxes.filter((x) => t - x < 6 * HOUR).slice(-12);
      const n = Math.min(4, D.climaxes.filter((x) => t - x < HOUR).length);
      if (n >= 2) setTimeout(() => {
        try {
          if (LINES["after_" + n]) say(line("after_" + n, me()), { ambient: true });
        } catch (e) {
          oops("desire", e);
        }
      }, rnd(5, 8) * 1e3);
      return;
    }
    const d = desire();
    if (S.heatSurges !== false && d.tier >= 2 && t >= nextFlare) {
      nextFlare = t + rnd(4, 8) * MIN / (1 + d.tier * 0.12);
      if (Math.random() < [0, 0, 0.18, 0.3, 0.4][d.tier]) {
        const key = "flare_" + d.ctx;
        if (LINES[key]) say(line(key, me()), { ambient: true });
        nextWant = Math.max(nextWant, t + rnd(45, 90) * 1e3);
        return;
      }
    }
    if (t < nextWant) return;
    nextWant = t + clamp(Number(S.desireEvery) || 6, 1, 60) * MIN * rnd(0.7, 1.3) / (1 + d.tier * 0.5);
    const keys = [];
    if (d.lockLvl) keys.push("lock_" + d.lockLvl, "lock_" + d.lockLvl);
    if (d.waitLvl) keys.push("wait_" + d.waitLvl);
    if (d.tier >= 1) keys.push("want_" + d.ctx + "_" + d.tier, "want_" + d.ctx + "_" + d.tier);
    if (d.recent >= 3 && d.tier <= 2) keys.push("spent");
    const k = keys.length ? pick(keys) : "";
    const kb = !restrictions(P()).hands && LINES[k + "_bound"] ? k + "_bound" : k;
    if (kb && LINES[kb]) say(line(kb, me()), { ambient: true });
  }
  var ACT_POOL = {
    headpat: "pat",
    kiss: "kiss",
    hug: "hug",
    eat: "oral",
    suck: "oral",
    rim: "oral",
    spank: "spank",
    pen: "pen",
    handjob: "hand",
    finger: "fingers",
    fingerass: "fingers",
    fist: "fingers",
    breasts: "breasts",
    nipples: "nipples",
    bellyrub: "belly",
    poke: "belly",
    care: "aftercare",
    tickle: "tickle",
    footplay: "foot",
    step: "step"
  };
  var SOFT = /* @__PURE__ */ new Set(["pat", "kiss", "hug", "belly", "tickle", "foot"]);
  var reactAt = {};
  function desireTouch(giver, id) {
    if (!S.on || S.desireLines === false || S.desireTouch === false) return;
    const d = desire(), pool = ACT_POOL[id] || "";
    if (d.tier === 0 && !SOFT.has(pool)) return;
    if (Math.random() > [0.3, 0.35, 0.55, 0.75, 0.9][d.tier]) return;
    if (now() < (reactAt[giver] || 0)) return;
    reactAt[giver] = now() + rnd(20, 40) * 1e3;
    const bnd = !restrictions(me()).hands;
    const sk = (k2) => bnd && LINES[k2 + "_bound"] ? k2 + "_bound" : k2;
    const keys = [];
    if (pool && LINES["react_" + pool + "_" + d.tier]) keys.push(sk("react_" + pool + "_" + d.tier));
    if (d.tier >= 1) {
      const base = LINES["react_" + d.ctx + "_" + d.tier] ? "react_" + d.ctx + "_" + d.tier : "react_" + d.tier;
      keys.push(sk(base));
    }
    if (!keys.length) return;
    const k = pick(keys);
    setTimeout(() => {
      try {
        say(line(k, me(), { t: giver }));
      } catch (e) {
        oops("desire", e);
      }
    }, rnd(1500, 3500));
  }

  // src/physical/08-stretch-and-clock.js
  var HOLE2 = ["butt", "vulva"];
  var GAPE_TRAIN = { slow: 0.02, normal: 0.05, fast: 0.15 };
  var GAPE_RECOVER = { none: 0, slow: 0.25, normal: 0.75, fast: 2 };
  var gapeLabel = (v) => v < 2.5 ? "tight" : v < 4.5 ? "snug" : v < 6.5 ? "relaxed" : v < 8.5 ? "loose" : "gaping";
  var holeName = (h) => h === "butt" ? "Ass" : "Pussy";
  function toySize(it) {
    const nm2 = String(it.Asset && it.Asset.Name || "") + " " + String(it.Asset && it.Asset.Description || ""), ct = craftText(it);
    let s = 3;
    if (/dildo|cock|phallus|shaft|knot|fist/i.test(nm2)) s = 5;
    else if (/bead|egg|bullet|ben ?wa|jewel|gem/i.test(nm2)) s = 2;
    if (/inflat|pump/i.test(nm2)) s = 2 + (Number(it.Property && it.Property.InflateLevel) || 0) * 1.5;
    const txt = nm2.toLowerCase() + " " + ct;
    if (/tiny|mini|small|slim|thin/.test(txt)) s -= 1.5;
    if (/\b(?:big|large|thick|wide|xl|fat)\b/.test(txt)) s += 1.5;
    if (/huge|giant|massive|\bxxl\b/.test(txt)) s += 2.5;
    if (/monster|colossal|enormous/.test(txt)) s += 4;
    const ex = /\bsize ?(\d+(?:\.\d+)?)\b/.exec(ct);
    if (ex) s = Number(ex[1]);
    return { size: clamp(s, 1, 10), trainer: /train|stretch|gaper|dilat|widen|gape/.test(ct), cruel: /cruel|sadist|brutal/.test(ct) };
  }
  var looseness = (h) => S.gapeOn && ST.gape[h] ? 1 + Math.max(0, ST.gape[h].open - 3) * 0.25 : 1;
  var ourAssStep = () => S.gapeOn && S.gapeFeed ? clamp(Math.floor((ST.gape.butt.trained - 3) / 2), 0, 3) : 0;
  var gapeSeen = { butt: null, vulva: null };
  var gapeName = {};
  var hurtNext = {};
  var gapeUseAt = {};
  function fitLine(h, sz) {
    const d = sz.size - ST.gape[h].trained;
    let key = sz.cruel || d > 3.5 ? "gape_fit_hurts" : d > 2 ? "gape_fit_hard" : d > 0.5 ? "gape_fit_stretch" : "gape_fit_tight";
    if (!S.gapeHurt && key === "gape_fit_hurts") key = "gape_fit_hard";
    say(line(key, me(), { hole: h, plug: plugLabel(P(), h) }), { ambient: true });
    if (key === "gape_fit_stretch") addArousal(2);
    else if (key === "gape_fit_hurts") addArousal(-6);
  }
  function gapeTick(dtH) {
    if (!S.gapeOn) return;
    const C2 = P(), tr = GAPE_TRAIN[S.gapeTrain] || 0.05, openSp = Number(S.gapeOpenSpeed) || 6, closeSp = Number(S.gapeCloseSpeed) || 1.5;
    for (const h of HOLE2) {
      if (h === "vulva" && !hasVagina(C2)) continue;
      const g2 = ST.gape[h], it = plugItem(C2, h), sz = it ? toySize(it) : null;
      if (sz) {
        g2.at = now();
        gapeName[h] = plugLabel(C2, h);
        const key = gapeName[h] + "|" + sz.size.toFixed(1);
        if (gapeSeen[h] !== key) {
          const had = gapeSeen[h] !== null;
          gapeSeen[h] = key;
          if (had) fitLine(h, sz);
        }
        if (g2.open < sz.size) g2.open = Math.min(sz.size, g2.open + openSp * dtH);
        else if (g2.open > Math.max(sz.size, g2.trained)) g2.open = Math.max(sz.size, g2.trained, g2.open - closeSp * dtH);
        const gap = g2.open - g2.trained;
        if (gap > 0.3) {
          const before = Math.floor(g2.trained);
          g2.trained = Math.min(10, g2.open, g2.trained + tr * (sz.trainer ? 2 : 1) * (sz.cruel ? 1.5 : 1) * gap * dtH);
          if (Math.floor(g2.trained) > before) say(line("gape_up", me(), { hole: h }), { ambient: true });
        }
        const d = sz.size - g2.trained;
        if (S.gapeHurt && (d > 3.5 || sz.cruel && d > 1) && now() >= (hurtNext[h] || 0)) {
          hurtNext[h] = now() + rnd(6, 12) * MIN;
          say(line("gape_ache", me(), { hole: h, plug: gapeName[h] }), { ambient: true });
          addArousal(-4);
        }
      } else {
        if (gapeSeen[h]) {
          gapeSeen[h] = "";
          if (g2.open >= 5) {
            say(line("gape_out", me(), { hole: h, plug: gapeName[h] || "toy" }), { ambient: true });
            g2.wide = g2.open > g2.trained + 0.5;
          }
        } else if (gapeSeen[h] === null) gapeSeen[h] = "";
        if (g2.open > g2.trained) {
          g2.open = Math.max(g2.trained, g2.open - closeSp * dtH);
          if (g2.wide && g2.open <= g2.trained + 0.3) {
            g2.wide = false;
            say(line("gape_closed", me(), { hole: h }), { ambient: true });
          }
        }
        if (now() - (g2.at || 0) > 6 * HOUR) {
          const r = GAPE_RECOVER[S.gapeRecover] || 0;
          if (r && g2.trained > 1) g2.trained = Math.max(1, g2.trained - r * dtH / 24);
        }
        if (g2.open < g2.trained) g2.open = g2.trained;
      }
      if (g2.open >= 5 && g2.open > g2.trained + 0.5) g2.wide = true;
    }
  }
  function gapeUse(h, size) {
    if (!S.gapeOn || h !== "butt" && h !== "vulva" || h === "vulva" && !hasVagina(P())) return;
    const g2 = ST.gape[h], t = now();
    if (t - (gapeUseAt[h] || 0) < 2e4) return;
    gapeUseAt[h] = t;
    g2.at = t;
    g2.open = Math.max(g2.open, clamp(size, 1, 10));
    const gap = g2.open - g2.trained;
    if (gap > 0.3) g2.trained = Math.min(10, g2.open, g2.trained + (GAPE_TRAIN[S.gapeTrain] || 0.05) * gap * (2e4 / HOUR));
  }
  function gapeStatus() {
    return HOLE2.map((h) => "\n" + holeName(h) + ": open " + ST.gape[h].open.toFixed(1) + " (" + gapeLabel(ST.gape[h].open) + "), trained " + ST.gape[h].trained.toFixed(1) + " (" + gapeLabel(ST.gape[h].trained) + ")").join("");
  }
  function gapeClose(full) {
    for (const h of HOLE2) {
      const g2 = ST.gape[h];
      if (full) g2.trained = 1;
      g2.open = g2.trained;
      g2.wide = false;
    }
    save();
  }
  var plugSeen = { vulva: null, butt: null };
  var plugNames = {};
  function plugWatch() {
    for (const h of ["vulva", "butt"]) {
      const is = plugged(P(), h), was = plugSeen[h];
      plugSeen[h] = is;
      if (is) plugNames[h] = plugLabel(P(), h);
      if (was === null || !S.plugLines) continue;
      if (!was && is && !S.gapeOn) say(line("plug_in", me(), { hole: h, plug: plugNames[h] }), { ambient: true });
      else if (was && !is && ST.belly[h].ml > 20) {
        say(line("plug_out", me(), { hole: h, plug: plugNames[h] || "plug" }));
        leakMess(MESS_KIND(mainKind(h)), ["thighs"], clamp(ST.belly[h].ml / 300, 0.8, 3));
        scaleHole(h, ST.belly[h].ml * 0.4);
        save();
        bridgeNudge();
      }
    }
  }
  var nextAmbient = now() + 3 * MIN;
  var nextDrip = 0;
  var dripAcc = 0;
  var toyNext = {};
  var leakNext = {};
  var greeted = false;
  var toyKnown = /* @__PURE__ */ new Set();
  function tick() {
    if (!S.on || !P()) return;
    const t = now(), dtMs = ST.lastTick ? clamp(t - ST.lastTick, 0, 12 * HOUR) : 5e3, dtH = dtMs / HOUR;
    ST.lastTick = t;
    try {
      const cg = chastity(P());
      if (cg.cage) ST.stats.ms.cage += dtMs;
      if (cg.belt) ST.stats.ms.belt += dtMs;
      if (plugItem(P(), "butt") || plugItem(P(), "vulva")) ST.stats.ms.plug += dtMs;
    } catch (e) {
    }
    sealTick();
    plugWatch();
    gapeTick(dtH);
    soreTick(dtH);
    ballsTick(dtH);
    sceneTick();
    desireTick();
    for (const h of ["vulva", "butt"]) {
      const x = ST.belly[h];
      if (!(x.ml > 0) || plugged(P(), h)) continue;
      const keep = Math.pow(0.5, dtMs / (Math.max(1, Number(S.drainHalfLife) || 40) * MIN / looseness(h)));
      const out = x.ml * (1 - keep);
      scaleHole(h, x.ml * keep);
      dripAcc += out;
      if (dripAcc >= 25 && t >= nextDrip) {
        nextDrip = t + rnd(4, 9) * MIN;
        if (leakLine(h, "drip", dripAcc)) dripAcc = 0;
      }
    }
    if (ST.belly.stomach.ml > 0) scaleHole("stomach", ST.belly.stomach.ml * Math.pow(0.5, dtMs / (Math.max(1, Number(S.digestHalfLife) || 180) * MIN)));
    const worn3 = new Set(myToys().map((x) => x.key));
    for (const k of Object.keys(ST.belly.air)) if (!worn3.has(k)) delete ST.belly.air[k];
    const base = Math.max(100, Number(S.bellyCap) || 2e3), frac = bellyFrac();
    if (S.stretchOn && frac > 1) {
      const was = ST.stretch;
      ST.stretch = Math.min(base * 3, ST.stretch + base * (STRETCH_RATE[S.stretchRate] || 0.15) * (frac - 1) * dtH);
      if (Math.floor(was / (base * 0.25)) < Math.floor(ST.stretch / (base * 0.25))) say(line("stretch", me()));
    } else if (ST.stretch > 0 && frac < 0.5) ST.stretch = Math.max(0, ST.stretch - base * (RECOVER[S.stretchRecover] || 0) * dtH);
    if (S.lactation !== "off" && lactating()) {
      ST.breast.milk += (Number(S.milkRate) || 80) * dtH;
      const cap2 = milkCap();
      if (ST.breast.milk > cap2) {
        if (nipsBare(P()) && Math.random() < 0.1) {
          const out = (ST.breast.milk - cap2) * 0.5;
          ST.breast.milk -= out;
          say(line("milk_leak", me()), { ambient: true });
          leakMess("milk", ["chest"], clamp(out / 100, 0.5, 2));
        }
        if (ST.breast.milk > cap2 * 1.1 && ST.breast.stretchCups < (Number(S.maxStretchCups) || 0)) ST.breast.stretchCups = Math.min(Number(S.maxStretchCups), ST.breast.stretchCups + 0.25 * dtH);
        ST.breast.milk = Math.min(ST.breast.milk, cap2 * 1.25);
      }
    } else if (ST.breast.milk > 0) ST.breast.milk = Math.max(0, ST.breast.milk - 40 * dtH);
    if (ST.preg) {
      const g2 = pregStage();
      if (g2 > lastPregStage && lastPregStage >= 0 && g2 >= 1) say(line("preg" + g2, me()), { ambient: true });
      setLastPregStage(g2);
      if (t >= ST.preg.due) birth();
    } else setLastPregStage(0);
    if (S.ambient && t >= nextAmbient) {
      nextAmbient = t + Math.max(2, Number(S.ambientEvery) || 8) * MIN * rnd(0.7, 1.3);
      const A = arousal(), c = chastity(P()), hi = A && Number(A.Progress) >= 60;
      const opts = [], Pl = P(), bp = plugged(Pl, "butt"), vp = plugged(Pl, "vulva") && !c.belt;
      if (hi && hasPenis(Pl)) opts.push([c.cage ? bp ? "precum_cage_plug" : "precum_cage" : bp ? "precum_free_plug" : "precum_free", { plug: plugLabel(Pl, "butt"), hole: "butt" }]);
      if (hi && hasVagina(Pl)) opts.push([c.belt ? "wet_belt" : vp ? "wet_plug" : bp ? "wet_butt_plug" : "wet_free", { plug: plugLabel(Pl, vp ? "vulva" : "butt"), hole: vp ? "vulva" : "butt" }]);
      for (const h of ["vulva", "butt"]) if (S.plugLines && plugged(Pl, h) && ST.belly[h].ml >= 150) opts.push([c.cage && hasPenis(Pl) ? "held_cage" : "held", { hole: h, plug: plugLabel(Pl, h) }]);
      for (const h of ["vulva", "butt"]) if (S.gapeOn && ST.gape[h].open >= 6 && !plugged(Pl, h) && holeExposed(Pl, h) && (h === "butt" || hasVagina(Pl))) opts.push([ST.belly[h].ml > 20 ? "gape_idle_leak" : "gape_idle", { hole: h }]);
      if (fillStage() >= 2) opts.push(["slosh", {}]);
      if (lactating() && ST.breast.milk > milkCap() * 0.8) opts.push(["milk_full", {}]);
      opts.push(...soreAmbient());
      if (opts.length) {
        const [k, x] = pick(opts);
        say(line(k, me(), x), { ambient: true });
      }
    }
    for (const ty of myToys()) {
      if (!ty.a.auto) continue;
      if (!toyNext[ty.key]) {
        toyNext[ty.key] = t + rnd(15, 40) * 1e3;
        continue;
      }
      if (t < toyNext[ty.key]) continue;
      toyNext[ty.key] = t + Math.max(0.5, Number(S.autoEvery) || 3) * MIN * rnd(0.6, 1.4) / ty.power;
      const acts = toyActs(ty).filter((a2) => (a2 !== "deflate" || Math.random() < 0.3) && a2 !== "climax" && a2 !== "leak" && a2 !== "empty");
      if (acts.length) toyAct(ty, pick(acts), 0);
    }
    for (const k of Object.keys(toyNext)) if (!worn3.has(k)) delete toyNext[k];
    if (!greeted && local("BnB Playmates v" + VERSION + " is running. /pm for commands, /pm toys for your crafted toys, /pm debug if something doesn't work.")) greeted = true;
    const sigs = new Set(myToys().map((x) => x.key + ":" + x.label));
    for (const x of myToys()) {
      const sg = x.key + ":" + x.label;
      if (toyKnown.has(sg)) continue;
      if (local("Found your " + x.label + " (" + x.group + "): " + toyActs(x).join(", ") + "." + (x.a.auto ? " It acts on its own: first within a minute, then about every " + (Number(S.autoEvery) || 3) + " min." : "") + " /pm toys lists buttons.")) toyKnown.add(sg);
    }
    for (const sg of [...toyKnown]) if (!sigs.has(sg)) toyKnown.delete(sg);
    for (const ty of myToys()) {
      if (!ty.a.leak) continue;
      if (!leakNext[ty.key]) {
        leakNext[ty.key] = t + rnd(1, 4) * MIN;
        continue;
      }
      if (t < leakNext[ty.key]) continue;
      leakNext[ty.key] = t + rnd(3, 8) * MIN / ty.power;
      toyAct(ty, "leak", 0);
    }
    bridgeTick();
    achCheck();
    if (t - (ST.savedAt || 0) > MIN) {
      ST.savedAt = t;
      save();
    }
  }
  function birth() {
    const p = ST.preg;
    if (!p) return;
    ST.stats.births += p.n || 1;
    statLog("Gave birth" + (p.n > 1 ? " to " + p.n : "") + " (sire " + (p.sireName || "unknown") + ")");
    ST.preg = null;
    ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 3 * DAY);
    if (S.stretchOn) ST.stretch = Math.min(Number(S.bellyCap) * 3, ST.stretch + Number(S.bellyCap) * 0.3);
    say(line("birth", me()) + (p.n > 1 ? " (" + p.n + " of them!)" : ""));
    local("Birth recorded. Sire: " + (p.sireName || "unknown") + ".");
    save();
    bridgeNudge();
  }

  // src/game/11-bridge.js
  var bridge = { real: null, stage: -1, cups: -1, ass: -1, warned: false };
  var STUB = { active: () => false, dose: () => null, nipples: () => 0, hard: () => null, keyholders: () => [], doses: () => [], who: () => null };
  var realDispensary = () => !!(bridge.real && !bridge.real.__mahShim && (bridge.real.version || typeof bridge.real.seedBelly === "function"));
  var companionHere = () => {
    try {
      return !!(W.FarmhandCompanion && W.FarmhandCompanion.version) || !!W.__farmhandCompanion;
    } catch (e) {
      return false;
    }
  };
  function realStage() {
    try {
      return bridge.real && typeof bridge.real.seedBelly === "function" ? Number(bridge.real.seedBelly()) || 0 : 0;
    } catch (e) {
      return 0;
    }
  }
  function realGrow() {
    try {
      const g2 = bridge.real && typeof bridge.real.grow === "function" ? bridge.real.grow() : null;
      return g2 && typeof g2 === "object" ? g2 : {};
    } catch (e) {
      return {};
    }
  }
  var bridgeStageOut = () => {
    const r = realStage(), m = ourBellyStage();
    return clamp(S.bridgeStack === "add" ? r + m : Math.max(r, m), 0, 4);
  };
  var bridgeGrowOut = () => {
    const g2 = realGrow();
    return Object.assign({ cup: 0, ass: 0, cock: 0, balls: 0 }, g2, { cup: (Number(g2.cup) || 0) + ourCups(), ass: (Number(g2.ass) || 0) + ourAssStep() });
  };
  var bridgeProxy = null;
  function makeBridgeProxy() {
    const src = () => bridge.real || STUB, mine = { seedBelly: bridgeStageOut, grow: bridgeGrowOut };
    const own = (k) => Object.prototype.hasOwnProperty.call(mine, k);
    return new Proxy({}, {
      get(_, k) {
        if (k === "__bnbpm") return true;
        if (k === "__bnbpmReal") return bridge.real;
        if (own(k)) return mine[k];
        const s = src(), v = s[k];
        return typeof v === "function" ? v.bind(s) : v;
      },
      has(_, k) {
        return k === "__bnbpm" || own(k) || k in src();
      },
      set(_, k, v) {
        try {
          src()[k] = v;
        } catch (e) {
        }
        return true;
      },
      ownKeys() {
        return Array.from(new Set(Reflect.ownKeys(src()).concat(Object.keys(mine))));
      },
      getOwnPropertyDescriptor(_, k) {
        if (own(k)) return { value: mine[k], enumerable: true, configurable: true, writable: true };
        const d = Reflect.getOwnPropertyDescriptor(src(), k);
        return d ? { value: src()[k], enumerable: !!d.enumerable, configurable: true, writable: true } : void 0;
      }
    });
  }
  function mergedDispensary() {
    if (!S.on || !S.companionFeed) return bridge.real || void 0;
    return bridgeProxy || (bridgeProxy = makeBridgeProxy());
  }
  function bridgeInstall() {
    const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary");
    if (d && d.get && d.get.__bnbpm) return true;
    let cur;
    try {
      cur = d ? d.get ? d.get.call(W) : d.value : void 0;
    } catch (e) {
      cur = void 0;
    }
    if (cur && !cur.__bnbpm) bridge.real = cur.__mahWrapOf || (cur.__mahShim ? null : cur);
    const get2 = function() {
      return mergedDispensary();
    };
    get2.__bnbpm = true;
    try {
      Object.defineProperty(W, "FarmhandDispensary", {
        configurable: true,
        enumerable: true,
        get: get2,
        set(v) {
          if (v && v.__bnbpm) return;
          bridge.real = v ? v.__mahWrapOf || (v.__mahShim ? bridge.real : v) : null;
          bridgeNudge();
        }
      });
      bridge.warned = false;
      return true;
    } catch (e) {
      if (!bridge.warned) {
        bridge.warned = true;
        warn("bridge: can't take the FarmhandDispensary slot (something locked it):", e);
      }
      return false;
    }
  }
  function bridgeNudge() {
    try {
      W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "seed" } }));
      W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "grow" } }));
    } catch (e) {
    }
  }
  function bridgeTick() {
    bridgeInstall();
    const s = ourBellyStage(), c = ourCups(), a2 = ourAssStep();
    if (s !== bridge.stage || c !== bridge.cups || a2 !== bridge.ass) {
      bridge.stage = s;
      bridge.cups = c;
      bridge.ass = a2;
      bridgeNudge();
      helloSoon();
    }
  }
  function seedSnap() {
    try {
      const d = bridge.real, s = d && typeof d.seed === "function" ? d.seed() : null;
      return s && typeof s === "object" ? { loads: Number(s.loads) || 0, ml: Number(s.ml) || 0 } : null;
    } catch (e) {
      return null;
    }
  }
  function seedBooked(snap) {
    const s = seedSnap();
    return !!(s && snap && (s.loads > snap.loads || s.ml > snap.ml));
  }

  // src/interaction/07-receiving.js
  function receiveInside(hole, ml, sire, kind2, o) {
    o = o || {};
    hole = HOLES.includes(hole) ? hole : "stomach";
    ml = clamp(Number(ml) || 0, 1, 4e4);
    const cap2 = bellyCap(), before = liquidTotal() + airTotal();
    addToHole(hole, ml, sire || 0, kind2);
    if (kind2 === "cum" || !kind2) {
      ST.stats.loadsIn++;
      ST.stats.mlTaken += ml;
    }
    if (hole === "stomach") ST.stats.swallowed += ml;
    if (!o.quiet) say(line("filled", me(), { hole, ml }), { ambient: true });
    const after = liquidTotal() + airTotal();
    if (after > cap2 * 1.25 && hole !== "stomach") {
      if (plugged(P(), hole)) {
        say(line("overfill_plug", me(), { hole }));
        ST.stats.overfills++;
      } else {
        const spill = Math.min(ST.belly[hole].ml, after - cap2 * 1.25);
        scaleHole(hole, ST.belly[hole].ml - spill);
        say(line("overfill_spill", me(), { hole }));
        leakMess(MESS_KIND(kind2), ["thighs"], clamp(spill / 400, 0.6, 3));
      }
    } else if (hole === "stomach" && after > cap2 * 1.6) scaleHole("stomach", Math.max(0, ST.belly.stomach.ml - (after - cap2 * 1.6)));
    else if (after > cap2 && before <= cap2) ST.stats.overfills++;
    stageLine();
    leakSoon(hole);
    if (hole === "vulva" && o.potent !== false && (kind2 === "cum" || o.potent)) tryConceive(sire, o.sireName);
    save();
    bridgeNudge();
    helloSoon();
  }
  function receiveOn(areas, ml, kind2) {
    ST.stats.loadsOn++;
    ST.stats.mlOn += Number(ml) || 0;
    for (const a2 of areas && areas.length ? areas : ["chest"]) ST.stats.byArea[a2] = (ST.stats.byArea[a2] || 0) + 1;
    leakMess(MESS_KIND(kind2 || "cum"), areas && areas.length ? areas : ["chest"], clamp((ml || 100) / 150, 0.6, 3));
    save();
  }
  function tryConceive(sire, sireName) {
    if (!S.allowBreed || !S.fertile || S.contraception || ST.preg || !hasVagina(P())) return;
    if (sire && sire !== me() && !allowed(sire)) return;
    if (Math.random() * 100 >= clamp(Number(S.conceiveChance) || 0, 0, 100)) return;
    const n = 1 + Math.floor(Math.random() * clamp(Number(S.litterMax) || 1, 1, 6));
    ST.preg = { sire: sire || 0, sireName: sireName || (sire ? nameOf(sire) : "unknown"), at: now(), due: now() + clamp(Number(S.pregDays) || 3, 0.05, 60) * DAY, n };
    ST.stats.bred++;
    statLog("Bred by " + (ST.preg.sireName || "someone") + (n > 1 ? " (" + n + ")" : ""));
    say(line("conceive", me()), { private: true });
    log("conceived", ST.preg);
  }
  var lastStage = -1;
  var lastPregStage = -1;
  function stageLine() {
    const f = fillStage();
    if (f > lastStage && lastStage >= 0 && f >= 1) say(line("full" + f, me()), { ambient: f < 3 });
    lastStage = f;
  }
  function setLastPregStage(v) {
    lastPregStage = v;
  }
  function setLastStage(v) {
    lastStage = v;
  }

  // src/ui/28-milker-art.js
  function milkerSvg(frac, running) {
    const f = Math.min(1, Math.max(0, Number(frac) || 0)), h = Math.round(68 * f), y = 204 - h, pct = Math.round(f * 100);
    const liquid = h > 0 ? `<g clip-path="url(#mk-jar)"><rect x="26" y="${y}" width="52" height="${h}" fill="url(#mk-milk)"/><rect x="26" y="${y}" width="52" height="2.6" fill="#fff" opacity=".85"/></g>` : "";
    return `<svg viewBox="0 0 320 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Milking machine, jar ${pct}% full">
<defs>
<linearGradient id="mk-glass" x1="0" x2="1"><stop offset="0" stop-color="#cfe6f7" stop-opacity=".55"/><stop offset=".45" stop-color="#eaf5fc" stop-opacity=".16"/><stop offset="1" stop-color="#9ec4e0" stop-opacity=".5"/></linearGradient>
<linearGradient id="mk-sleeve" x1="0" x2="1"><stop offset="0" stop-color="#d3a983"/><stop offset=".5" stop-color="#f3d8bc"/><stop offset="1" stop-color="#c49a76"/></linearGradient>
<linearGradient id="mk-case" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2d34"/><stop offset="1" stop-color="#121216"/></linearGradient>
<linearGradient id="mk-milk" x1="0" x2="1"><stop offset="0" stop-color="#eadfc8"/><stop offset=".5" stop-color="#fffaf0"/><stop offset="1" stop-color="#ded1b4"/></linearGradient>
<clipPath id="mk-jar"><rect x="26" y="136" width="52" height="68" rx="9"/></clipPath>
</defs>
<ellipse cx="160" cy="230" rx="142" ry="8" fill="#000" opacity=".3"/>
<path d="M152 214 C 160 238, 200 238, 208 192" stroke="#0b0b0e" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M152 214 C 160 238, 200 238, 208 192" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.8 -1.8)"/>
<path d="M82 216 C 30 240, 4 172, 46 126" stroke="#0b0b0e" stroke-width="8" fill="none" stroke-linecap="round"/>
<path d="M82 216 C 30 240, 4 172, 46 126" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.6 -1.6)"/>
<path d="M214 102 q0 -28 28 -28 q28 0 28 28" stroke="#2a2a31" stroke-width="7" fill="none" stroke-linecap="round"/>
<rect x="190" y="102" width="104" height="104" rx="9" fill="url(#mk-case)" stroke="#9c9caa" stroke-width="2.5"/>
<rect x="190" y="130" width="104" height="3.5" fill="#9c9caa" opacity=".45"/>
<rect x="205" y="118" width="15" height="9" rx="2" fill="#b9b9c6"/><rect x="264" y="118" width="15" height="9" rx="2" fill="#b9b9c6"/>
<circle cx="224" cy="168" r="13" fill="#202026" stroke="#b9b9c6" stroke-width="2"/><path d="M224 158 v8" stroke="#e8c86a" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="268" cy="162" r="4.6" fill="${running ? "#7bd88f" : "#e8c86a"}"/><rect x="252" y="176" width="32" height="6" rx="3" fill="#2d2d36"/>
<text x="242" y="198" font-size="8" text-anchor="middle" fill="#b9b9c6" font-family="'Hanken Grotesk',system-ui,sans-serif" letter-spacing="1.6">MILKER</text>
<rect x="76" y="44" width="68" height="168" rx="26" fill="url(#mk-glass)" stroke="#9ec4e0" stroke-width="2"/>
<path d="M90 62 H130 C130 94 120 104 120 126 C120 148 130 160 130 190 H90 C90 160 100 148 100 126 C100 104 90 94 90 62 Z" fill="url(#mk-sleeve)"/>
<path d="M92 76 H128 M94 90 H126 M99 104 H121 M99 148 H121 M94 162 H126 M92 176 H128" stroke="#b88a66" stroke-width="1.4" opacity=".55" fill="none"/>
<ellipse cx="110" cy="62" rx="20" ry="5" fill="#b98f6b"/>
<rect x="84" y="56" width="6" height="140" rx="3" fill="#fff" opacity=".42"/>
<rect x="70" y="30" width="80" height="22" rx="9" fill="#15151a" stroke="#4a4a56"/>
<rect x="70" y="204" width="80" height="20" rx="9" fill="#15151a" stroke="#4a4a56"/>
<rect x="146" y="209" width="14" height="9" rx="3" fill="#b9b9c6"/>
<rect x="26" y="136" width="52" height="68" rx="9" fill="#d9eaf7" fill-opacity=".14"/>
${liquid}
<rect x="26" y="136" width="52" height="68" rx="9" fill="none" stroke="#9ec4e0" stroke-width="2"/>
<path d="M66 187 h8 M66 170 h8 M66 153 h8" stroke="#9ec4e0" stroke-width="1.6" opacity=".7"/>
<rect x="31" y="142" width="4" height="56" rx="2" fill="#fff" opacity=".45"/>
<rect x="22" y="126" width="60" height="14" rx="5" fill="#15151a" stroke="#4a4a56"/>
</svg>`;
  }
  function wornMilkerSvg() {
    return `<svg width="260" height="290" viewBox="0 0 260 290" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="wk-glass" x1="0" x2="1"><stop offset="0" stop-color="#cfe6f7" stop-opacity=".6"/><stop offset=".45" stop-color="#eaf5fc" stop-opacity=".16"/><stop offset="1" stop-color="#9ec4e0" stop-opacity=".55"/></linearGradient>
<linearGradient id="wk-sleeve" x1="0" x2="1"><stop offset="0" stop-color="#d3a983"/><stop offset=".5" stop-color="#f3d8bc"/><stop offset="1" stop-color="#c49a76"/></linearGradient>
<linearGradient id="wk-belt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34343c"/><stop offset="1" stop-color="#17171c"/></linearGradient>
</defs>
<path d="M44 82 C 44 124, 112 98, 124 112" stroke="#0b0b0e" stroke-width="8" fill="none" stroke-linecap="round"/>
<path d="M44 82 C 44 124, 112 98, 124 112" stroke="#3d3d48" stroke-width="2" fill="none" stroke-linecap="round" transform="translate(-1.5 -1.5)"/>
<rect x="2" y="8" width="256" height="28" rx="9" fill="url(#wk-belt)" stroke="#4a4a56" stroke-width="2"/>
<path d="M12 22 H248" stroke="#6a6a78" stroke-width="1.4" stroke-dasharray="5 4" opacity=".7"/>
<rect x="110" y="5" width="40" height="34" rx="7" fill="none" stroke="#b9b9c6" stroke-width="3.2"/><rect x="127" y="5" width="6" height="34" fill="#b9b9c6"/>
<rect x="16" y="34" width="60" height="46" rx="9" fill="#17171c" stroke="#9c9caa" stroke-width="2.2"/>
<circle cx="36" cy="58" r="9" fill="#202026" stroke="#b9b9c6" stroke-width="1.8"/><path d="M36 51 v6" stroke="#e8c86a" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="62" cy="48" r="4.4" fill="#e8c86a"/><rect x="50" y="64" width="20" height="5" rx="2.5" fill="#2d2d36"/>
<rect x="96" y="92" width="68" height="20" rx="8" fill="#15151a" stroke="#4a4a56"/>
<rect x="100" y="106" width="60" height="152" rx="22" fill="url(#wk-glass)" stroke="#9ec4e0" stroke-width="2"/>
<path d="M109 118 H151 C151 150 140 160 140 183 C140 206 151 216 151 246 H109 C109 216 120 206 120 183 C120 160 109 150 109 118 Z" fill="url(#wk-sleeve)"/>
<path d="M111 132 H149 M113 146 H147 M119 160 H141 M119 206 H141 M113 220 H147 M111 234 H149" stroke="#b88a66" stroke-width="1.4" opacity=".55" fill="none"/>
<rect x="106" y="112" width="5" height="140" rx="2.5" fill="#fff" opacity=".42"/>
<rect x="96" y="252" width="68" height="20" rx="8" fill="#15151a" stroke="#4a4a56"/>
</svg>`;
  }

  // src/game/29-items.js
  var NAME = "BnbMilker";
  var FAM = "Female3DCG";
  var GROUPS = ["ItemPenis", "ItemVulva"];
  var DESC = "Cock Milker";
  var TOP = 60;
  var IT = { hits: 0, hitsPrev: 0, seen: [], mode: "", blobs: [], panelKey: "", panelOn: false, base: void 0, hooked: false, asset: false, group: "", why: "", png: "", prev: "", busy: false, again: false, steps: [] };
  var num = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;
  var pos = () => ({ x: clamp(num(S.itemX, 250), 0, 500), y: clamp(num(S.itemY, 470), 0, 1e3), z: clamp(num(S.itemSize, 100), 40, 250) });
  var step = (ok, txt) => {
    IT.steps.push((ok ? "ok: " : "FAILED: ") + txt);
    if (IT.steps.length > 14) IT.steps.shift();
    return ok;
  };
  var fail = (why2) => {
    IT.why = why2;
    return step(false, why2);
  };
  var EXTRA_ART = {};
  var BLANK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  var MATCH = /(?:^|\/)(Preview\/)?BnbMilker(?:_[^/]*)?\.png(?:\?.*)?$/;
  var MATCH2 = /(?:^|\/)(Preview\/)?(Bnb[A-Za-z0-9]+?)(?:_[^/]*)?\.png(?:\?.*)?$/;
  function rewrite(v) {
    if (typeof v === "string" && v.indexOf("Bnb") >= 0 && v.slice(0, 5) !== "data:" && v.slice(0, 5) !== "blob:") {
      const x = MATCH2.exec(v);
      if (x && EXTRA_ART[x[2]]) return x[1] ? EXTRA_ART[x[2]] : BLANK;
    }
    if (typeof v !== "string" || v.indexOf(NAME) < 0 || v.slice(0, 5) === "data:" || v.slice(0, 5) === "blob:") return v;
    if (IT.seen.indexOf(v) < 0 && IT.seen.length < 8) IT.seen.push(v);
    const m = MATCH.exec(v);
    if (!m) return v;
    const out = (m[1] ? IT.prev : IT.png) || v;
    if (out !== v) {
      if (m[1]) IT.hitsPrev++;
      else IT.hits++;
    }
    return out;
  }
  function installSrcHook() {
    const proto = W.HTMLImageElement && W.HTMLImageElement.prototype, d = proto && Object.getOwnPropertyDescriptor(proto, "src");
    if (!d || typeof d.set !== "function") return false;
    if (d.set.__bnbPlaymates) return true;
    const set2 = function(v) {
      d.set.call(this, rewrite(v));
    };
    set2.__bnbPlaymates = true;
    Object.defineProperty(proto, "src", { configurable: true, enumerable: d.enumerable, get: d.get, set: set2 });
    return true;
  }
  function loadSvg(svg) {
    return new Promise((resolve, reject) => {
      const img = new W.Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("the picture didn't render"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }
  async function renderWorn() {
    const img = await loadSvg(wornMilkerSvg()), p = pos(), k = 0.7 * p.z / 100, w = 260 * k, h = 290 * k;
    const c = W.document.createElement("canvas");
    c.width = 500;
    c.height = 1e3;
    c.getContext("2d").drawImage(img, p.x - w / 2, p.y, w, h);
    return c;
  }
  async function renderPreview() {
    const img = await loadSvg(milkerSvg(0.5, false).replace("<svg ", '<svg width="320" height="240" ')), c = W.document.createElement("canvas");
    c.width = 100;
    c.height = 100;
    c.getContext("2d").drawImage(img, 0, 12.5, 100, 75);
    return c;
  }
  var probe = (url) => new Promise((res) => {
    const i = new W.Image();
    i.onload = () => res(true);
    i.onerror = () => res(false);
    setTimeout(() => res(false), 4e3);
    i.src = url;
  });
  async function usable(c) {
    const data2 = c.toDataURL("image/png");
    if (await probe(data2)) return { url: data2, mode: "data" };
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    if (blob && W.URL && W.URL.createObjectURL) {
      const u = W.URL.createObjectURL(blob);
      IT.blobs.push(u);
      if (await probe(u)) return { url: u, mode: "blob" };
    }
    throw new Error("this page won't load generated pictures (data: and blob: both failed)");
  }
  function forgetPictures() {
    for (const n of ["DrawCacheImage", "GLDrawImageCache"]) {
      const m = W[n];
      if (m && typeof m.keys === "function" && typeof m.delete === "function") {
        for (const k of [...m.keys()]) if (String(k).indexOf(NAME) >= 0) m.delete(k);
      }
    }
  }
  function redrawWearers() {
    const all = [P()].concat(Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).filter((c, i, a2) => c && a2.indexOf(c) === i);
    for (const c of all) {
      try {
        if (c.Appearance && c.Appearance.some((i) => i.Asset && i.Asset.Name === NAME) && typeof W.CharacterRefresh === "function") W.CharacterRefresh(c, false, false);
      } catch (e) {
      }
    }
  }
  async function buildArt() {
    if (IT.busy) {
      IT.again = true;
      return;
    }
    IT.busy = true;
    try {
      const old = IT.blobs.splice(0);
      const a2 = await usable(await renderWorn()), b = await usable(await renderPreview());
      IT.png = a2.url;
      IT.prev = b.url;
      IT.mode = a2.mode;
      for (const u of old) {
        try {
          W.URL.revokeObjectURL(u);
        } catch (e) {
        }
      }
      forgetPictures();
      redrawWearers();
      step(true, "pictures drawn as " + a2.mode + " addresses (" + pos().x + ", " + pos().y + ", " + pos().z + "%)");
    } catch (e) {
      fail("pictures: " + (e && e.message || e));
    }
    IT.busy = false;
    if (IT.again) {
      IT.again = false;
      buildArt();
    }
  }
  function addAsset() {
    if (typeof W.AssetGet !== "function" || typeof W.AssetGroupGet !== "function") return fail("the game's asset functions aren't there");
    const G = GROUPS.find((g2) => W.AssetGroupGet(FAM, g2));
    if (!G) return fail("there's no " + GROUPS.join(" or ") + " group");
    if (W.AssetGet(FAM, G, NAME)) {
      IT.group = G;
      IT.asset = true;
      ensureInventory();
      return step(true, "item was already registered");
    }
    if (typeof W.AssetAdd !== "function") return fail("this game version has no AssetAdd (send me Scripts/Asset.js and I'll adapt it)");
    W.AssetAdd(W.AssetGroupGet(FAM, G), { Name: NAME, Value: -1, Random: false, Difficulty: 0, Time: 5, RemoveTime: 5 }, W.AssetFemale3DCGExtended || {});
    const a2 = W.AssetGet(FAM, G, NAME);
    if (!a2) return fail("AssetAdd ran, but the item isn't there afterwards");
    a2.Description = DESC;
    IT.group = G;
    IT.asset = true;
    IT.base = a2.Priority;
    applyPriority();
    ensureInventory();
    return step(true, "registered " + NAME + " in " + G);
  }
  function ensureInventory() {
    const C2 = P();
    if (!C2 || !IT.asset || typeof W.InventoryAdd !== "function") return;
    if (Array.isArray(C2.Inventory) && C2.Inventory.some((i) => i && i.Name === NAME && i.Group === IT.group)) return;
    try {
      W.InventoryAdd(C2, NAME, IT.group, false);
      step(true, "added to your item menu (" + IT.group + ")");
    } catch (e) {
      step(false, "couldn't add it to your item menu: " + (e && e.message || e));
    }
  }
  function applyPriority() {
    const a2 = typeof W.AssetGet === "function" && IT.group ? W.AssetGet(FAM, IT.group, NAME) : null;
    if (!a2) return;
    const p = S.itemOnTop === false ? IT.base : TOP;
    a2.Priority = p;
    if (Array.isArray(a2.Layer)) {
      for (const l of a2.Layer) if (l) l.Priority = p;
    }
    step(true, S.itemOnTop === false ? "draws in the game's usual order (under clothes)" : "draws over clothes (priority " + TOP + ")");
    redrawWearers();
  }
  async function itemsInit() {
    if (S.itemsOn === false) {
      step(false, "switched off (Items page)");
      return;
    }
    try {
      if (!step(installSrcHook(), "image hook")) {
        fail("couldn't hook image loading");
        return;
      }
      IT.hooked = true;
      await buildArt();
      if (!addAsset()) return;
      if (!IT.panelOn) {
        IT.panelOn = true;
        setInterval(() => {
          try {
            panelTick();
          } catch (e) {
            warn("item panel:", e);
          }
        }, 600);
      }
    } catch (e) {
      warn("items:", e);
      fail("error: " + (e && e.message || e));
    }
  }
  var worn = () => {
    const C2 = P(), it = C2 && IT.group && typeof W.InventoryGet === "function" ? W.InventoryGet(C2, IT.group) : null;
    return !!(it && it.Asset && it.Asset.Name === NAME);
  };
  function wearMilker() {
    if (!IT.asset) {
      local("The cock milker isn't available: " + (IT.why || "not set up") + ".");
      return false;
    }
    const C2 = P();
    if (!C2 || typeof W.InventoryWear !== "function") {
      local("The game can't put it on right now.");
      return false;
    }
    try {
      if (typeof W.InventoryGroupIsBlocked === "function" && W.InventoryGroupIsBlocked(C2, IT.group)) {
        local("Something is blocking that spot (a chastity belt?).");
        return false;
      }
      const old = typeof W.InventoryGet === "function" ? W.InventoryGet(C2, IT.group) : null;
      if (old && typeof W.InventoryItemHasEffect === "function" && W.InventoryItemHasEffect(old, "Lock", true)) {
        local("What you're wearing there is locked.");
        return false;
      }
      W.InventoryWear(C2, NAME, IT.group);
      if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
    } catch (e) {
      warn("wear:", e);
      local("Couldn't put it on: " + (e && e.message || e));
      return false;
    }
    local("You put on the cock milker. Milk and Empty jar are on the Toys page.");
    return true;
  }
  function removeMilker() {
    const C2 = P();
    if (!C2 || !worn()) {
      local("You aren't wearing the cock milker.");
      return false;
    }
    try {
      W.InventoryRemove(C2, IT.group);
      if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
    } catch (e) {
      warn("remove:", e);
      local("Couldn't take it off: " + (e && e.message || e));
      return false;
    }
    local("You take off the cock milker.");
    return true;
  }
  var PANEL_CSS = `#pm-itembox{position:fixed;left:12px;bottom:12px;z-index:2147483000;width:244px;padding:10px 12px;border-radius:16px;background:#1d0e15f2;border:1px solid #c8566f88;box-shadow:0 8px 26px #000a;color:#f7e9ec;font:13px/1.4 'Hanken Grotesk',system-ui,sans-serif}
#pm-itembox .ib-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}#pm-itembox .ib-h b{font-size:15px;color:#fff}#pm-itembox .ib-h span{color:#d9bcc3;font-size:12px}
#pm-itembox .ib-t{margin:8px 0 3px;color:#a98893;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
#pm-itembox .ib-r{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
#pm-itembox button{font:600 12px 'Hanken Grotesk',system-ui,sans-serif;color:#f7e9ec;background:#2e1520;border:1px solid #4a2430;border-radius:999px;padding:4px 10px;cursor:pointer}
#pm-itembox button:hover:not(:disabled){border-color:#f2b5c4}#pm-itembox button:disabled{opacity:.45;cursor:default}
#pm-itembox .ib-j{color:#d9bcc3;font-size:12px;margin-left:4px}`;
  function panelHtml() {
    const w = worn(), t = myToys().find((x) => x.a && x.a.cockmilk), j = t ? jarState(t) : null, p = pos();
    const b = (act3, label3, attrs, off) => `<button data-item="${act3}"${attrs || ""}${off ? " disabled" : ""}>${label3}</button>`;
    const mv = (t2, dx, dy, l) => b("move", t2, ` data-dx="${dx}" data-dy="${dy}" aria-label="${l}"`);
    return `<div class="ib-h"><b>Cock Milker</b><span>${w ? "worn" : "not worn"}</span></div>
    <div class="ib-r">${b("wear", "Wear it", "", w)}${b("remove", "Take it off", "", !w)}</div>
    <div class="ib-t">Milking</div>
    <div class="ib-r">${b("milk", "Milk", "", !t)}${b("empty", "Empty jar", "", !t)}<span class="ib-j">${j ? esc(amountSay(j.ml)) + " / " + esc(amountSay(j.cap)) : "wear it first"}</span></div>
    <div class="ib-t">Line it up (${p.x}, ${p.y}, ${p.z}%)</div>
    <div class="ib-r">${mv("◀", -5, 0, "left")}${mv("▲", 0, -5, "up")}${mv("▼", 0, 5, "down")}${mv("▶", 5, 0, "right")}${b("size", "−", ' data-d="-5" aria-label="smaller"')}${b("size", "+", ' data-d="5" aria-label="bigger"')}${b("reset", "Reset")}</div>
    <div class="ib-r" style="margin-top:6px">${b("top", "Over clothes: " + (S.itemOnTop === false ? "off" : "on"))}</div>`;
  }
  function panelClick(e) {
    const el = e.target.closest ? e.target.closest("button") : null;
    if (!el || el.disabled) return;
    const a2 = el.dataset.item;
    if ((a2 === "milk" || a2 === "empty") && keyBlocks("toys")) local("Your keyholder doesn't let you play with your own toys while you're locked in.");
    else if (a2 === "milk" || a2 === "empty") {
      const t = myToys().find((x) => x.a && x.a.cockmilk);
      if (t) toyAct(t, a2, me());
    } else itemDo(el.dataset);
    IT.panelKey = "";
    panelTick();
  }
  function panelTick() {
    const C2 = P(), fg = C2 && C2.FocusGroup && C2.FocusGroup.Name, doc = W.document;
    const show = IT.asset && S.itemsOn !== false && S.itemPanel !== false && fg === IT.group;
    let el = doc.getElementById("pm-itembox");
    if (!show) {
      if (el) el.remove();
      IT.panelKey = "";
      return;
    }
    if (!el) {
      if (!doc.getElementById("pm-itembox-style")) {
        const st = doc.createElement("style");
        st.id = "pm-itembox-style";
        st.textContent = PANEL_CSS;
        doc.head.appendChild(st);
      }
      el = doc.createElement("div");
      el.id = "pm-itembox";
      el.addEventListener("click", panelClick);
      for (const ev of ["keydown", "keyup", "wheel"]) el.addEventListener(ev, (x) => x.stopPropagation());
      doc.body.appendChild(el);
      IT.panelKey = "";
    }
    const html2 = panelHtml();
    if (html2 !== IT.panelKey) {
      el.innerHTML = html2;
      IT.panelKey = html2;
    }
  }
  function nudge(dx, dy, dz) {
    S.itemX = clamp(pos().x + num(dx, 0), 0, 500);
    S.itemY = clamp(pos().y + num(dy, 0), 0, 1e3);
    S.itemSize = clamp(pos().z + num(dz, 0), 40, 250);
    save();
    if (IT.asset) buildArt();
  }
  function itemDo(ds) {
    switch (ds.item) {
      case "wear":
        wearMilker();
        break;
      case "remove":
        removeMilker();
        break;
      case "move":
        nudge(ds.dx, ds.dy, 0);
        break;
      case "size":
        nudge(0, 0, ds.d);
        break;
      case "reset":
        S.itemX = 250;
        S.itemY = 470;
        S.itemSize = 100;
        save();
        if (IT.asset) buildArt();
        break;
      case "top":
        S.itemOnTop = S.itemOnTop === false;
        save();
        if (IT.asset) applyPriority();
        break;
      case "retry":
        IT.steps = [];
        IT.why = "";
        itemsInit();
        break;
    }
  }
  function itemCmd(arg) {
    const a2 = String(arg || "").trim().toLowerCase(), n = a2.split(/\s+/).slice(1).map(Number);
    if (!a2 || a2 === "status") {
      local("Items: " + itemsStatus() + "; " + lockItemsStatus() + (IT.steps.length ? " (" + IT.steps.join("; ") + ")" : ""));
      return;
    }
    if (/^(wear|on)$/.test(a2)) {
      wearMilker();
      return;
    }
    if (/^(remove|off|take off)$/.test(a2)) {
      removeMilker();
      return;
    }
    if (/^move\b/.test(a2) && n.length >= 2 && n.every(Number.isFinite)) {
      nudge(n[0], n[1], 0);
      local("Moved. Now at " + pos().x + ", " + pos().y + ".");
      return;
    }
    if (/^size\b/.test(a2) && Number.isFinite(n[0])) {
      S.itemSize = clamp(n[0], 40, 250);
      save();
      if (IT.asset) buildArt();
      local("Size " + pos().z + "%.");
      return;
    }
    if (/^top\b/.test(a2)) {
      S.itemOnTop = !/\boff\b/.test(a2);
      save();
      if (IT.asset) applyPriority();
      local("The milker now draws " + (S.itemOnTop ? "over" : "under") + " clothes.");
      return;
    }
    if (/^locks\s+(on|off)$/.test(a2)) {
      S.lockItemsOn = /on$/.test(a2);
      save();
      local("The Playmates padlock items are " + (S.lockItemsOn ? "ON" : "OFF") + ". Reload the game page for it to take effect.");
      return;
    }
    if (a2 === "reset") {
      itemDo({ item: "reset" });
      local("Position and size reset.");
      return;
    }
    if (a2 === "retry") {
      itemDo({ item: "retry" });
      local("Items: " + itemsStatus());
      return;
    }
    local("/pm item [status | wear | remove | move <x> <y> | size <percent> | top [on|off] | reset | retry | locks on|off]");
  }
  var itemsStatus = () => IT.asset ? "the cock milker is ready" + (worn() ? " and you're wearing it; the game has asked for its picture " + IT.hits + " time" + (IT.hits === 1 ? "" : "s") + (IT.hits ? "" : " (if it stays 0, the game isn't drawing it)") : "") + "; its menu icon " + IT.hitsPrev + " time" + (IT.hitsPrev === 1 ? "" : "s") : "not available: " + (IT.why || "not started");
  function itemsHtml() {
    const ok = IT.asset, w = worn(), p = pos(), nb = (t, dx, dy, label3) => `<button class="pm-b" data-item="move" data-dx="${dx}" data-dy="${dy}" aria-label="${label3}">${t}</button>`;
    return `<div class="pm-card"><h3>Cock milker</h3>
    <div class="pm-art">${milkerSvg(0.4, false)}<div>A clear cylinder with a soft sleeve, a hose to a control pod and a collection jar. Wear it and you get <b>Milk</b> and <b>Empty jar</b> on the Toys page.<br><span class="pm-muted">Only people running Playmates can see this item. To everyone else it isn't there.</span></div></div>
    <div class="pm-row"><div class="pm-l"><b>Status</b><small>${esc(itemsStatus())}</small></div>${ok ? "<span class='pm-ok'>ready</span>" : "<span class='pm-warn'>not available</span>"}</div>
    <div class="pm-btns"><button class="pm-b" data-item="wear"${ok && !w ? "" : " disabled"}>Wear it</button><button class="pm-b" data-item="remove"${w ? "" : " disabled"}>Take it off</button>${ok ? "" : '<button class="pm-b" data-item="retry">Try again</button>'}</div></div>
  <div class="pm-card"><h3>Line it up</h3>
    <p class="pm-muted">If the item sits in the wrong place on the body, nudge it until it fits. Big steps are 25, small steps are 5. Now at ${p.x}, ${p.y}, size ${p.z}%.</p>
    <div class="pm-btns">${nb("◀◀", -25, 0, "left a lot")}${nb("◀", -5, 0, "left a little")}${nb("▶", 5, 0, "right a little")}${nb("▶▶", 25, 0, "right a lot")}</div>
    <div class="pm-btns">${nb("▲▲", 0, -25, "up a lot")}${nb("▲", 0, -5, "up a little")}${nb("▼", 0, 5, "down a little")}${nb("▼▼", 0, 25, "down a lot")}</div>
    <div class="pm-btns"><button class="pm-b" data-item="size" data-d="-5">Smaller</button><button class="pm-b" data-item="size" data-d="5">Bigger</button><button class="pm-b" data-item="reset">Reset</button></div>
    <div class="pm-btns"><button class="pm-b" data-item="top">Draw over clothes: ${S.itemOnTop === false ? "off" : "on"}</button></div>
    <small class="pm-muted">If you can't see it, make sure this is on. Things in this slot are normally drawn under underwear and clothes.</small>
    <small class="pm-muted">If you tell me where it ended up (the numbers above), I can make that the default for everyone.</small></div>
  <div class="pm-card"><h3>Details</h3>
    <div class="pm-btns"><span class="pm-muted">Menu icon</span>${IT.prev ? `<img src="${IT.prev}" width="50" height="50" alt="">` : '<span class="pm-warn">not drawn</span>'}<span class="pm-muted">Worn picture</span>${IT.png ? `<img src="${IT.png}" width="40" height="80" alt="" style="background:#2a1a22">` : '<span class="pm-warn">not drawn</span>'}</div>
    <p class="pm-muted">${IT.steps.length ? IT.steps.map(esc).join("<br>") : "Nothing has run yet."}</p>
    <p class="pm-muted">Pictures the game has asked for:<br>${IT.seen.length ? IT.seen.map((u) => esc(u) + (MATCH.test(u) ? "" : " (not matched!)")).join("<br>") : "none yet"}</p></div>`;
  }
  var itemsSync = () => {
    if (IT.asset) ensureInventory();
  };

  // src/management/35-safety.js
  var next = 0;
  var asked2 = 0;
  var exposed = () => !!ST.klock || !!(ST.remote && (Object.keys(ST.remote.holds || {}).length || Object.keys(ST.remote.grants || {}).length)) || !!scene;
  var every = () => (Number(S.ckEvery) || 60) * MIN;
  var grace = () => (Number(S.ckGrace) || 5) * MIN;
  var beep = (text) => {
    try {
      if (typeof W.ServerAccountBeep === "function" && W.Player) W.ServerAccountBeep({ MemberNumber: W.Player.MemberNumber, MemberName: "BnB Playmates", BeepType: "", Message: text, ChatRoomName: null, ChatRoomSpace: "", Private: false, BeepTimer: Date.now() });
    } catch (e) {
    }
  };
  function safetyPause(why2) {
    remotePause();
    irlStop(true);
    const told = klockAlert(why2 === "missed" ? "missed" : "pause");
    local(why2 === "missed" ? "🛟 No answer to the check-in, so everything is paused for an hour." : "🛟 Paused for an hour: nobody can work your toys, and real toys got a Stop.", "#9fe0c0");
    if (told) local("Your keyholder" + (told > 1 ? "s were" : " was") + " told. The lock itself is still on; the safeword opens it.", "#9fe0c0");
    next = now() + every();
    asked2 = 0;
  }
  function safetyOk() {
    if (!asked2) {
      local("🛟 Nothing was waiting. Next check-in " + (S.ckOn ? "in about " + Math.round(every() / MIN) + " min." : "is off."));
      return;
    }
    asked2 = 0;
    next = now() + every();
    local("🛟 Thanks. Next check-in in about " + Math.round(every() / MIN) + " min.", "#9fe0c0");
  }
  function safetyTick() {
    if (!S.ckOn || !exposed()) {
      next = 0;
      asked2 = 0;
      return;
    }
    const t = now();
    if (!next) next = t + every();
    if (!asked2 && t >= next) {
      asked2 = t;
      const m = "Safety check-in: are you OK? Tap I'm OK in the Remote app or type /pm ok within " + Math.round(grace() / MIN) + " min, or everything pauses and your keyholder is told.";
      local("🛟 " + m, "#ffd27a");
      beep(m);
    } else if (asked2 && t - asked2 > grace()) safetyPause("missed");
  }
  var safetyDue = () => !!asked2;
  function safetyLine() {
    if (!S.ckOn) return "Check-in is off.";
    if (!exposed()) return "Check-in is on and waits until a lock, remote control or a scene is active.";
    if (asked2) return "Are you OK? Answer within " + Math.max(1, Math.ceil((asked2 + grace() - now()) / MIN)) + " min.";
    return "Next check-in in about " + Math.max(1, Math.ceil((next - now()) / MIN)) + " min.";
  }
  function safetyClick(d) {
    if (d === "skPause") safetyPause("pause");
    else if (d === "skOk") safetyOk();
  }
  var esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function safetyCard(cls) {
    return `<div class="rc-s pm-card"><h4>Safety</h4><small>${esc2(safetyLine())}</small><div>${asked2 ? `<button class="${cls || ""}" data-do="skOk">I'm OK</button>` : ""}<button class="${cls || ""} red" data-do="skPause">Pause everything for 1 h</button></div></div>`;
  }

  // src/advanced/26-tetris.js
  var COLS = 10;
  var ROWS = 20;
  var C = 15;
  var PIECES = {
    // cells inside an n × n box, [x, y]
    I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]], col: "#7fd4e8" },
    O: { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]], col: "#f5e08a" },
    T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]], col: "#cbb3ec" },
    S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]], col: "#8fd0a8" },
    Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]], col: "#e0728c" },
    J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]], col: "#7fa6ea" },
    L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]], col: "#f0a45e" }
  };
  var NAMES = Object.keys(PIECES);
  var LINE_SCORE = [0, 100, 300, 500, 800];
  var LOCK_MS = 450;
  var MAX_RESETS = 12;
  var gravity = (level) => Math.max(70, 820 - (level - 1) * 72);
  var g = null;
  var root = null;
  var timer = 0;
  var last = 0;
  var rep = null;
  var fresh = () => ({ board: Array.from({ length: ROWS }, () => new Array(COLS).fill(0)), cur: null, bag: [], next: "", hold: "", held: false, score: 0, lines: 0, level: 1, state: "ready", fall: 0, lock: 0, resets: 0 });
  var saved = () => ST.tetris && typeof ST.tetris === "object" ? ST.tetris : ST.tetris = { best: 0, lines: 0, games: 0 };
  var rotate = (cells, n) => cells.map(([x, y]) => [n - 1 - y, x]);
  var rotateBack = (cells, n) => cells.map(([x, y]) => [y, n - 1 - x]);
  function nextKind() {
    if (!g.bag.length) {
      g.bag = NAMES.slice();
      for (let i = g.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [g.bag[i], g.bag[j]] = [g.bag[j], g.bag[i]];
      }
    }
    return g.bag.pop();
  }
  var fits = (cells, x, y) => cells.every(([cx, cy]) => {
    const bx = x + cx, by = y + cy;
    return bx >= 0 && bx < COLS && by < ROWS && (by < 0 || !g.board[by][bx]);
  });
  function spawn(kind2) {
    const P3 = PIECES[kind2];
    g.cur = { k: kind2, n: P3.n, cells: P3.c.map((c) => c.slice()), x: Math.floor((COLS - P3.n) / 2), y: kind2 === "I" ? -1 : 0 };
    g.fall = 0;
    g.lock = 0;
    g.resets = 0;
    if (!fits(g.cur.cells, g.cur.x, g.cur.y)) over();
  }
  function pull() {
    if (!g.next) g.next = nextKind();
    const k = g.next;
    g.next = nextKind();
    spawn(k);
  }
  var hooks = { board: () => [], consequence: () => "", onBest: () => {
  } };
  var tetrisHooks = (o) => Object.assign(hooks, o);
  var stakeOn = () => S.tetStake === "mood" || S.tetStake === "toy" ? S.tetStake : "off";
  var goal = () => Math.max(100, Math.min(1e5, Math.floor(Number(S.tetGoal) || 1e3)));
  var esc22 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function newGame() {
    g = fresh();
    g.next = nextKind();
    g.state = "play";
    g.stake = stakeOn() === "off" ? null : { kind: stakeOn(), goal: goal() };
    g.result = "";
    saved().games++;
    pull();
    last = performance.now();
  }
  function over() {
    if (g.state === "over") return;
    g.state = "over";
    const s = saved();
    s.lines += g.lines;
    const nb = g.score > s.best;
    if (nb) s.best = g.score;
    if (g.stake) {
      try {
        g.result = g.score < g.stake.goal ? String(hooks.consequence(g.stake.kind) || "") : "You beat " + g.stake.goal + ", no consequence.";
      } catch (e) {
        g.result = "";
      }
    }
    save();
    if (nb) {
      try {
        hooks.onBest();
      } catch (e) {
      }
    }
  }
  var grounded = () => !fits(g.cur.cells, g.cur.x, g.cur.y + 1);
  function touched() {
    if (g.resets < MAX_RESETS && grounded()) {
      g.lock = 0;
      g.resets++;
    }
  }
  function move(dx) {
    if (g.state !== "play") return false;
    if (fits(g.cur.cells, g.cur.x + dx, g.cur.y)) {
      g.cur.x += dx;
      touched();
      return true;
    }
    return false;
  }
  function turn(dir) {
    if (g.state !== "play" || g.cur.k === "O") return false;
    const cells = dir > 0 ? rotate(g.cur.cells, g.cur.n) : rotateBack(g.cur.cells, g.cur.n);
    for (const [kx, ky] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]]) {
      if (fits(cells, g.cur.x + kx, g.cur.y + ky)) {
        g.cur.cells = cells;
        g.cur.x += kx;
        g.cur.y += ky;
        touched();
        return true;
      }
    }
    return false;
  }
  function soft() {
    if (g.state !== "play") return false;
    if (fits(g.cur.cells, g.cur.x, g.cur.y + 1)) {
      g.cur.y++;
      g.score += 1;
      g.fall = 0;
      return true;
    }
    return false;
  }
  var ghostY = () => {
    let y = g.cur.y;
    while (fits(g.cur.cells, g.cur.x, y + 1)) y++;
    return y;
  };
  function drop() {
    if (g.state !== "play") return false;
    const y = ghostY();
    g.score += 2 * (y - g.cur.y);
    g.cur.y = y;
    lock();
    return true;
  }
  function swap() {
    if (g.state !== "play" || g.held) return false;
    const k = g.cur.k;
    if (g.hold) spawn(g.hold);
    else pull();
    g.hold = k;
    g.held = true;
    return true;
  }
  function lock() {
    for (const [cx, cy] of g.cur.cells) {
      const bx = g.cur.x + cx, by = g.cur.y + cy;
      if (by >= 0) g.board[by][bx] = NAMES.indexOf(g.cur.k) + 1;
    }
    if (g.cur.cells.some(([, cy]) => g.cur.y + cy < 0)) {
      over();
      return;
    }
    let n = 0;
    for (let y = ROWS - 1; y >= 0; y--) if (g.board[y].every(Boolean)) {
      g.board.splice(y, 1);
      g.board.unshift(new Array(COLS).fill(0));
      n++;
      y++;
    }
    if (n) {
      g.score += LINE_SCORE[n] * g.level;
      g.lines += n;
      g.level = 1 + Math.floor(g.lines / 10);
    }
    g.held = false;
    if (g.state === "play") pull();
  }
  function step2(dt) {
    if (!g || g.state !== "play") return;
    if (grounded()) {
      g.lock += dt;
      if (g.lock >= LOCK_MS) lock();
      return;
    }
    g.lock = 0;
    g.fall += dt;
    const gr = gravity(g.level);
    while (g.fall >= gr && g.state === "play") {
      g.fall -= gr;
      if (fits(g.cur.cells, g.cur.x, g.cur.y + 1)) g.cur.y++;
      else break;
    }
  }
  function pause(on) {
    if (!g) return;
    if (on === void 0) on = g.state === "play";
    if (on && g.state === "play") g.state = "pause";
    else if (!on && g.state === "pause") {
      g.state = "play";
      last = performance.now();
    }
  }
  function act(name) {
    if (name === "stake") {
      if (!g || g.state === "ready" || g.state === "over") {
        const k = ["off", "mood", "toy"];
        S.tetStake = k[(k.indexOf(stakeOn()) + 1) % 3];
        save();
        render();
      }
      return true;
    }
    if (name === "start" || name === "new") newGame();
    else if (!g || g.state === "ready" || g.state === "over") {
      if (name === "pause") newGame();
      else return false;
    } else if (name === "pause") pause();
    else if (g.state === "pause") return false;
    else if (name === "left") move(-1);
    else if (name === "right") move(1);
    else if (name === "rot") turn(1);
    else if (name === "rotl") turn(-1);
    else if (name === "soft") soft();
    else if (name === "drop") drop();
    else if (name === "hold") swap();
    else return false;
    render();
    return true;
  }
  var KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "soft", ArrowUp: "rot", x: "rot", X: "rot", z: "rotl", Z: "rotl", " ": "drop", c: "hold", C: "hold", Shift: "hold", p: "pause", P: "pause", Escape: "pause" };
  function tetrisKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return false;
    let a2 = KEYS[e.key];
    if (e.key === "Enter" && (!g || g.state === "ready" || g.state === "over")) a2 = "start";
    if (!a2) return false;
    if (a2 === "pause" && e.repeat) return true;
    act(a2);
    return true;
  }
  function tetrisClick(e, d) {
    if (e.detail === 0 || !e.target.closest(".tt-pad")) act(d.tet);
    const b = root && root.querySelector(".tt-board");
    if (b) b.focus({ preventScroll: true });
  }
  function stopRepeat() {
    if (rep) {
      clearTimeout(rep.t);
      clearInterval(rep.i);
      rep = null;
    }
  }
  function pressDown(e) {
    const el = e.target.closest && e.target.closest("button[data-tet]");
    if (!el) return;
    e.preventDefault();
    stopRepeat();
    const a2 = el.dataset.tet;
    act(a2);
    if (["left", "right", "soft"].includes(a2)) {
      rep = { t: setTimeout(() => {
        rep.i = setInterval(() => act(a2), 70);
      }, 230) };
    }
    const b = root && root.querySelector(".tt-board");
    if (b) b.focus({ preventScroll: true });
  }
  function cell(ctx, x, y, s, col, a2) {
    ctx.globalAlpha = a2 || 1;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = "#ffffff55";
    ctx.fillRect(x, y, s, 2);
    ctx.fillRect(x, y, 2, s);
    ctx.fillStyle = "#00000044";
    ctx.fillRect(x, y + s - 2, s, 2);
    ctx.fillRect(x + s - 2, y, 2, s);
    ctx.globalAlpha = 1;
  }
  function sized(cv, w, h) {
    const r = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    cv.width = w * r;
    cv.height = h * r;
    cv.style.setProperty("width", w + "px", "important");
    cv.style.setProperty("height", h + "px", "important");
    const x = cv.getContext("2d");
    x.setTransform(r, 0, 0, r, 0, 0);
    return x;
  }
  function drawBoard() {
    const cv = root && root.querySelector("#pm-tet-board");
    if (!cv || !g) return;
    const ctx = sized(cv, COLS * C, ROWS * C);
    ctx.fillStyle = "#150910";
    ctx.fillRect(0, 0, COLS * C, ROWS * C);
    ctx.fillStyle = "#ffffff0a";
    for (let x = 1; x < COLS; x++) ctx.fillRect(x * C, 0, 1, ROWS * C);
    for (let y = 1; y < ROWS; y++) ctx.fillRect(0, y * C, COLS * C, 1);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g.board[y][x]) cell(ctx, x * C, y * C, C, PIECES[NAMES[g.board[y][x] - 1]].col);
    if (g.cur && g.state !== "over") {
      const gy = ghostY(), col = PIECES[g.cur.k].col;
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      for (const [cx, cy] of g.cur.cells) if (gy + cy >= 0) ctx.strokeRect((g.cur.x + cx) * C + 1.5, (gy + cy) * C + 1.5, C - 3, C - 3);
      ctx.globalAlpha = 1;
      if (g.state === "play") {
        for (const [cx, cy] of g.cur.cells) if (g.cur.y + cy >= 0) cell(ctx, (g.cur.x + cx) * C, (g.cur.y + cy) * C, C, col);
      }
    }
  }
  function drawSmall(id, kind2) {
    const cv = root && root.querySelector(id);
    if (!cv) return;
    const ctx = sized(cv, 52, 40);
    ctx.fillStyle = "#150910";
    ctx.fillRect(0, 0, 52, 40);
    if (!kind2) return;
    const P3 = PIECES[kind2], s = 10, xs = P3.c.map((c) => c[0]), ys = P3.c.map((c) => c[1]);
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
    const ox = (52 - w) / 2 - Math.min(...xs) * s, oy = (40 - h) / 2 - Math.min(...ys) * s;
    for (const [cx, cy] of P3.c) cell(ctx, ox + cx * s, oy + cy * s, s, P3.col);
  }
  var set = (sel2, text) => {
    const el = root && root.querySelector(sel2);
    if (el && el.textContent !== text) el.textContent = text;
  };
  function fit() {
    const body = root && root.querySelector(".ph-body"), tt = root && root.querySelector(".tt");
    if (!body || !tt) return;
    const w = body.clientWidth - 32, h = body.clientHeight - 20, tall = h >= 540;
    const btn2 = h >= 430 ? 44 : 36, side = w < 250 ? 74 : 86;
    tt.style.setProperty("--btn", btn2 + "px");
    const keys = root.querySelector(".tt-keys");
    if (keys) keys.style.display = tall ? "" : "none";
    const left3 = h - (2 * btn2 + 6) - 10 - 10 - (tall ? 36 : 0) - 8;
    C = clamp(Math.floor(Math.min(left3 / ROWS, (w - side - 10 - 6) / COLS)), 8, 16);
    const sd = root.querySelector(".tt-side");
    if (sd) sd.style.width = side + "px";
  }
  function render() {
    if (!root || !g) return;
    drawBoard();
    drawSmall("#pm-tet-next", g.next);
    drawSmall("#pm-tet-hold", g.hold);
    set("#pm-tet-score", String(g.score));
    set("#pm-tet-lines", String(g.lines));
    set("#pm-tet-level", String(g.level));
    set("#pm-tet-best", String(Math.max(saved().best, g.score)));
    set('.tt-pad [data-tet="pause"]', g.state === "pause" ? "Resume" : "Pause");
    const ov = root.querySelector("#pm-tet-ov");
    if (!ov) return;
    const others = hooks.board().filter((r) => r && r.best > 0);
    const rows = others.concat(saved().best > 0 ? [{ name: "You", best: saved().best }] : []).sort((a2, b) => b.best - a2.best).slice(0, 4);
    const board = others.length ? `<small>${rows.map((r) => esc22(r.name) + " " + r.best).join(" · ")}</small>` : "";
    const stakeBtn = `<button data-tet="stake" class="tt-stake" aria-label="Play for a stake">${stakeOn() === "off" ? "Stake: off" : "Stake: " + stakeOn() + ", beat " + goal()}</button>`;
    const html2 = g.state === "ready" ? `<b>Tetris</b><button data-tet="start">Play</button>${stakeBtn}<small>Best ${saved().best}</small>${board}` : g.state === "pause" ? `<b>Paused</b><button data-tet="pause">Resume</button>` : g.state === "over" ? `<b>Game over</b><span>${g.score} points, ${g.lines} lines</span>${g.score && g.score >= saved().best ? "<span>New best!</span>" : ""}${g.result ? `<span class="tt-res">${esc22(g.result)}</span>` : ""}<button data-tet="start">Play again</button>${stakeBtn}${board}` : "";
    if (ov.dataset.k !== html2) {
      ov.dataset.k = html2;
      ov.innerHTML = html2;
    }
    ov.hidden = !html2;
  }
  function loop() {
    if (!g || !root) return;
    const t = performance.now(), dt = clamp(t - last, 0, 100);
    last = t;
    if (document.hidden && g.state === "play") pause(true);
    if (g.state === "play") {
      step2(dt);
      render();
    }
  }
  var CSS = `#pm-phone .tt{flex:none;display:flex;flex-direction:column;gap:10px;align-items:center}
#pm-phone .tt-main{flex:none;display:flex;gap:10px;align-items:flex-start;justify-content:center}
#pm-phone .tt-board{flex:none;position:relative;border:3px solid #6b2a40;border-radius:6px;background:#150910;box-shadow:inset 0 0 14px #000c,0 6px 16px #0008;line-height:0;outline:none}
#pm-phone .tt-board:focus-visible{border-color:var(--pink)}
/* the game page has its own rules for canvas elements (it makes them absolutely positioned), so these must win */
#pm-phone .tt canvas{position:static!important;display:block!important;float:none!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important;transform:none!important;opacity:1!important;visibility:visible!important;filter:none!important}
#pm-phone .tt-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;line-height:1.35;background:#150910d9;text-align:center;font-size:13px;color:var(--muted)}
#pm-phone .tt-ov[hidden]{display:none}
#pm-phone .tt-ov b{font:700 20px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .tt-ov small{color:var(--dim)}
#pm-phone .tt-ov button{margin:2px 0 0!important;padding:8px 18px!important;font-size:14px!important;background:var(--rose)!important;border-color:var(--pink)!important;color:#fff!important}
#pm-phone .tt-side{flex:none;display:flex;flex-direction:column;gap:8px;width:86px}
#pm-phone .tt-side h5{margin:0 0 3px;font:600 11px 'Hanken Grotesk',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)}
#pm-phone .tt-side canvas{display:block;border:2px solid #4a2430;border-radius:5px}
#pm-phone .tt-side dl{margin:0;display:flex;flex-direction:column;gap:5px}
#pm-phone .tt-side dt{font:600 11px 'Hanken Grotesk',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)}
#pm-phone .tt-side dd{margin:0;font:700 18px/1.1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
#pm-phone .tt-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;width:100%}
#pm-phone .tt-pad button{margin:0!important;min-height:var(--btn,44px);padding:6px 2px!important;border-radius:14px!important;font-size:15px!important;touch-action:manipulation;user-select:none;-webkit-user-select:none}
#pm-phone .tt-pad button.w{font-size:12px!important}
#pm-phone .tt-pad button:active{background:var(--wine)!important;border-color:var(--pink)!important}
#pm-phone .tt small.tt-keys{text-align:center;font-size:11px}`;
  function ensureStyle() {
    if (!document.getElementById("pm-tet-style")) {
      const s = document.createElement("style");
      s.id = "pm-tet-style";
      s.textContent = CSS;
      document.head.appendChild(s);
    }
  }
  function tetrisBody() {
    ensureStyle();
    const b = (a2, label3, cls, aria) => `<button data-tet="${a2}" class="${cls || ""}" tabindex="-1" aria-label="${aria || label3}">${label3}</button>`;
    return `<div class="tt"><div class="tt-main">
    <div class="tt-board" tabindex="0" role="application" aria-label="Tetris board. Arrow keys move, up or X turns, Z turns back, space drops, C holds, P pauses."><canvas id="pm-tet-board" width="${COLS * C}" height="${ROWS * C}"></canvas><div class="tt-ov" id="pm-tet-ov" aria-live="polite"></div></div>
    <div class="tt-side"><div><h5>Hold</h5><canvas id="pm-tet-hold" width="52" height="40"></canvas></div><div><h5>Next</h5><canvas id="pm-tet-next" width="52" height="40"></canvas></div>
      <dl><div><dt>Score</dt><dd id="pm-tet-score">0</dd></div><div><dt>Lines</dt><dd id="pm-tet-lines">0</dd></div><div><dt>Level</dt><dd id="pm-tet-level">1</dd></div><div><dt>Best</dt><dd id="pm-tet-best">0</dd></div></dl></div></div>
    <div class="tt-pad">${b("left", "◀", "", "Move left")}${b("right", "▶", "", "Move right")}${b("rot", "↻", "", "Turn")}${b("soft", "▼", "", "Soft drop")}${b("drop", "Drop", "w", "Hard drop")}${b("hold", "Hold", "w")}${b("pause", "Pause", "w")}${b("new", "New", "w", "New game")}</div>
    <small class="tt-keys">Keys: ← → move · ↑ or X turn · Z turn back · ↓ soft drop · Space drop · C hold · P pause</small></div>`;
  }
  function tetrisMount(box2) {
    root = box2;
    ensureStyle();
    stopRepeat();
    fit();
    window.removeEventListener("resize", onResize);
    window.addEventListener("resize", onResize);
    if (!g) g = fresh();
    const pad = root.querySelector(".tt-pad");
    if (pad) {
      pad.addEventListener("pointerdown", pressDown);
      for (const ev of ["pointerup", "pointercancel", "pointerleave"]) pad.addEventListener(ev, stopRepeat);
    }
    const board = root.querySelector(".tt-board");
    if (board) board.__game = () => g;
    clearInterval(timer);
    last = performance.now();
    timer = setInterval(loop, 33);
    render();
    if (board) board.focus({ preventScroll: true });
  }
  function onResize() {
    if (root) {
      fit();
      render();
    }
  }
  function tetrisStop() {
    clearInterval(timer);
    timer = 0;
    stopRepeat();
    window.removeEventListener("resize", onResize);
    if (g && g.state === "play") pause(true);
    if (g && g.state !== "ready") {
      const s = saved();
      if (g.score > s.best) {
        s.best = g.score;
        save();
      }
    }
    root = null;
  }
  var tetrisTitle = () => "Tetris";
  var tetSummary = () => saved().best > 0 ? { b: saved().best } : null;
  function cleanTet(o) {
    const b = o && typeof o === "object" ? Number(o.b) : 0;
    return Number.isFinite(b) && b > 0 ? { b: Math.min(1e9, Math.floor(b)) } : null;
  }
  function tetrisClean(o) {
    const n = (v) => Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(1e9, Math.floor(Number(v))) : 0;
    return o && typeof o === "object" ? { best: n(o.best), lines: n(o.lines), games: n(o.games) } : { best: 0, lines: 0, games: 0 };
  }

  // src/advanced/27-arcade.js
  var GLYPHS = ["◆", "●", "▲", "★", "♥", "☾", "✿", "⬟"];
  var PROMPTS = {
    tone: ["Sweet", "Playful", "Mysterious", "Tender", "Confident", "Quiet"],
    pace: ["Take your time", "Trade turns leading", "Pause for a check-in", "Keep it light", "Build anticipation", "End with aftercare"],
    focus: ["A shared secret", "A favorite outfit", "A gentle touch", "A playful challenge", "A scene-setting detail", "A reassuring moment"],
    opener: ["Ask what would feel good", "Describe the room", "Offer two choices", "Share a small compliment", "Ask for a color or mood", "Start with a laugh"]
  };
  var DAILY = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  var store = () => {
    if (!ST.arcade || typeof ST.arcade !== "object") ST.arcade = {};
    return ST.arcade;
  };
  function scores() {
    const a2 = store();
    for (const k of ["tttWins", "tttDraws", "snakeBest", "memoryBest", "codeBest", "promptRolls", "games"]) a2[k] = Math.max(0, Math.min(1e7, Math.floor(Number(a2[k]) || 0)));
    if (typeof a2.dailyCode !== "string") a2.dailyCode = "";
    return a2;
  }
  var randId = () => me() + "-" + now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  var roomPlayers = () => (Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).filter((c) => c && Number(c.MemberNumber) > 0 && Number(c.MemberNumber) !== me());
  var freshTtt = (mode) => ({ mode, board: Array(9).fill(""), turn: "x", winner: "", you: "x", over: false, id: "", opponent: 0, opponentName: "", host: false, waiting: false, scored: false });
  var page = "home";
  var game = null;
  var inviteInbox = [];
  var notify = () => {
  };
  var snakeTimer = null;
  var snakeCanvas = null;
  var snakeDir = "right";
  var snakeNext = "right";
  var snake = null;
  function result(b) {
    const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    for (const [a2, c, d] of lines) if (b[a2] && b[a2] === b[c] && b[a2] === b[d]) return b[a2];
    return b.every(Boolean) ? "draw" : "";
  }
  function completeTtt() {
    if (!game || game.scored || !game.winner) return;
    game.scored = true;
    const a2 = scores();
    if (game.winner === "draw") a2.tttDraws++;
    else if (game.winner === game.you) a2.tttWins++;
    a2.games++;
    save();
  }
  function tttState() {
    return game && ["ai", "local", "room"].includes(game.mode) ? game : null;
  }
  function shareState() {
    const g2 = tttState();
    if (!g2 || !g2.host || !g2.opponent) return;
    send("arcade", { a: "state", id: g2.id, b: g2.board.join(""), turn: g2.turn, w: g2.winner, o: g2.opponentName }, g2.opponent);
  }
  function localAiMove() {
    const g2 = tttState();
    if (!g2 || g2.mode !== "ai" || g2.turn !== "o" || g2.over) return;
    const open2 = g2.board.map((v, i) => v ? -1 : i).filter((i) => i >= 0);
    if (!open2.length) return;
    let move2;
    if (g2.level === "hard") {
      const minimax = (b, p) => {
        const r = result(b);
        if (r === "o") return 10;
        if (r === "x") return -10;
        if (r === "draw") return 0;
        const vals = b.map((v, i) => {
          if (v) return null;
          b[i] = p;
          const n = minimax(b, p === "o" ? "x" : "o");
          b[i] = "";
          return n;
        }).filter((v) => v !== null);
        return p === "o" ? Math.max(...vals) : Math.min(...vals);
      };
      move2 = open2.map((i) => {
        g2.board[i] = "o";
        const v = minimax(g2.board, "x");
        g2.board[i] = "";
        return { i, v };
      }).sort((a2, b) => b.v - a2.v)[0].i;
    } else {
      const find = (p) => open2.find((i) => {
        g2.board[i] = p;
        const w = result(g2.board) === p;
        g2.board[i] = "";
        return w;
      });
      move2 = find("o");
      if (move2 == null) move2 = find("x");
      if (move2 == null) move2 = pick(open2);
    }
    applyTttMove(move2, "o");
  }
  function applyTttMove(index, player) {
    const g2 = tttState();
    if (!g2 || g2.over || g2.board[index] || g2.turn !== player) return false;
    g2.board[index] = player;
    g2.winner = result(g2.board);
    g2.over = !!g2.winner;
    g2.turn = g2.over ? "" : player === "x" ? "o" : "x";
    if (g2.over) completeTtt();
    if (g2.mode === "room" && g2.host) shareState();
    return true;
  }
  function newTtt(mode, level = "easy") {
    game = Object.assign(freshTtt(mode), { level });
    page = "ttt";
  }
  function sendInvite(to, kind2) {
    if (!inRoom() || !to) return;
    const id = randId();
    game = Object.assign(freshTtt("room"), { id, opponent: Number(to), opponentName: nameOf(Number(to)) || "Playmate", host: true, waiting: true });
    page = "ttt";
    send("arcade", { a: "invite", id, g: kind2 || "ttt" }, Number(to));
  }
  function startSnake() {
    game = { mode: "snake" };
    page = "snake";
    snakeDir = snakeNext = "right";
    snake = { body: [[5, 7], [4, 7], [3, 7]], food: [9, 7], score: 0, over: false, last: 0 };
    placeFood();
  }
  function placeFood() {
    if (!snake) return;
    const cells = [];
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) if (!snake.body.some(([a2, b]) => a2 === x && b === y)) cells.push([x, y]);
    snake.food = cells.length ? pick(cells) : null;
  }
  function paintSnake() {
    if (!snakeCanvas || !snake) return;
    const score = snakeCanvas.closest("#pm-phone")?.querySelector("#ar-snake-score");
    if (score) score.textContent = String(snake.score);
    const c = snakeCanvas.getContext("2d"), n = 14, s = Math.floor(snakeCanvas.width / n);
    c.clearRect(0, 0, snakeCanvas.width, snakeCanvas.height);
    c.fillStyle = "#140a10";
    c.fillRect(0, 0, snakeCanvas.width, snakeCanvas.height);
    c.strokeStyle = "#3d1d29";
    c.lineWidth = 1;
    for (let i = 1; i < n; i++) {
      c.beginPath();
      c.moveTo(i * s, 0);
      c.lineTo(i * s, n * s);
      c.moveTo(0, i * s);
      c.lineTo(n * s, i * s);
      c.stroke();
    }
    if (snake.food) {
      c.fillStyle = "#e8c86a";
      c.beginPath();
      c.arc((snake.food[0] + 0.5) * s, (snake.food[1] + 0.5) * s, s * 0.32, 0, Math.PI * 2);
      c.fill();
    }
    snake.body.forEach(([x, y], i) => {
      c.fillStyle = i ? "#c8566f" : "#ff91a5";
      c.fillRect(x * s + 1, y * s + 1, s - 2, s - 2);
    });
  }
  function stepSnake() {
    if (!snake || snake.over || page !== "snake") return;
    const g2 = snake;
    snakeDir = snakeNext;
    const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[snakeDir], h = g2.body[0], n = [h[0] + delta[0], h[1] + delta[1]];
    const eat = g2.food && n[0] === g2.food[0] && n[1] === g2.food[1], tail = g2.body[g2.body.length - 1];
    if (n[0] < 0 || n[0] >= 14 || n[1] < 0 || n[1] >= 14 || g2.body.slice(0, eat ? void 0 : -1).some(([x, y]) => x === n[0] && y === n[1])) {
      g2.over = true;
      const a2 = scores();
      a2.snakeBest = Math.max(a2.snakeBest, g2.score);
      a2.games++;
      save();
      paintSnake();
      notify();
      return;
    }
    g2.body.unshift(n);
    if (eat) {
      g2.score++;
      placeFood();
    } else g2.body.pop();
    paintSnake();
  }
  function arcadeTick() {
    if (snake && page === "snake" && !snake.over) stepSnake();
  }
  function stopSnake() {
    clearInterval(snakeTimer);
    snakeTimer = null;
    snakeCanvas = null;
  }
  function codeStart(daily = false, digits = 4) {
    digits = daily ? 4 : Math.max(3, Math.min(5, Number(digits) || 4));
    const secret = [];
    if (daily) {
      let seed = [...DAILY() + ":" + me()].reduce((a2, c) => a2 * 31 + c.charCodeAt(0) >>> 0, 1);
      const random = () => {
        seed = seed * 1664525 + 1013904223 >>> 0;
        return seed / 4294967296;
      };
      while (secret.length < digits) {
        const x = Math.floor(random() * 10);
        if (!secret.includes(x)) secret.push(x);
      }
    } else while (secret.length < digits) {
      const x = Math.floor(Math.random() * 10);
      if (!secret.includes(x)) secret.push(x);
    }
    game = { mode: "code", secret: secret.join(""), guesses: [], daily, digits, limit: digits === 3 ? 8 : digits === 5 ? 12 : 10, done: daily && scores().dailyCode === DAILY() };
    page = "code";
  }
  function codeGuess(root2, redraw) {
    const g2 = game, el = root2 && root2.querySelector("#arc-guess"), value = el ? el.value.replace(/\D/g, "").slice(0, g2 && g2.digits || 4) : "";
    if (!g2 || g2.mode !== "code" || value.length !== g2.digits || g2.done) return;
    if (new Set(value).size !== value.length) {
      g2.error = "Use a different digit in each position.";
      redraw();
      return;
    }
    g2.error = "";
    let exact = 0, close = 0;
    for (let i = 0; i < g2.digits; i++) if (value[i] === g2.secret[i]) exact++;
    else if (g2.secret.includes(value[i])) close++;
    g2.guesses.unshift({ value, exact, close });
    if (exact === g2.digits || g2.guesses.length >= g2.limit) {
      g2.done = true;
      const a2 = scores();
      if (exact === 4) {
        a2.codeBest = a2.codeBest + 1;
        if (g2.daily) a2.dailyCode = DAILY();
      }
      a2.games++;
      save();
    }
    redraw();
  }
  function newMemory() {
    const deck = [...GLYPHS.slice(0, 8), ...GLYPHS.slice(0, 8)].sort(() => Math.random() - 0.5);
    game = { mode: "memory", deck, open: [], matched: [], moves: 0, locked: false, start: now(), done: false };
    page = "memory";
  }
  function showPrompts() {
    const a2 = scores();
    a2.promptRolls++;
    game = { mode: "prompts", card: Object.fromEntries(Object.entries(PROMPTS).map(([k, vals]) => [k, pick(vals)])) };
    page = "prompts";
    save();
  }
  function promptHtml() {
    if (!game || !game.card) return "";
    const labels = { tone: "Tone", pace: "Pace", focus: "Focus", opener: "Opening" };
    return `<div class="ar-card"><small>Optional scene spark · choose together, skip anything that doesn't fit</small>${Object.entries(game.card).map(([k, v]) => `<p><span>${labels[k]}</span><b>${esc(v)}</b></p>`).join("")}<small>These are ideas only. Playmates won't perform an action or change anyone's settings.</small></div><button data-arc="roll">Roll again</button><button data-arc="back">‹ Arcade</button>`;
  }
  function homeHtml() {
    const a2 = scores(), rooms = roomPlayers();
    return `<div class="ar-wrap"><p class="ar-intro">Quick games, little puzzles and optional scene sparks. Nothing here changes anyone's character.</p>
    <div class="ar-grid"><button data-arc="start" data-game="ttt-ai"><b>Tic-Tac-Toe</b><small>Play the phone (easy or hard)</small></button><button data-arc="start" data-game="ttt-local"><b>Pass and play</b><small>Two players, one phone</small></button>
    <button data-arc="start" data-game="snake"><b>Snake</b><small>Collect stars; avoid the walls and yourself</small></button><button data-arc="start" data-game="code" data-digits="3"><b>Codebreaker · Easy</b><small>3 digits · 8 guesses</small></button><button data-arc="start" data-game="code" data-digits="4"><b>Codebreaker · Standard</b><small>4 digits · 10 guesses</small></button><button data-arc="start" data-game="code" data-digits="5"><b>Codebreaker · Hard</b><small>5 digits · 12 guesses</small></button>
    <button data-arc="start" data-game="daily"><b>Daily Code</b><small>${a2.dailyCode === DAILY() ? "Completed today" : "One shared daily puzzle per account"}</small></button><button data-arc="start" data-game="memory"><b>Memory</b><small>Match all eight pairs in as few turns as you can</small></button>
    <button data-arc="roll"><b>Prompt Dice</b><small>Roll a few optional scene ideas</small></button></div>
    ${rooms.length ? `<h4>Playmates in this room</h4><div class="ar-players">${rooms.map((c) => `<button data-arc="invite" data-to="${Number(c.MemberNumber)}">Invite ${esc(nameOf(Number(c.MemberNumber)) || "Playmate")} to Tic-Tac-Toe</button>`).join("")}</div>` : `<small>Room games appear when another Playmates user is in the room.</small>`}
    ${inviteInbox.length ? `<h4>Invites</h4>${inviteInbox.map((v, i) => `<div class="ar-invite"><span>${esc(v.name)} invited you to Tic-Tac-Toe</span><button data-arc="accept" data-i="${i}">Accept</button><button data-arc="decline" data-i="${i}">Decline</button></div>`).join("")}` : ""}
    <div class="ar-score">Wins ${a2.tttWins} · Draws ${a2.tttDraws} · Snake best ${a2.snakeBest} · Memory best ${a2.memoryBest} moves · Codes cracked ${a2.codeBest}</div></div>`;
  }
  function tttHtml() {
    const g2 = tttState();
    if (!g2) return homeHtml();
    const status = g2.waiting ? "Waiting for your Playmate to accept…" : g2.over ? g2.winner === "draw" ? "It's a draw." : g2.winner === g2.you ? "You win!" : "Round over." : `Your turn: ${g2.turn === g2.you ? "you" : g2.mode === "ai" ? "phone" : g2.mode === "local" ? g2.turn === "x" ? "Player 1" : "Player 2" : g2.opponentName}`;
    return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Tic-Tac-Toe</b><p>${esc(status)}</p>${g2.mode === "ai" && !g2.over ? `<small>Difficulty: <button data-arc="level">${g2.level === "hard" ? "Hard" : "Easy"}</button></small>` : g2.mode === "room" ? `<small>${esc(g2.opponentName || "Playmate")} · ${g2.you === "x" ? "you are X" : "you are O"}</small>` : ""}</div>
    <div class="ar-board">${g2.board.map((v, i) => `<button data-arc="cell" data-i="${i}" aria-label="Cell ${i + 1}${v ? ": " + v : ", empty"}" ${v || g2.over || g2.waiting || g2.turn !== g2.you && g2.mode !== "local" ? "disabled" : ""}>${esc(v.toUpperCase())}</button>`).join("")}</div>
    ${g2.over ? `<button data-arc="restart">Play again</button>` : ""}${g2.mode === "room" ? `<button data-arc="leave" class="red">Leave room game</button>` : ""}</div>`;
  }
  function snakeHtml() {
    return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Snake</b><p>Score: <strong id="ar-snake-score">${snake ? snake.score : 0}</strong> · Best: ${scores().snakeBest}</p>${snake && snake.over ? `<b>Game over</b> <button data-arc="snake-new">Play again</button>` : ""}</div>
    <canvas class="ar-snake" id="ar-snake" width="280" height="280" aria-label="Snake board"></canvas><div class="ar-pad"><button data-arc="dir" data-dir="up">↑</button><button data-arc="dir" data-dir="left">←</button><button data-arc="dir" data-dir="down">↓</button><button data-arc="dir" data-dir="right">→</button></div><small>Arrow keys or buttons to steer.</small></div>`;
  }
  function codeHtml() {
    const g2 = game;
    if (!g2 || g2.mode !== "code") return homeHtml();
    const completedDaily = g2.daily && g2.done && !g2.guesses.length;
    return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>${g2.daily ? "Daily Code" : `Codebreaker · ${g2.digits} digits`}</b><p>Guess unique digits. ● = right digit and place; ◇ = right digit, different place.</p><small>${completedDaily ? "You already solved today's puzzle. Come back tomorrow." : g2.done ? g2.guesses[0] && g2.guesses[0].exact === g2.digits ? "Solved!" : "No guesses left; code was " + g2.secret : `${g2.limit - g2.guesses.length} guesses left`}</small></div>${g2.error ? `<small role="alert">${esc(g2.error)}</small>` : ""}
    ${!g2.done ? `<div class="ar-guess"><input id="arc-guess" inputmode="numeric" maxlength="${g2.digits}" placeholder="${g2.digits} different digits" aria-label="${g2.digits} digit guess"><button data-arc="guess">Guess</button></div>` : `<button data-arc="start" data-game="${g2.daily ? "daily" : "code"}" data-digits="${g2.digits}">${g2.daily ? "New daily" : "New code"}</button>`}
    <div class="ar-history">${g2.guesses.map((x) => `<div><code>${esc(x.value)}</code><span>● ${x.exact} · ◇ ${x.close}</span></div>`).join("") || "Your guesses appear here."}</div></div>`;
  }
  function memoryHtml() {
    const g2 = game;
    if (!g2 || g2.mode !== "memory") return homeHtml();
    return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Memory</b><p>${g2.done ? `Solved in ${g2.moves} turns!` : `Moves: ${g2.moves} · Pairs: ${g2.matched.length}/8`}</p></div><div class="ar-memory">${g2.deck.map((v, i) => `<button data-arc="flip" data-i="${i}" aria-label="Card ${i + 1}" ${g2.matched.includes(i) || g2.open.includes(i) || g2.locked || g2.done ? "disabled" : ""}>${g2.matched.includes(i) || g2.open.includes(i) ? v : "?"}</button>`).join("")}</div>${g2.done ? `<button data-arc="start" data-game="memory">Play again</button>` : ""}</div>`;
  }
  function arcadeTitle() {
    return "Arcade";
  }
  function arcadeBack() {
    return page === "home" ? null : { label: "‹ Arcade", attr: 'data-arc="back"' };
  }
  function arcadeBadge() {
    return inviteInbox.length;
  }
  function arcadeBody() {
    const css = `<style>#pm-phone .ar-wrap{display:flex;flex-direction:column;gap:10px;padding-bottom:8px}#pm-phone .ar-intro,#pm-phone .ar-wrap p{margin:0;color:var(--muted);font-size:12px}#pm-phone .ar-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}#pm-phone .ar-grid button{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:4px;min-height:62px;border-radius:12px!important;background:#24121b!important}#pm-phone .ar-grid b{color:#fff}#pm-phone .ar-grid small{font-size:10px}#pm-phone .ar-card{padding:10px 12px;border:1px solid var(--line);border-radius:13px;background:#ffffff0b;display:flex;flex-direction:column;gap:6px}#pm-phone .ar-card>small{font-size:11px}#pm-phone .ar-card p{display:flex;justify-content:space-between;gap:8px}#pm-phone .ar-card p span{color:var(--dim)}#pm-phone .ar-score{border-top:1px solid var(--line);padding-top:8px;font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums}#pm-phone .ar-invite{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:12px}#pm-phone .ar-invite span{flex:1;min-width:120px}#pm-phone .ar-board,#pm-phone .ar-memory{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-width:250px;margin:auto;width:100%}#pm-phone .ar-board button{height:68px;border-radius:14px!important;font-size:26px!important;font-weight:700}#pm-phone .ar-board button:disabled{opacity:1;color:#fff}#pm-phone .ar-board button:nth-child(odd){color:#f2b5c4}#pm-phone .ar-board button:nth-child(even){color:#e8c86a}#pm-phone .ar-board button[data-arc=cell]:disabled:empty{opacity:.5}#pm-phone .ar-players{display:flex;flex-wrap:wrap;gap:4px}#pm-phone .ar-memory{grid-template-columns:repeat(4,1fr);max-width:280px}#pm-phone .ar-memory button{height:52px;font-size:20px!important;border-radius:12px!important}#pm-phone .ar-guess{display:flex;gap:5px}#pm-phone .ar-guess input{width:135px!important;text-align:center;letter-spacing:.3em;font-variant-numeric:tabular-nums}#pm-phone .ar-history{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--muted)}#pm-phone .ar-history>div{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding:4px}#pm-phone .ar-snake{align-self:center;width:min(280px,100%);height:auto;border:1px solid var(--line);border-radius:12px;background:#140a10}#pm-phone .ar-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}#pm-phone .ar-pad button{height:38px;font-size:18px!important}#pm-phone .ar-wrap button.red{color:#ffc2c2}</style>`;
    let body = page === "ttt" ? tttHtml() : page === "snake" ? snakeHtml() : page === "code" ? codeHtml() : page === "memory" ? memoryHtml() : page === "prompts" ? promptHtml() : homeHtml();
    return css + body;
  }
  function arcadeMount(root2) {
    const c = root2 && root2.querySelector("#ar-snake");
    if (!c) {
      snakeCanvas = null;
      clearInterval(snakeTimer);
      snakeTimer = null;
      return;
    }
    snakeCanvas = c;
    paintSnake();
    if (!snakeTimer) snakeTimer = setInterval(arcadeTick, 180);
  }
  function arcadeStop() {
    stopSnake();
  }
  function arcadeClick(d, root2, redraw) {
    const a2 = d.arc, i = Number(d.i) || 0;
    if (a2 === "back") {
      const g2 = tttState();
      if (g2 && g2.mode === "room" && g2.opponent) send("arcade", { a: "leave", id: g2.id }, g2.opponent);
      page = "home";
      game = null;
      stopSnake();
      redraw();
      return true;
    }
    if (a2 === "start") {
      if (d.game === "ttt-ai") newTtt("ai");
      else if (d.game === "ttt-local") newTtt("local");
      else if (d.game === "snake") startSnake();
      else if (d.game === "code") codeStart(false, Number(d.digits) || 4);
      else if (d.game === "daily") codeStart(true);
      else if (d.game === "memory") newMemory();
      stopSnake();
      redraw();
      return true;
    }
    if (a2 === "roll") {
      showPrompts();
      redraw();
      return true;
    }
    if (a2 === "cell") {
      const g2 = tttState();
      if (!g2 || g2.over || g2.waiting) return true;
      if (g2.mode === "room" && g2.turn !== g2.you) return true;
      if (applyTttMove(i, g2.turn)) {
        if (g2.mode === "room" && !g2.host) send("arcade", { a: "move", id: g2.id, i }, g2.opponent);
        else if (g2.mode === "ai" && !g2.over) {
          redraw();
          setTimeout(() => {
            localAiMove();
            notify();
          }, 350);
          return true;
        }
        redraw();
      }
      return true;
    }
    if (a2 === "level") {
      const g2 = tttState();
      if (g2) g2.level = g2.level === "easy" ? "hard" : "easy";
      redraw();
      return true;
    }
    if (a2 === "restart") {
      const g2 = tttState();
      if (g2 && g2.mode === "room") {
        game = null;
        page = "home";
      } else newTtt(g2 && g2.mode || "ai", g2 && g2.level || "easy");
      redraw();
      return true;
    }
    if (a2 === "invite") {
      sendInvite(Number(d.to), "ttt");
      redraw();
      return true;
    }
    if (a2 === "accept" || a2 === "decline") {
      const v = inviteInbox[i];
      if (!v) return true;
      inviteInbox.splice(i, 1);
      if (a2 === "accept") {
        game = Object.assign(freshTtt("room"), { id: v.id, opponent: v.from, opponentName: v.name, you: "o", host: false, waiting: true });
        page = "ttt";
        send("arcade", { a: "accept", id: v.id }, v.from);
      } else send("arcade", { a: "decline", id: v.id }, v.from);
      redraw();
      return true;
    }
    if (a2 === "leave") {
      const g2 = tttState();
      if (g2 && g2.mode === "room") send("arcade", { a: "leave", id: g2.id }, g2.opponent);
      game = null;
      page = "home";
      redraw();
      return true;
    }
    if (a2 === "guess") {
      codeGuess(root2, redraw);
      return true;
    }
    if (a2 === "flip") {
      const g2 = game;
      if (!g2 || g2.mode !== "memory" || g2.locked || g2.open.includes(i) || g2.matched.includes(i) || g2.done) return true;
      g2.open.push(i);
      if (g2.open.length === 2) {
        g2.moves++;
        if (g2.deck[g2.open[0]] === g2.deck[g2.open[1]]) {
          g2.matched.push(...g2.open);
          g2.open = [];
          if (g2.matched.length === 16) {
            g2.done = true;
            const a3 = scores();
            a3.memoryBest = !a3.memoryBest ? g2.moves : Math.min(a3.memoryBest, g2.moves);
            a3.games++;
            save();
          }
        } else {
          g2.locked = true;
          setTimeout(() => {
            if (game === g2) {
              g2.open = [];
              g2.locked = false;
              notify();
            }
          }, 700);
        }
      }
      redraw();
      return true;
    }
    if (a2 === "snake-new") {
      startSnake();
      redraw();
      return true;
    }
    if (a2 === "dir") {
      setDirection(d.dir);
      return true;
    }
    return false;
  }
  function setDirection(dir) {
    if (!["up", "down", "left", "right"].includes(dir)) return;
    if (dir === "up" && snakeDir !== "down" || dir === "down" && snakeDir !== "up" || dir === "left" && snakeDir !== "right" || dir === "right" && snakeDir !== "left") snakeNext = dir;
  }
  function arcadeKey(e, root2, redraw) {
    if (page === "snake") {
      const k = { ArrowUp: "up", w: "up", ArrowDown: "down", s: "down", ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right" }[e.key];
      if (k) {
        setDirection(k);
        e.preventDefault();
        return true;
      }
    }
    if (page === "code" && e.key === "Enter") {
      e.preventDefault();
      codeGuess(root2, redraw);
      return true;
    }
    return false;
  }
  function arcadeNotify(fn) {
    notify = typeof fn === "function" ? fn : () => {
    };
  }
  function onArcadeMsg(m, from) {
    if (!from || !Number.isInteger(Number(from)) || from === me() || !inRoom()) return;
    const act3 = String(m.a || ""), id = String(m.id || "").slice(0, 80);
    if (act3 === "invite" && m.g === "ttt" && /^[\w-]{4,80}$/.test(id)) {
      if (inviteInbox.length < 5 && !inviteInbox.some((x) => x.id === id)) inviteInbox.push({ id, from, name: nameOf(from) || "Playmate", at: now() });
      notify();
      return;
    }
    const g2 = tttState();
    if (!g2 || g2.mode !== "room" || g2.id !== id || Number(g2.opponent) !== Number(from)) return;
    if (act3 === "decline" || act3 === "leave") {
      game = null;
      page = "home";
      notify();
      return;
    }
    if (act3 === "accept" && g2.host && g2.waiting) {
      g2.waiting = false;
      g2.opponentName = nameOf(from) || g2.opponentName;
      shareState();
      notify();
      return;
    }
    if (act3 === "state" && !g2.host && (g2.waiting || g2.turn !== g2.you)) {
      const b = String(m.b || "");
      if (!/^[xo ]{9}$/.test(b) || !["x", "o", "", "draw"].includes(m.w || "")) return;
      g2.board = [...b].map((x) => x === " " ? "" : x);
      g2.turn = ["x", "o"].includes(m.turn) ? m.turn : "";
      g2.winner = m.w || "";
      g2.over = !!g2.winner;
      g2.waiting = false;
      if (g2.over) completeTtt();
      notify();
      return;
    }
    if (act3 === "move" && g2.host && !g2.waiting && !g2.over && g2.turn === "o") {
      const i = Number(m.i);
      if (!Number.isInteger(i) || i < 0 || i > 8 || g2.board[i]) return;
      if (applyTttMove(i, "o")) {
        shareState();
        notify();
      }
    }
  }

  // src/communication/24-messages.js
  var TUNES = {
    chime: ["Chime", "sine", [[784, 0.11], [988, 0.11], [1319, 0.28]]],
    bubbles: ["Bubbles", "sine", [[660, 0.07], [880, 0.07], [1100, 0.07], [880, 0.15]]],
    purr: ["Purr", "triangle", [[220, 0.15], [262, 0.15], [220, 0.15], [330, 0.3]]],
    marimba: ["Marimba", "sine", [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.28]]],
    classic: ["Classic", "square", [[880, 0.12], [0, 0.05], [880, 0.12]]]
  };
  var CSS2 = `#pm-phone .mg-list{display:flex;flex-direction:column;gap:2px}
#pm-phone .mg-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);padding:8px 6px 2px}
#pm-phone .ph-body button.mg-row{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:14px;color:var(--ink)}
#pm-phone .ph-body button.mg-row:hover,#pm-phone .ph-body button.mg-row:focus-visible{background:#ffffff12}
#pm-phone .ph-body button.mg-row:focus-visible{outline:2px solid var(--pink)}
#pm-phone .mg-av{position:relative;flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font:700 16px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;background:linear-gradient(145deg,#8d3550,#3d2447)}
#pm-phone .mg-dot{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:#7bd88f;box-shadow:0 0 0 2px #1d0e15}
#pm-phone .mg-main{flex:1;min-width:0;display:flex;flex-direction:column}
#pm-phone .mg-name{font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pm-phone .mg-sub{color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pm-phone .mg-n{flex:none;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--gold);color:#2a1018;font:700 12px/20px 'Hanken Grotesk',system-ui,sans-serif;text-align:center}
#pm-phone .mg-empty{color:var(--dim);font-size:13px;padding:6px}
#pm-phone .mg-thread{display:flex;flex-direction:column;gap:6px;padding-bottom:4px}
#pm-phone .mg-b{max-width:84%;padding:7px 12px;border-radius:17px;overflow-wrap:anywhere;font-size:14px;line-height:1.35}
#pm-phone .mg-b.me{align-self:flex-end;background:linear-gradient(145deg,#c8566f,#8d3550);color:#fff;border-bottom-right-radius:5px}
#pm-phone .mg-b.they{align-self:flex-start;background:#ffffff18;border-bottom-left-radius:5px}
#pm-phone .mg-b i{display:block;font-style:normal;font-size:10px;opacity:.6;margin-top:1px}
#pm-phone .mg-note{align-self:center;color:var(--dim);font-size:12px;text-align:center;padding:2px 8px}
#pm-phone .mg-compose{flex:none;display:flex;gap:6px;padding:6px 12px 2px}
#pm-phone .mg-in{flex:1;min-width:0;font:14px 'Hanken Grotesk',system-ui,sans-serif;color:#fff;background:#ffffff12;border:1px solid var(--line);border-radius:999px;padding:8px 14px;outline:none}
#pm-phone .mg-in:focus{border-color:var(--pink)}
#pm-phone .mg-in:disabled{opacity:.5}
#pm-phone .mg-send{all:unset;cursor:pointer;flex:none;padding:0 14px;border-radius:999px;background:linear-gradient(145deg,#c8566f,#8d3550);color:#fff;font:700 13px/34px 'Hanken Grotesk',system-ui,sans-serif}
#pm-phone .mg-send:hover{filter:brightness(1.12)}
#pm-phone .mg-vol{display:inline-block;min-width:38px;text-align:center;color:var(--muted);font-weight:600;font-size:13px}
#pm-phone .mg-thread button{align-self:center}
#pm-phone .mg-ctl{border-top:1px solid var(--line);margin-top:8px;padding-top:8px}
#pm-phone .mg-st{align-self:flex-end;color:var(--dim);font-size:11px;margin:-3px 6px 0}
#pm-phone .mg-st.rd{color:var(--pink)}
#pm-toast{all:unset;box-sizing:border-box;position:fixed;top:14px;right:16px;z-index:2147483002;max-width:min(300px,calc(100vw - 32px));cursor:pointer;display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:18px;background:#2a1018f2;border:1px solid #c8566f88;color:#f7e9ec;box-shadow:0 8px 26px #000a;font:14px/1.35 'Hanken Grotesk',system-ui,sans-serif;animation:pm-toast .22s ease-out}
#pm-toast b{color:#fff}#pm-toast span{color:#f2d3da;overflow-wrap:anywhere}
@keyframes pm-toast{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
@keyframes pm-ring{0%,100%{transform:translate(0,0) rotate(0)}15%{transform:translate(-3px,1px) rotate(-1.5deg)}30%{transform:translate(3px,-1px) rotate(1.5deg)}45%{transform:translate(-3px,0) rotate(-1deg)}60%{transform:translate(3px,1px) rotate(1deg)}75%{transform:translate(-2px,0)}}
#pm-phone.ring,#pm-phone-btn.ring{animation:pm-ring .5s ease-in-out 2}
#pm-phone .mg-b{position:relative}
#pm-phone .ph-body button.mg-rp{all:unset;cursor:pointer;position:absolute;top:1px;right:7px;padding:0 4px;font-size:12px;line-height:16px;color:#fff;opacity:.4}
#pm-phone .mg-b.me .ph-body button.mg-rp,#pm-phone .mg-b.me button.mg-rp{left:7px;right:auto}
#pm-phone .mg-b:hover button.mg-rp,#pm-phone .ph-body button.mg-rp:focus-visible{opacity:1}
#pm-phone .mg-q{display:block;margin:0 0 4px;padding:3px 8px;border-left:3px solid #f2b5c4;background:#00000030;border-radius:6px;font-size:12px;color:#f2d3da;overflow-wrap:anywhere}
#pm-phone .mg-quote{flex:none;display:flex;align-items:center;gap:6px;margin:4px 12px 0;padding:4px 8px;border-left:3px solid var(--pink);background:#ffffff10;border-radius:8px;font-size:12px;color:var(--muted)}
#pm-phone .mg-quote span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pm-phone .mg-quote button{all:unset;cursor:pointer;padding:0 4px;color:var(--pink)}
#pm-phone .mg-nick{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:2px 0 6px}
#pm-phone .mg-nick input{flex:1;min-width:130px;font:13px 'Hanken Grotesk',system-ui,sans-serif;color:#fff;background:#ffffff12;border:1px solid var(--line);border-radius:999px;padding:6px 12px;outline:none}
#pm-phone .mg-nick input:focus{border-color:var(--pink)}
#pm-phone .mg-row2{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
#pm-toast .pm-tq{display:flex;gap:8px;align-items:center;margin-top:4px}
#pm-toast .pm-tq button{all:unset;cursor:pointer;color:#f2b5c4;font-size:12px;font-weight:600}
#pm-toast .pm-tq input{flex:1;min-width:0;font:13px 'Hanken Grotesk',system-ui,sans-serif;color:#fff;background:#ffffff14;border:1px solid #4a2430;border-radius:999px;padding:4px 10px;outline:none}
#pm-toast .pm-tm{display:flex;flex-direction:column;gap:2px}
@media (prefers-reduced-motion:reduce){#pm-phone.ring,#pm-phone-btn.ring,#pm-toast{animation:none}}`;
  var MS = { quote: null, nickEdit: null, data: null, dataKey: "", saveT: 0, thread: null, online: /* @__PURE__ */ new Map(), onlineAt: 0, askedAt: 0, stick: false, lastSend: 0, sock: false, ctx: null, toastT: 0, wipe: 0, err: "" };
  var bn = (x) => S[x] === false ? false : true;
  function ensureStyle2() {
    if (!document.getElementById("pm-msg-style")) {
      const s = document.createElement("style");
      s.id = "pm-msg-style";
      s.textContent = CSS2;
      document.head.appendChild(s);
    }
  }
  var myMn = () => Number(P() && P().MemberNumber) || 0;
  function data() {
    const mn = myMn();
    if (!mn) return { threads: {} };
    const k = "BnBPlaymates:msgs:" + mn;
    if (MS.data && MS.dataKey === k) return MS.data;
    let d = null;
    try {
      d = JSON.parse(localStorage.getItem(k) || "null");
    } catch (e) {
      d = null;
    }
    if (!d || typeof d !== "object" || !d.threads || typeof d.threads !== "object") d = { threads: {} };
    MS.data = d;
    MS.dataKey = k;
    return d;
  }
  var threads = () => data().threads;
  function saveMsgs() {
    clearTimeout(MS.saveT);
    MS.saveT = setTimeout(() => {
      if (MS.data) {
        try {
          localStorage.setItem(MS.dataKey, JSON.stringify(MS.data));
        } catch (e) {
        }
      }
    }, 800);
  }
  var clean = (m) => String(m == null ? "" : m).replace(/[\u0000-\u001f\u007f\uE000-\uF8FF]/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
  var blocked = (mn) => {
    const C2 = P() || {};
    return [C2.BlackList, C2.GhostList].some((l) => Array.isArray(l) && l.includes(mn));
  };
  function realName(mn) {
    const t = threads()[mn];
    if (t && t.name) return t.name;
    const o = MS.online.get(mn);
    if (o && o.name) return o.name;
    const fn = P() && P().FriendNames, n = fn instanceof Map ? fn.get(mn) : fn && fn[mn];
    return n ? String(n) : "#" + mn;
  }
  var nick = (mn) => {
    const n = (data().nick || {})[mn];
    return n ? String(n) : "";
  };
  function setNick(mn, text) {
    const d = data(), x = clean(text).slice(0, 24);
    d.nick = d.nick || {};
    if (x) d.nick[mn] = x;
    else delete d.nick[mn];
    saveMsgs();
  }
  var nameOf2 = (mn) => nick(mn) || realName(mn);
  var fresh2 = () => MS.onlineAt > 0 && Date.now() - MS.onlineAt < 18e4;
  var hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  function getThread(mn) {
    const th = threads();
    return th[mn] || (th[mn] = { name: "", list: [], unread: 0, last: 0 });
  }
  function addMsg(mn, name, mine, x, extra) {
    const th = threads(), t = getThread(mn);
    if (name) t.name = name;
    t.list.push(Object.assign({ t: Date.now(), me: !!mine, x }, extra || {}));
    if (t.list.length > 120) t.list.splice(0, t.list.length - 120);
    t.last = Date.now();
    const ks = Object.keys(th);
    if (ks.length > 40) ks.sort((a2, b) => th[a2].last - th[b].last).slice(0, ks.length - 40).forEach((k) => delete th[k]);
    return t;
  }
  var RC = "BnBPMRead";
  var encodeId = (n) => "⁣" + (n & 65535).toString(2).padStart(16, "0").replace(/0/g, "​").replace(/1/g, "‌") + "⁣";
  function decodeId(raw) {
    const m = /\u2063([\u200B\u200C]{16})\u2063\s*$/.exec(raw);
    return m ? { text: raw.slice(0, m.index), id: parseInt(m[1].replace(/\u200B/g, "0").replace(/\u200C/g, "1"), 2) || 0 } : { text: raw, id: 0 };
  }
  function playTune(name, vol) {
    try {
      const AC = W.AudioContext || W.webkitAudioContext;
      if (!AC) return false;
      const v = Math.min(100, Math.max(0, Number(vol === void 0 || vol === null ? 40 : vol)));
      if (!v) return false;
      const ctx = MS.ctx || (MS.ctx = new AC());
      if (ctx.state === "suspended" && ctx.resume) ctx.resume();
      const [, type, seq] = TUNES[name] || TUNES.chime, peak = v / 100 * (type === "square" ? 0.08 : 0.22);
      let t = ctx.currentTime + 0.03;
      for (const [f, d] of seq) {
        if (f) {
          const o = ctx.createOscillator(), g2 = ctx.createGain();
          o.type = type;
          o.frequency.setValueAtTime(f, t);
          g2.gain.setValueAtTime(1e-4, t);
          g2.gain.linearRampToValueAtTime(peak, t + 0.015);
          g2.gain.exponentialRampToValueAtTime(1e-4, t + d + 0.12);
          o.connect(g2);
          g2.connect(ctx.destination);
          o.start(t);
          o.stop(t + d + 0.14);
        }
        t += d;
      }
      return true;
    } catch (e) {
      warn("tune:", e);
      return false;
    }
  }
  function buzz() {
    try {
      if (navigator.vibrate) navigator.vibrate([120, 70, 120]);
    } catch (e) {
    }
    for (const el of [document.getElementById("pm-phone"), document.getElementById("pm-phone-btn")]) if (el) {
      el.classList.remove("ring");
      void el.offsetWidth;
      el.classList.add("ring");
      setTimeout(() => el.classList.remove("ring"), 1300);
    }
  }
  var stopKeys = (e) => e.stopPropagation();
  function toast(mn, name, x, opts) {
    ensureStyle2();
    let el = document.getElementById("pm-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "pm-toast";
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      el.addEventListener("click", (e) => {
        const b = e.target.closest ? e.target.closest("button") : null;
        if (e.target.closest && e.target.closest(".pm-tq")) {
          if (b && b.dataset.act === "r") quickReply(el);
          else if (b && b.dataset.act === "s") quickSend(el);
          return;
        }
        const m = Number(el.dataset.mn);
        el.remove();
        openPhone("messages");
        openThread(m);
      });
      el.addEventListener("keydown", (e) => {
        stopKeys(e);
        if (e.target && e.target.tagName === "INPUT" && e.key === "Enter") {
          e.preventDefault();
          quickSend(el);
        }
      });
      el.addEventListener("keyup", stopKeys);
      el.addEventListener("wheel", stopKeys);
      document.body.appendChild(el);
    }
    const on = !!(opts && opts.online);
    el.dataset.mn = String(mn);
    el.dataset.online = on ? "1" : "";
    el.innerHTML = `<div class="pm-tm"><b>${esc(name)}</b><span>${esc(x.length > 90 ? x.slice(0, 89) + "…" : x)}</span></div>` + (on ? "" : '<div class="pm-tq"><button data-act="r">Reply</button></div>');
    clearTimeout(MS.toastT);
    MS.toastT = setTimeout(() => {
      const t = document.getElementById("pm-toast");
      if (t) t.remove();
    }, 6500);
  }
  function quickReply(el) {
    const q = el.querySelector(".pm-tq");
    if (!q) return;
    q.innerHTML = '<input class="pm-ti" maxlength="300" autocomplete="off" placeholder="Reply to ' + esc(nameOf2(Number(el.dataset.mn))) + '"><button data-act="s">Send</button>';
    clearTimeout(MS.toastT);
    MS.toastT = setTimeout(() => {
      const t = document.getElementById("pm-toast");
      if (t) t.remove();
    }, 45e3);
    const i = q.querySelector("input");
    if (i) i.focus();
  }
  function quickSend(el) {
    const mn = Number(el.dataset.mn), i = el.querySelector(".pm-ti");
    if (!i || !mn) return;
    const x = clean(i.value);
    if (!x) return;
    const r = msgSendTo(mn, x);
    if (!r.ok) {
      i.placeholder = r.why || "That didn't send.";
      return;
    }
    const t = threads()[mn];
    if (t) {
      t.unread = 0;
      receiptFor(mn, t);
    }
    saveMsgs();
    clearTimeout(MS.toastT);
    el.remove();
    drawPhone();
  }
  function cameOnline(list) {
    if (S.msgDnd || dndOn() || !list.length) return;
    const cur = document.getElementById("pm-toast");
    if (cur && !cur.dataset.online) return;
    const first = list[0];
    toast(first, nameOf2(first), list.length === 1 ? "is online" : "and " + (list.length - 1) + " other" + (list.length > 2 ? "s" : "") + " are online", { online: true });
  }
  function ring(mn, name, x) {
    if (S.msgDnd || dndOn()) return;
    if (bn("msgSound")) playTune(S.msgTune, S.msgVolume);
    if (bn("msgVibrate")) buzz();
    if (bn("msgToast")) toast(mn, name, x);
  }
  function onBeep(d) {
    try {
      if (d && d.BeepType === KB) {
        klockBeep(Number(d.MemberNumber), String(d.Message || ""));
        return;
      }
      if (!bn("msgOn") || !d) return;
      const mn = Number(d.MemberNumber);
      if (d.BeepType === RC) {
        const r = /^BnBPMRead:(\d{1,5})$/.exec(String(d.Message || ""));
        if (r && mn && mn !== myMn() && !blocked(mn)) gotRead(mn, Number(r[1]));
        return;
      }
      if (d.BeepType) return;
      const mk = decodeId(String(d.Message == null ? "" : d.Message)), x = clean(mk.text);
      if (!x || !mn || mn === myMn() || blocked(mn)) return;
      const ph = phoneState(), viewing = ph.open && ph.app === "messages" && MS.thread === mn;
      const t = addMsg(mn, String(d.MemberName || "").slice(0, 40), false, x);
      t.lastIn = mk.id ? { id: mk.id, sent: false } : null;
      if (!viewing) {
        t.unread = (t.unread || 0) + 1;
        ring(mn, nameOf2(mn), x);
      } else MS.stick = true;
      saveMsgs();
      drawPhone();
      if (viewing) seeThread();
    } catch (e) {
      warn("message:", e);
    }
  }
  function gotRead(mn, id) {
    if (S.msgReceipts === false) return;
    const t = threads()[mn];
    if (!t) return;
    let idx = -1;
    for (let i = t.list.length - 1; i >= 0; i--) if (t.list[i].me && t.list[i].id === id) {
      idx = i;
      break;
    }
    if (idx < 0) return;
    const at = Date.now();
    let ch = false;
    for (let i = 0; i <= idx; i++) if (t.list[i].me && !t.list[i].read) {
      t.list[i].read = at;
      ch = true;
    }
    if (ch) {
      saveMsgs();
      drawPhone();
    }
  }
  function receiptFor(mn, t) {
    if (!t || S.msgReceipts === false || !t.lastIn || t.lastIn.sent) return;
    try {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    } catch (e) {
    }
    t.lastIn.sent = true;
    saveMsgs();
    const id = t.lastIn.id;
    try {
      if (peers.has(mn) && charOf(mn)) send("msgRead", { id }, mn);
      else if (typeof W.ServerSend === "function") W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: RC, Message: RC + ":" + id });
    } catch (e) {
      warn("receipt:", e);
    }
  }
  function seeThread() {
    const mn = MS.thread, ph = phoneState();
    if (!mn || !ph.open || ph.app !== "messages") return false;
    const t = threads()[mn];
    const el = document.getElementById("pm-toast");
    if (el && Number(el.dataset.mn) === mn) {
      clearTimeout(MS.toastT);
      el.remove();
    }
    if (t && t.unread) {
      t.unread = 0;
      saveMsgs();
      drawPhone();
    }
    receiptFor(mn, t);
    return true;
  }
  function onQueryResult(d) {
    if (!d || d.Query !== "OnlineFriends" || !Array.isArray(d.Result)) return;
    const prev = MS.online, first = MS.onlineAt === 0;
    MS.online = new Map(d.Result.filter((r) => r && Number(r.MemberNumber)).map((r) => [Number(r.MemberNumber), { name: String(r.MemberName || ""), room: r.Private ? "" : String(r.ChatRoomName || "") }]));
    MS.onlineAt = Date.now();
    if (!first && bn("msgOn") && bn("msgOnline")) {
      const came = [...MS.online.keys()].filter((m) => !prev.has(m) && m !== myMn() && !blocked(m));
      if (came.length) cameOnline(came);
    }
    const ph = phoneState();
    if (ph.open && ph.app === "messages") drawPhone();
  }
  function queryOnline(force, gap) {
    const t = Date.now();
    if (t - MS.askedAt < (force ? 4e3 : gap || 3e4)) return;
    MS.askedAt = t;
    try {
      if (typeof W.ServerSend === "function") W.ServerSend("AccountQuery", { Query: "OnlineFriends" });
    } catch (e) {
      warn("online query:", e);
    }
  }
  function msgSync() {
    ensureStyle2();
    const s = W.ServerSocket;
    if (!MS.sock && s && typeof s.on === "function") {
      s.on("AccountBeep", onBeep);
      s.on("AccountQueryResult", onQueryResult);
      MS.sock = true;
    }
    if (!MS.hooked) {
      MS.hooked = true;
      try {
        hook("ServerAccountBeep", 0, (args, next2) => {
          const d = args && args[0];
          if (d && (d.BeepType === RC || d.BeepType === KB)) return void 0;
          return next2(args);
        });
      } catch (e) {
        warn("receipt hook:", e);
      }
    }
    const ph = phoneState(), inMsg = ph.open && ph.app === "messages";
    if (bn("msgOn")) queryOnline(false, inMsg ? 2e4 : ph.open ? 45e3 : 6e4);
    if (inMsg) seeThread();
    if (MS.wipe && Date.now() > MS.wipe) {
      MS.wipe = 0;
      if (ph.open && ph.app === "messages") drawPhone();
    }
  }
  var msgBadge = () => Object.values(threads()).reduce((s, t) => s + (Number(t.unread) || 0), 0);
  var msgInThread = () => MS.thread !== null;
  var msgTitle = () => MS.thread ? nameOf2(MS.thread) : "Messages";
  var msgBack = () => MS.thread ? { label: "‹ Messages", attr: 'data-msg="back"' } : { label: "‹ Home", attr: 'data-home="1"' };
  function msgStick() {
    const s = MS.stick;
    MS.stick = false;
    return s;
  }
  function friendRows() {
    const C2 = P() || {}, th = threads(), set2 = /* @__PURE__ */ new Set();
    for (const m of Array.isArray(C2.FriendList) ? C2.FriendList : []) set2.add(Number(m));
    for (const m of Object.keys(th)) set2.add(Number(m));
    for (const m of MS.online.keys()) set2.add(m);
    set2.delete(myMn());
    set2.delete(0);
    return [...set2].filter((m) => !blocked(m)).map((m) => ({ mn: m, name: nameOf2(m), on: MS.online.has(m), room: (MS.online.get(m) || {}).room || "", t: th[m] || null })).sort((a2, b) => (b.t ? b.t.unread || 0 : 0) - (a2.t ? a2.t.unread || 0 : 0) || (a2.on === b.on ? 0 : a2.on ? -1 : 1) || (b.t ? b.t.last : 0) - (a2.t ? a2.t.last : 0) || a2.name.localeCompare(b.name));
  }
  function rowHtml(f) {
    const last2 = f.t && f.t.list.length ? f.t.list[f.t.list.length - 1] : null, un = f.t ? f.t.unread || 0 : 0;
    const sub = last2 ? (last2.me ? "You: " : "") + last2.x : f.on ? f.room ? "in " + f.room : "online" : "offline";
    return `<button class="mg-row" data-msg="open" data-mn="${f.mn}"${nick(f.mn) ? ` title="${esc(realName(f.mn))}"` : ""} aria-label="${esc(f.name)}${f.on ? ", online" : ""}${un ? ", " + un + " unread" : ""}"><span class="mg-av">${esc(f.name.replace(/^#/, "").charAt(0).toUpperCase() || "?")}${f.on ? '<i class="mg-dot"></i>' : ""}</span><span class="mg-main"><span class="mg-name">${esc(f.name)}</span><span class="mg-sub">${esc(sub)}</span></span>${un ? `<span class="mg-n">${un > 99 ? "99+" : un}</span>` : ""}</button>`;
  }
  function controlsHtml() {
    const tune = (TUNES[S.msgTune] || TUNES.chime)[0], vol = Number(S.msgVolume === void 0 ? 40 : S.msgVolume);
    return `<div class="mg-ctl"><small>Messages go as the game's friend beeps, so they reach friends who are online. Chats stay in this browser.</small>
    <button data-msg="dnd">Do not disturb: ${S.msgDnd ? "on" : "off"}</button><button data-msg="sound">Tune: ${bn("msgSound") ? "on" : "off"}</button><button data-msg="tune">${esc(tune)}</button><button data-msg="play">▶ Play</button>
    <button data-msg="vol" data-d="-10">Vol −</button><span class="mg-vol">${vol}%</span><button data-msg="vol" data-d="10">Vol +</button>
    <button data-msg="vib">Vibrate: ${bn("msgVibrate") ? "on" : "off"}</button><button data-msg="wipe" class="red">${MS.wipe ? "Really delete everything?" : "Delete all chats"}</button></div>`;
  }
  function listHtml() {
    if (!bn("msgOn")) return `<p class="mg-empty">Messages are switched off. Turn them on with <b>Messages</b> on the Consent page.</p>`;
    const rows = friendRows(), on = rows.filter((f) => f.on), off = rows.filter((f) => !f.on);
    let h = `<div class="mg-list">`;
    if (!rows.length) h += `<p class="mg-empty">No friends to message yet. Add friends in the game's Friends screen and they'll show up here.</p>`;
    if (on.length) h += `<div class="mg-h">Online</div>` + on.map(rowHtml).join("");
    if (off.length) h += `<div class="mg-h">${fresh2() ? "Offline" : "Friends"}</div>` + off.slice(0, 60).map(rowHtml).join("");
    return h + `</div>` + controlsHtml();
  }
  var stateHtml = (m) => `<div class="mg-st${m.read ? " rd" : ""}" role="status">${m.read ? "Read " + esc(hhmm(m.read)) : m.st === "unsure" ? "Sent (the game reported an error)" : "Sent"}</div>`;
  var QUOTE = /^\u21AA \u201C([^\u201D]{0,100})\u201D ([\s\S]*)$/;
  var bubble = (m, i) => {
    const q = QUOTE.exec(m.x);
    return `<div class="mg-b ${m.me ? "me" : "they"}">${q ? `<span class="mg-q">${esc(q[1])}</span>${esc(q[2])}` : esc(m.x)}<i>${esc(hhmm(m.t))}</i><button class="mg-rp" data-msg="quote" data-i="${i}" aria-label="Reply to this message" title="Reply to this message">↩</button></div>`;
  };
  function threadHtml() {
    const mn = MS.thread, t = threads()[mn], list = t ? t.list : [], off = fresh2() && !MS.online.has(mn);
    let h = `<div class="mg-thread">`;
    if (MS.nickEdit === mn) h += `<div class="mg-nick"><input id="pm-nick-in" data-th="${mn}" maxlength="24" autocomplete="off" placeholder="Nickname for ${esc(realName(mn))}" value="${esc(nick(mn))}"><button data-msg="nicksave">Save</button>${nick(mn) ? '<button data-msg="nickclear">Remove</button>' : ""}<button data-msg="nickcancel">Cancel</button></div>`;
    if (!list.length) h += `<p class="mg-note">Say hi to ${esc(nameOf2(mn))}.</p>`;
    h += list.map((m, i) => bubble(m, i) + (i === list.length - 1 && m.me ? stateHtml(m) : "")).join("");
    if (off) h += `<p class="mg-note">${esc(nameOf2(mn))} is offline. Messages only reach friends who are online.</p>`;
    if (MS.err) h += `<p class="mg-note">${esc(MS.err)}</p>`;
    h += `<div class="mg-row2"><button data-msg="nick" class="dim">${nick(mn) ? "Change nickname" : "Nickname"}</button>${list.length ? '<button data-msg="clear" class="dim">Clear this chat</button>' : ""}</div>`;
    return h + `</div>`;
  }
  function msgBody() {
    ensureStyle2();
    return MS.thread ? threadHtml() : listHtml();
  }
  function msgFoot() {
    if (!MS.thread) return "";
    const off = fresh2() && !MS.online.has(MS.thread);
    const q = MS.quote && MS.quote.mn === MS.thread ? `<div class="mg-quote"><span>Replying to “${esc(MS.quote.x)}”</span><button data-msg="unquote" aria-label="Cancel reply">×</button></div>` : "";
    return q + `<div class="mg-compose"><input id="pm-msg-in" class="mg-in" data-th="${MS.thread}" maxlength="300" autocomplete="off" placeholder="${off ? "Offline right now" : "Message " + esc(nameOf2(MS.thread))}"${off ? " disabled" : ""}><button class="mg-send" data-msg="send" aria-label="Send">Send</button></div>`;
  }
  function openThread(mn) {
    if (MS.thread !== mn) {
      MS.quote = null;
      MS.nickEdit = null;
    }
    MS.thread = mn;
    MS.err = "";
    const t = threads()[mn];
    if (t) t.unread = 0;
    MS.stick = true;
    queryOnline(true);
    saveMsgs();
    drawPhone();
    seeThread();
    const i = document.getElementById("pm-msg-in");
    if (i && !i.disabled) i.focus();
  }
  function send2() {
    const inp = document.getElementById("pm-msg-in"), mn = MS.thread;
    if (!inp || !mn) return;
    let x = clean(inp.value);
    if (!x) return;
    if (MS.quote && MS.quote.mn === mn) x = clean("↪ “" + MS.quote.x.replace(/[\u201C\u201D]/g, '"') + "” " + x);
    const t02 = Date.now();
    if (t02 - MS.lastSend < 600) return;
    MS.lastSend = t02;
    if (typeof W.ServerSend !== "function") {
      MS.err = "Messages need the game's server connection.";
      drawPhone();
      return;
    }
    const tt = getThread(mn), id = tt.seq = (Number(tt.seq) || 0) % 65534 + 1, wire2 = S.msgReceipts === false ? x : x + encodeId(id);
    let why2 = "";
    try {
      W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: "", Message: wire2 });
    } catch (e) {
      warn("send:", e);
      why2 = String(e && e.message || e).slice(0, 90);
    }
    MS.err = why2 ? "The game reported an error while sending (" + why2 + "). It may still have gone through." : "";
    addMsg(mn, "", true, x, { id, st: why2 ? "unsure" : "sent" });
    inp.value = "";
    MS.quote = null;
    saveMsgs();
    MS.stick = true;
    drawPhone();
    const i = document.getElementById("pm-msg-in");
    if (i && !i.disabled) i.focus();
  }
  function msgSendTo(mn, text) {
    const x = clean(text);
    mn = Number(mn);
    if (!x || !mn) return { ok: false, why: "Nothing to send." };
    if (typeof W.ServerSend !== "function") return { ok: false, why: "Messages need the game's server connection." };
    const t02 = Date.now();
    if (t02 - MS.lastSend < 600) return { ok: false, why: "One moment." };
    MS.lastSend = t02;
    const tt = getThread(mn), id = tt.seq = (Number(tt.seq) || 0) % 65534 + 1, wire2 = S.msgReceipts === false ? x : x + encodeId(id);
    let why2 = "";
    try {
      W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: "", Message: wire2 });
    } catch (e) {
      warn("send:", e);
      why2 = String(e && e.message || e).slice(0, 90);
    }
    addMsg(mn, "", true, x, { id, st: why2 ? "unsure" : "sent" });
    saveMsgs();
    drawPhone();
    return { ok: true, why: why2 };
  }
  function msgClick(ds) {
    const a2 = ds.msg;
    if (a2 === "open") {
      openThread(Number(ds.mn));
      return;
    }
    if (a2 === "back") {
      MS.thread = null;
      MS.err = "";
      MS.quote = null;
      MS.nickEdit = null;
      drawPhone();
      return;
    }
    if (a2 === "quote") {
      const t = threads()[MS.thread], m = t && t.list[Number(ds.i)];
      if (m) {
        const q = QUOTE.exec(m.x);
        MS.quote = { mn: MS.thread, x: (q ? q[2] : m.x).slice(0, 70) };
        drawPhone();
        const i = document.getElementById("pm-msg-in");
        if (i && !i.disabled) i.focus();
      }
      return;
    }
    if (a2 === "unquote") {
      MS.quote = null;
      drawPhone();
      return;
    }
    if (a2 === "nick") {
      MS.nickEdit = MS.thread;
      drawPhone();
      const i = document.getElementById("pm-nick-in");
      if (i) {
        i.focus();
        i.select();
      }
      return;
    }
    if (a2 === "nicksave") {
      saveNick();
      return;
    }
    if (a2 === "nickclear") {
      setNick(MS.thread, "");
      MS.nickEdit = null;
      drawPhone();
      return;
    }
    if (a2 === "nickcancel") {
      MS.nickEdit = null;
      drawPhone();
      return;
    }
    if (a2 === "send") {
      send2();
      return;
    }
    if (a2 === "clear") {
      const th = threads();
      if (MS.thread && th[MS.thread]) th[MS.thread].list = [];
      saveMsgs();
      drawPhone();
      return;
    }
    if (a2 === "dnd") S.msgDnd = !S.msgDnd;
    else if (a2 === "sound") S.msgSound = !bn("msgSound");
    else if (a2 === "vib") {
      S.msgVibrate = !bn("msgVibrate");
      if (S.msgVibrate) buzz();
    } else if (a2 === "tune") {
      const k = Object.keys(TUNES), i = k.indexOf(S.msgTune);
      S.msgTune = k[(i + 1) % k.length];
      playTune(S.msgTune, S.msgVolume);
    } else if (a2 === "play") playTune(S.msgTune, S.msgVolume);
    else if (a2 === "vol") {
      S.msgVolume = Math.min(100, Math.max(0, (Number(S.msgVolume === void 0 ? 40 : S.msgVolume) || 0) + Number(ds.d)));
      playTune(S.msgTune, S.msgVolume);
    } else if (a2 === "wipe") {
      if (MS.wipe && Date.now() < MS.wipe) {
        data().threads = {};
        saveMsgs();
        MS.wipe = 0;
        MS.thread = null;
      } else MS.wipe = Date.now() + 5e3;
    }
    save();
    drawPhone();
  }
  function saveNick() {
    const i = document.getElementById("pm-nick-in");
    if (i && MS.thread) setNick(MS.thread, i.value);
    MS.nickEdit = null;
    drawPhone();
  }
  var msgEnter = (id) => id === "pm-nick-in" ? saveNick() : send2();
  var msgOpened = () => {
    queryOnline(true);
    seeThread();
  };

  // src/communication/30-key.js
  var PRESETS = [["1 h", HOUR], ["4 h", 4 * HOUR], ["12 h", 12 * HOUR], ["1 day", DAY], ["3 days", 3 * DAY], ["7 days", 7 * DAY]];
  var MAXLEN = 30 * DAY;
  var BEG = [
    ["Hi {h}, just checking in. Is there any chance of an early peek at the key?", "Hello {h}, thinking of you. Any news about my key?", "{h}, how is my key doing today?", "Hey {h}, I'm curious how long you plan to keep me locked up."],
    ["{h}, I'm starting to get a little restless. Could we talk about my key?", "Hi {h}, I can't stop thinking about the key. Any chance?", "{h}, a little warm and a lot distracted here. Would you consider letting me out?", "Hey {h}, I've been good. Is the key still far away?"],
    ["{h}, please, I'm getting really needy. Can I have the key?", "I can't sit still, {h}. Please think about letting me out.", "{h}, I'm squirming over here. What would it take to get the key?", "Please, {h}, I'm aching. I'll be good, I promise."],
    ["{h}, please, I'm begging. I can barely think straight.", "I'm trembling, {h}. Please, please let me have the key.", "{h}, I'll do anything. I'm so desperate I can't focus on anything else.", "Please {h}, I can't take much more of this."],
    ["{h}, PLEASE. I'm out of my mind. The key, I'm begging you.", "I'm shaking and I can't stop. Please, {h}, please let me out.", "{h}... please... I'll promise anything. Anything. Please.", "I'm completely wrecked, {h}. Please, please, please."]
  ];
  var TAIL_RUN = ["I still have {left} to go.", "There's {left} left on my timer.", "{left} left, and it feels like forever."];
  var TAIL_DONE = ["My timer has run out.", "The time is up now.", "My time ran out a while ago."];
  var dur = (ms) => {
    const m = Math.max(1, Math.ceil(ms / MIN));
    if (m >= 2880) return Math.floor(m / 1440) + " days " + Math.round(m % 1440 / 60) + " h";
    if (m >= 60) return Math.floor(m / 60) + " h " + m % 60 + " min";
    return m + " min";
  };
  var keyDone = () => !!ST.key && !ST.key.open && now() >= ST.key.end;
  var keyLeft = () => ST.key ? Math.max(0, ST.key.end - now()) : 0;
  var holderMn = () => Number(S.keyHolder) || lockHolder() || 0;
  var holderName = () => {
    const mn = holderMn();
    return !mn ? "" : Number(S.keyHolder) === mn && S.keyHolderName || nameOf2(mn);
  };
  var keyBadge = () => (S.keyBadge !== false && keyDone() ? 1 : 0) + klockBadge();
  var keyLine = () => klockLine() || (!ST.key ? "No timer" : keyDone() ? "Time's up" : dur(keyLeft()) + " left");
  var keyTitle = () => "Key";
  var sigLast = "";
  var confirmUntil = 0;
  var info = "";
  var styled = false;
  function keyTick() {
    const lk = klockTick(), K = ST.key;
    if (K && !K.open && now() >= K.end && !K.notified) {
      K.notified = true;
      save();
      try {
        if (!dndOn()) local("Your key timer is up. Open the Key app on your phone.");
      } catch (e) {
      }
    }
    const s = K ? Math.floor(keyLeft() / MIN) + "|" + keyDone() : "-";
    const ch = s !== sigLast || lk;
    sigLast = s;
    return ch;
  }
  function startTimer(ms) {
    ms = clamp(Number(ms) || 0, MIN, MAXLEN);
    if (!ms) return;
    ST.key = { start: now(), end: now() + ms, begs: 0, lastBeg: 0, notified: false };
    save();
  }
  function extend(ms) {
    const K = ST.key;
    if (!K) return;
    if (now() >= K.end) {
      K.end = now() + ms;
      K.notified = false;
    } else K.end = Math.min(K.end + ms, now() + MAXLEN);
    save();
  }
  function beg() {
    const mn = holderMn();
    if (!mn) return "Pick a keyholder first.";
    const gap = clamp(Number(S.keyBegEvery) || 15, 1, 720) * MIN, K = ST.key, last2 = K ? K.lastBeg : Number(S.keyLastBeg) || 0;
    if (now() - last2 < gap) return "Give them a moment: you can beg again in " + dur(gap - (now() - last2)) + ".";
    let tier = 0;
    try {
      tier = clamp(desire().tier, 0, 4);
    } catch (e) {
    }
    let x = pick(BEG[tier]).replace(/\{h\}/g, holderName() || "you");
    if (K) x += " " + (keyDone() ? pick(TAIL_DONE) : pick(TAIL_RUN).replace("{left}", dur(keyLeft())));
    const r = msgSendTo(mn, x);
    if (!r.ok) return r.why || "That didn't send.";
    if (K) {
      K.begs++;
      K.lastBeg = now();
    } else S.keyLastBeg = now();
    save();
    return "Sent to " + (holderName() || "your keyholder") + (r.why ? " (the game reported a problem, it may not have arrived)." : ".");
  }
  function keyClick(d) {
    const a2 = d.kt;
    if (ST.klock && a2 !== "beg" && a2 !== "holder" && a2 !== "lockholder") return;
    if (a2 === "start") startTimer(Number(d.ms));
    else if (a2 === "add") extend(Number(d.ms));
    else if (a2 === "clear") {
      ST.key = null;
      save();
    } else if (a2 === "end") {
      if (now() < confirmUntil) {
        ST.key = null;
        confirmUntil = 0;
        save();
      } else {
        confirmUntil = now() + 5e3;
      }
    } else if (a2 === "holder") {
      S.keyHolder = Number(d.mn) || 0;
      S.keyHolderName = S.keyHolder ? nameOf2(S.keyHolder) : "";
      save();
    } else if (a2 === "lockholder") {
      S.keyHolder = 0;
      S.keyHolderName = "";
      save();
    } else if (a2 === "beg") info = beg();
    if (a2 !== "beg") info = "";
    drawPhone();
  }
  var CSS3 = `#pm-phone .ky-big{font:700 30px/1.1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .ky-bar{height:8px;border-radius:5px;background:#ffffff14;overflow:hidden;margin:6px 0 4px}
#pm-phone .ky-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--pink),var(--rose));border-radius:5px}
#pm-phone .ky-note{color:var(--dim);font-size:12px}#pm-phone .ky-info{color:var(--gold);font-size:13px;margin-top:6px}`;
  function keyBody() {
    if (!styled) {
      styled = true;
      if (!document.getElementById("pm-key-style")) {
        const s = document.createElement("style");
        s.id = "pm-key-style";
        s.textContent = CSS3;
        document.head.appendChild(s);
      }
    }
    const K = ST.key, presets = PRESETS.map(([l, ms]) => `<button data-kt="start" data-ms="${ms}">${l}</button>`).join("");
    let timer3;
    if (!K) timer3 = `<div class="rc-s"><h4>Timer</h4><div class="ky-note">No session running. Start one:</div>${presets}<small>A promise between you and your keyholder. It can't lock or unlock your items.</small></div>`;
    else {
      const done = keyDone(), frac = clamp((now() - K.start) / (K.end - K.start), 0, 1);
      let boost = 0;
      try {
        boost = Math.round(desire().keyBoost || 0);
      } catch (e) {
      }
      const adds = [["+1 h", HOUR], ["+6 h", 6 * HOUR], ["+1 day", DAY]].map(([l, ms]) => `<button data-kt="add" data-ms="${ms}">${l}</button>`).join("");
      timer3 = `<div class="rc-s"><h4>Timer</h4><div class="ky-big">${done ? "Time's up" : esc(dur(keyLeft())) + " left"}</div>
      <div class="ky-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><i style="width:${Math.round(frac * 100)}%"></i></div>
      <div class="ky-note">${done ? "Ended " + esc(new Date(K.end).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })) : "Ends " + esc(new Date(K.end).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }))}${S.keyDesire === false ? "" : " · Desire +" + boost + " from the clock"}</div>
      ${adds}${done ? `<button data-kt="clear">Clear timer</button>` : `<button class="red" data-kt="end">${now() < confirmUntil ? "Tap again to end" : "End early"}</button>`}
      ${done ? `<div class="ky-note" style="margin-top:6px">Another round:</div>${presets}` : ""}</div>`;
    }
    const mn = holderMn(), lh = lockHolder();
    const friends = (friendRows() || []).slice(0, 10).map((f) => `<button data-kt="holder" data-mn="${f.mn}" class="${f.mn === mn ? "" : "dim"}">${esc(f.name)}${f.on ? " ·" : ""}</button>`).join("") || `<div class="ky-note">No friends to pick from yet.</div>`;
    const who2 = `<div class="rc-s"><h4>Keyholder</h4><div>${mn ? esc(holderName()) + (Number(S.keyHolder) ? "" : ' <span class="ky-note">(holds your remote lock)</span>') : '<span class="ky-note">Nobody picked</span>'}</div>${friends}${lh && Number(S.keyHolder) ? `<button data-kt="lockholder">Use my remote lock holder</button>` : ""}</div>`;
    const begs = K && K.begs ? `<div class="ky-note">You have begged ${K.begs} time${K.begs === 1 ? "" : "s"} this session.</div>` : "";
    const bg = `<div class="rc-s"><h4>Beg for the key</h4><div class="ky-note">Sends your keyholder a message, worded by how needy you are right now.</div><button data-kt="beg" ${mn ? "" : "disabled"}>Beg for the key</button>${begs}${info ? `<div class="ky-info" role="status">${esc(info)}</div>` : ""}</div>`;
    const kl = klockBody();
    return kl.locked ? kl.html + bg : kl.html + timer3 + who2 + bg;
  }

  // src/management/27-update.js
  var CHANNEL = /^(beta|main)$/.test("beta") ? "beta" : "beta";
  var RAW = "https://raw.githubusercontent.com/Ziro2/bnb-playmates/" + CHANNEL + "/";
  var WEB = "https://github.com/Ziro2/bnb-playmates/blob/" + CHANNEL + "/CHANGELOG.md";
  var EVERY = 6 * 3600 * 1e3;
  var U = { remote: "", news: [], pending: null, checking: false, at: 0, err: "" };
  var parse = (v) => {
    const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v || "").trim());
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  var cmp = (a2, b) => {
    const x = parse(a2), y = parse(b);
    if (!x || !y) return 0;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  };
  var clean2 = (t, n) => String(t || "").replace(/[\u0000-\u001f\u007f​-‏⁠-⁤]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
  function sections(md) {
    const out = [];
    let cur = null, notes = false;
    for (const raw of String(md || "").replace(/\r/g, "").split("\n")) {
      const h = /^##\s+(\d+\.\d+\.\d+)\b/.exec(raw);
      if (h) {
        cur = { v: h[1], head: "", items: [] };
        out.push(cur);
        notes = false;
        continue;
      }
      if (!cur || notes) continue;
      if (/^\*\*NOTES/.test(raw)) {
        notes = true;
        continue;
      }
      const b = /^-\s+(.*)$/.exec(raw);
      if (b) {
        if (/^developer note\b/i.test(b[1])) continue;
        const t = /^\*\*(.+?)\*\*/.exec(b[1]);
        cur.items.push(clean2(t ? t[1].replace(/[:.]\s*$/, "") : b[1].split(/[.:]/)[0], 60));
      } else if (!cur.head && raw.trim() && !/^#/.test(raw)) cur.head = clean2(raw.replace(/\*\*/g, "").replace(/\.$/, ""), 90);
    }
    return out;
  }
  var between = (secs, from, to) => secs.filter((s) => cmp(s.v, from) > 0 && cmp(s.v, to) <= 0);
  function shortText(list) {
    const first = list[0];
    if (!first) return "";
    const items = list.flatMap((s) => s.items).filter(Boolean).slice(0, 4);
    return clean2((first.head ? first.head + ". " : "") + items.join(" · "), 230);
  }
  function longText(list) {
    return list.slice(0, 3).map((s) => s.v + (s.head ? ": " + s.head : "") + (s.items.length ? "\n  • " + s.items.slice(0, 6).join("\n  • ") : "")).join("\n");
  }
  function beep2(text) {
    try {
      if (typeof W.ServerAccountBeep !== "function" || !me()) return false;
      W.ServerAccountBeep({ MemberNumber: me(), MemberName: "BnB Playmates", BeepType: "", Message: text, ChatRoomName: null, ChatRoomSpace: "", Private: false, BeepTimer: Date.now() });
      return true;
    } catch (e) {
      warn("update beep:", e);
      return false;
    }
  }
  function announce(title, list, how) {
    const body = shortText(list);
    const sent = beep2(title + (body ? "\n" + body : ""));
    U.pending = { text: title + "\n" + longText(list) + (how ? "\n" + how : "") + "\nFull list: " + WEB };
    flush();
    return sent;
  }
  function flush() {
    if (U.pending && local(U.pending.text, "#9fe0c0")) U.pending = null;
  }
  async function get(file) {
    const r = await fetch(RAW + file, { cache: "no-store" });
    if (!r.ok) throw new Error(file + " " + r.status);
    return r.text();
  }
  function keepNews(secs, remote) {
    const mine = secs.filter((s) => cmp(s.v, remote) <= 0).slice(0, 5).map((s) => ({ v: clean2(s.v, 12), head: clean2(s.head, 220), items: (s.items || []).slice(0, 8).map((x) => clean2(x, 180)) }));
    if (mine.length && JSON.stringify(mine) !== JSON.stringify(ST.news)) {
      ST.news = mine;
      save();
    }
  }
  async function updateCheck(force) {
    if (U.checking || !force && S.updCheck === false) return U;
    if (!force && Date.now() - U.at < EVERY - 6e4) return U;
    U.checking = true;
    U.at = Date.now();
    U.err = "";
    try {
      const pkg = JSON.parse(await get("package.json")), remote = String(pkg.version || "");
      if (!parse(remote)) throw new Error("no version");
      U.remote = remote;
      const secs = sections(await get("CHANGELOG.md"));
      keepNews(secs, remote);
      if (cmp(remote, VERSION) > 0) {
        U.news = between(secs, VERSION, remote);
        if (force || S.updTold !== remote) {
          S.updTold = remote;
          save();
          announce("BnB Playmates " + remote + " is out (you have " + VERSION + ")", U.news.length ? U.news : [{ v: remote, head: "", items: [] }], W.BnBPlaymatesLoader ? "Reload the game to get it." : "Violentmonkey updates it by itself within a day. To get it now: Violentmonkey dashboard, the refresh icon on BnB Playmates, then reload the game. Or install the auto-updating version: github.com/Ziro2/bnb-playmates");
        }
      } else {
        U.news = secs.filter((s) => s.v === VERSION);
        if (S.updSeen !== VERSION) {
          const first = !S.updSeen;
          S.updSeen = VERSION;
          save();
          if (!first && U.news.length) announce("BnB Playmates updated to " + VERSION, U.news, "");
        }
      }
    } catch (e) {
      U.err = String(e && e.message || e).slice(0, 80);
    }
    U.checking = false;
    return U;
  }
  var updateStatus = () => U.err ? "Couldn't reach GitHub (" + U.err + ")." : !U.remote ? "Not checked yet." : cmp(U.remote, VERSION) > 0 ? "Version " + U.remote + " is out; you have " + VERSION + "." : "You're up to date (" + VERSION + ").";
  var timer2 = 0;
  function updateStart() {
    if (timer2) return;
    timer2 = 1;
    setTimeout(() => {
      updateCheck(false);
      setInterval(() => {
        updateCheck(false);
      }, EVERY);
    }, 2e4);
    setInterval(flush, 15e3);
  }

  // src/communication/32-news.js
  var info2 = "";
  var latest = () => ST.news[0] ? ST.news[0].v : "";
  var newsTitle = () => "What's new";
  var newsBadge = () => latest() && cmp(latest(), S.newsSeen || "0.0.0") > 0 ? 1 : 0;
  function newsBody() {
    if (latest() && S.newsSeen !== latest()) {
      S.newsSeen = latest();
      save();
    }
    const cards = ST.news.map((n) => {
      const tag = n.v === VERSION ? "you have this" : cmp(n.v, VERSION) > 0 ? "newer than yours" : "";
      return `<div class="rc-s"><h4>${esc(n.v)}${tag ? ` <span class="nw-tag">${esc(tag)}</span>` : ""}</h4>${n.head ? `<div class="nw-head">${esc(n.head)}</div>` : ""}${n.items.length ? `<ul class="nw-list">${n.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("");
    return `<style>#pm-phone .nw-tag{font-size:11px;color:#e8c86a;font-weight:500}#pm-phone .nw-head{color:var(--muted);font-size:13px;margin-bottom:4px}#pm-phone .nw-list{margin:4px 0 0;padding-left:18px;color:var(--muted);font-size:13px}#pm-phone .nw-list li{margin:3px 0}</style>
    ${cards || `<div class="rc-s"><div class="nw-head">Nothing saved yet. Tap Check for updates (it needs to reach GitHub).</div></div>`}
    <div class="rc-s"><button data-nw="check">Check for updates</button><div class="nw-head" role="status">${esc(info2 || updateStatus())}</div></div>`;
  }
  function newsClick(d) {
    if (d.nw === "check") {
      info2 = "Checking…";
      drawPhone();
      updateCheck(true).then(() => {
        info2 = "";
        drawPhone();
      });
      return;
    }
    drawPhone();
  }

  // src/communication/39-locks.js
  var MAX = 20;
  var tab = "shop";
  var armed = "";
  var note = "";
  var money = () => {
    const m = Number(W.Player && W.Player.Money);
    return Number.isFinite(m) ? m : null;
  };
  var canPay = () => typeof W.CharacterChangeMoney === "function" && money() !== null;
  var label = (id) => {
    const n = padAsset(id), a2 = (Array.isArray(W.Asset) ? W.Asset : []).find((x) => x && x.Name === n);
    return String(a2 && (a2.Description || a2.Name) || n).replace(/([a-z])([A-Z])/g, "$1 $2");
  };
  var span = (ms) => {
    const m = Math.max(1, Math.ceil(ms / MIN));
    return m >= 2880 ? Math.floor(m / 1440) + " days" : m >= 60 ? Math.floor(m / 60) + " h " + m % 60 + " min" : m + " min";
  };
  function buy(id, redraw) {
    const p = TIERS.find((x) => x.id === id);
    if (!p) return;
    if (have(id) >= MAX) {
      note = "You already have " + MAX + " of those.";
      armed = "";
      return redraw();
    }
    if (!canPay()) {
      note = "This game version doesn't let apps take money, so buying is off.";
      armed = "";
      return redraw();
    }
    const before = money();
    if (before < p.price) {
      note = "Not enough money: " + p.name + " costs $" + p.price + " and you have $" + before + ".";
      armed = "";
      return redraw();
    }
    if (armed !== id) {
      armed = id;
      note = "";
      return redraw();
    }
    armed = "";
    try {
      W.CharacterChangeMoney(W.Player, -p.price);
    } catch (e) {
      note = "The game wouldn't take the payment.";
      return redraw();
    }
    if (money() > before - p.price) {
      note = "The game didn't take the payment, so nothing was bought.";
      return redraw();
    }
    if (!S.locksOwned || typeof S.locksOwned !== "object") S.locksOwned = {};
    S.locksOwned[id] = have(id) + 1;
    note = "Bought a " + p.name + " for $" + p.price + ". It's in your keyring.";
    save();
    redraw();
  }
  function locksClick(d, redraw) {
    if (d.lk === "tab") {
      tab = d.t === "ring" ? "ring" : "shop";
      armed = "";
      note = "";
      redraw();
    } else if (d.lk === "buy") buy(String(d.id), redraw);
    else if (d.lk === "no") {
      armed = "";
      redraw();
    }
  }
  var locksLeave = () => {
    armed = "";
    note = "";
    tab = "shop";
  };
  function shopHtml() {
    const m = money(), row = (p) => {
      const act3 = armed === p.id ? `<button class="red" data-lk="buy" data-id="${p.id}">Pay $${p.price}</button><button class="dim" data-lk="no">Cancel</button>` : `<button data-lk="buy" data-id="${p.id}" ${canPay() && m >= p.price && have(p.id) < MAX ? "" : "disabled"}>Buy $${p.price}</button>`;
      return `<div class="rc-s"><h4>${esc(p.name)} · you have ${have(p.id)}</h4><small>${esc(p.blurb)}</small>
      <ul class="lk-opts">${p.opts.map((o) => `<li>${esc(OPT_LABEL[o])}</li>`).join("")}</ul><div><small>Goes on as: ${esc(label(p.id))}</small></div><div>${act3}</div></div>`;
    };
    return `<div class="rc-s"><small>${m === null ? "This game version doesn't show your money, so buying is off." : "Your money: <b>$" + m + "</b>"}. Each lock is a real padlock in the game, and it is used up when it goes on. A lock only has the options listed under it. The safeword opens every lock.</small></div>${note ? `<div class="ky-info" role="status">${esc(note)}</div>` : ""}${TIERS.map(row).join("")}`;
  }
  function ringHtml() {
    const t = now(), mine = TIERS.filter((p) => have(p.id) > 0), L = ST.klock;
    const owned2 = mine.length ? mine.map((p) => `<div><b>${esc(p.name)}</b> ×${have(p.id)}</div>`).join("") : `<small>Nothing yet. Buy a lock in the Lockshop.</small>`;
    const worn3 = L ? `<div><b>${esc(tierName(L.lockId))}</b> on you, key held by ${esc(L.holderName || "someone")} · ${L.hide ? "time hidden" : L.end ? esc(span(Math.max(0, L.end - t))) + " left" : "no time set"}</div>` : `<small>You aren't locked in.</small>`;
    const held = Object.entries(ST.kholds || {}).filter(([, h]) => h && h.ok);
    const keys = held.length ? held.map(([mn, h]) => `<div><b>${esc(h.name || "#" + mn)}</b> · ${esc(tierName(h.tier))}${h.role === "dep" ? " (deputy)" : ""} · ${h.hide && h.role !== "dep" ? "time hidden" : h.end ? esc(span(Math.max(0, h.end - t))) + " left" : "no time set"}</div>`).join("") : `<small>You hold no keys.</small>`;
    return `<div class="rc-s"><h4>Your locks</h4>${owned2}</div><div class="rc-s"><h4>On you</h4>${worn3}</div><div class="rc-s"><h4>Keys you hold</h4>${keys}<div><small>Open the Key app to manage them.</small></div></div>`;
  }
  function locksBody() {
    const b = (id, name) => `<button data-lk="tab" data-t="${id}" class="${tab === id ? "" : "dim"}" aria-pressed="${tab === id}">${name}</button>`;
    return `<div class="rc-s">${b("shop", "Lockshop")}${b("ring", "Keyring")}</div>${tab === "ring" ? ringHtml() : shopHtml()}`;
  }

  // src/communication/38-store.js
  var SYSTEM = ["store", "settings"];
  var CATALOG = [
    { id: "messages", name: "Messages", desc: "Chat with friends who run Playmates, even when they are in another room." },
    { id: "remote", name: "Remote", desc: "Let people work your toys, and work theirs, with the permissions you set. Has the safety pause." },
    { id: "key", name: "Key", desc: "Keyholder timers and key locks: lock yourself in, or hold someone's key." },
    { id: "pet", name: "Pet", desc: "A small pet to feed, play with and look after." },
    { id: "tetris", name: "Tetris", desc: "A game for when you're waiting. Keeps your best scores." },
    { id: "arcade", name: "Arcade", desc: "Play Tic-Tac-Toe against the phone or a Playmate, Snake, Memory, Codebreaker and optional Prompt Dice." },
    { id: "lovense", name: "Lovense", desc: "Connect your real Lovense toy and let your in-game toys move it." },
    { id: "xtoys", name: "XToys", desc: "Connect XToys and let your in-game toys move your real toy." },
    { id: "locks", name: "Playmate Locks", desc: "Buy locks with your game money (Lockshop) and keep track of them (Keyring). They go on your chastity as real padlocks." },
    { id: "news", name: "What's new", desc: "What changed in each Playmates update." }
  ];
  var known = (id) => CATALOG.some((a2) => a2.id === id);
  var installed = (id) => SYSTEM.includes(id) || (S.appsOn || []).includes(id);
  var hint = "";
  var busy = {};
  var note2 = "";
  var names = () => Object.fromEntries(CATALOG.map((a2) => [a2.id, a2.name]));
  var setHint = (id) => {
    hint = known(id) ? id : "";
  };
  function whyNot(id) {
    if (SYSTEM.includes(id)) return "It's part of the phone.";
    if (id === "key" && (ST.klock || Object.keys(ST.kholds || {}).length)) return "Finish your key locks first (you're locked in, or you hold someone's key).";
    const r = ST.remote;
    if (id === "remote" && r && (Object.keys(r.holds || {}).length || Object.keys(r.grants || {}).length)) return "Remote control is in use. End it first, or use the safety pause.";
    return "";
  }
  function install(id, redraw) {
    if (!known(id) || installed(id) || busy[id]) return;
    busy[id] = true;
    note2 = "";
    redraw();
    setTimeout(() => {
      delete busy[id];
      if (!(S.appsOn || []).includes(id)) S.appsOn = (S.appsOn || []).concat([id]);
      if (hint === id) hint = "";
      note2 = names()[id] + " is installed.";
      save();
      redraw();
    }, 1400);
  }
  function remove(id, redraw) {
    const why2 = whyNot(id);
    if (why2) {
      note2 = "Can't remove it: " + why2;
      redraw();
      return;
    }
    S.appsOn = (S.appsOn || []).filter((x) => x !== id);
    if (id === "lovense") S.irlLov = false;
    if (id === "xtoys") S.irlXt = false;
    if (id === "lovense" || id === "xtoys") irlStop(true);
    note2 = names()[id] + " is removed. Its settings are kept.";
    save();
    redraw();
  }
  function storeClick(d, redraw) {
    if (d.st === "get") install(d.id, redraw);
    else if (d.st === "del") remove(d.id, redraw);
  }
  function storeBody(p) {
    const esc3 = p.esc, row = (a2) => {
      const on = installed(a2.id), b = on ? 0 : Number(p.badge(a2.id)) || 0;
      const act3 = busy[a2.id] ? `<button disabled>Installing…</button>` : on ? `<button data-app="${a2.id}">Open</button><button class="dim" data-st="del" data-id="${a2.id}">Remove</button>` : `<button data-st="get" data-id="${a2.id}">Install</button>`;
      return `<div class="rc-s st-app"><button class="ph-app st-ico" data-app="${a2.id}" tabindex="-1" aria-hidden="true"><span class="ph-ico">${p.icon(a2.id)}</span></button><div class="st-t"><h4>${esc3(a2.name)}</h4><small>${esc3(a2.desc)}${b ? ` <b class="st-w">${b} waiting. Install it to answer.</b>` : ""}</small><div>${act3}</div></div></div>`;
    };
    const h = hint && !installed(hint) ? `<div class="ky-info" role="status">Install ${esc3(names()[hint])} to open it.</div>` : "";
    const n = note2 ? `<div class="ky-info" role="status">${esc3(note2)}</div>` : "";
    const mine = CATALOG.filter((a2) => installed(a2.id)), more2 = CATALOG.filter((a2) => !installed(a2.id));
    return `<div class="rc-s"><small>Apps live on your phone only. Removing one just hides it, and everything you set up in it is kept.</small></div>${h}${n}${more2.length ? `<div class="st-h">Get</div>${more2.map(row).join("")}` : ""}${mine.length ? `<div class="st-h">Installed</div>${mine.map(row).join("")}` : ""}`;
  }
  var storeWaiting = (badge) => CATALOG.reduce((n, a2) => n + (installed(a2.id) ? 0 : Number(badge(a2.id)) || 0), 0);
  var storeLeave = () => {
    note2 = "";
    hint = "";
  };

  // src/communication/23-phone.js
  var SVG = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  var ICON = {
    store: SVG('<path d="M5 8.5h14l-1 11.5H6z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>'),
    remote: SVG('<rect x="8" y="3" width="8" height="18" rx="4"/><circle cx="12" cy="8" r="1.6"/><path d="M10.5 13h3M10.5 16.5h3M4.5 7.5a8 8 0 0 0 0 7M19.5 7.5a8 8 0 0 1 0 7"/>'),
    pet: SVG('<path d="M12 3.5c3.6 0 6 3.6 6 7.6 0 3.8-2.6 6.4-6 6.4s-6-2.6-6-6.4c0-4 2.4-7.6 6-7.6z"/><path d="M9.5 10.5h.01M14.5 10.5h.01M10.5 13.5c.9.8 2.1.8 3 0M8 20.5h8"/>'),
    settings: SVG('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
    messages: SVG('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 10h8M8 13h5"/>'),
    locks: SVG('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5"/>'),
    key: SVG('<circle cx="8" cy="12" r="3.6"/><path d="M11.6 12H21M17 12v3.5M20 12v2.5"/>'),
    lovense: SVG('<path d="M12 20.5s-7-4.4-7-10a4 4 0 0 1 7-2.6 4 4 0 0 1 7 2.6c0 5.6-7 10-7 10z"/>'),
    xtoys: SVG('<path d="M7 17a5 5 0 0 1 10 0M12 12V4M9 7l3-3 3 3"/>'),
    news: SVG('<path d="M5 4h11l3 3v13H5z"/><path d="M8 9h8M8 12h8M8 15h5"/>'),
    tetris: SVG('<rect x="4" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="15" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="8" width="5.5" height="5.5" rx="1"/><rect x="4" y="2.5" width="5.5" height="5.5" rx="1"/>'),
    arcade: SVG('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M10 10v4M15 10h.01M17 12h.01M14 15h.01"/>'),
    phone: SVG('<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M10.5 18.5h3"/>'),
    home: SVG('<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>'),
    grid: SVG('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
    finger: SVG('<path d="M7 5.500a8 8 0 0 1 13 6.500c0 2-.2 3.500-.6 5M4 9a8 8 0 0 0 .3 8M8 20c1-2 1.300-4.500 1.300-8a2.700 2.700 0 0 1 5.400 0c0 3.500-.6 6.500-1.800 9M12 12c0 4-.8 7-2 9"/>'),
    dock: SVG('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M14 5v14"/>'),
    lock: SVG('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>')
  };
  var APPS = [
    { id: "store", name: "Store", badge: () => storeWaiting(appBadge) },
    { id: "messages", name: "Messages", badge: () => msgBadge() },
    { id: "remote", name: "Remote", badge: () => rcBadge() },
    { id: "pet", name: "Pet", badge: () => petBadge() },
    { id: "key", name: "Key", badge: () => keyBadge() },
    { id: "locks", name: "Locks", badge: () => 0 },
    { id: "news", name: "What's new", badge: () => newsBadge() },
    { id: "lovense", name: "Lovense", badge: () => 0 },
    { id: "xtoys", name: "XToys", badge: () => 0 },
    { id: "tetris", name: "Tetris", badge: () => 0 },
    { id: "arcade", name: "Arcade", badge: () => arcadeBadge() },
    { id: "settings", name: "Settings", badge: () => 0 }
  ];
  var appBadge = (id) => {
    const a2 = APPS.find((x) => x.id === id);
    return a2 ? a2.badge() : 0;
  };
  var shown = () => APPS.filter((a2) => installed(a2.id));
  var modeOf = () => S.phoneMode === "dock" ? "dock" : "phone";
  var CSS4 = `#pm-phone,#pm-phone-btn{--bg:#1d0e15;--bg2:#140910;--card:#211119;--card2:#2a1520;--ink:#f7e9ec;--muted:#d9bcc3;--dim:#a98893;--line:#4a2430;--line2:#5e2e3d;--pink:#f2b5c4;--rose:#c8566f;--wine:#7a2e44;--gold:#e8c86a;--red:#b44a5f;font:14px/1.4 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink)}
#pm-phone *{box-sizing:border-box}
#pm-phone{position:fixed;right:16px;bottom:16px;width:min(332px,calc(100vw - 24px));height:min(660px,calc(100vh - 32px));z-index:2147483001;background:linear-gradient(170deg,#1b0b12,#090306);border-radius:44px;padding:8px;box-shadow:0 0 0 2px #3b1c28,inset 0 0 0 1px #633342,0 20px 60px #000d;transition:width .24s cubic-bezier(.22,1,.36,1),height .24s cubic-bezier(.22,1,.36,1),border-radius .24s cubic-bezier(.22,1,.36,1),padding .24s cubic-bezier(.22,1,.36,1);animation:pm-ph-in .22s ease-out}
#pm-phone.dock{width:min(410px,calc(100vw - 24px));height:min(470px,calc(100vh - 32px));border-radius:24px;padding:6px}
#pm-phone .ph-screen{position:relative;height:100%;border-radius:36px;overflow:hidden;display:flex;flex-direction:column;background:linear-gradient(168deg,#3a1526 0%,#1b0c13 54%,#0e0509 100%);transition:border-radius .24s cubic-bezier(.22,1,.36,1)}
#pm-phone.dock .ph-screen{border-radius:19px}
#pm-phone .ph-status{position:relative;flex:none;height:38px;display:flex;align-items:center;justify-content:space-between;padding:6px 16px 0;font:600 12px 'Hanken Grotesk',system-ui,sans-serif;color:#f5dbe1}
#pm-phone.dock .ph-status{height:36px;padding:2px 12px 0;background:#ffffff09;border-bottom:1px solid #ffffff14}
#pm-phone .ph-notch{position:absolute;left:50%;top:7px;transform:translateX(-50%);width:84px;height:21px;border-radius:12px;background:#090306}
#pm-phone.dock .ph-notch{display:none}
#pm-phone .ph-st-r{display:flex;align-items:center;gap:6px;z-index:1}
#pm-phone .ph-mode{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;background:#ffffff14;border:1px solid #ffffff22;color:#fff;font-size:11px;font-weight:600}
#pm-phone .ph-mode:hover,#pm-phone .ph-mode:focus-visible{border-color:var(--pink);background:#c8566f33}
#pm-phone .ph-mode svg{width:13px;height:13px}
#pm-phone .ph-view{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
#pm-phone .ph-home{flex:1;min-height:0;overflow:auto;padding:8px 18px 12px;display:flex;flex-direction:column;gap:14px}
#pm-phone.dock .ph-home{gap:10px;padding:10px 14px}
#pm-phone .ph-clock{padding-top:4px;display:flex;flex-direction:column}
#pm-phone.dock .ph-clock{flex-direction:row;align-items:baseline;justify-content:space-between;padding-top:0}
#pm-phone[data-mood=sweet] .ph-home,#pm-phone[data-mood=sweet] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#f2b5c452,transparent 72%)}
#pm-phone[data-mood=dirty] .ph-home,#pm-phone[data-mood=dirty] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#c8566f5e,transparent 72%)}
#pm-phone[data-mood=rough] .ph-home,#pm-phone[data-mood=rough] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#a8224280,transparent 72%)}
#pm-phone .ph-lock{position:relative;flex:1;min-height:0;overflow:auto;padding:10px 18px 14px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
#pm-phone.dock .ph-lock{flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;text-align:left;gap:10px}
#pm-phone .ph-ring-wrap{position:relative;width:96px;height:96px;display:grid;place-items:center;margin:4px 0;flex:none}
#pm-phone.dock .ph-ring-wrap{width:76px;height:76px;margin:0}
#pm-phone .ph-ring-halo{position:absolute;inset:-8px;border-radius:50%;background:radial-gradient(circle,#f2b5c42b 0%,#c8566f14 55%,transparent 75%);animation:pm-pulse 2.6s ease-in-out infinite}
#pm-phone .ph-ring{position:absolute;inset:0;border-radius:50%;border:2px solid #f2b5c499;box-shadow:0 0 24px #c8566f77,inset 0 0 16px #f2b5c43a;animation:pm-glow 2.2s ease-in-out infinite}
#pm-phone .ph-ring:after{content:"";position:absolute;inset:-6px;border-radius:50%;border:1.5px dashed #e8c86a77;animation:pm-spin 10s linear infinite}
#pm-phone .ph-ring-core{position:relative;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#d6647e66,#3b1627cc);border:1.5px solid #f2b5c488;color:#fff;box-shadow:0 6px 18px #0008}
#pm-phone .ph-ring-core svg{width:24px;height:24px}
#pm-phone.unlocking .ph-ring{transform:scale(1.45);opacity:0;transition:transform .34s cubic-bezier(.16,1,.3,1),opacity .34s ease-out}
#pm-phone.unlocking .ph-ring-halo{transform:scale(1.65);opacity:0;transition:transform .34s ease-out,opacity .34s ease-out}
#pm-phone.unlocking .ph-lock{opacity:0;transform:translateY(-8px) scale(.97);transition:opacity .28s ease-out,transform .28s ease-out}
#pm-phone.unlocking .ph-screen{filter:brightness(1.14);transition:filter .3s ease}
#pm-phone .ph-dnd{color:#e8c86a;font-size:12px;width:100%}
#pm-phone .ph-notes{width:100%;display:flex;flex-direction:column;gap:8px;text-align:left}
#pm-phone.dock .ph-notes{flex:1;min-width:190px}
#pm-phone .ph-note{all:unset;display:block;cursor:pointer;background:#ffffff12;border:1px solid #ffffff18;border-radius:14px;padding:9px 12px;transition:border-color .15s,background .15s}
#pm-phone .ph-note:hover{border-color:#f2b5c466;background:#ffffff1c}
#pm-phone .ph-note:focus-visible,#pm-phone .ph-unlock:focus-visible{outline:2px solid #f2b5c4;outline-offset:2px}
#pm-phone .ph-note b{display:block;color:#fff;font-size:12px}
#pm-phone .ph-note span,#pm-phone .ph-none{color:var(--muted);font-size:13px}
#pm-phone .ph-unlock{all:unset;cursor:pointer;width:100%;margin-top:auto;text-align:center;padding:10px 14px;border-radius:15px;border:1.5px solid var(--pink);background:linear-gradient(145deg,#c8566f44,#7a2e4444);color:#fff;font-weight:600;box-shadow:0 0 18px #c8566f2b;transition:background .15s,transform .12s,box-shadow .15s}
#pm-phone .ph-unlock:hover{background:linear-gradient(145deg,#c8566f66,#7a2e4466);box-shadow:0 0 24px #f2b5c444;transform:translateY(-1px)}
#pm-phone .ph-clock b{display:block;font:700 44px/1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;letter-spacing:-.02em}
#pm-phone.dock .ph-clock b{font-size:28px}
#pm-phone .ph-clock span{color:var(--muted);font-size:13px}
#pm-phone .ph-quick{display:flex;gap:6px;flex-wrap:wrap}
#pm-phone .ph-qbtn{all:unset;position:relative;cursor:pointer;flex:1;min-width:74px;display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border-radius:14px;background:#ffffff12;border:1px solid #ffffff18;color:#fff;font-size:12px;font-weight:600;transition:border-color .15s,background .15s}
#pm-phone .ph-qbtn:hover,#pm-phone .ph-qbtn:focus-visible{border-color:var(--pink);background:#ffffff20}
#pm-phone .ph-card{background:#ffffff0e;border:1px solid #ffffff16;border-radius:18px;padding:11px 14px;display:flex;flex-direction:column;gap:4px;font-size:13px}
#pm-phone .ph-card div{display:flex;justify-content:space-between;gap:10px}
#pm-phone .ph-card span{color:var(--dim)}#pm-phone .ph-card b{color:var(--ink);font-weight:600;text-align:right}
#pm-phone .ph-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 6px}
#pm-phone.dock .ph-grid{grid-template-columns:repeat(6,1fr);gap:10px 4px}
#pm-phone .ph-app{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
#pm-phone .ph-ico{position:relative;width:54px;height:54px;border-radius:16px;display:grid;place-items:center;color:#fff;box-shadow:0 6px 14px #0008,inset 0 1px 0 #ffffff30;transition:transform .12s}
#pm-phone .ph-app:hover .ph-ico,#pm-phone .ph-app:focus-visible .ph-ico{transform:translateY(-2px) scale(1.04)}
#pm-phone .ph-app:focus-visible{outline:2px solid var(--pink);outline-offset:3px;border-radius:12px}
#pm-phone .ph-ico svg{width:28px;height:28px}
#pm-phone .ph-app[data-app=store] .ph-ico{background:linear-gradient(145deg,#f2b5c4,#9a4a78)}
#pm-phone .st-h{margin:12px 0 2px;font:600 11px 'Hanken Grotesk',system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
#pm-phone .st-app{display:flex;gap:12px;align-items:flex-start}
#pm-phone .st-app .st-ico{all:unset;flex:none;width:46px;cursor:pointer}
#pm-phone .st-app .st-ico .ph-ico{width:46px;height:46px;border-radius:13px}
#pm-phone .st-t{min-width:0;flex:1}
#pm-phone .st-t small{display:block;color:var(--muted);margin-bottom:6px}
#pm-phone .st-w{color:var(--gold);font-weight:600}
#pm-phone .ph-app[data-app=messages] .ph-ico{background:linear-gradient(145deg,#e6a95e,#a8583a)}
#pm-phone .ph-app[data-app=remote] .ph-ico{background:linear-gradient(145deg,#e0728c,#8d3550)}
#pm-phone .ph-app[data-app=pet] .ph-ico{background:linear-gradient(145deg,#8fd0a8,#3f8a73)}
#pm-phone .ph-app[data-app=key] .ph-ico{background:linear-gradient(145deg,#e8c86a,#a8782e)}
#pm-phone .lk-opts{margin:4px 0 4px 16px;padding:0;font-size:12px;color:var(--soft,#c9a9b8)}#pm-phone .lk-opts li{margin:1px 0}
#pm-phone .ph-app[data-app=locks] .ph-ico{background:linear-gradient(145deg,#e3c36b,#9a7424)}
#pm-phone .ph-app[data-app=news] .ph-ico{background:linear-gradient(145deg,#8fd3b6,#3f8f74)}
#pm-phone .ph-app[data-app=lovense] .ph-ico{background:linear-gradient(145deg,#f08aa8,#b02a5a)}
#pm-phone .ph-app[data-app=xtoys] .ph-ico{background:linear-gradient(145deg,#8fd0e0,#2f7f9a)}
#pm-phone .ph-body input{font:13px 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink);background:#150910;border:1px solid var(--line);border-radius:999px;padding:5px 11px;width:58%;margin:3px 4px 0 0}
#pm-phone .ph-app[data-app=tetris] .ph-ico{background:linear-gradient(145deg,#7fa6ea,#3f5fa0)}
#pm-phone .ph-app[data-app=arcade] .ph-ico{background:linear-gradient(145deg,#ec7595,#8b3659)}
#pm-phone .ph-app[data-app=settings] .ph-ico{background:linear-gradient(145deg,#7d5a8c,#3d2447)}
#pm-phone .ph-bd,#pm-phone-btn .ph-bd{position:absolute;top:-5px;right:-5px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#e8c86a;color:#2a1018;font:700 11px/19px 'Hanken Grotesk',system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #1d0e15}
#pm-phone .ph-bar{flex:none;display:flex;align-items:center;gap:8px;padding:4px 14px 8px;border-bottom:1px solid #ffffff10}
#pm-phone .ph-bar b{flex:1;text-align:center;font:700 16px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .ph-back{all:unset;cursor:pointer;color:var(--pink);font-weight:600;font-size:14px;min-width:56px;padding:2px 0}
#pm-phone .ph-sp{min-width:56px}
#pm-phone .ph-body{flex:1;min-height:0;overflow:auto;padding:8px 16px 14px;display:flex;flex-direction:column;gap:10px}
#pm-phone .ph-home,#pm-phone .ph-body{scrollbar-width:thin;scrollbar-color:var(--rose) transparent}
#pm-phone .ph-body .rc-s{border-top:1px solid var(--line);padding-top:10px}
#pm-phone .ph-body .rc-s h4{margin:0 0 6px;font-size:14px;color:#fff}
#pm-phone small{display:block;color:var(--dim)}
#pm-phone .rc-t{margin-left:6px;color:var(--gold);font-size:12px}
#pm-phone .ph-body button{font:600 13px 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink);background:#2e1520;border:1px solid var(--line);border-radius:999px;padding:5px 11px;margin:3px 4px 0 0;cursor:pointer}
#pm-phone .ph-body button:hover{border-color:var(--pink)}
#pm-phone .ph-body button:disabled,#pm-phone .ph-body button.dim{opacity:.5}
#pm-phone .ph-body button.red{color:#ffc2c2;border-color:var(--red)}
#pm-phone .ph-pill{all:unset;cursor:pointer;flex:none;display:block;height:22px;position:relative}
#pm-phone .ph-pill:after{content:"";position:absolute;left:50%;top:9px;transform:translateX(-50%);width:104px;height:4px;border-radius:3px;background:#f7e9ec66}
#pm-phone .ph-pill:hover:after{background:#f7e9ecaa}
#pm-phone-btn{all:unset;position:fixed;z-index:2147483000;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;cursor:grab;touch-action:none;color:#fff;background:linear-gradient(145deg,#c8566f,#6b2740);box-shadow:0 6px 18px #000a,inset 0 1px 0 #ffffff40;opacity:.82;transition:opacity .15s,transform .15s;font:14px/1.4 'Hanken Grotesk',system-ui,sans-serif}
#pm-phone-btn:hover{opacity:1;transform:scale(1.06)}
#pm-phone-btn:focus-visible{outline:2px solid #f2b5c4;outline-offset:2px}
#pm-phone-btn svg{width:24px;height:24px}
@keyframes pm-ph-in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
@keyframes pm-glow{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.08);opacity:1}}
@keyframes pm-pulse{0%,100%{transform:scale(.94);opacity:.55}50%{transform:scale(1.14);opacity:.95}}
@keyframes pm-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
#pm-phone .ph-screen{background:radial-gradient(90% 45% at 15% 25%,#5b2a8a66,transparent 70%),radial-gradient(80% 40% at 100% 62%,#c8305a55,transparent 70%),#100a16}
#pm-phone[data-mood] .ph-home,#pm-phone[data-mood] .ph-lock{background:none}
#pm-phone .ph-ring-wrap{width:150px;height:150px;margin:auto 0}
#pm-phone.dock .ph-ring-wrap{width:80px;height:80px;margin:0}
#pm-phone .ph-ring{border:3px solid transparent;background:linear-gradient(#150c1e,#150c1e) padding-box,linear-gradient(120deg,#a678ff,#ff5c7a) border-box;box-shadow:-10px 0 34px #8b5cf699,10px 0 34px #ff4d6d88}
#pm-phone .ph-ring:after{inset:-14px;border:1px solid #c79bff44;animation:none}
#pm-phone .ph-ring-core{width:90px;height:90px;background:none;border:0;box-shadow:none}
#pm-phone .ph-ring-core svg{width:58px;height:58px;color:#e9b8e0}
#pm-phone .ph-note,#pm-phone .ph-card,#pm-phone .ph-fold{background:#ffffff0f;border:1px solid #ffffff1f;border-radius:16px;backdrop-filter:blur(12px)}
#pm-phone .ph-slide{all:unset;position:relative;box-sizing:border-box;width:100%;height:52px;flex:none;margin-top:auto;padding:4px;border-radius:99px;background:#ffffff14;border:1px solid #ffffff22;cursor:grab;touch-action:none;text-align:center}
#pm-phone .ph-slide span{line-height:42px;color:#e8dcea}
#pm-phone .ph-knob{position:absolute;left:4px;top:4px;width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#a678ff,#ff5c7a);font:400 26px/40px system-ui;color:#fff;font-style:normal;box-shadow:0 0 16px #c06cf0aa}
#pm-phone .ph-slide:focus-visible{outline:2px solid var(--pink)}
#pm-phone .ph-head{display:flex;justify-content:space-between;align-items:center;text-align:left}
#pm-phone .ph-head b{display:block;font-size:30px;line-height:1.1}
#pm-phone .ph-head span{color:var(--muted);font-size:12px}
#pm-phone .ph-live{font:600 11px system-ui;padding:4px 10px;border-radius:99px;background:#1f9d5533;color:#7ee2a8;border:1px solid #7ee2a855}
#pm-phone .ph-live.off{color:#e8c86a;background:#e8c86a22;border-color:#e8c86a55}
#pm-phone .ph-card{flex:none}
#pm-phone h5,#pm-phone summary span{margin:0 0 4px;font:600 11px system-ui;letter-spacing:.06em;text-transform:uppercase;color:var(--dim)}
#pm-phone .ph-macs{display:flex;gap:8px}
#pm-phone .ph-mac{all:unset;position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 0;border-radius:12px;background:#ffffff10;border:1px solid #ffffff1c;cursor:pointer;font-size:11px;transition:transform .12s,box-shadow .12s}
#pm-phone .ph-mac svg{width:24px;height:24px}
#pm-phone .ph-mac:hover,#pm-phone .ph-mac:focus-visible{box-shadow:0 0 14px #a678ff88;border-color:#a678ff}
#pm-phone .ph-mac:active{transform:scale(.93)}
#pm-phone .ph-range{display:flex;align-items:center;gap:10px}
#pm-phone .ph-range input{flex:1;accent-color:#c56be0}
#pm-phone .ph-fold{flex:none;padding:10px 14px}
#pm-phone summary{display:flex;justify-content:space-between;gap:10px;cursor:pointer;list-style:none}
#pm-phone summary b:after{content:" ⌄";color:var(--dim)}
#pm-phone .ph-fold div{padding-top:8px;color:var(--muted);font-size:13px}
#pm-phone .ph-go{all:unset;cursor:pointer;color:#d7b3ff;font-weight:600}
#pm-phone .ph-title{margin:4px 0}
#pm-phone .ph-nav{flex:none;display:flex;border-top:1px solid #ffffff18;background:#0006}
#pm-phone .ph-nav button{all:unset;position:relative;flex:1;display:flex;flex-direction:column;align-items:center;padding:7px 0 2px;cursor:pointer;color:var(--dim);font-size:10px;border-top:2px solid transparent}
#pm-phone .ph-nav button.on{color:#fff;border-top-color:#b37bff}
#pm-phone .ph-nav button:focus-visible{outline:2px solid var(--pink)}
#pm-phone .ph-nav svg{width:21px;height:21px}
@media (prefers-reduced-motion:reduce){#pm-phone *,#pm-phone-btn{transition:none!important;animation:none!important}}`;
  var pbox = null;
  var btn = null;
  var app = "home";
  var lastHome = "";
  var drag = null;
  var lastRemote = "";
  var lastAsk = 0;
  var unlockT = 0;
  function askAround() {
    if (Date.now() - lastAsk > 2e4) {
      lastAsk = Date.now();
      try {
        hello(true);
      } catch (e) {
      }
    }
  }
  var clock = () => (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  var dateLine = () => (/* @__PURE__ */ new Date()).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  var badgeHtml = (n) => n > 0 ? `<i class="ph-bd">${n > 9 ? "9+" : n}</i>` : "";
  var open = /* @__PURE__ */ new Set();
  var macro = (id) => {
    const a2 = APPS.find((x) => x.id === id);
    return `<button class="ph-mac" data-app="${id}">${ICON[id]}${badgeHtml(a2.badge())}<span>${esc(a2.name)}</span></button>`;
  };
  var fold = (id, title, line2, body) => `<details class="ph-fold" data-fold="${id}" ${open.has(id) ? "open" : ""}><summary><span>${title}</span><b>${esc(line2)}</b></summary><div>${body}</div></details>`;
  var go = (id, text) => installed(id) ? `<button class="ph-go" data-app="${id}">${text}</button>` : "";
  function homeHtml2() {
    let want = "-";
    try {
      want = desire().name;
    } catch (e) {
    }
    const macros = ["remote", "messages", "key", "locks"].filter(installed).map(macro).join("");
    const live = S.irlOn && (S.irlLov || S.irlXt), cap2 = Math.min(100, Math.max(10, Number(S.irlCap) || 50));
    const slider = live ? `<div class="ph-card"><h5>Real toy limit</h5><label class="ph-range"><input type="range" data-cap="1" min="10" max="100" step="5" value="${cap2}" aria-label="Strongest real toy level"><b>${cap2}%</b></label></div>` : "";
    return `<div class="ph-home"><div class="ph-head"><div><b class="ph-time">${esc(clock())}</b><span>${esc(dateLine())}</span></div><i class="ph-live${dndOn() ? " off" : ""}">${dndOn() ? "Do not disturb" : "Available"}</i></div>
    ${macros ? `<div class="ph-card"><h5>Quick actions</h5><div class="ph-macs">${macros}</div></div>` : ""}${slider}
    ${fold("desire", "Desire", want, "How worked up you are right now.")}
    ${fold("remote", "Remote", remoteLine(), go("remote", "Open Remote") || "Install Remote from the Store.")}
    ${fold("key", "Key", keyLine(), go("key", "Open Key") || "Install Key from the Store.")}</div>`;
  }
  function appsHtml() {
    const apps = shown().map((a2) => `<button class="ph-app" data-app="${a2.id}" aria-label="${esc(a2.name)}${a2.badge() ? ", " + a2.badge() + " waiting" : ""}"><span class="ph-ico">${ICON[a2.id]}${badgeHtml(a2.badge())}</span>${esc(a2.name)}</button>`).join("");
    return `<div class="ph-home"><h4 class="ph-title">All apps</h4><div class="ph-grid">${apps}</div></div>`;
  }
  function navHtml() {
    const tab3 = (id, icon, name, n) => `<button ${id === "home" ? 'data-home="1"' : id === "apps" ? 'data-nav="apps"' : `data-app="${id}"`} class="${app === id ? "on" : ""}" aria-label="${name}">${ICON[icon]}${badgeHtml(n)}<span>${name}</span></button>`;
    const rest = shown().filter((a2) => a2.id !== "remote" && a2.id !== "messages").reduce((n, a2) => n + (Number(a2.badge()) || 0), 0);
    return `<nav class="ph-nav">${tab3("home", "home", "Home", 0)}${tab3("remote", "remote", "Remote", rcBadge())}${tab3("messages", "messages", "Messages", msgBadge())}${tab3("apps", "grid", "Apps", rest)}</nav>`;
  }
  var NOTE_TXT = { messages: (n) => n + " new message" + (n === 1 ? "" : "s"), remote: () => "Someone is asking to use your remote", pet: () => "Your pet needs you", key: () => "Your key timer has run out", news: () => "A new version is listed in What's new" };
  function lockHtml() {
    const rows = shown().filter((a2) => a2.badge() > 0).map((a2) => {
      const n = a2.badge(), t = NOTE_TXT[a2.id] ? NOTE_TXT[a2.id](n) : a2.name + ": " + n + " waiting";
      return `<button class="ph-note" data-app="${a2.id}"><b>${esc(a2.name)}</b><span>${esc(t)}</span></button>`;
    }).join("");
    return `<div class="ph-lock"><div class="ph-clock"><b class="ph-time">${esc(clock())}</b><span>${esc(dateLine())}</span></div>
    <div class="ph-ring-wrap" aria-hidden="true"><span class="ph-ring-halo"></span><span class="ph-ring"></span><span class="ph-ring-core">${ICON.finger}</span></div>
    ${dndOn() ? `<div class="ph-dnd">Do not disturb</div>` : ""}
    <div class="ph-notes">${rows || `<div class="ph-none">Nothing new</div>`}</div><button class="ph-slide" data-unlock="1" aria-label="Unlock"><i class="ph-knob">›</i><span>Slide to unlock</span></button></div>`;
  }
  var wall = () => S.phoneWall === false ? "" : ["sweet", "dirty", "rough"].includes(S.mood) ? S.mood : "dirty";
  function appBody() {
    if (app === "store") return { title: "Store", html: storeBody({ esc, icon: (id) => ICON[id] || "", badge: appBadge }) };
    if (app === "messages") return { title: msgTitle(), html: msgBody(), foot: msgFoot(), back: msgBack() };
    if (app === "pet") return { title: petTitle(), html: petBody() };
    if (app === "key") return { title: keyTitle(), html: keyBody() };
    if (app === "locks") return { title: "Playmate Locks", html: locksBody() };
    if (app === "news") return { title: newsTitle(), html: newsBody() };
    if (app === "lovense") return { title: "Lovense", html: irlBody("lov") };
    if (app === "xtoys") return { title: "XToys", html: irlBody("xt") };
    if (app === "tetris") return { title: tetrisTitle(), html: tetrisBody() };
    if (app === "arcade") return { title: arcadeTitle(), html: arcadeBody(), back: arcadeBack() };
    if (app === "remote") return { title: "Remote", html: `<div id="pm-remote">${remoteBody()}</div>` };
    return { title: "", html: "" };
  }
  function phoneHtml() {
    let view;
    if (app === "home") view = homeHtml2();
    else if (app === "lock") view = lockHtml();
    else if (app === "apps") view = appsHtml();
    else {
      const a2 = appBody();
      view = `<div class="ph-bar"><button class="ph-back" ${a2.back ? a2.back.attr : 'data-home="1"'}>${esc(a2.back ? a2.back.label : "‹ Home")}</button><b>${esc(a2.title)}</b><span class="ph-sp"></span></div><div class="ph-body">${a2.html}</div>${a2.foot || ""}`;
    }
    const md = modeOf();
    return `<div class="ph-screen"><div class="ph-status"><span class="ph-time">${esc(clock())}</span><i class="ph-notch"></i><div class="ph-st-r"><button type="button" class="ph-mode" data-mode="1" title="Switch between Phone and Companion Dock">${ICON.dock}<span>${md === "dock" ? "Phone" : "Dock"}</span></button></div></div>
    <div class="ph-view">${view}</div>${app === "lock" || msgInThread() && app === "messages" || app === "tetris" || app === "arcade" ? "" : navHtml()}<button class="ph-pill" ${["home", "lock", "apps"].includes(app) ? 'data-close="1" aria-label="Close phone"' : 'data-home="1" aria-label="Home"'}></button></div>`;
  }
  function drawPhone() {
    if (pbox) {
      const keep = pbox.querySelector(".ph-body"), top = keep ? keep.scrollTop : 0, atBottom = keep ? keep.scrollHeight - keep.scrollTop - keep.clientHeight < 40 : true;
      const drafts = ["pm-msg-in", "pm-nick-in"].map((id) => {
        const el = pbox.querySelector("#" + id);
        return el ? { id, v: el.value, th: el.dataset.th, focus: document.activeElement === el, s: el.selectionStart, e: el.selectionEnd } : null;
      }).filter(Boolean);
      const html2 = phoneHtml();
      pbox.dataset.mood = wall();
      pbox.classList.toggle("dock", modeOf() === "dock");
      pbox.innerHTML = html2;
      if (app === "tetris") tetrisMount(pbox);
      else tetrisStop();
      if (app === "arcade") arcadeMount(pbox);
      else arcadeStop();
      lastHome = ["home", "lock", "apps"].includes(app) ? html2.replace(/<(b|span) class="ph-time">[^<]*</g, "<") : "";
      const b = pbox.querySelector(".ph-body");
      if (b) b.scrollTop = app === "messages" && msgInThread() && (msgStick() || atBottom) ? b.scrollHeight : top;
      for (const dr of drafts) {
        const ni = pbox.querySelector("#" + dr.id);
        if (ni && ni.dataset.th === dr.th) {
          ni.value = dr.v;
          if (dr.focus && !ni.disabled) {
            ni.focus();
            try {
              ni.setSelectionRange(dr.s, dr.e);
            } catch (x) {
            }
          }
        }
      }
    }
    syncBadge();
  }
  function triggerUnlock(targetApp) {
    if (!pbox || app !== "lock") {
      app = targetApp || "home";
      drawPhone();
      return;
    }
    clearTimeout(unlockT);
    pbox.classList.add("unlocking");
    unlockT = setTimeout(() => {
      if (!pbox) return;
      pbox.classList.remove("unlocking");
      app = targetApp ? route(targetApp) : "home";
      if (app === "messages") msgOpened();
      if (app === "remote") askAround();
      drawPhone();
    }, 240);
  }
  function slide(e) {
    const track = e.target.closest(".ph-slide");
    if (!track) return;
    const knob = track.querySelector(".ph-knob"), x0 = e.clientX, max = track.clientWidth - knob.offsetWidth - 8;
    let x = 0;
    const move2 = (m) => {
      x = Math.min(max, Math.max(0, m.clientX - x0));
      knob.style.transform = `translateX(${x}px)`;
    };
    const end = () => {
      for (const [n, f] of on) window.removeEventListener(n, f);
      if (x > max * 0.75) triggerUnlock("home");
      else knob.style.transform = "";
    };
    const on = [["pointermove", move2], ["pointerup", end], ["pointercancel", end]];
    for (const [n, f] of on) window.addEventListener(n, f);
  }
  function onPhoneClick(e) {
    const el = e.target.closest("button");
    if (!el) return;
    if (el.dataset.nav) {
      storeLeave();
      locksLeave();
      app = "apps";
      drawPhone();
      return;
    }
    if (el.dataset.unlock) {
      if (!e.detail) triggerUnlock("home");
      return;
    }
    if (el.dataset.mode) {
      S.phoneMode = modeOf() === "dock" ? "phone" : "dock";
      save();
      drawPhone();
      return;
    }
    if (el.dataset.arc) {
      arcadeClick(el.dataset, pbox, drawPhone);
      return;
    }
    if (el.dataset.tet) {
      tetrisClick(e, el.dataset);
      return;
    }
    if (el.dataset.close) {
      closePhone();
      return;
    }
    if (el.dataset.home) {
      app = "home";
      drawPhone();
      return;
    }
    if (el.dataset.msg) {
      msgClick(el.dataset);
      return;
    }
    if (el.dataset.gt) {
      gtClick(el.dataset);
      return;
    }
    if (el.dataset.kt) {
      keyClick(el.dataset);
      return;
    }
    if (el.dataset.nw) {
      newsClick(el.dataset);
      return;
    }
    if (el.dataset.lk) {
      locksClick(el.dataset, drawPhone);
      return;
    }
    if (el.dataset.irl) {
      irlClick(el.dataset, app);
      return;
    }
    if (el.dataset.kl) {
      klockClick(el.dataset);
      return;
    }
    if (el.dataset.pet) {
      petClick(el.dataset);
      drawPhone();
      return;
    }
    if (el.dataset.app === "settings") {
      closePhone();
      openPage();
      return;
    }
    if (el.dataset.st) {
      storeClick(el.dataset, drawPhone);
      return;
    }
    if (el.dataset.app) {
      if (app === "store" && el.dataset.app !== "store") storeLeave();
      if (app === "locks" && el.dataset.app !== "locks") locksLeave();
      if (app === "lock") {
        triggerUnlock(el.dataset.app);
        return;
      }
      app = route(el.dataset.app);
      if (app === "messages") msgOpened();
      if (app === "remote") askAround();
      drawPhone();
      return;
    }
    if (el.dataset.do === "skPause" || el.dataset.do === "skOk") safetyClick(el.dataset.do);
    else if (el.dataset.do) rcDo(el.dataset);
  }
  function ensureStyle3() {
    if (!document.getElementById("pm-phone-style")) {
      const s = document.createElement("style");
      s.id = "pm-phone-style";
      s.textContent = CSS4;
      document.head.appendChild(s);
    }
    if (S.pageFonts !== false && !document.getElementById("pm-fonts")) {
      const l = document.createElement("link");
      l.id = "pm-fonts";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Hanken+Grotesk:wght@400;500;600&display=swap";
      document.head.appendChild(l);
    }
  }
  var route = (id) => {
    if (installed(id)) return id;
    setHint(id);
    return "store";
  };
  function openPhone(which) {
    app = which && APPS.some((a2) => a2.id === which) ? route(which) : !pbox && S.phoneLock !== false ? "lock" : "home";
    if (app === "messages") msgOpened();
    if (app === "remote") askAround();
    if (pbox) {
      drawPhone();
      return;
    }
    ensureStyle3();
    pbox = document.createElement("div");
    pbox.id = "pm-phone";
    pbox.setAttribute("role", "dialog");
    pbox.setAttribute("aria-label", "Playmates phone");
    pbox.addEventListener("click", onPhoneClick);
    pbox.addEventListener("keydown", (e) => {
      if (app === "tetris" && tetrisKey(e)) {
        e.preventDefault();
        return;
      }
      if (app === "arcade" && arcadeKey(e, pbox, drawPhone)) return;
      if (e.key === "Enter" && e.target && (e.target.id === "pm-msg-in" || e.target.id === "pm-nick-in") && !e.isComposing) {
        e.preventDefault();
        msgEnter(e.target.id);
      } else if (e.key === "Enter" && e.target && e.target.id === "pm-irl-in" && !e.isComposing) {
        e.preventDefault();
        irlClick({ irl: "save", k: e.target.dataset.irlIn }, app);
      } else if (e.key === "Enter" && e.target && e.target.id === "pm-kl-pin" && !e.isComposing) {
        e.preventDefault();
        klockClick({ kl: "code" });
      } else if (e.key === "Enter" && e.target && e.target.id === "pm-pet-name" && !e.isComposing) {
        e.preventDefault();
        petClick({ pet: "adopt" });
        drawPhone();
      }
    });
    pbox.addEventListener("toggle", (e) => {
      const id = e.target.dataset.fold;
      if (!id) return;
      if (e.target.open) open.add(id);
      else open.delete(id);
    }, true);
    pbox.addEventListener("input", (e) => {
      if (e.target.dataset.cap) e.target.nextElementSibling.textContent = e.target.value + "%";
    });
    pbox.addEventListener("change", (e) => {
      if (e.target.dataset.cap) irlClick({ irl: "cap", n: e.target.value }, "lovense");
    });
    pbox.addEventListener("pointerdown", slide);
    arcadeNotify(() => {
      if (pbox && app === "arcade") drawPhone();
    });
    for (const ev of ["keydown", "keyup", "wheel"]) pbox.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(pbox);
    drawPhone();
    placeButton();
  }
  function closePhone() {
    clearTimeout(unlockT);
    tetrisStop();
    arcadeStop();
    if (pbox) {
      pbox.remove();
      pbox = null;
      lastHome = "";
    }
    placeButton();
  }
  function btnPos() {
    const p = S.phoneBtnPos, w = window.innerWidth, h = window.innerHeight, sz = 46, M = 12;
    const fx2 = Array.isArray(p) && Number.isFinite(p[0]) ? p[0] : 1, fy = Array.isArray(p) && Number.isFinite(p[1]) ? p[1] : 0.72;
    return [Math.round(Math.min(Math.max(0, fx2), 1) * Math.max(0, w - sz - 2 * M)) + M, Math.round(Math.min(Math.max(0, fy), 1) * Math.max(0, h - sz - 2 * M)) + M];
  }
  function placeButton() {
    if (!btn) return;
    const [x, y] = btnPos();
    btn.style.left = x + "px";
    btn.style.top = y + "px";
    btn.style.display = pbox ? "none" : "";
  }
  function syncBadge() {
    if (!btn) return;
    const n = shown().reduce((s, a2) => s + (Number(a2.badge()) || 0), 0);
    btn.innerHTML = ICON.phone + badgeHtml(n);
    btn.setAttribute("aria-label", "Open the phone" + (n ? ", " + n + " waiting" : ""));
  }
  function makeButton() {
    ensureStyle3();
    btn = document.createElement("button");
    btn.id = "pm-phone-btn";
    btn.type = "button";
    btn.title = "Playmates phone (drag to move)";
    btn.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (x) {
      }
    });
    btn.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      btn.style.cursor = "grabbing";
      btn.style.left = Math.min(Math.max(12, e.clientX - 23), window.innerWidth - 58) + "px";
      btn.style.top = Math.min(Math.max(12, e.clientY - 23), window.innerHeight - 58) + "px";
    });
    btn.addEventListener("pointerup", () => {
      const d = drag;
      drag = null;
      btn.style.cursor = "";
      if (!d) return;
      if (d.moved) {
        const r = btn.getBoundingClientRect();
        S.phoneBtnPos = [Math.min(1, Math.max(0, (r.left - 12) / Math.max(1, window.innerWidth - 70))), Math.min(1, Math.max(0, (r.top - 12) / Math.max(1, window.innerHeight - 70)))];
        save();
        placeButton();
        return;
      }
      if (pbox) closePhone();
      else openPhone("home");
    });
    btn.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (pbox) closePhone();
        else openPhone("home");
      }
    });
    btn.addEventListener("pointercancel", () => {
      drag = null;
      btn.style.cursor = "";
    });
    document.body.appendChild(btn);
    syncBadge();
    placeButton();
  }
  function phoneSync() {
    if (!document.body) return;
    const petChanged = petTick(), keyChanged = keyTick();
    const want = S.phoneBtn !== false;
    if (want && !btn) makeButton();
    else if (!want && btn) {
      btn.remove();
      btn = null;
    }
    if (btn) {
      placeButton();
      syncBadge();
    }
    if (pbox && app === "pet" && petChanged) drawPhone();
    if (pbox && app === "key" && keyChanged) drawPhone();
    if (pbox && app === "remote") {
      const sg = remoteSig();
      if (sg !== lastRemote) {
        lastRemote = sg;
        drawPhone();
      }
    }
    if (pbox) {
      for (const t of pbox.querySelectorAll(".ph-time")) t.textContent = clock();
      if (pbox.dataset.mood !== wall()) pbox.dataset.mood = wall();
      if (["home", "lock", "apps"].includes(app)) {
        const html2 = phoneHtml().replace(/<(b|span) class="ph-time">[^<]*</g, "<");
        if (html2 !== lastHome) drawPhone();
      }
    }
  }
  var phoneState = () => ({ open: !!pbox, app });

  // src/physical/34-gametoys.js
  var LEVELS = ["Off", "Low", "Medium", "High", "Maximum"];
  var VIBE_MODES = ["Off", "Low", "Medium", "High", "Maximum", "Random", "Tease", "Escalate", "Deny", "Edge"];
  var ADV = ["Random", "Tease", "Escalate", "Edge", "Deny"];
  var ADV_NAME = { Random: "Random", Tease: "Tease", Escalate: "Escalate", Edge: "Edge", Deny: "Deny" };
  var eff = (it) => it && it.Asset && Array.isArray(it.Asset.AllowEffect) ? it.Asset.AllowEffect : [];
  var isVibe = (it) => it && it.Asset && it.Asset.Group && (eff(it).includes("Vibrating") || eff(it).includes("Egged"));
  var safe = (fn, dflt) => {
    try {
      return fn();
    } catch (e) {
      return dflt;
    }
  };
  var people = () => {
    const seen2 = /* @__PURE__ */ new Set();
    return (typeof ChatRoomCharacter !== "undefined" && Array.isArray(ChatRoomCharacter) ? ChatRoomCharacter : []).filter((c) => c && c.MemberNumber && !seen2.has(c.MemberNumber) && seen2.add(c.MemberNumber));
  };
  var charBy = (mn) => people().find((c) => c.MemberNumber === mn) || null;
  var label2 = (C2) => C2.MemberNumber === me() ? "You" : nameOf(C2.MemberNumber);
  function why(C2, it) {
    if (C2.MemberNumber !== me() && typeof ServerChatRoomGetAllowItem === "function" && !safe(() => ServerChatRoomGetAllowItem(Player, C2), true)) return "their item permissions don't allow you";
    if (typeof InventoryBlockedOrLimited === "function" && safe(() => InventoryBlockedOrLimited(C2, it), false)) return "that item is blocked or limited for you";
    const pr = peers.get(C2.MemberNumber);
    if (pr && pr.rc && pr.rc.paused) return "they have paused remote control";
    return "";
  }
  function toysOf(C2) {
    return (Array.isArray(C2.Appearance) ? C2.Appearance : []).filter(isVibe).map((it) => {
      const P3 = it.Property || {}, tr = P3.TypeRecord || {}, g2 = it.Asset.Group.Name;
      return {
        group: g2,
        asset: it.Asset.Name,
        key: g2 + "|" + it.Asset.Name,
        name: it.Craft && it.Craft.Name || it.Asset.Description || it.Asset.Name,
        mode: String(P3.Mode || "Off"),
        level: clamp((Number.isInteger(P3.Intensity) ? P3.Intensity : -1) + 1, 0, 4),
        simple: "vibrating" in tr,
        why: why(C2, it)
      };
    });
  }
  function setVibe(C2, group, asset, want) {
    const it = InventoryGet(C2, group);
    if (!it || it.Asset.Name !== asset) return "That item isn't on them any more.";
    const bad = why(C2, it);
    if (bad) return "Can't: " + bad + ".";
    const P3 = it.Property || {}, tr = P3.TypeRecord || {}, allow = eff(it), old = Number.isInteger(P3.Intensity) ? P3.Intensity : -1;
    let mode, bcInt;
    if (want.mode) {
      if (!ADV.includes(want.mode) || !("vibrating" in tr)) return "This item only has the basic levels.";
      mode = want.mode;
      bcInt = mode === "Edge" || mode === "Deny" ? 0 : Math.max(0, old);
    } else {
      const lv = clamp(Math.round(Number(want.level) || 0), 0, 4);
      mode = LEVELS[lv];
      bcInt = lv - 1;
    }
    const off = mode === "Off";
    let Effect = Array.isArray(P3.Effect) ? P3.Effect.slice() : [];
    if (allow.includes("Vibrating")) Effect = off || mode === "Deny" ? Effect.filter((e) => e !== "Vibrating") : Effect.includes("Vibrating") ? Effect : Effect.concat(["Vibrating"]);
    if (allow.includes("Edged")) Effect = mode === "Edge" ? Effect.includes("Edged") ? Effect : Effect.concat(["Edged"]) : Effect.filter((e) => e !== "Edged");
    let TypeRecord = tr;
    if ("vibrating" in tr) TypeRecord = Object.assign({}, tr, { vibrating: Math.max(0, VIBE_MODES.indexOf(mode)) });
    else if ("i" in tr) TypeRecord = Object.assign({}, tr, { i: off ? 0 : bcInt + 1 });
    const Property = Object.assign({}, P3, { Mode: mode, Intensity: off ? -1 : bcInt, Effect, TypeRecord });
    const pkt = { Target: C2.MemberNumber, Group: group, Name: it.Asset.Name, Color: it.Color != null ? it.Color : "Default", Difficulty: (it.Difficulty || 0) - (it.Asset.Difficulty || 0), Property };
    if (it.Craft != null) pkt.Craft = it.Craft;
    ServerSend("ChatRoomCharacterItemUpdate", pkt);
    const content = want.mode ? "VibeModeAction" + mode : "VibeModeAction" + (Property.Intensity >= old ? "Increase" : "Decrease") + "To" + Property.Intensity;
    ServerSend("ChatRoomChat", { Content: content, Type: "Action", Dictionary: [{ SourceCharacter: me() }, { Tag: "DestinationCharacter", MemberNumber: C2.MemberNumber, Text: label2(C2) === "You" ? nameOf(me()) : nameOf(C2.MemberNumber) }, { Tag: "AssetName", AssetName: it.Asset.Name, GroupName: group }] });
    it.Property = Property;
    safe(() => CharacterRefresh(C2, false));
    return "";
  }
  var gt = { mn: 0, key: "", info: "" };
  function gameToysHtml() {
    if (S.gameToys === false) return "";
    const btn2 = (txt, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(txt)}</button>`;
    let C2 = gt.mn ? charBy(gt.mn) : null;
    if (!C2) {
      gt.mn = 0;
      gt.key = "";
      C2 = null;
    }
    let body;
    if (!C2) {
      const rows = people().map((c) => [c, toysOf(c)]).filter(([, t]) => t.length);
      body = rows.length ? `<div>${rows.map(([c, t]) => btn2(label2(c) + " (" + t.length + ")", `data-gt="who" data-mn="${c.MemberNumber}"`)).join("")}</div>` : `<small>Nobody here is wearing a vibrator.</small>`;
    } else {
      const toys = toysOf(C2), t = toys.find((x) => x.key === gt.key);
      if (gt.key && !t) gt.key = "";
      if (!t) body = `<div>${btn2("‹ Back", 'data-gt="back"')}</div><b>${esc(label2(C2))}</b>` + (toys.length ? toys.map((x) => `<div>${x.why ? `<small>${esc(x.name)}: can't (${esc(x.why)})</small>` : btn2(x.name + " · " + x.mode, `data-gt="item" data-ik="${esc(x.key)}"`)}</div>`).join("") : "<small>No vibrators on them any more.</small>");
      else body = `<div>${btn2("‹ Back", 'data-gt="back"')}</div><b>${esc(t.name)}</b> <small>on ${esc(label2(C2))} · now ${esc(t.mode)}</small>
      <div>${LEVELS.map((l, i) => btn2(l, `data-gt="set" data-lvl="${i}" aria-pressed="${t.mode === l}"`, t.mode === l ? "on" : "")).join("")}</div>
      ${t.simple ? `<div>${ADV.map((m) => btn2(ADV_NAME[m], `data-gt="mode" data-mode="${m}" aria-pressed="${t.mode === m}"`, t.mode === m ? "on" : "")).join("")}</div>` : "<small>This item only has the basic levels.</small>"}`;
    }
    return `<div class="rc-s"><h4>Game toys</h4><small>The game's own vibrators, on you and the people here. Uses the game's item permissions.</small>${body}${gt.info ? `<div role="status"><small>${esc(gt.info)}</small></div>` : ""}</div>`;
  }
  function gtClick(d) {
    const a2 = d.gt;
    gt.info = "";
    if (a2 === "who") {
      gt.mn = Number(d.mn) || 0;
      gt.key = "";
    } else if (a2 === "item") gt.key = String(d.ik || "");
    else if (a2 === "back") {
      if (gt.key) gt.key = "";
      else gt.mn = 0;
    } else if (a2 === "set" || a2 === "mode") {
      const C2 = charBy(gt.mn), t = C2 ? toysOf(C2).find((x) => x.key === gt.key) : null;
      gt.info = !t ? "That item isn't on them any more." : C2.MemberNumber === me() && keyBlocks("toys") ? "Your keyholder doesn't let you play with your own toys while you're locked in." : setVibe(C2, t.group, t.asset, a2 === "set" ? { level: Number(d.lvl) } : { mode: String(d.mode) });
    }
    drawPhone();
  }

  // src/communication/22-remote.js
  var RC_ACTS = ["buzz", "thrust", "inflate", "deflate", "squirt", "pump", "milk", "empty", "leak", "climax"];
  var RC_NAME = { buzz: "Vibrate", thrust: "Thrust", inflate: "Inflate", deflate: "Deflate", squirt: "Squirt", pump: "Pump", milk: "Milk", empty: "Empty jar", leak: "Leak", climax: "Forced orgasm" };
  var RC_WHO = [["none", "Nobody"], ["owner", "Owner and lovers"], ["whitelist", "Whitelist, owner, lovers"], ["friends", "Friends and up"], ["everyone", "Everyone (not blocked)"]];
  var RC_PRESETS = { look: ["Look only", []], gentle: ["Gentle", ["buzz"]], most: ["All but orgasm", RC_ACTS.filter((a2) => a2 !== "climax")], all: ["Everything", RC_ACTS] };
  var RC_WHY = { consent: "their settings don't allow you", act: "that action is switched off", toy: "that toy is off limits", paused: "remote control is paused right now", rate: "slow down", off: "remote control is off" };
  var HARD_WAIT = 7 * DAY;
  var R = () => {
    const r = ST.remote;
    return r && r.holds && r.grants && r.asks ? r : ST.remote = Object.assign(freshRemote(), r || {});
  };
  var ints = (a2) => (Array.isArray(a2) ? a2 : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30);
  var days = (ms) => ms >= DAY ? Math.ceil(ms / DAY) + " day" + (Math.ceil(ms / DAY) === 1 ? "" : "s") : ms >= HOUR ? Math.ceil(ms / HOUR) + " h" : Math.max(1, Math.ceil(ms / MIN)) + " min";
  var lockOf = () => R().lock;
  var hardOn = (L) => !!L && L.mode === "hardcore" && now() >= L.activeAt;
  var remoteLocked = () => !!lockOf();
  var lockHolder = () => {
    const L = lockOf();
    return L ? Number(L.by) || 0 : 0;
  };
  var canTakeBack = () => {
    const L = lockOf();
    return !L || !hardOn(L) || now() < (L.resetOkUntil || 0);
  };
  function lockText() {
    const L = lockOf();
    if (!L) return "Not locked. You decide all of this yourself.";
    if (L.mode === "normal") return L.byName + " has locked these settings (normal mode). You can take control back whenever you like.";
    if (now() < L.activeAt) return L.byName + " asked for hardcore mode. It starts in " + days(L.activeAt - now()) + ". Until then these settings are locked, but you can still take control back.";
    if (now() < (L.resetOkUntil || 0)) return "Hardcore mode is on, but " + L.byName + " is letting you reset for another " + days(L.resetOkUntil - now()) + ".";
    return "Hardcore mode is on. Only " + L.byName + " can release you. (The safeword still pauses all remote control for an hour.)";
  }
  var rcRate = /* @__PURE__ */ new Map();
  function remoteCan(from, ty, act3) {
    if (!S.on || !S.allowToys) return "off";
    if (now() < R().pauseUntil) return "paused";
    if (!RC_ACTS.includes(act3) || !(S.remoteActs || []).includes(act3)) return "act";
    if ((S.remoteToyOff || []).includes(ty.key)) return "toy";
    if (S.blacklist.includes(from) || (S.remoteDeny || []).includes(from)) return "consent";
    const g2 = R().grants[from];
    let ok = !!g2 && (g2 === 1 || g2 > now());
    if (!ok && from === ty.crafter && S.remoteCrafter) ok = true;
    if (!ok && S.remoteWho !== "none") ok = (S.remoteAllow || []).includes(from) || allowed(from, S.remoteWho);
    if (!ok) return "consent";
    const t = now(), a2 = (rcRate.get(from) || []).filter((x) => t - x < MIN);
    if (a2.length >= clamp(Number(S.remoteMax) || 10, 1, 60)) return "rate";
    a2.push(t);
    rcRate.set(from, a2);
    return "";
  }
  function applyPatch(p) {
    if (!p || typeof p !== "object") return;
    if (RC_WHO.some(([v]) => v === p.who)) S.remoteWho = p.who;
    if (Array.isArray(p.acts)) S.remoteActs = RC_ACTS.filter((a2) => p.acts.includes(a2));
    if (typeof p.crafter === "boolean") S.remoteCrafter = p.crafter;
    if (Number.isFinite(Number(p.max))) S.remoteMax = clamp(Math.round(Number(p.max)), 1, 60);
    if (Array.isArray(p.allow)) S.remoteAllow = ints(p.allow);
    if (Array.isArray(p.deny)) S.remoteDeny = ints(p.deny);
    if (Array.isArray(p.toyOff)) S.remoteToyOff = p.toyOff.map((x) => String(x).slice(0, 40)).slice(0, 12);
    save();
    helloSoon(true);
  }
  var rcSummary = () => ({ a: (S.remoteActs || []).filter((x) => RC_ACTS.includes(x)), who: S.remoteWho, lock: lockOf() ? hardOn(lockOf()) ? "hardcore" : lockOf().mode : null, paused: now() < R().pauseUntil });
  function cleanRc(o) {
    if (!o || typeof o !== "object") return null;
    return { a: (Array.isArray(o.a) ? o.a : []).filter((x) => RC_ACTS.includes(x)), who: RC_WHO.some(([v]) => v === o.who) ? o.who : "friends", lock: o.lock === "normal" || o.lock === "hardcore" ? o.lock : null, paused: !!o.paused };
  }
  function remoteMsg(m, from) {
    const r = R(), name = nameOf(from);
    switch (m.t) {
      case "rcAsk":
        if (!S.on || !S.allowToys || S.blacklist.includes(from) || (S.remoteDeny || []).includes(from)) break;
        r.asks[from] = { at: now(), name };
        save();
        local(name + " asks to work your toys. Answer in the Remote app on your phone (the round phone button, or /pm remote).");
        break;
      case "rcAnswer":
        local(name + (m.ok ? " lets you work their toys" + (m.mins ? " for " + days(m.mins * MIN) : "") + "." : " said no."));
        break;
      case "rcLockReq": {
        const mode = m.mode === "hardcore" ? "hardcore" : "normal";
        if (!S.on || !allowed(from, S.remoteLockFrom || "owner") || S.blacklist.includes(from)) {
          send("rcLockAck", { ok: false, why: "your settings don't allow it" }, from);
          break;
        }
        if (r.lock && r.lock.by !== from) {
          send("rcLockAck", { ok: false, why: "already locked by someone else" }, from);
          break;
        }
        r.pending = { by: from, name, mode, at: now() };
        save();
        local(name + " asks to lock your remote settings (" + mode + "). Accept or decline in the Remote app on your phone (the round phone button, or /pm remote).");
        break;
      }
      case "rcLockAck":
        if (m.ok) {
          r.holds[from] = { name, mode: m.mode === "hardcore" ? "hardcore" : "normal", at: now(), activeAt: Number(m.activeAt) || now() };
          save();
          local(name + " accepted. You now control their remote settings (" + r.holds[from].mode + ").");
        } else local(name + " didn't accept the lock" + (m.why ? ": " + String(m.why).slice(0, 60) : "") + ".");
        break;
      case "rcSet":
        if (r.lock && r.lock.by === from) {
          applyPatch(m.patch);
          local(name + " changed your remote settings.");
        }
        break;
      case "rcRelease":
        if (r.lock && r.lock.by === from) {
          r.lock = null;
          save();
          local(name + " released you. Your remote settings are yours again.");
        }
        break;
      case "rcResetOk":
        if (r.lock && r.lock.by === from) {
          r.lock.resetOkUntil = now() + clamp(Number(m.hours) || 24, 1, 168) * HOUR;
          save();
          local(name + " is letting you reset your remote settings for " + days(r.lock.resetOkUntil - now()) + ".");
        }
        break;
      case "rcEnd":
        if (r.holds[from]) {
          delete r.holds[from];
          save();
          local(name + " took control of their remote settings back.");
        }
        break;
    }
    drawRemote();
    refreshPage();
  }
  function rcDo(d) {
    const r = R(), mn = Number(d.mn) || 0, L = lockOf();
    const guard = () => {
      if (L) {
        local("These settings are locked by " + L.byName + ". Take control back first" + (canTakeBack() ? "." : ", which hardcore mode doesn't allow right now."));
        return false;
      }
      return true;
    };
    switch (d.do) {
      case "rcAct":
        if (!guard()) return;
        {
          const a2 = d.act;
          if (!RC_ACTS.includes(a2)) return;
          const cur = S.remoteActs || [];
          S.remoteActs = cur.includes(a2) ? cur.filter((x) => x !== a2) : RC_ACTS.filter((x) => x === a2 || cur.includes(x));
          save();
          helloSoon();
        }
        break;
      case "rcToy":
        if (!guard()) return;
        {
          const k = String(d.key || ""), cur = S.remoteToyOff || [];
          S.remoteToyOff = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat([k]).slice(0, 12);
          save();
        }
        break;
      case "rcAllow": {
        const a2 = r.asks[mn];
        delete r.asks[mn];
        const mins = Number(d.min) || 0;
        r.grants[mn] = mins ? now() + mins * MIN : 1;
        save();
        send("rcAnswer", { ok: true, mins }, mn);
        local("Allowed " + (a2 ? a2.name : nameOf(mn)) + (mins ? " for " + days(mins * MIN) : " until you take it back") + ".");
        break;
      }
      case "rcDeny":
        delete r.asks[mn];
        save();
        send("rcAnswer", { ok: false }, mn);
        break;
      case "rcRevoke":
        delete r.grants[mn];
        save();
        break;
      case "rcAccept": {
        const P0 = r.pending;
        if (!P0) return;
        r.lock = { by: P0.by, byName: P0.name, mode: P0.mode, at: now(), activeAt: P0.mode === "hardcore" ? now() + HARD_WAIT : now(), resetOkUntil: 0 };
        r.pending = null;
        save();
        send("rcLockAck", { ok: true, mode: P0.mode, activeAt: r.lock.activeAt }, P0.by);
        local(P0.mode === "hardcore" ? "Locked. Hardcore mode starts in 7 days; until then you can still take control back." : "Locked (normal mode). You can take control back any time.");
        break;
      }
      case "rcDecline": {
        const P0 = r.pending;
        r.pending = null;
        save();
        if (P0) send("rcLockAck", { ok: false, why: "declined" }, P0.by);
        break;
      }
      case "rcTakeBack": {
        if (!L) return;
        if (!canTakeBack()) {
          local("Hardcore mode is on: only " + L.byName + " can release you. (Safeword still pauses everything.)");
          return;
        }
        send("rcEnd", {}, L.by);
        r.lock = null;
        save();
        helloSoon();
        local("You took control of your remote settings back.");
        break;
      }
      case "rcPause":
        r.pauseUntil = now() + HOUR;
        r.grants = {};
        save();
        helloSoon();
        local("Remote control paused for an hour; all timed access cleared.");
        break;
      case "rcResume":
        r.pauseUntil = 0;
        save();
        helloSoon();
        local("Remote control is back on, with your settings.");
        break;
      // as the controller or a guest
      case "rcAsk":
        send("rcAsk", {}, mn);
        local("Asked " + nameOf(mn) + " for access to their toys.");
        break;
      case "rcLockReq":
        send("rcLockReq", { mode: d.mode === "hardcore" ? "hardcore" : "normal" }, mn);
        local("Asked " + nameOf(mn) + " to lock their remote settings (" + (d.mode === "hardcore" ? "hardcore" : "normal") + ").");
        break;
      case "rcPreset":
        if (r.holds[mn] && RC_PRESETS[d.id]) send("rcSet", { patch: { acts: RC_PRESETS[d.id][1] } }, mn);
        break;
      case "rcWho":
        if (r.holds[mn] && RC_WHO.some(([v]) => v === d.v)) {
          send("rcSet", { patch: { who: d.v } }, mn);
          const pr = peers.get(mn);
          if (pr && pr.rc) pr.rc.who = d.v;
        }
        break;
      case "rcClimax": {
        const pr = peers.get(mn), cur = pr && pr.rc ? pr.rc.a : [];
        if (r.holds[mn]) {
          const acts = cur.includes("climax") ? cur.filter((x) => x !== "climax") : cur.concat(["climax"]);
          send("rcSet", { patch: { acts } }, mn);
          if (pr && pr.rc) pr.rc.a = acts;
        }
        break;
      }
      case "rcResetOk":
        if (r.holds[mn]) {
          send("rcResetOk", { hours: 24 }, mn);
          local("Told " + nameOf(mn) + " they may reset for 24 hours.");
        }
        break;
      case "rcRelease":
        if (r.holds[mn]) {
          send("rcRelease", {}, mn);
          delete r.holds[mn];
          save();
        }
        break;
      case "rcUse":
        send("toy", { key: d.key, act: d.act }, mn);
        break;
    }
    drawRemote();
    refreshPage();
  }
  function remoteStatusHtml() {
    const r = R(), L = lockOf(), paused = now() < r.pauseUntil;
    const b = (label3, attrs, cls) => `<button class="pm-b ${cls || ""}" ${attrs}>${esc(label3)}</button>`;
    return `<div class="pm-card"><h3>Lock</h3><div class="pm-sub" style="margin:0 0 10px">${esc(lockText())}</div><div class="pm-btns">${L ? b("Take control back", 'data-do="rcTakeBack"', canTakeBack() ? "" : "dim") : ""}${b("Open the remote", 'data-do="rcOpen"')}${paused ? b("Resume remote control", 'data-do="rcResume"') : b("Pause remote control for an hour", 'data-do="rcPause"')}</div></div>`;
  }
  function remoteActsHtml() {
    const cur = S.remoteActs || [], L = remoteLocked(), toys = myToys(), off = S.remoteToyOff || [];
    return `<div class="pm-card"><h3>What others can make your toys do</h3><div class="pm-btns">${RC_ACTS.map((a2) => `<button class="pm-b ${cur.includes(a2) ? "" : "dim"}" data-do="rcAct" data-act="${a2}" aria-pressed="${cur.includes(a2)}" ${L ? "disabled" : ""}>${esc(RC_NAME[a2])}${cur.includes(a2) ? "" : " (off)"}</button>`).join("")}</div>
    <div class="pm-sub" style="margin:10px 0 0">Forced orgasm is off until you switch it on. A toy's own limits (inflation caps and so on) still apply.</div></div>
  <div class="pm-card"><h3>Your toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(toyActs(t).join(", "))}</small></div><button class="pm-b sm ${off.includes(t.key) ? "dim" : ""}" data-do="rcToy" data-key="${esc(t.key)}" ${L ? "disabled" : ""}>${off.includes(t.key) ? "Off limits" : "Others can use it"}</button></div>`).join("") : `<div class="pm-sub">No crafted toys on you right now.</div>`}</div>`;
  }
  var remotePageExtras = () => remoteStatusHtml() + remoteActsHtml();
  var rcPaused = () => now() < R().pauseUntil;
  var rcBadge = () => {
    const r = R();
    return Object.keys(r.asks).length + (r.pending ? 1 : 0);
  };
  function remoteLine() {
    const r = R();
    return now() < r.pauseUntil ? "Paused" : (RC_WHO.find(([v]) => v === S.remoteWho) || [0, "?"])[1];
  }
  function remoteSig() {
    const r = R();
    return JSON.stringify([[...peers.entries()].filter(([mn]) => charOf(mn)).map(([mn, p]) => [mn, nameOf(mn), p.toys || [], p.rc || null, !!r.holds[mn]]), Object.keys(r.asks), r.pending ? r.pending.by : 0, Object.keys(r.grants).filter((k) => r.grants[k] === 1 || r.grants[k] > now()), now() < r.pauseUntil, !!lockOf(), irlLine()]);
  }
  function remoteBody() {
    const r = R(), L = lockOf(), out = [], btn2 = (label3, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(label3)}</button>`;
    for (const [mn, a2] of Object.entries(r.asks)) out.push(`<div class="rc-s"><b>${esc(a2.name)}</b> asks to work your toys.<div>${btn2("30 min", `data-do="rcAllow" data-mn="${mn}" data-min="30"`)}${btn2("2 hours", `data-do="rcAllow" data-mn="${mn}" data-min="120"`)}${btn2("Until I take it back", `data-do="rcAllow" data-mn="${mn}" data-min="0"`)}${btn2("No", `data-do="rcDeny" data-mn="${mn}"`, "red")}</div></div>`);
    if (r.pending) out.push(`<div class="rc-s"><b>${esc(r.pending.name)}</b> asks to lock your remote settings (${r.pending.mode}).<small>${r.pending.mode === "hardcore" ? "Hardcore starts after 7 days. After that you can't take control back unless they let you. The safeword always pauses everything." : "You can take control back any time."}</small><div>${btn2("Accept", 'data-do="rcAccept"')}${btn2("Decline", 'data-do="rcDecline"', "red")}</div></div>`);
    if (L) out.push(`<div class="rc-s"><h4>Your settings are locked</h4><small>${esc(lockText())}</small><div>${btn2("Take control back", 'data-do="rcTakeBack"', canTakeBack() ? "" : "dim")}</div></div>`);
    const paused = now() < r.pauseUntil;
    out.push(safetyCard());
    out.push(`<div class="rc-s"><h4>Your toys</h4><small>${paused ? "Remote control is paused." : "Who: " + esc((RC_WHO.find(([v]) => v === S.remoteWho) || [0, "?"])[1]) + ". Change it on the Remote control page."}</small><div>${paused ? btn2("Resume", 'data-do="rcResume"') : btn2("Pause for an hour", 'data-do="rcPause"', "red")}</div></div>`);
    for (const [mn, g2] of Object.entries(r.grants)) if (g2 === 1 || g2 > now()) out.push(`<div class="rc-s"><b>${esc(nameOf(Number(mn)))}</b> can work your toys${g2 === 1 ? "" : " for " + days(g2 - now())}. ${btn2("Take it back", `data-do="rcRevoke" data-mn="${mn}"`)}</div>`);
    out.push(`<div class="rc-s"><h4>Real toys</h4><small>Lovense / XToys: ${esc(irlLine())}</small><div>${btn2("Lovense", 'data-app="lovense"')}${btn2("XToys", 'data-app="xtoys"')}</div></div>`);
    out.push(gameToysHtml());
    const list = [...peers.entries()].filter(([mn]) => charOf(mn));
    out.push(`<div class="rc-s"><h4>People here</h4>${list.length ? "" : "<small>Nobody here runs Playmates.</small>"}</div>`);
    for (const [mn, p] of list) {
      const rc = p.rc, hold = r.holds[mn], toys = p.toys || [];
      out.push(`<div class="rc-s"><b>${esc(nameOf(mn))}</b>${rc && rc.lock ? `<span class="rc-t">locked (${rc.lock})</span>` : ""}${rc && rc.paused ? `<span class="rc-t">paused</span>` : ""}
      ${toys.length ? toys.map((t) => `<div><small>${esc(t.label)}</small>${(t.acts || []).filter((a2) => !rc || rc.a.includes(a2)).map((a2) => btn2(RC_NAME[a2] || a2, `data-do="rcUse" data-mn="${mn}" data-key="${esc(t.key)}" data-act="${esc(a2)}"`)).join("") || "<small>Nothing allowed right now.</small>"}</div>`).join("") : "<small>No crafted toys.</small>"}
      <div>${btn2("Ask for access", `data-do="rcAsk" data-mn="${mn}"`)}${hold ? "" : btn2("Ask to lock (normal)", `data-do="rcLockReq" data-mn="${mn}" data-mode="normal"`) + btn2("Ask to lock (hardcore)", `data-do="rcLockReq" data-mn="${mn}" data-mode="hardcore"`)}</div>
      ${hold ? `<small>You control their settings (${hold.mode}${hold.mode === "hardcore" && now() < hold.activeAt ? ", starts in " + days(hold.activeAt - now()) : ""}).</small><div>${Object.entries(RC_PRESETS).map(([id, [l]]) => btn2(l, `data-do="rcPreset" data-mn="${mn}" data-id="${id}"`)).join("")}</div><small>Who can work their toys: ${esc((RC_WHO.find(([v]) => v === (rc ? rc.who : "")) || [0, "?"])[1])}</small><div>${RC_WHO.map(([v, l]) => btn2(l, `data-do="rcWho" data-mn="${mn}" data-v="${v}"`, rc && rc.who === v ? "dim" : "")).join("")}${btn2(rc && rc.a.includes("climax") ? "Forced orgasm: on" : "Forced orgasm: off", `data-do="rcClimax" data-mn="${mn}"`)}</div><div>${btn2("Allow reset for 24 h", `data-do="rcResetOk" data-mn="${mn}"`)}${btn2("Release", `data-do="rcRelease" data-mn="${mn}"`, "red")}</div>` : ""}</div>`);
    }
    return out.join("");
  }
  var drawRemote = () => drawPhone();
  var openRemote = () => openPhone("remote");
  function remotePause() {
    const r = R();
    r.pauseUntil = now() + HOUR;
    r.grants = {};
    r.asks = {};
    save();
    helloSoon();
    drawRemote();
  }

  // src/communication/33-irl.js
  var IP = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  var ID = /^[A-Za-z0-9_-]{4,64}$/;
  var cap = () => clamp(Number(S.irlCap) || 50, 10, 100);
  var maxSec = () => clamp(Number(S.irlSec) || 10, 2, 120);
  var host = () => {
    const m = IP.exec(String(S.irlLovIp || "").trim());
    if (!m || m.slice(1).some((x) => Number(x) > 255)) return "127-0-0-1.lovense.club";
    return m.slice(1).map(Number).join("-") + ".lovense.club";
  };
  var ST_ = { lov: { s: "idle", msg: "" }, xt: { s: "idle", msg: "" } };
  var stopT = 0;
  var inMirror = false;
  async function post(url, init) {
    const ctl2 = typeof AbortController !== "undefined" ? new AbortController() : null, to = ctl2 ? setTimeout(() => ctl2.abort(), 4e3) : 0;
    try {
      const r = await fetch(url, Object.assign({}, init, ctl2 ? { signal: ctl2.signal } : {}));
      return { ok: r.ok, status: r.status, text: (await r.text().catch(() => "")).slice(0, 120) };
    } finally {
      if (to) clearTimeout(to);
    }
  }
  var lovense = (level, sec) => post("https://" + host() + ":30010/command", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-platform": "BnB Playmates" },
    body: JSON.stringify(level > 0 ? { command: "Function", action: "Vibrate:" + clamp(Math.round(level / 5), 1, 20), timeSec: Math.max(2, Math.round(sec)), apiVer: 1 } : { command: "Function", action: "Stop", timeSec: 0, apiVer: 1 })
  });
  var xtoys = (level, sec) => post("https://webhook.xtoys.app/" + String(S.irlXtId).trim() + "?action=bnbplaymates&level=" + Math.round(level) + "&seconds=" + Math.round(sec), { method: "GET" });
  var DRV = { lov: [() => S.irlLov && S.irlOn, lovense], xt: [() => S.irlXt && S.irlOn && ID.test(String(S.irlXtId || "").trim()), xtoys] };
  function report(k, p) {
    p.then(
      (r) => {
        ST_[k] = r.ok ? { s: "ok", msg: "Answered (" + r.status + ")" + (r.text ? ": " + r.text.replace(/[<>]/g, "") : "") } : { s: "error", msg: "Answered with an error (" + r.status + ")" };
        drawPhone();
      },
      (e) => {
        ST_[k] = { s: "error", msg: e && e.name === "AbortError" ? "No answer within 4 seconds. Is the app open and on the same network?" : "Couldn't reach it. The browser may have blocked the request, or the app isn't running." };
        drawPhone();
      }
    );
  }
  function irlSend(level, sec) {
    if (!S.irlOn || rcPaused()) return false;
    const l = Math.min(clamp(Math.round(level), 0, 100), cap()), s = Math.min(Math.max(1, sec || 5), maxSec());
    let sent = false;
    for (const k of Object.keys(DRV)) if (DRV[k][0]()) {
      sent = true;
      try {
        report(k, DRV[k][1](l, s));
      } catch (e) {
        ST_[k] = { s: "error", msg: "Couldn't send." };
      }
    }
    clearTimeout(stopT);
    if (sent && l > 0) stopT = setTimeout(() => irlStop(true), s * 1e3 + 1500);
    return sent;
  }
  function irlStop(quiet) {
    clearTimeout(stopT);
    for (const k of Object.keys(DRV)) if (S.irlOn && DRV[k][0]()) {
      try {
        report(k, DRV[k][1](0, 0));
      } catch (e) {
      }
    }
    if (!quiet) local("Real toys: stop sent.");
  }
  var MAP = { buzz: [35, 6], thrust: [60, 5], pump: [40, 6], climax: [100, 8] };
  function irlFromToy(act3, t, by, myMn2) {
    if (!S.irlOn || !MAP[act3] || inMirror) return;
    const other = by && by !== myMn2;
    if (other ? !S.irlRemote : S.irlSync === false) return;
    const p = Math.max(0.3, Math.min(1, Number(t && t.power) || 0.5));
    irlSend(MAP[act3][0] * (0.6 + 0.8 * p), MAP[act3][1]);
  }
  var kind = { lov: { name: "Lovense", on: "irlLov" }, xt: { name: "XToys", on: "irlXt" } };
  function irlBody(k) {
    const d = kind[k], st = ST_[k], b = (label3, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(label3)}</button>`, tg = (label3, key, on) => b(label3 + ": " + (on ? "on" : "off"), `data-irl="tog" data-k="${key}"`, on ? "" : "dim");
    const conn = k === "lov" ? `<small>Lovense Remote → Discover → Game Mode → Enable LAN. On a computer leave this empty. On a phone type the Local IP it shows (like 192.168.1.20).</small><div><input id="pm-irl-in" data-irl-in="lov" value="${esc(S.irlLovIp || "")}" placeholder="Local IP (empty = this computer)" maxlength="15" autocomplete="off" aria-label="Lovense local IP">${b("Save", 'data-irl="save" data-k="lov"')}</div>` : `<small>In XToys add an External Webhook trigger and paste its id here.</small><div><input id="pm-irl-in" data-irl-in="xt" value="${esc(S.irlXtId || "")}" placeholder="Webhook id" maxlength="64" autocomplete="off" aria-label="XToys webhook id">${b("Save", 'data-irl="save" data-k="xt"')}</div>`;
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
  function mirror() {
    const t = myToys().find((x) => x.a && x.a.vibe);
    if (t) toyAct(t, "buzz", me());
  }
  function irlClick(d, app2) {
    const k = app2 === "xtoys" ? "xt" : "lov";
    if (["tog", "save", "cap", "sec"].includes(d.irl) && keyBlocks("set")) {
      ST_[k] = { s: "error", msg: "Your keyholder has locked these settings while you're locked in." };
      drawPhone();
      return;
    }
    if (d.irl === "go" && keyBlocks("toys")) {
      ST_[k] = { s: "error", msg: "Your keyholder doesn't let you play with your own toys while you're locked in." };
      drawPhone();
      return;
    }
    if (d.irl === "tog") {
      if (["irlOn", "irlLov", "irlXt", "irlSync", "irlRemote", "irlMirror"].includes(d.k)) {
        S[d.k] = d.k === "irlSync" ? S.irlSync === false : !S[d.k];
        if (!S.irlOn) irlStop(true);
        save();
      }
    } else if (d.irl === "save") {
      const el = document.getElementById("pm-irl-in"), v = el ? String(el.value).trim() : "";
      if (d.k === "lov") {
        if (v && (!IP.test(v) || v.split(".").some((x) => Number(x) > 255))) {
          ST_.lov = { s: "error", msg: "That doesn't look like an IP address (like 192.168.1.20)." };
          drawPhone();
          return;
        }
        S.irlLovIp = v;
      } else {
        if (v && !ID.test(v)) {
          ST_.xt = { s: "error", msg: "A webhook id is letters, numbers, - and _ (4 to 64)." };
          drawPhone();
          return;
        }
        S.irlXtId = v;
      }
      ST_[d.k] = { s: "idle", msg: "Saved." };
      save();
    } else if (d.irl === "cap") {
      S.irlCap = clamp(Number(d.n) || 50, 10, 100);
      save();
    } else if (d.irl === "sec") {
      S.irlSec = clamp(Number(d.n) || 10, 2, 120);
      save();
    } else if (d.irl === "stop") irlStop();
    else if (d.irl === "go") {
      if (!S.irlOn || !S[kind[k].on]) ST_[k] = { s: "error", msg: "Switch on “Real toys” and “Use " + kind[k].name + "” first." };
      else if (rcPaused()) ST_[k] = { s: "error", msg: "Remote control is paused (safeword). Resume it in the Remote app." };
      else {
        ST_[k] = { s: "idle", msg: "Sending…" };
        const only = k === "lov" ? "irlXt" : "irlLov";
        const keep = S[only];
        S[only] = false;
        irlSend(Number(d.n) || 10, 3);
        S[only] = keep;
        if (S.irlMirror) {
          inMirror = true;
          try {
            mirror();
          } finally {
            inMirror = false;
          }
        }
      }
    }
    drawPhone();
  }
  var irlLine = () => S.irlOn ? [S.irlLov && "Lovense", S.irlXt && "XToys"].filter(Boolean).join(" + ") || "On, no app" : "Off";

  // src/physical/06-toys.js
  var TOY_WORDS = {
    inflate: /inflat|expand|swell|balloon|pump(?:s|ing)? up|grow(?:s|ing)? inside/,
    squirt: /squirt|(?<!auto )inject(?!or)|spray|ejaculat|flood|cum(?:s|ming)? inside|pump(?:s|ing)? (?:cum|milk|slime|water|honey)|fill(?:s|ing)? (?:you|her|him|them)/,
    vibe: /vibrat|buzz|\bvibe/,
    thrust: /thrust|\bmov(?:e|es|ing)\b|wriggl|squirm|piston|fuck(?:ing)? machine|grind|writh/,
    arouse: /aphrodis|arous|tease|teasing|edging/,
    pump: /milker|milking|breast pump|nipple pump|suction|suck(?:s|ing)? (?:milk|nipples?)/,
    cockmilk: /(?:cock|penis|dick|prostate|cum|semen|sperm|balls?)[ -]?milk(?:er|ing)?|milk(?:s|ing)? (?:the |his |her |your |their )?(?:cock|penis|dick|balls)|\bstroker\b|milking sleeve/,
    // a cock milker (a plain "milking machine" worn down there by someone with a cock counts too, see toyFromItem)
    lactate: /lactat|let ?down|milk ?inducing|hucow/,
    breed: /breed|impregnat|fertil|virile|potent/,
    auto: /\bauto\b(?! ?inject)|automatic|random|possessed|timer|on its own|by itself/,
    leak: /leaky|leaking|\bleaks?\b|drool|dribbl|ooz(?:e|es|ing)|dripping|\bdrips\b/,
    // bare "drip" is Dispensary gear (an IV drip), not a leak
    climax: /forced orgasm|force orgasm|forces? (?:an? )?(?:orgasm|climax)|makes? (?:you|her|him|them) (?:cum|climax)|orgasm trigger/
  };
  var KIND_WORDS = [["milk", /\bmilk/], ["slime", /\bslime|\bgoo(?:ey|y)?\b|\booze\b|\booz(?:es|ing)\b/], ["honey", /\bhoney|\bsyrup/], ["water", /\bwater|\benema/], ["piss", /\bpiss|\bpee(?:s|ing)?\b|\burine\b/], ["cum", /\bcum|\bseed|\bsemen|\bspunk|\bloads?\b/]];
  var kindOf = (t) => {
    for (const [k, re] of KIND_WORDS) if (re.test(t)) return k;
    return "cum";
  };
  var powerOf = (t) => /\b(?:brutal|cruel|max|maximum|extreme|relentless)\b/.test(t) ? 3 : /\b(?:strong|hard|rough|intense)\b/.test(t) ? 2 : 1;
  var HOLE_OF_GROUP = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach", ItemNipples: "breast", ItemBreast: "breast", ItemPelvis: "vulva", ItemTorso: "stomach", ItemVulvaPiercings: "vulva", ItemPenis: "vulva" };
  function toyFromItem(it) {
    const t = craftText(it);
    if (!t) return null;
    const a2 = {};
    for (const [k, re] of Object.entries(TOY_WORDS)) if (re.test(t)) a2[k] = true;
    a2.leak = TOY_WORDS.leak.test(t.replace(/(?:stop(?:s|ping)?|prevent(?:s|ing)?|no|never|without|won'?t) (?:\w+ ){0,2}leak\w*/g, " "));
    if (!a2.leak) delete a2.leak;
    const g2 = it.Asset.Group.Name;
    if (!a2.cockmilk && a2.pump && /^(?:ItemVulva|ItemPenis|ItemPelvis)$/.test(g2) && !/breast|nipple|boob|\btits?\b/.test(t) && hasPenis(P())) a2.cockmilk = true;
    if (a2.cockmilk && a2.pump && !/breast|nipple|boob|\btits?\b/.test(t)) delete a2.pump;
    if (!a2.inflate && !a2.squirt && !a2.vibe && !a2.thrust && !a2.arouse && !a2.pump && !a2.cockmilk && !a2.lactate && !a2.leak && !a2.climax) return null;
    return {
      key: g2,
      group: g2,
      hole: HOLE_OF_GROUP[g2] || "stomach",
      label: String(it.Craft.Name || it.Asset.Description || it.Asset.Name).slice(0, 40),
      crafter: Number(it.Craft.MemberNumber) || 0,
      a: a2,
      power: powerOf(t),
      kind: kindOf(t),
      jar: parseAmount((/(?:jar|tank|reservoir|bottle|holds?|collects?)\D{0,14}(\d[\d.,]*\s*(?:ml|l|lit\w*|oz|cups?))/.exec(t) || [])[1], 1e3),
      ml: parseAmount(t, 250),
      max: parseAmount((/up to ([^|,.]+)/.exec(t) || [])[1], Number(S.bellyCap) || 2e3)
    };
  }
  function milkerToy(it) {
    const g2 = it.Asset.Group.Name;
    return { key: g2, group: g2, hole: HOLE_OF_GROUP[g2] || "vulva", label: "Cock milker", crafter: 0, a: { cockmilk: true }, power: 2, kind: "cum", jar: 1e3, ml: 250, max: Number(S.bellyCap) || 2e3 };
  }
  var toyCache = [];
  var toyCacheAt = 0;
  function myToys() {
    if (now() - toyCacheAt < 3e3) return toyCache;
    toyCacheAt = now();
    toyCache = (P() && P().Appearance || []).filter((it) => it && it.Asset && it.Asset.Group && (it.Craft || it.Asset.Name === NAME)).map((it) => it.Asset.Name === NAME && !it.Craft ? milkerToy(it) : toyFromItem(it)).filter(Boolean);
    return toyCache;
  }
  var toysLactate = () => myToys().some((t) => t.a.lactate);
  var toyActs = (t) => [t.a.inflate && "inflate", t.a.inflate && "deflate", t.a.squirt && "squirt", t.a.vibe && "buzz", t.a.thrust && "thrust", t.a.pump && "pump", t.a.cockmilk && "milk", t.a.cockmilk && "empty", t.a.leak && "leak", t.a.climax && "climax"].filter(Boolean);
  var jars = () => ST.jars && typeof ST.jars === "object" ? ST.jars : ST.jars = {};
  var jarMl = (t) => Math.max(0, Math.min(t.jar || 1e3, Number(jars()[t.key]) || 0));
  var jarState = (t) => ({ ml: jarMl(t), cap: t.jar || 1e3 });
  function toyAct(t, act3, by) {
    if (!t || !S.on) return false;
    const byName = by && by !== me() ? nameOf(by) : "";
    const tail = byName ? line("toy_by", me(), { by: byName }) : "";
    const X = { toy: t.label };
    switch (act3) {
      case "inflate": {
        if (!S.allowInflate || !t.a.inflate) return false;
        const cur = ST.belly.air[t.key] || 0, step4 = Math.max(100, Math.round(t.ml * (0.6 + 0.4 * t.power)));
        if (cur >= t.max) {
          local("Your " + t.label + " is already pumped as far as it goes.");
          return false;
        }
        ST.belly.air[t.key] = Math.min(t.max, cur + step4);
        say(line("toy_inflate", me(), X) + tail);
        addArousal(4 * t.power);
        break;
      }
      case "deflate": {
        if (!t.a.inflate || !ST.belly.air[t.key]) return false;
        ST.belly.air[t.key] = Math.max(0, ST.belly.air[t.key] - Math.max(100, t.ml));
        if (!ST.belly.air[t.key]) delete ST.belly.air[t.key];
        say(line("toy_deflate", me(), X) + tail);
        break;
      }
      case "squirt": {
        if (!t.a.squirt) return false;
        if (t.hole === "breast") {
          ST.breast.milk += t.ml;
          say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail);
          break;
        }
        receiveInside(t.hole, t.ml, t.a.breed ? t.crafter || by || 0 : 0, t.kind, { quiet: true, potent: !!t.a.breed, sireName: t.a.breed ? nameOf(t.crafter) || "the toy" : "" });
        say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail);
        addArousal(6 * t.power);
        break;
      }
      case "leak": {
        if (!t.a.leak) return false;
        say(line("toy_leak", me(), Object.assign(X, { kind: t.kind })) + tail, { ambient: !by });
        leakMess(MESS_KIND(t.kind), ["thighs"], clamp(0.5 * t.power, 0.5, 2));
        addArousal(2);
        break;
      }
      case "climax": {
        if (!t.a.climax) return false;
        say(line("toy_climax", me(), X) + tail);
        addArousal(100);
        break;
      }
      case "buzz":
        if (!t.a.vibe && !t.a.arouse) return false;
        say(line("toy_buzz", me(), X) + tail, { ambient: !by });
        addArousal(8 * t.power);
        break;
      case "thrust":
        if (!t.a.thrust) return false;
        say(line("toy_thrust", me(), X) + tail, { ambient: !by });
        addArousal(12 * t.power);
        break;
      case "pump": {
        if (!t.a.pump) return false;
        const took = Math.min(ST.breast.milk, 60 * t.power + rnd(0, 60));
        ST.breast.milk -= took;
        ST.stats.milked += took;
        if (!lactating() && Math.random() < 0.15) ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 6 * HOUR);
        say(line("toy_pump", me(), X) + tail + (took > 5 ? " (" + amountSay(took) + ")" : ""), { ambient: !by });
        addArousal(3 * t.power);
        break;
      }
      case "milk": {
        if (!t.a.cockmilk) return false;
        const C2 = P(), cap2 = t.jar || 1e3, have2 = jarMl(t);
        if (!hasPenis(C2)) {
          local("Your " + t.label + " has nothing to milk.");
          return false;
        }
        if (chastity(C2).cage) {
          local("Your cage is in the way of your " + t.label + ".");
          return false;
        }
        if (have2 >= cap2) {
          say(line("toy_milk_full", me(), X) + tail, { ambient: !by });
          return false;
        }
        const lvl2 = ballsLevel();
        if (S.ballsOn && lvl2 < 0.08) {
          say(line("toy_milk_dry", me(), X) + tail);
          addArousal(4 + 3 * t.power);
          break;
        }
        const ml = Math.min(cap2 - have2, Math.max(5, Math.round((Number(S.loadMl) || 120) * loadFactor(lvl2) * (0.25 + 0.2 * t.power))));
        jars()[t.key] = have2 + ml;
        if (S.ballsOn) ST.balls = clamp(lvl2 - (0.07 + 0.05 * t.power), 0, 1);
        ST.stats.milkedCum = (Number(ST.stats.milkedCum) || 0) + ml;
        ST.stats.milkedCumTimes = (Number(ST.stats.milkedCumTimes) || 0) + 1;
        say(line("toy_milk", me(), Object.assign(X, { ml })) + tail, { ambient: !by });
        addArousal(8 + 5 * t.power);
        if (jarMl(t) >= cap2) say(line("toy_milk_full", me(), X));
        break;
      }
      case "empty": {
        if (!t.a.cockmilk) return false;
        const have2 = jarMl(t);
        if (have2 < 1) {
          local("The jar on your " + t.label + " is already empty.");
          return false;
        }
        delete jars()[t.key];
        say(line("toy_empty", me(), Object.assign(X, { ml: have2 })) + tail, { ambient: !by });
        break;
      }
      default:
        return false;
    }
    save();
    bridgeNudge();
    helloSoon();
    try {
      irlFromToy(act3, t, by, me());
    } catch (e) {
    }
    return true;
  }

  // src/physical/05-body.js
  var HOLES = ["vulva", "butt", "stomach"];
  var STRETCH_RATE = { slow: 0.05, normal: 0.15, fast: 0.4 };
  var RECOVER = { none: 0, slow: 0.01, normal: 0.04 };
  var airTotal = () => Object.values(ST.belly.air).reduce((a2, b) => a2 + (Number(b) || 0), 0);
  var liquidTotal = () => HOLES.reduce((a2, h) => a2 + (ST.belly[h].ml || 0), 0);
  var bellyCap = () => Math.max(100, Number(S.bellyCap) || 2e3) + (S.stretchOn ? ST.stretch : 0);
  var bellyFrac = () => (liquidTotal() + airTotal()) / bellyCap();
  function fillStage() {
    const f = bellyFrac();
    return f >= 1 ? 4 : f >= 0.7 ? 3 : f >= 0.4 ? 2 : f >= 0.15 ? 1 : 0;
  }
  function pregProgress() {
    const p = ST.preg;
    return p ? clamp((now() - p.at) / Math.max(1, p.due - p.at), 0, 1) : 0;
  }
  function pregStage() {
    if (!ST.preg) return 0;
    const p = pregProgress();
    return p >= 0.85 ? 4 : p >= 0.6 ? 3 : p >= 0.35 ? 2 : p >= 0.15 ? 1 : 0;
  }
  function ourBellyStage() {
    if (!S.on || !S.growBelly) return 0;
    const f = fillStage(), g2 = pregStage();
    let s = Math.max(f, g2);
    if (f >= 2 && g2 >= 2) s++;
    if (S.stretchShow && S.stretchOn && ST.stretch >= Number(S.bellyCap) * 1) s = Math.max(s, 1);
    return clamp(s, 0, 4);
  }
  var milkCap = () => Math.max(50, Number(S.milkCap) || 800) * (1 + 0.25 * ST.breast.stretchCups);
  var lactating = () => S.lactation === "always" || ST.breast.lactUntil > now() || S.lactation === "pregnancy" && ST.preg && pregProgress() >= 0.4 || toysLactate();
  function ourCups() {
    if (!S.on || !S.growChest) return 0;
    const milk = Math.round(clamp(ST.breast.milk / milkCap(), 0, 1.25) * Number(S.maxMilkCups));
    const preg = ST.preg ? Math.round(pregProgress() * 2) : 0;
    return clamp(milk + Math.floor(ST.breast.stretchCups) + preg, 0, 8);
  }
  function addToHole(h, ml, by, kind2) {
    if (!(ml > 0)) return;
    const x = ST.belly[h];
    x.ml += ml;
    x.by[by] = (x.by[by] || 0) + ml;
    x.kind[kind2 || "cum"] = (x.kind[kind2 || "cum"] || 0) + ml;
  }
  function scaleHole(h, ml) {
    const x = ST.belly[h];
    ml = Math.max(0, ml);
    if (ml < 0.5) {
      x.ml = 0;
      x.by = {};
      x.kind = {};
      return;
    }
    const f = x.ml > 0 ? ml / x.ml : 0;
    for (const k of Object.keys(x.by)) x.by[k] *= f;
    for (const k of Object.keys(x.kind)) x.kind[k] *= f;
    x.ml = ml;
  }
  var mainKind = (h) => {
    const k = ST.belly[h].kind;
    let best = "cum", n = 0;
    for (const [a2, b] of Object.entries(k)) if (b > n) {
      n = b;
      best = a2;
    }
    return best;
  };
  function leakMess(mess, areas, amount) {
    try {
      W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "leak", mess, areas, amount } }));
    } catch (e) {
    }
  }
  var MESS_KIND = (k) => ["cum", "milk", "slime", "honey", "piss"].includes(k) ? k : k === "water" ? "slime" : "cum";
  function coverOf(C2, h) {
    if (plugged(C2, h)) return "plug";
    if (chastity(C2).belt) return "belt";
    if (inv(C2, "Panties") || inv(C2, "ClothLower")) return "clothed";
    return "bare";
  }
  var fluidSwap = (text, kind2) => !kind2 || kind2 === "cum" ? text : text.replace(/\bcum\b/g, kind2).replace(/\bCum\b/g, kind2.charAt(0).toUpperCase() + kind2.slice(1));
  function lineKey(base, variants) {
    for (const v of variants || []) if (v && LINES[base + "_" + v]) return base + "_" + v;
    return LINES[base] ? base : "";
  }
  function leakLine(h, base, ml) {
    const C2 = P(), cov = coverOf(C2, h);
    if (cov === "plug") return "";
    const caged = hasPenis(C2) && chastity(C2).cage, kind2 = mainKind(h);
    const key = lineKey(base, cov === "bare" ? [caged ? "cage" : null] : [cov]);
    if (!key) return "";
    say(fluidSwap(line(key, me(), { hole: h, kind: kind2 }), kind2), { ambient: true });
    leakMess(MESS_KIND(kind2), ["thighs"], clamp((ml || 40) / 150, 0.5, 1.5));
    return key;
  }
  var afterLeakT = {};
  function leakSoon(h) {
    if (h !== "vulva" && h !== "butt") return;
    clearTimeout(afterLeakT[h]);
    afterLeakT[h] = setTimeout(() => {
      try {
        const x = ST.belly[h];
        if (!S.on || !(x.ml > 20) || plugged(P(), h)) return;
        const out = x.ml * 0.08;
        scaleHole(h, x.ml - out);
        if (leakLine(h, "leak_after", out)) {
          save();
          bridgeNudge();
        }
      } catch (e) {
        oops("leak", e);
      }
    }, rnd(20, 60) * 1e3);
  }

  // src/physical/10-washing.js
  var SPLAT_GROUPS = ["Mask", "FaceMarkings", "BodyMarkings"];
  var WRITE_GROUPS = ["BodyMarkings", "ClothAccessory"];
  var STAIN_SLOT = /^(?:Mask|FaceMarkings\w*|BodyMarkings\w*|Fluids)$/;
  var STAIN_NAME = /splatter|semen|\bcum|fluid|drip|goo\b|slime|mess|sticky/i;
  var MESS_KEY = "farmhand-messes";
  function stainItems(C2, ink) {
    return (C2 && C2.Appearance || []).filter((it) => {
      const g2 = it && it.Asset && it.Asset.Group && it.Asset.Group.Name;
      if (!g2) return false;
      const nm2 = String(it.Asset.Name || "") + " " + String(it.Asset.Description || "");
      return it.Asset.Name === "Splatters" && SPLAT_GROUPS.includes(g2) || STAIN_SLOT.test(g2) && STAIN_NAME.test(nm2) || ink && it.Asset.Name === "BodyWritings" && WRITE_GROUPS.includes(g2);
    });
  }
  var lockedItem = (it) => !!(it && it.Property && it.Property.LockedBy);
  var messKeys = () => [MESS_KEY + "@" + me(), MESS_KEY];
  var messLen = (k) => {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "[]");
      return Array.isArray(v) ? v.length : 0;
    } catch (e) {
      return 0;
    }
  };
  function drawnMessCount() {
    return messKeys().reduce((a2, k) => a2 + messLen(k), 0);
  }
  var BNB_BOT = 260239;
  var FARM_MSG = "FarmhandMsg";
  function bnbLocalWash(rinse) {
    if (!S.washBnb || !companionHere() || typeof W.ChatRoomMessage !== "function") return false;
    try {
      W.ChatRoomMessage({ Type: "Hidden", Content: FARM_MSG, Sender: BNB_BOT, Dictionary: rinse ? { type: "mark", rinse: true } : { type: "mark", wash: true } });
      return true;
    } catch (e) {
      oops("BnB wash", e);
      return false;
    }
  }
  function washCompanionMesses(rinse) {
    try {
      const F = W.FarmhandCompanion;
      if (F && typeof F[rinse ? "rinse" : "wash"] === "function") {
        F[rinse ? "rinse" : "wash"]();
        return "live";
      }
    } catch (e) {
    }
    if (bnbLocalWash(rinse)) return "bnb";
    if (rinse) return "";
    try {
      if (!drawnMessCount()) return "";
      for (const k of messKeys()) if (messLen(k)) localStorage.setItem(k, "[]");
      return "saved";
    } catch (e) {
      return "";
    }
  }
  function washBody(mode, by) {
    const C2 = P();
    if (!C2) return null;
    const rinse = mode === "rinse";
    const freeBefore = stainItems(C2, S.washInk && !rinse).filter((it) => !lockedItem(it)).length, drawnBefore = drawnMessCount();
    const drawn = S.washMesses ? washCompanionMesses(rinse) : "";
    const all = stainItems(C2, S.washInk && !rinse), stuck = all.filter(lockedItem);
    let off = all.filter((it) => !lockedItem(it));
    let removed = drawn === "bnb" ? Math.max(0, freeBefore - off.length) : 0;
    if (rinse) off = removed ? [] : off.filter((it) => it.Asset.Name === "Splatters").slice(0, 1);
    for (const it of off) {
      try {
        if (typeof W.InventoryRemove === "function") {
          W.InventoryRemove(C2, it.Asset.Group.Name, false);
          removed++;
        }
      } catch (e) {
        warn("wash:", e);
      }
    }
    if (removed) {
      try {
        if (inRoom() && typeof W.ChatRoomCharacterUpdate === "function") W.ChatRoomCharacterUpdate(C2);
        else if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2);
      } catch (e) {
        warn("wash update:", e);
      }
    }
    const someone = by && by !== me();
    const drawnGone = drawn === "bnb" ? Math.max(0, drawnBefore - drawnMessCount()) : 0;
    if (removed || drawn) {
      ST.stats.washes++;
      if (someone) {
        ST.stats.washedBy++;
        partnerHit(by, "washed you");
      }
      statLog(someone ? nameOf(by) + " washed you" : rinse ? "You rinsed off" : "You washed up");
      save();
    }
    if (removed || drawn) say(line((rinse ? "rinse" : "wash") + (someone ? "_by" : "_self"), me(), { t: someone ? by : 0 }));
    const notes = [];
    if (removed) notes.push(removed + " game splatter" + (removed > 1 ? "s" : "") + " washed off");
    if (stuck.length) notes.push(stuck.length + " locked one" + (stuck.length > 1 ? "s" : "") + " left on (" + stuck.map((it) => it.Asset.Group.Name).join(", ") + ")");
    if (drawn === "saved") notes.push("the Companion's drawn messes are cleared from its save and vanish on your next reload (the Companion has no live wash; BnB's ?wash at the farm clears them now)");
    if (drawn === "live") notes.push("the Companion's drawn messes washed off");
    if (drawn === "bnb") notes.push(rinse ? "BnB rinsed one drawn mess off" : "BnB's drawn messes washed off" + (drawnGone ? " (" + drawnGone + ")" : ""));
    if (!notes.length) notes.push(rinse ? "nothing to rinse off" : "you're already clean" + (S.washInk ? "" : ' (body writing is kept: turn on "Wash off body writing" to remove it)'));
    local((someone ? nameOf(by) + " washed you: " : rinse ? "Rinse: " : "Wash: ") + notes.join("; ") + ".");
    refreshPage();
    return { removed, stuck: stuck.length, drawn };
  }
  function washHtml() {
    const C2 = P(), sp = stainItems(C2, false), ink = stainItems(C2, true).filter((it) => it.Asset.Name === "BodyWritings");
    const list = (a2) => a2.map((it) => esc(it.Asset.Group.Name) + (lockedItem(it) ? " (locked)" : "")).join(", ") || "none";
    return `<div class="pm-card"><h3>Stains on you now</h3>
    <div class="pm-row"><div class="pm-l"><b>Game splatters</b><small>The game's "Splatters" item BnB puts on you: ${list(sp)}</small></div><span>${sp.length}</span></div>
    <div class="pm-row"><div class="pm-l"><b>Body writing</b><small>BnB's "BodyWritings": ${list(ink)}</small></div><span>${ink.length}</span></div>
    <div class="pm-row"><div class="pm-l"><b>Companion's drawn messes</b><small>Drawn by the Companion. ${S.washBnb ? "Wash runs BnB's own wash, so they come off right away." : `Wash clears the save; they leave on the next reload (turn on "Use BnB's own wash" to take them off at once).`}</small></div><span>${drawnMessCount()}</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="pm-b" data-do="wash">Wash everything off</button><button class="pm-b" data-do="rinse">Rinse (one splatter)</button></div></div>`;
  }

  // src/advanced/16-moods-actions.js
  var MOODS = ["sweet", "dirty", "rough"];
  var MOOD_NAME = { sweet: "Sweet", dirty: "Dirty", rough: "Rough" };
  var moodSeqN = 0;
  function moodStamp() {
    if (!moodSeqN) moodSeqN = Number(S.moodSeq) || 0;
    return ++moodSeqN;
  }
  function moodWith(mn) {
    const mine = MOODS.includes(S.mood) ? S.mood : "dirty";
    const p = mn && mn !== me() ? peers.get(mn) : null;
    if (p && MOODS.includes(p.mood)) {
      const ps = Number(p.moodSeq) || 0;
      if (ps > (Number(S.moodSeq) || 0)) return p.mood;
      if (!ps && (Number(p.moodAt) || 0) > (Number(S.moodAt) || 0)) return p.mood;
    }
    return mine;
  }
  var mkey = (key, mood) => mood && mood !== "dirty" && LINES[key + "_" + mood] ? key + "_" + mood : key;
  function setMood(m, quiet) {
    if (!MOODS.includes(m)) return false;
    S.mood = m;
    S.moodAt = now();
    S.moodSeq = moodStamp();
    save();
    send("mood", { mood: m, at: S.moodAt });
    if (!quiet) local("Mood: " + MOOD_NAME[m] + ". Your scenes with everyone now use " + m + " lines, theirs too.");
    return true;
  }
  var ACTIONS = [
    { id: "fist", grp: /^Item(?:Vulva|Butt)$/, name: /^(?:MasturbateFist|Fist)/, key: "act_fist", fx: { arousal: 5, sore: 1.5, gape: 7.5 }, stat: "fisted", label: "fisting" },
    { id: "finger", grp: /^ItemVulva$/, name: /^(?:MasturbateHand|Finger)/, who: "pussy", key: "act_finger", fx: { arousal: 4, sore: 0.1, gape: 2 }, stat: "fingered", label: "fingering" },
    { id: "handjob", grp: /^Item(?:Vulva|Penis|Glans)$/, name: /^(?:MasturbateHand|Stroke|Jerk)/, who: "cock", key: "act_handjob", fx: { arousal: 4 }, stat: "fingered", label: "handjob" },
    { id: "fingerass", grp: /^ItemButt$/, name: /^(?:MasturbateHand|Finger)/, key: "act_finger_ass", fx: { arousal: 3, sore: 0.1, gape: 2 }, stat: "fingered", label: "fingering your ass" },
    { id: "eat", grp: /^ItemVulva$/, name: /^(?:MasturbateTongue|Lick|Suck|FrenchKiss)$/, who: "pussy", key: "act_lick_pussy", fx: { arousal: 5 }, stat: "licked", label: "eating you out" },
    { id: "suck", grp: /^Item(?:Vulva|Penis|Glans)$/, name: /^(?:MasturbateTongue|Lick|Suck|FrenchKiss|Kiss)$/, who: "cock", key: "act_suck_cock", fx: { arousal: 5 }, stat: "licked", label: "blowjob" },
    { id: "rim", grp: /^ItemButt$/, name: /^(?:MasturbateTongue|Lick|FrenchKiss)$/, key: "act_rim", fx: { arousal: 3 }, stat: "licked", label: "rimming" },
    { id: "spank", grp: /^ItemButt$/, name: /^(?:Spank|Slap|SpankItem|Paddle|Whip|Cane|Crop)/, key: "act_spank", fx: { arousal: 2, sore: 0.6, soreOn: "cheeks" }, stat: "spanked", cd: 12, label: "spanking" },
    { id: "nipples", grp: /^ItemNipples$/, name: /^(?:Suck|Lick|Nibble|Bite|Pinch|Kiss|Tweak|Twist|PinchItem)/, key: "act_nipples", fx: { arousal: 3 }, label: "nipple play" },
    { id: "breasts", grp: /^ItemBreast$/, name: /^(?:Caress|Grope|Massage|Squeeze|Kiss|Lick|Suck|Fondle|Rub|Slap|Bite)/, key: "act_breasts", fx: { arousal: 2 }, label: "breast play" },
    { id: "bellyrub", grp: /^ItemPelvis$/, name: /^(?:Rub|Caress|Massage|Pet|Kiss|Lick|RubItem)/, key: "act_belly_rub", narr: "receiver", belly: "rub", fx: { arousal: 1 }, label: "belly rubs" },
    { id: "poke", grp: /^ItemPelvis$/, name: /^(?:Poke|Pinch|Tickle|Slap|Squeeze|Press|Push|TickleItem)/, key: "act_belly_poke", narr: "receiver", belly: "poke", label: "belly pokes" },
    { id: "care", grp: /^Item(?:Head|Hood|Ears|Neck|Mouth|Cheeks|Torso|Arms|Hands|Nose)$/, name: /^(?:Pet|Caress|Cuddle|Hug|Kiss|PoliteKiss|Nuzzle|RestHead|Stroke|Brush|Comfort|LegHug|Massage|Hold)/, key: "aftercare", care: true, cd: 30, label: "aftercare" },
    { id: "headpat", grp: /^Item(?:Head|Hood|Ears)$/, name: /^(?:Pet|Pat|Stroke|Caress|Brush)/, key: "act_headpat", fx: { arousal: 1 }, label: "headpats", cd: 25, soft: true },
    { id: "kiss", grp: /^Item(?:Mouth|Cheeks|Neck|Head|Nose)$/, name: /^(?:Kiss|PoliteKiss)/, key: "act_kiss", fx: { arousal: 1 }, label: "kisses", cd: 25, soft: true },
    { id: "hug", grp: /^Item(?:Arms|Torso|Hands)$/, name: /^(?:Hug|Cuddle|LegHug|Hold)/, key: "act_hug", fx: { arousal: 1 }, label: "hugs", cd: 25, soft: true },
    { id: "tickle", grp: /^Item(?:Head|Hood|Ears|Neck|Mouth|Cheeks|Torso|Arms|Hands|Legs|Feet|Breast|Nipples)$/, name: /^(?:Tickle|TickleItem)$/, key: "act_tickle", fx: { arousal: 1 }, label: "tickling", cd: 15, extended: true },
    { id: "footplay", grp: /^ItemFeet$/, name: /^(?:MassageFeet|Massage|FootMassage|Kiss|Lick|Suck|Nibble)$/, key: "act_footplay", fx: { arousal: 1 }, label: "foot play", cd: 18, extended: true },
    { id: "step", grp: /^Item(?:Butt|Breast|Neck|Head|Nose)$/, name: /^Step$/, key: "act_step", label: "stepping", cd: 18, extended: true }
  ];
  var ZONE_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemPenis: "cock", ItemGlans: "cock" };
  var ZONE_AREA = { ItemHead: "head", ItemHood: "head", ItemEars: "ears", ItemNeck: "neck", ItemMouth: "mouth", ItemCheeks: "cheeks", ItemTorso: "body", ItemArms: "arms", ItemHands: "hands", ItemLegs: "legs", ItemFeet: "feet", ItemBreast: "breasts", ItemNipples: "nipples", ItemButt: "ass", ItemNose: "nose" };
  function actionOf(f, R2) {
    if (!R2) return null;
    const a2 = anatomy(R2);
    return ACTIONS.find((x) => x.grp.test(f.grp) && x.name.test(f.name) && (!x.who || (x.who === "pussy" ? a2.pussy : a2.cock)) && !(x.who === "pussy" && f.grp === "ItemVulva" && a2.cock && !a2.pussy)) || null;
  }
  var actNext = {};
  var reactNext = {};
  var lastTouch = /* @__PURE__ */ new Map();
  var careMatters = (mn) => mn === me() ? soreMax() >= 1 || scene && now() - scene.last < 20 * MIN || ST.lastRecap && now() - ST.lastRecap.at < 20 * MIN : now() - (lastSceneWith[mn] || 0) < 30 * MIN;
  var lastSceneWith = {};
  function actionSeen(f) {
    const giver = f.src, receiver = f.tgt, iGive = giver === me(), iTake = receiver === me();
    if (!iGive && !iTake) return "";
    const R2 = charOf(receiver);
    let A = actionOf(f, R2);
    if (!A) return "";
    if (A.care && !careMatters(receiver)) {
      A = ACTIONS.find((x) => x.soft && x.grp.test(f.grp) && x.name.test(f.name));
      if (!A) return "";
    }
    const other = iGive ? receiver : giver, hole = ZONE_HOLE[f.grp] || "", mood = moodWith(other);
    const fx2 = A.fx || {}, spot = fx2.soreOn || (hole === "butt" || hole === "vulva" ? hole : "");
    const area = ZONE_AREA[f.grp] || "body";
    let note4 = A.id;
    if (iTake && S.on && allowed(giver) && rateOk(giver, "act:" + A.id, 1e3)) {
      const tooSore = spot && soreOf(spot) >= 8;
      const force = /fast|rough|hard/i.test(f.name) ? 1.4 : 1;
      if (fx2.arousal) addArousal(tooSore ? Math.ceil(fx2.arousal / 3) : fx2.arousal);
      if (fx2.sore && spot) soreAdd(spot, fx2.sore * force);
      if (fx2.gape && (hole === "butt" || hole === "vulva")) gapeUse(hole, fx2.gape);
      if (A.stat) ST.stats[A.stat] = (Number(ST.stats[A.stat]) || 0) + 1;
      if (A.care) aftercareGot(giver);
      lastTouch.set(giver, { id: A.id, at: now() });
      if (!A.care) {
        partnerHit(giver, A.label, { act: A.id });
        if (!A.soft) sceneTouch(giver, "got " + A.id);
      }
      if (!A.extended || S.actExtended !== false) desireTouch(giver, A.id);
      note4 += " (effects applied)";
    } else if (iGive && S.on && rateOk(receiver, "act:" + A.id, 1e3)) {
      if (A.care) {
        ST.stats.aftercareGiven = (Number(ST.stats.aftercareGiven) || 0) + 1;
        partnerHit(receiver, "you gave aftercare", { act: "care" });
      } else {
        partnerHit(receiver, "you gave " + A.label, { act: A.id });
        if (!A.soft) sceneTouch(receiver, "gave " + A.id);
      }
      addArousal(1);
    }
    if (A.extended && S.actExtended === false) return note4 + ", extended action responses off";
    if (!S.on || !S.actLines) return note4 + ", lines off";
    const narr = A.narr === "receiver" ? iTake || iGive && !peers.has(receiver) && S.narrateNoPM : iGive || iTake && !peers.has(giver) && S.narrateNoPM;
    const repeats = scene ? Number(scene.acts["got " + A.id]) || 0 : 0;
    const band = iTake && allowed(giver) ? reactionBand(spot, repeats) : "";
    const react = () => {
      if (!band || !due(reactNext, giver + ":" + receiver + ":" + (spot || area), 35e3)) return false;
      const text2 = line("react_" + band, receiver, { t: giver, area, act: A.label });
      if (!text2) return false;
      say(text2, { ambient: true });
      return true;
    };
    if (!narr) {
      const spoke = iTake && react();
      return note4 + ", their script narrates" + (spoke ? ", wearer reaction " + band : "");
    }
    if (!due(actNext, giver + ":" + receiver + ":" + A.id, clamp(Number(A.cd || S.actEvery) || 20, 5, 600) * 1e3 * rnd(0.8, 1.3))) {
      const spoke = iTake && react();
      return note4 + ", line on cooldown" + (spoke ? ", wearer reaction " + band : "");
    }
    let text = "";
    if (A.belly && iTake) text = bellyReact(A.belly, giver, mood);
    if (!text) text = line(mkey(A.key, mood), giver, { t: receiver, hole: hole === "cock" ? "" : hole, area });
    if (text) say(text, { ambient: true });
    if (iTake) react();
    save();
    return note4 + ", line " + mood;
  }
  function bellyReact(kind2, giver, mood) {
    const f = fillStage(), pg = ST.preg ? pregStage() : 0, o = { t: giver };
    let key = "";
    if (pg >= 1 && pg >= f) key = "belly_" + kind2 + "_preg";
    else if (f >= 3) key = "belly_" + kind2 + "_huge";
    else if (f >= 1) key = "belly_" + kind2 + "_full";
    if (!key || !LINES[key]) return "";
    ST.stats.bellyRubs = (Number(ST.stats.bellyRubs) || 0) + 1;
    let text = line(mkey(key, mood), me(), o);
    if (kind2 === "poke" && f >= 3 && Math.random() < 0.35) {
      const h = ["vulva", "butt"].filter((x) => ST.belly[x].ml > 50 && !plugged(P(), x)).sort((x, y) => ST.belly[y].ml - ST.belly[x].ml)[0];
      if (h) {
        const out = ST.belly[h].ml * 0.15;
        scaleHole(h, ST.belly[h].ml - out);
        leakMess(MESS_KIND(mainKind(h)), ["thighs"], clamp(out / 200, 0.5, 2));
        text += " " + line("belly_poke_spill", me(), { t: giver, hole: h });
        bridgeNudge();
      }
    }
    addArousal(1);
    return text;
  }
  Object.assign(LINES, {
    act_fist: ["{n} works {his} fingers into {t}'s {hole} one by one, then curls them into a fist and pushes.", "{n} sinks {his} whole fist into {t}'s {hole}, slow and deep.", "{n} twists {his} fist inside {t}'s stretched {hole}, making {t} shake.", "{n} pumps {his} fist in and out of {t}'s {hole}, wet and obscene."],
    act_fist_sweet: ["{n} murmurs to {t} and eases {his} fist into {t_his} {hole}, waiting for {t_him} to relax around it.", "{n} goes slow, letting {t}'s {hole} open around {his} fist inch by inch.", "{n} holds still inside {t}, fist buried in {t_his} {hole}, stroking {t_his} thigh with the other hand."],
    act_fist_rough: ["{n} forces {his} fist into {t}'s {hole} and punches it deeper.", "{n} fist-fucks {t}'s {hole} hard, wrist-deep and merciless.", "{n} rams {his} fist into {t}'s {hole} until {t} can only whimper."],
    act_finger: ["{n} slides two fingers into {t}'s pussy and curls them.", "{n} finger-fucks {t}'s pussy, wet sounds filling the room.", "{n} rubs {t}'s clit with {his} thumb while two fingers work inside {t_him}.", "{n} pushes {his} fingers deep into {t}'s pussy and crooks them against the sweet spot."],
    act_finger_sweet: ["{n} strokes {t}'s pussy slowly before slipping a finger inside, gentle and patient.", "{n} circles {t}'s clit softly, fingers sliding in and out at an easy pace.", "{n} kisses {t}'s neck while {his} fingers move slow and deep inside {t_him}."],
    act_finger_rough: ["{n} jams three fingers into {t}'s pussy and finger-fucks {t_him} fast.", "{n} pins {t} down and pounds {t_his} pussy with {his} fingers.", "{n} curls {his} fingers hard inside {t}, relentless, until {t} squirms."],
    act_handjob: ["{n} wraps {his} hand around {t}'s cock and strokes it slowly.", "{n} jerks {t}'s cock, thumb rubbing over the slick tip.", "{n} pumps {t}'s cock in long, firm strokes.", "{n} squeezes {t}'s cock at the base, then strokes up to the tip."],
    act_handjob_sweet: ["{n} strokes {t}'s cock gently, teasing the tip with a fingertip.", "{n} takes {t}'s cock in a warm hand and strokes it slow and loving.", "{n} kisses {t} while {his} hand works {t_his} cock at an easy pace."],
    act_handjob_rough: ["{n} grips {t}'s cock hard and jerks it fast.", "{n} strokes {t}'s cock roughly, squeezing until {t} gasps.", "{n} milks {t}'s cock with quick, merciless strokes."],
    act_finger_ass: ["{n} slides a slick finger into {t}'s ass and works it around.", "{n} pushes two fingers into {t}'s ass, stretching {t_him} open.", "{n} finger-fucks {t}'s ass, slow and deep.", "{n} crooks {his} fingers inside {t}'s ass, pressing deep."],
    act_finger_ass_sweet: ["{n} rubs slow circles around {t}'s hole before easing one slick finger in.", "{n} gently opens {t}'s ass with {his} fingers, taking {his} time."],
    act_finger_ass_rough: ["{n} shoves two fingers into {t}'s ass and fucks it fast.", "{n} spreads {t}'s ass open with {his} fingers, rough and impatient."],
    act_lick_pussy: ["{n} buries {his} face between {t}'s thighs and licks {t_his} pussy.", "{n} sucks on {t}'s clit, tongue flicking fast.", "{n} pushes {his} tongue into {t}'s pussy, lapping up every drop.", "{n} eats {t} out, slow licks from bottom to top."],
    act_lick_pussy_sweet: ["{n} kisses {his} way up {t}'s thighs and licks {t_his} pussy slowly, savouring {t_him}.", "{n} laps gently at {t}'s clit, humming happily.", "{n} holds {t}'s hips and licks {t_him} with long, adoring strokes."],
    act_lick_pussy_rough: ["{n} grabs {t}'s thighs and devours {t_his} pussy.", "{n} sucks {t}'s clit hard and won't let go, no matter how {t} squirms.", "{n} tongue-fucks {t}'s pussy, messy and greedy."],
    act_suck_cock: ["{n} wraps {his} lips around {t}'s cock and sucks.", "{n} licks {t}'s cock from base to tip, then takes it in {his} mouth.", "{n} bobs {his} head on {t}'s cock, slurping loudly.", "{n} swirls {his} tongue around the tip of {t}'s cock."],
    act_suck_cock_sweet: ["{n} kisses the tip of {t}'s cock and sucks it slowly, eyes on {t}.", "{n} licks {t}'s cock lovingly, taking {his} time.", "{n} takes {t}'s cock in {his} mouth gently, stroking {t_his} thigh."],
    act_suck_cock_rough: ["{n} takes {t}'s cock to the root and sucks hard, drooling.", "{n} sucks {t}'s cock sloppily, gagging on it and loving it.", "{n} hollows {his} cheeks and sucks {t}'s cock hard and fast."],
    act_rim: ["{n} spreads {t}'s cheeks and licks {t_his} hole.", "{n} pushes {his} tongue into {t}'s ass.", "{n} rims {t} slowly, tongue circling {t_his} hole.", "{n} buries {his} face in {t}'s ass, tongue working deep."],
    act_rim_sweet: ["{n} kisses {t}'s cheeks and licks {t_his} hole slow and gentle."],
    act_rim_rough: ["{n} pulls {t}'s cheeks wide and tongue-fucks {t_his} ass greedily."],
    act_spank: ["{n} spanks {t}'s ass, the smack ringing out.", "{n}'s hand cracks across {t}'s ass, leaving a pink print.", "{n} swats {t}'s ass and gives it a squeeze.", "{n} lands a sharp smack on {t}'s ass."],
    act_spank_sweet: ["{n} gives {t}'s ass a playful little pat.", "{n} swats {t}'s ass lightly and rubs the sting away.", "{n} gives {t} a teasing spank, giggling."],
    act_spank_rough: ["{n} spanks {t}'s ass hard, again and again, until it glows red.", "{n} brings {his} hand down on {t}'s ass with a vicious crack.", "{n} pins {t} and spanks {t_him} without mercy, cheeks burning."],
    act_nipples: ["{n} rolls {t}'s nipple between {his} fingers.", "{n} sucks on {t}'s nipple, tongue flicking the tip.", "{n} pinches {t}'s nipples until they stand stiff.", "{n} nibbles {t}'s nipple, making {t} gasp."],
    act_nipples_sweet: ["{n} kisses {t}'s nipple softly, then circles it with {his} tongue.", "{n} brushes {t}'s nipples with {his} thumbs, slow and tender."],
    act_nipples_rough: ["{n} twists {t}'s nipples hard, pulling until {t} whimpers.", "{n} bites down on {t}'s nipple, then tugs."],
    act_breasts: ["{n} gropes {t}'s breasts, squeezing them in both hands.", "{n} kneads {t}'s breasts, thumbs brushing the nipples.", "{n} buries {his} face between {t}'s breasts.", "{n} cups {t}'s breasts and weighs them in {his} hands."],
    act_breasts_sweet: ["{n} caresses {t}'s breasts gently, kissing between them.", "{n} cups {t}'s breasts softly, stroking them with {his} thumbs."],
    act_breasts_rough: ["{n} squeezes {t}'s breasts hard, fingers digging in.", "{n} slaps {t}'s breasts, watching them bounce."],
    act_belly_rub: ["{n} rubs slow circles on {t}'s belly.", "{n} strokes {t}'s tummy with a warm hand.", "{n} runs {his} hand over {t}'s belly.", "{n} massages {t}'s belly gently."],
    act_belly_poke: ["{n} pokes {t}'s belly.", "{n} jabs a playful finger into {t}'s tummy.", "{n} pokes {t}'s belly and grins.", "{n} prods {t}'s soft middle."],
    act_headpat: ["{n} pats {t}'s head.", "{n} ruffles {t}'s hair and smiles.", "{n} gives {t} a gentle headpat.", "{n} strokes {t}'s hair, soft and slow."],
    act_kiss: ["{n} kisses {t} softly.", "{n} leans in and kisses {t}, unhurried.", "{n} presses a warm kiss to {t}.", "{n} gives {t} a lingering kiss."],
    act_hug: ["{n} hugs {t} tight.", "{n} pulls {t} into a warm hug.", "{n} wraps {his} arms around {t} and squeezes.", "{n} cuddles up to {t} in a long hug."],
    aftercare: ["{n} wraps {t} up in {his} arms and holds {t_him} close.", "{n} strokes {t}'s hair and murmurs that {t} did so well.", "{n} cuddles {t}, rubbing {t_his} back until {t} relaxes.", "{n} kisses {t}'s forehead and holds {t_him}, warm and safe."],
    aftercare_sweet: ["{n} tucks {t} against {his} chest, peppering {t_him} with soft kisses.", "{n} wraps {t} in a blanket and holds {t_him}, whispering how proud {he} is.", "{n} brushes {t}'s hair back and cuddles {t_him} until {t_his} breathing slows."],
    aftercare_rough: ["{n} pulls {t} close, softer now, and rubs the sore spots {he} left.", "{n} holds {t} tight after all that, letting {t_him} come down slowly.", "{n} checks on {t}, gentle hands where the rough ones were."],
    // belly reactions ({n} = whose belly, {t} = who touched it)
    belly_rub_full: ["{n}'s full belly sloshes under {t}'s hand, warm and round.", "{n} sighs as {t} rubs {his} stuffed belly; it gurgles softly.", "{t}'s hand glides over {n}'s rounded belly, and something sloshes inside.", "{n} leans into {t}'s touch, belly heavy and sloshing."],
    belly_rub_huge: ["{n}'s belly is so tight that {t}'s hand barely presses in; it gurgles loudly.", "{n} groans as {t} rubs {his} bloated belly, the skin drum-tight and sloshing.", "{t} rubs {n}'s huge belly and it answers with a deep, wet gurgle.", "{n} whimpers happily as {t} strokes {his} swollen, overstuffed belly."],
    belly_rub_preg: ["{n} smiles as {t} rubs {his} pregnant belly.", "{t} strokes {n}'s round pregnant belly, and something inside kicks back.", "{n} sighs as {t} rubs slow circles on {his} baby bump.", "{n} rests {his} hand on {t}'s as {t} caresses {his} pregnant belly."],
    belly_poke_full: ["{n}'s full belly jiggles and sloshes when {t} pokes it.", "{n} squeaks as {t} pokes {his} belly; it gurgles in protest.", "{t} pokes {n}'s stuffed tummy and it sloshes audibly.", "{n} giggles and groans as {t} prods {his} full, sloshing belly."],
    belly_poke_huge: ["{n} lets out a strained groan as {t} pokes {his} bloated belly; it sloshes heavily.", "{t}'s finger barely dents {n}'s drum-tight belly, and it gurgles loudly.", "{n} whines as {t} pokes {his} overstuffed belly, everything inside shifting.", "{n} clutches {his} huge belly as {t} pokes it, the sloshing loud enough to hear across the room."],
    belly_poke_preg: ["{n} swats {t}'s hand away from {his} pregnant belly, laughing.", "{t} pokes {n}'s baby bump and gets a kick in reply.", "{n} gasps as {t} pokes {his} round pregnant belly."],
    belly_poke_spill: ["It's too much: cum squirts out of {n}'s {hole} and down {his} thighs.", "The pressure pushes a gush of cum out of {n}'s {hole}.", "{n} clenches too late; a stream of cum spills from {his} {hole}."]
  });
  Object.assign(LINES, {
    act_cock_first_sweet: ["{n} kisses {t} softly and slides {his} cock into {t_his} {hole}, slow and careful.", "{n} holds {t} close and eases into {t_his} {hole}, waiting for {t_him} to relax.", "{n} whispers to {t} as {he} pushes gently into {t_his} {hole}."],
    act_cock_sweet: ["{n} makes love to {t}'s {hole}, slow and tender.", "{n} rocks into {t} gently, kissing {t_his} shoulder.", "{n} takes {his} time with {t}'s {hole}, long and loving strokes."],
    act_cock_first_rough: ["{n} shoves {t} down and rams {his} cock into {t_his} {hole} in one brutal thrust.", "{n} grabs {t} by the hair and forces {his} cock into {t_his} {hole}.", "{n} spreads {t} open and slams in to the hilt without warning."],
    act_cock_rough_rough: ["{n} fucks {t}'s {hole} like {he} owns it, hard and merciless.", "{n} pins {t} and hammers {t_his} {hole} until {t} can't think.", "{n} uses {t}'s {hole} roughly, slapping {t_his} ass with every thrust."],
    act_strap_first_sweet: ["{n} kisses {t} and slowly eases {his} {toy} into {t_his} {hole}.", "{n} strokes {t}'s back as {he} gently pegs {t_him}."],
    act_strap_sweet: ["{n} pegs {t} slowly and lovingly, hands on {t_his} hips.", "{n} rocks {his} {toy} into {t} with gentle, steady strokes."],
    act_strap_first_rough: ["{n} shoves {t} down and drives {his} {toy} into {t_his} {hole} in one go.", "{n} grabs {t}'s hips and forces {his} {toy} all the way in."],
    act_strap_rough_rough: ["{n} pegs {t} brutally hard, {his} {toy} slamming into {t_his} {hole}.", "{n} fucks {t} with {his} {toy} like {he} means to break {t_him}."],
    fuckin_butt_sweet: ["{n} melts under {t}, {his} ass taking every slow, loving thrust.", "{n} sighs happily as {t} rocks gently into {his} ass."],
    fuckin_butt_rough: ["{n} cries out as {t} pounds {his} ass, rough and relentless.", "{n} gets {his} ass used hard, gasping with every brutal thrust."],
    fuckin_vulva_sweet: ["{n} wraps {his} legs around {t}, moaning softly as {t} moves inside {his} pussy.", "{n} sighs as {t} fills {his} pussy slowly and deeply."],
    fuckin_vulva_rough: ["{n} gasps and shakes as {t} pounds {his} pussy hard.", "{n}'s pussy gets fucked raw, {his} cries echoing."],
    fuckin_butt_sore: ["{n} winces as {t} pushes into {his} sore ass; it's still tender from before.", "{n}'s well-used ass aches with every thrust, sore and swollen.", "{n} whimpers; {his} ass is sore, but {t} keeps going."],
    fuckin_vulva_sore: ["{n} hisses as {t} enters {his} sore pussy, tender from earlier.", "{n}'s pussy is raw and sore, and every thrust makes {him} whimper."],
    fuckin_stomach_sore: ["{n}'s throat is sore and raw, and {n} still gags around {t}.", "{n} coughs around {t}, {his} throat aching from earlier."],
    cum_in_sweet: ["{n} holds {t} tight and cums deep inside {t_his} {hole}, kissing {t_him} through it.", "{n} moans {t}'s name and fills {t_his} {hole} with {amt} of warm cum."],
    cum_in_rough: ["{n} slams in one last time and dumps {amt} of cum deep in {t}'s {hole}, holding {t_him} down.", "{n} grunts and breeds {t}'s {hole} hard, cum flooding out around {his} cock."],
    cum_on_sweet: ["{n} pulls out and cums across {t}'s {area}, then strokes {t_his} cheek.", "{n} finishes on {t}'s {area} with a soft groan."],
    cum_on_rough: ["{n} yanks out and hoses {t}'s {area} with cum, marking {t_him}.", "{n} grabs {t} and paints {t_his} {area} with thick ropes of cum."],
    squirt_sweet: ["{n} cums with a soft cry, pussy pulsing and squirting gently.", "{n} melts into {his} orgasm, a warm gush running down {his} thighs."],
    squirt_rough: ["{n} screams as {he} squirts hard, spraying everywhere.", "{n}'s body locks up and {he} gushes violently."],
    cum_self_sweet: ["{n} sighs and cums, warm spurts across {his} belly."],
    cum_self_rough: ["{n} cums hard and messy, ropes of it everywhere."],
    // how I came, from what they were doing ({n} = me, {t} = them)
    climax_tongue: ["{n} grinds against {t}'s mouth and cums on {t_his} tongue.", "{n} shakes and cums with {t}'s tongue buried in {him}.", "{n}'s thighs clamp around {t}'s head as {he} cums."],
    climax_fingers: ["{n} clenches around {t}'s fingers and cums hard.", "{n} rides {t}'s fingers through {his} orgasm, gasping.", "{t}'s fingers curl one more time and {n} falls apart."],
    climax_fist: ["{n} cums around {t}'s fist, shaking and stretched wide.", "{n} screams and cums with {t}'s whole fist buried in {him}."],
    climax_hand: ["{n} cums in {t}'s hand, spurting over {t_his} fingers.", "{t} strokes {n} right through {his} orgasm, cum spilling over {t_his} hand."],
    climax_mouth: ["{n} cums in {t}'s mouth, holding {t_his} head as {he} spurts.", "{n} groans and fills {t}'s mouth, {t} swallowing every drop."],
    climax_spank: ["{n} cums from the spanking alone, ass burning red.", "One more smack from {t} and {n} cums, shaking."],
    climax_nipples: ["{n} cums from {t} playing with {his} nipples alone, gasping."],
    cum_in_dry: ["{n} cums again, but {his} drained balls only manage a thin dribble into {t}'s {hole}.", "{n} shudders through a dry, aching orgasm inside {t}, almost nothing left to give."],
    cum_self_dry: ["{n} cums, but {his} balls are empty; just a weak dribble.", "{n}'s cock twitches through an almost dry orgasm."],
    act_tickle: ["{n} finds {t}'s ticklish spot and teases it until {t} squirms.", "{n} tickles {t}'s {area}, grinning as {t} tries to wriggle away.", "{n} keeps up a playful tickle, drawing helpless giggles from {t}."],
    act_tickle_sweet: ["{n} gives {t}'s {area} a gentle, playful tickle, then pauses to see how {t} reacts.", "{n} traces a feather-light tickle over {t}'s {area}, smiling at the little squirm."],
    act_tickle_rough: ["{n} pins {t} in place and relentlessly tickles {t}'s {area}.", "{n} keeps tickling {t}'s {area} until {t} can barely catch a breath between laughs."],
    act_footplay: ["{n} takes {t}'s foot in {his} hands and lavishes it with attention.", "{n} kisses and teases {t}'s foot, working slowly from heel to toes.", "{n} gives {t}'s foot a thorough massage, pressing away the tension."],
    act_footplay_sweet: ["{n} cradles {t}'s foot and massages it with slow, soothing strokes.", "{n} places a tender kiss on {t}'s foot, then gently rubs {t_his} toes."],
    act_footplay_rough: ["{n} grips {t}'s foot firmly and teases it without letting {t} pull away.", "{n} works {t}'s foot hard, making sure every toe gets attention."],
    act_step: ["{n} plants {his} foot against {t}'s {area} and slowly presses down.", "{n} puts {his} weight into a firm step against {t}'s {area}.", "{n} keeps {his} foot pressed to {t}'s {area}, holding {t_him} in place."],
    act_step_sweet: ["{n} rests {his} foot against {t}'s {area}, applying only a gentle pressure.", "{n} carefully presses a foot to {t}'s {area}, watching for {t_his} reaction."],
    act_step_rough: ["{n} bears down on {t}'s {area} with a deliberate, forceful step.", "{n} plants a firm foot on {t}'s {area} and keeps {t_him} pinned there."]
  });
  var EXTRA_ACTION_LINES = {
    act_fist: ["{n} pauses to let {t}'s {hole} adjust, then slowly works {his} fist deeper.", "{n} braces {t}'s hips and rocks {his} fist in a steady rhythm.", "A slick sound fills the room as {n} eases {his} fist out, then presses back in."],
    act_finger: ["{n} circles {t}'s clit before sliding two fingers back inside.", "{n} curls {his} fingers against a sensitive spot and watches {t}'s reaction.", "{n} changes the rhythm, teasing {t} with shallow strokes of {his} fingers before going deeper."],
    act_handjob: ["{n} twists {his} wrist on each stroke, teasing the tip before pulling back.", "{n} watches {t}'s face and varies the pressure with every pass.", "{n} runs a thumb over the head, then resumes a slow, even rhythm."],
    act_finger_ass: ["{n} traces the rim first, then eases a slick finger into {t}'s ass.", "{n} presses a thumb against {t}'s hole while {his} fingers work inside.", "{n} slowly withdraws, then sinks {his} fingers back in with a patient curl."],
    act_lick_pussy: ["{n} alternates between teasing licks and slow circles over {t}'s clit.", "{n} holds {t}'s thighs open and explores every sensitive spot with {his} tongue.", "{n} pauses just long enough to make {t} squirm, then dives back between {t_his} thighs."],
    act_suck_cock: ["{n} traces the underside with {his} tongue before taking {t}'s cock back into {his} mouth.", "{n} cups {t}'s balls and sets a slow, deliberate rhythm.", "{n} pulls back to kiss the tip, then takes {t} deeper with a soft hum."],
    act_rim: ["{n} presses {t}'s cheeks apart and traces slow circles around {t_his} hole.", "{n} alternates broad licks with a teasing flick of {his} tongue.", "{n} looks up at {t} while {his} tongue works steadily over {t_his} ass."],
    act_spank: ["{n} rubs the warm print, then lands another sharp smack.", "{n} alternates hands, keeping a measured rhythm of smacks across {t}'s cheeks.", "{n} pauses to admire the color rising on {t}'s ass before another swat."],
    act_nipples: ["{n} brushes {t}'s nipples with {his} knuckles, then pinches gently.", "{n} warms one nipple between {his} fingers while teasing the other with {his} mouth.", "{n} gives each nipple a slow tug, watching {t}'s expression change."],
    act_breasts: ["{n} massages from the sides inward, thumbs sweeping over {t}'s nipples.", "{n} lifts {t}'s breasts and kisses the soft skin beneath them.", "{n} gives one breast a gentle squeeze, then follows with a kiss."],
    act_belly_rub: ["{n} draws lazy circles around {t}'s navel, palm warm against {t_his} skin.", "{n} smooths both hands over {t}'s belly and feels it shift beneath the touch.", "{n} leans close, rubbing {t}'s tummy in a slow, soothing rhythm."],
    act_belly_poke: ["{n} taps {t}'s belly twice and waits for the wobble to settle.", "{n} presses a fingertip into {t}'s soft middle, then gives it a playful prod.", "{n} traces a line across {t}'s tummy before poking the same spot again."],
    act_headpat: ["{n} scratches gently behind {t}'s ear, then smooths {t_his} hair back down.", "{n} cups the back of {t}'s head and gives a slow, reassuring stroke.", "{n} ruffles {t}'s hair, then pats it back into place with a grin.", "{n} runs {his} fingertips through {t}'s hair in small, soothing circles.", "{n} gives {t} a few soft pats and leaves {his} hand resting there."],
    act_kiss: ["{n} brushes a kiss against {t}'s cheek, then finds {t_his} lips again.", "{n} pauses close enough to share a breath before kissing {t} once more.", "{n} tilts {t}'s chin up and leaves a soft kiss at the corner of {t_his} mouth."],
    act_hug: ["{n} rubs {t}'s back in slow circles, the hug stretching on a little longer.", "{n} squeezes {t} close in a tight hug, then rests {his} cheek against {t_his} hair.", "{n} sways gently with {t} in {his} arms, warm and unhurried."],
    act_tickle: ["{n} skims {his} fingertips along {t}'s {area}, then darts back to the ticklish spot.", "{n} pauses when {t} squirms, then resumes with a teasing little wiggle of {his} fingers.", "{n} switches sides, chasing another burst of giggles from {t}."],
    act_footplay: ["{n} presses a thumb into {t}'s arch, then massages each toe in turn.", "{n} warms {t}'s foot between both hands before kissing the heel.", "{n} traces the sole of {t}'s foot with a fingertip, watching {t} twitch."],
    act_step: ["{n} shifts {his} weight carefully, keeping steady pressure on {t}'s {area}.", "{n} lifts {his} foot, then plants it again with a controlled press against {t}'s {area}.", "{n} eases off for a beat before stepping back onto {t}'s {area}."]
  };
  for (const [k, extra] of Object.entries(EXTRA_ACTION_LINES)) if (LINES[k]) LINES[k].push(...extra);
  var MORE_ACTION_LINES = {
    act_fist: ["{n} grips {t}'s hip and drives {his} fist home, up to the wrist.", "{n} curls the fist hard and holds it, letting {t} get used to being stretched this wide.", "{n} pulls the fist out wetly and slams it back in, fucking {t}'s {hole} with {his} whole arm."],
    act_finger: ["{n} works two fingers in and out, fast now, the wet slapping sound of {his} fingers matching {t}'s gasps.", "{n} keeps {his} fingers buried deep, crooked, chasing that one spot until {t} can't think straight.", "{n} spreads {t}'s lips with one hand and keeps the stuttering pace with the other, fingers never still.", "The mere friction of {n}'s fingers against {t}'s clit has {t} going from shivers to shaking."],
    act_handjob: ["{n} speeds up, fist like a vise around {t}'s shaft, the strokes turning desperate on both sides.", "{n} works a slow, maddening pace, thumb circling the tip and never quite finishing the job.", "{n} changes grip mid-stroke, hand slipping from base to knuckles and back again.", "{n}'s hand grows slicker with every stroke, the pace climbing with it."],
    act_suck_cock: ["{n} takes {t} deep again, throat relaxing around the base, a hum buzzing up through {t_his} length.", "{n} bobs faster, {his} hand joined to {his} mouth, both working in one tight, slippery rhythm.", "{n} pulls off just to whisper something, then sucks like {he} means to make up for it."],
    act_lick_pussy: ["{n} works the flat of {his} tongue along {t}'s slit, slow pressure from bottom to top.", "{n} sucks lightly on {t}'s clit and stops moving, holding {t} right at the edge.", "{n} hooks {his} fingers under {t}'s thighs and eats on with renewed effort, tongue relentless."],
    act_rim: ["{n} presses the flat of {his} tongue to {t}'s hole and holds there, warm and persistent.", "{n} alternates broad licks with soft nips at {t}'s rim, making {t} jolt."],
    act_spank: ["{n} winds up and brings {his} palm down hard, a fat crack that echoes.", "{n} spanks in an even rhythm, each swat landing pink, each smack drawing a jump.", "{n} spanks with two hands at once, the double crack making {t} yelp."],
    act_nipples: ["{n} rolls each nipple between thumb and finger, slower and slower, until {t} shivers.", "{n} clips {t}'s nipple with teeth, just enough to sting, then soothes it with {his} tongue."],
    act_breasts: ["{n} gathers both breasts in {his} hands and squeezes, nipples pinched between fingers.", "{n} trails open-mouth kisses from {t}'s collarbone down to {t_his} breasts, breath hot."],
    act_belly_rub: ["{n} spreads {his} palm flat over {t}'s belly and holds, warm and heavy.", "{n} rubs figure-eights across {t}'s tummy, never quite leaving it."],
    climax_fingers: ["{n} rides the wave all the way down, {t}'s fingers still curled inside {him}.", "One more crooked press of {t}'s fingers and {n} tips over the edge in a shower of shudders."],
    climax_hand: ["{n} comes over {t_his} waiting palm, rope by rope, and {t} does not flinch once."],
    climax_tongue: ["{n} finishes with {t_his} mouth full, hips shuddering against {t_his} face."],
    climax_mouth: ["{n} groans into {t}'s mouth and floods it, {t_his} throat milking every last drop."],
    belly_poke_full: ["{n}'s full belly wobbles where {t} pokes it, a soft slosh answering from inside.", "The poke lands with a slap on {n}'s stuffed tummy, and something full sloshes and settles underneath."],
    belly_rub_full: ["{n} sighs as {t}'s hand circles {his} full, sloshing belly.", "Every stroke of {t}'s palm makes {n}'s stuffed belly jiggle; the slosh carries across the room."]
  };
  for (const [k, extra] of Object.entries(MORE_ACTION_LINES)) if (LINES[k]) LINES[k].push(...extra);
  var MORE_MOOD_LINES = {
    act_fist_sweet: ["{n} eases {his} fist in slow, letting {t} stretch around it at {t_his} own pace.", "{n} holds {t_him} close, fist buried deep, thumb stroking {t_his} cheek until {t} relaxes."],
    act_fist_rough: ["{n} drives {his} fist in to the wrist and works it hard, no mercy in the rhythm.", "{n} fists {t_him} rough, pulling out and slamming back, the sounds wet and loud."],
    act_finger_sweet: ["{n} works one slick finger into {t} slow and patient, circling the clit first.", "{n}'s fingers move gentle and deep, a kiss for {t_his} neck between careful strokes."],
    act_finger_rough: ["{n} fingers {t} hard, three deep, no rhythm but the desperate one.", "{n} curls {his} fingers and pounds, relentless, until {t} cannot think."],
    act_finger_ass_sweet: ["{n} works one slick finger around {t_his} hole, patient, giving {t_him} all the time.", "{n} eases into {t_him} slowly, curling just so, whispering praise."],
    act_finger_ass_rough: ["{n} shoves two fingers in fast and fucks {t_him} rough, no build-up at all.", "{n} works {t}'s ass hard, fingers relentless, wrist driving deep."],
    act_handjob_sweet: ["{n} strokes {t}'s cock slow and worshipful, thumb circling the tip.", "{n} works {t_his} cock with a warm, careful grip, every stroke meant to tease."],
    act_handjob_rough: ["{n} clenches {t}'s cock and jerks, fast and unrelenting, knuckles pressing.", "{n} pumps {t}'s cock hard, grip tight, watching for the moment {t_his} composure breaks."],
    act_suck_cock_sweet: ["{n} takes {t} slow, lips soft, eyes lifted to keep contact the whole way.", "{n} sucks gently, humming around {t_his} cock, taking {his} time about it."],
    act_suck_cock_rough: ["{n} works {t}'s cock hard, cheek hollowed, pace brutal and dripping.", "{n} bobs fast, no breath between strokes, throat open the moment {t} pushes."],
    act_lick_pussy_sweet: ["{n} licks {t_him} slowly, sweet little hums against {t_his} clit.", "{n} kisses up {t}'s thigh and settles in to taste {t_him} gently, unhurried."],
    act_lick_pussy_rough: ["{n} eats {t_him} out greedily, tongue flat, hips pinning {t_his} thighs open.", "{n} tongue-fucks {t}'s clit hard, messy, relentless, loving the sounds it pulls."],
    act_rim_sweet: ["{n} tastes {t_him} slowly, a respectful kiss pressed to {t_his} hole before anything bolder.", "{n} licks {t} in slow, careful strokes, giving {t_him} every chance to settle into it."],
    act_rim_rough: ["{n} spreads {t} wide and tongue-fucks {t_his} hole without waiting for permission.", "{n} eats {t_him} out roughly, tongue relentless, hand fanning {t_his} cheek."],
    act_spank_sweet: ["{n} gives {t}'s cheeks a playful little spank, then smooths the sting away with a kiss.", "{n} swats {t_him} lightly, the crack more polite than mean, giggling at the flush."],
    act_spank_rough: ["{n} brings {his} palm down again and again, the cracks echoing, {t_him} glowing red.", "{n} spanks {t} hard enough to leave marks, not slowing down a stroke."],
    act_nipples_sweet: ["{n} coaxes {t_his} nipple between lips and tongue, achingly slow.", "{n} kisses up {t}'s chest to the taut peaks, mouth careful and warm."],
    act_nipples_rough: ["{n} pinches and twists, hard, until {t} arches off the floor.", "{n} plays with {t_his} nipples like torture, teeth grazing, fingers relentless."],
    act_breasts_sweet: ["{n} cups {t}'s breasts, lifting, squeezing soft, kissing between them.", "{n} takes {his} time with {t}'s chest, palms gliding, attention everywhere."],
    act_breasts_rough: ["{n} squeezes {t}'s breasts hard, hands rough, watching {t_him} flinch.", "{n} slaps {t_his} chest, the sound sharp, {t}'s breath knocked short."],
    cum_in_sweet: ["{n} cums softly, holding {t_him} close while the warm flood settles deep inside.", "{n} moans {t}'s name and cums, seed spilling deep while {his} hands stroke {t_his} back."],
    cum_in_rough: ["{n} cums hard, the last thrust driven deep, seed flooding {t_his} {hole} in thick ropes.", "{n} grunts and empties {his} balls into {t}, hips pinned, not a drop wasted."]
  };
  for (const [k, extra] of Object.entries(MORE_MOOD_LINES)) if (LINES[k]) LINES[k].push(...extra);

  // src/ui/15-stats-page.js
  var dur2 = (ms) => {
    const m = Math.round((Number(ms) || 0) / MIN);
    return m < 60 ? m + " min" : m < 1440 ? (m / 60).toFixed(1).replace(/\.0$/, "") + " h" : (m / 1440).toFixed(1).replace(/\.0$/, "") + " days";
  };
  var ago = (t) => {
    const s = Math.max(0, (now() - t) / 1e3);
    return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago";
  };
  var wetness = () => {
    const A = arousal();
    return A ? clamp((Number(A.Progress) || 0) / 100, 0, 1) : 0;
  };
  var AREA_NAME = { face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" };
  function statRow(label3, value, sub) {
    return `<div class="pm-srow"><div class="pm-sl"><b>${esc(label3)}</b><u></u><span>${esc(value)}</span></div>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  }
  function statCard(title, inner, reset) {
    const id = reset || String(title).toLowerCase().split(/[^a-z]/)[0];
    return `<div class="pm-card" data-card="${esc(id)}"><h3>${esc(title)}${reset ? `<button class="pm-b sm" style="margin-left:auto" data-reset="${reset}" aria-label="Reset ${esc(title)}">reset</button>` : ""}</h3>${inner}</div>`;
  }
  function holeStatsHtml(h, hs) {
    const g2 = ST.gape[h], s = ST.stats;
    return (g2 ? meter(g2.open / 10, g2.open > g2.trained + 0.5 ? "over" : "") + statRow("Stretch now", g2.open.toFixed(1) + " / 10 · " + gapeLabel(g2.open)) + statRow("Trained size", g2.trained.toFixed(1) + " · " + gapeLabel(g2.trained), "Your usual size; use pushes it up, rest brings it back.") : "") + statRow("Times used", String(s.uses[hs] || 0), "Scenes: a new one starts after 3 minutes with nothing from that person.") + statRow("Biggest taken", s.biggest[hs] ? s.biggest[hs].toFixed(0) + " / 10" : "-") + (h !== "stomach" ? statRow("Holding now", amountSay(ST.belly[h].ml) + (plugged(P(), h) ? " · plugged" : "")) : statRow("Swallowed", amountSay(s.swallowed), "Everything that went down your throat."));
  }
  function statsHtml(only, bare) {
    const C2 = P(), a2 = anatomy(C2), s = ST.stats, cg = chastity(C2), pr = pronouns(C2), f = bellyFrac(), mc = milkCap();
    const cards = [];
    cards.push(statCard("Body", statRow("Body", anaWord(a2), "From " + a2.source + (a2.source === "setting" ? "" : ". Change it below if it's wrong.")) + statRow("Pronouns", pr.he + "/" + pr.him) + statRow("Chastity", cg.cage ? "caged" + (cg.belt ? " + belt" : "") : cg.belt ? "belted" : "free") + statRow("Plugs in", ["butt", "vulva"].filter((h) => plugItem(C2, h) && (h === "butt" || a2.pussy)).map((h) => holeWord(h) + " (" + plugLabel(C2, h) + ")").join(", ") || "none") + statRow("Arousal", arousal() ? Math.round(wetness() * 100) + "%" : "meter off") + statRow("Orgasms", s.orgasms + (s.ruined ? " · " + s.ruined + " ruined" : ""), ST.lastClimax ? "Last " + ago(ST.lastClimax) : "None yet") + statRow("Time caged / belted / plugged", dur2(s.ms.cage) + " / " + dur2(s.ms.belt) + " / " + dur2(s.ms.plug)) + ROWS2.body.map(rowHtml2).join(""), "body"));
    cards.push(statCard("Belly", meter(f, f > 1 ? "over" : "") + statRow("Fullness", Math.round(f * 100) + "% · stage " + ourBellyStage() + " of 4", amountSay(liquidTotal() + airTotal()) + " of " + amountSay(bellyCap())) + statRow("Inside", (a2.pussy ? "pussy " + amountSay(ST.belly.vulva.ml) + " · " : "") + "ass " + amountSay(ST.belly.butt.ml) + " · stomach " + amountSay(ST.belly.stomach.ml) + (airTotal() ? " · toys " + amountSay(airTotal()) : "")) + statRow("Stretched", "+" + amountSay(ST.stretch), "Extra room earned by overfilling.") + statRow("Loads taken", s.loadsIn + " · " + amountSay(s.mlTaken)) + statRow("Overfills", String(s.overfills)) + statRow("Sent to BnB", "belly stage " + bridgeStageOut()), "belly"));
    cards.push(statCard("Ass", holeStatsHtml("butt", "butt") + statRow("Ass size sent to BnB", ourAssStep() + " / 3", "BnB's drawn body doesn't show ass size yet."), "butt"));
    if (a2.pussy) cards.push(statCard("Pussy", holeStatsHtml("vulva", "vulva") + statRow("Wetness", Math.round(wetness() * 100) + "%") + statRow("Squirts", s.squirts + (s.squirtFaces ? " · " + s.squirtFaces + " in someone's face" : "")), "vulva"));
    cards.push(statCard("Throat", holeStatsHtml("stomach", "throat"), "throat"));
    if (a2.cock) cards.push(statCard("Cock", statRow("State", cg.cage ? "locked in a cage" : "free") + statRow("Loads given", s.loadsGiven + " · " + amountSay(s.mlGiven)) + statRow("People fucked / pegged / toyed", s.fucked + " / " + s.pegged + " / " + s.toyed, "Scenes you started.") + statRow("Load size", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX())), "Your setting × pent-up right now."), "cock"));
    else if (s.pegged || s.toyed) cards.push(statCard("Giving", statRow("People pegged / toyed", s.pegged + " / " + s.toyed), "cock"));
    if (a2.cock) cards.push(statCard("Balls", meter(ballsLevel(), "milk") + statRow("Full", S.ballsOn ? Math.round(ballsLevel() * 100) + "%" : "always (setting off)", S.ballsOn ? (ballsEta() ? "Full again in " + dur2(ballsEta()) + "." : "Ready.") + " Cumming empties them; empty balls give " + Math.round(loadFactor(0) * 100) + "% of a load." : "Giving tab → Balls that refill.") + statRow("Next load", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX() * loadFactor(ballsLevel()))), "Load size × pent-up ×" + pentUpX().toFixed(2) + " × balls.") + statRow("Pent-up", "×" + pentUpX().toFixed(2), "Grows with time since you last came.") + (s.milkedCumTimes ? statRow("Milked by a machine", amountSay(s.milkedCum) + " · " + s.milkedCumTimes + " times") : ""), ""));
    if (a2.breasts || ST.breast.milk > 0) cards.push(statCard("Breasts", meter(ST.breast.milk / mc, "milk") + statRow("Milk", amountSay(ST.breast.milk) + " / " + amountSay(mc) + (lactating() ? " · lactating" : "")) + statRow("Cups added", "+" + ourCups() + " (stretch +" + ST.breast.stretchCups.toFixed(1) + ")") + statRow("Milked", amountSay(s.milked) + " · " + s.milkedTimes + " times"), "breasts"));
    if (a2.pussy || s.bred || s.births) cards.push(statCard("Breeding", (ST.preg ? meter(pregProgress(), "preg") + statRow("Pregnant", "by " + ST.preg.sireName + " · " + Math.round(pregProgress() * 100) + "%", "Due " + new Date(ST.preg.due).toLocaleString() + (ST.preg.n > 1 ? " · " + ST.preg.n + " babies" : "")) : statRow("Pregnant", "no", S.allowBreed && S.fertile && !S.contraception ? "Fertile" : "Not breedable (Consent / Breeding tabs)")) + statRow("Times bred / births", s.bred + " / " + s.births), "breed"));
    if (S.soreOn) cards.push(statCard("Soreness", SORE_SPOTS.filter((k) => k !== "vulva" || a2.pussy).map((k) => meter(soreOf(k) / 10, soreOf(k) >= 8 ? "over" : "") + statRow(SORE_NAME[k].charAt(0).toUpperCase() + SORE_NAME[k].slice(1), soreOf(k).toFixed(1) + " / 10 · " + soreWord(soreOf(k)))).join("") + statRow("Aftercare", now() < (ST.careUntil || 0) ? "healing 3× faster for " + dur2(ST.careUntil - now()) : "-", "Got " + (s.aftercareGot || 0) + " · gave " + (s.aftercareGiven || 0) + ". Petting, hugs and kisses after a scene."), "sore"));
    cards.push(statCard("Touching", statRow("Fisted / fingered", (s.fisted || 0) + " / " + (s.fingered || 0)) + statRow("Licked / sucked", String(s.licked || 0)) + statRow("Spanked", String(s.spanked || 0)) + statRow("Belly rubs & pokes", String(s.bellyRubs || 0), "When your belly was full or pregnant.") + statRow("Mood", MOOD_NAME[moodWith(0)] || "Dirty", "Narration tab or /pm mood.") + `<div style="display:flex;gap:6px;margin-top:6px">${MOODS.map((m) => `<button class="pm-b sm" data-mood="${m}" ${moodWith(0) === m ? 'style="background:#5a2f4d"' : ""}>${MOOD_NAME[m]}</button>`).join("")}</div>`, "touch"));
    const sealedNow = ["butt", "vulva"].filter(sealed);
    cards.push(statCard("Scenes", statRow("Scenes", String(s.scenes || 0), "A scene ends after " + (Number(S.sceneIdle) || 8) + " min with nothing happening.") + statRow("Most taken in one scene", amountSay(s.bestSceneMl || 0)) + (scene ? statRow("Now", "with " + Object.values(scene.who).join(", ") + " · " + dur2(now() - scene.start)) : "") + (sealedNow.length ? statRow("Plugged by a partner", sealedNow.map((h) => holeWord(h) + " (" + ST.seal[h].by + ", " + dur2(ST.seal[h].until - now()) + " left)").join(", "), "/pm unplug takes it out.") : "") + (ST.lastRecap ? `<div class="pm-muted" style="margin-top:6px">Last: ${esc(ST.lastRecap.text)} <i>(${esc(ago(ST.lastRecap.at))})</i></div>` : `<div class="pm-muted">No scene recap yet.</div>`), "scenes"));
    cards.push(statCard("Achievements · " + achCount() + " / " + ACH.length, `<div style="display:flex;flex-wrap:wrap;gap:4px">${ACH.map(([id, t, how]) => `<span class="pm-tag" title="${esc(how)}" style="${ST.ach[id] ? "" : "opacity:.35;background:#2a1f29"}">${ST.ach[id] ? "🏆 " : ""}${esc(t)}</span>`).join("")}</div><div class="pm-muted" style="margin-top:6px">Hover one to see how to get it. /pm ach lists them.</div>`, "ach"));
    const areas = Object.entries(s.byArea).sort((x, y) => y[1] - x[1]).map(([k, v]) => (AREA_NAME[k] || k) + " " + v).join(", ");
    cards.push(statCard("Mess & wash", statRow("Loads on you", s.loadsOn + " · " + amountSay(s.mlOn), areas || "No areas yet") + statRow("Drawn messes on you now", String(drawnMessCount())) + statRow("Washes", s.washes + (s.washedBy ? " · " + s.washedBy + " by someone else" : "")), "mess"));
    const pl = Object.entries(ST.partners).sort((x, y) => y[1].n - x[1].n).slice(0, 6);
    cards.push(statCard("Partners", (pl.length ? pl.map(([mn, p]) => statRow(p.name + " #" + mn, p.n + "×", "Last: " + p.what + ", " + ago(p.last))).join("") : `<div class="pm-muted">Nobody yet.</div>`) + `<div class="pm-muted" style="margin-top:6px">Full cards on the <b>Partners</b> tab.</div>`, "partners"));
    cards.push(statCard("History", ST.log.length ? ST.log.slice().reverse().map(([t, x]) => statRow(x, ago(t))).join("") : `<div class="pm-muted">Nothing yet. Things that happen to you show up here.</div>`, "log"));
    if (only) {
      const picked = cards.filter((c) => only.includes((/data-card="([^"]*)"/.exec(c) || [])[1]));
      return bare ? picked.join("") : `<div class="pm-sgrid">${picked.join("")}</div>`;
    }
    return `<div class="pm-muted" style="margin:0 0 10px">Counting since ${new Date(s.since || now()).toLocaleDateString()}. <code>/pm stats</code> prints a short version in chat.</div><div class="pm-sgrid">${cards.join("")}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="resetStats">Reset all stats</button></div>`;
  }
  function resetCard(k) {
    const s = ST.stats, f = freshStats();
    if (k === "body") {
      s.orgasms = 0;
      s.ruined = 0;
      s.ms = f.ms;
    } else if (k === "belly") {
      s.loadsIn = 0;
      s.mlTaken = 0;
      s.overfills = 0;
    } else if (k === "butt" || k === "vulva" || k === "throat") {
      s.uses[k] = 0;
      s.biggest[k] = 0;
      if (k === "throat") s.swallowed = 0;
      if (k === "vulva") {
        s.squirts = 0;
        s.squirtFaces = 0;
      }
    } else if (k === "cock") {
      s.loadsGiven = 0;
      s.mlGiven = 0;
      s.fucked = 0;
      s.pegged = 0;
      s.toyed = 0;
      s.milkedCum = 0;
      s.milkedCumTimes = 0;
    } else if (k === "breasts") {
      s.milked = 0;
      s.milkedTimes = 0;
    } else if (k === "breed") {
      s.bred = 0;
      s.births = 0;
    } else if (k === "mess") {
      s.loadsOn = 0;
      s.mlOn = 0;
      s.byArea = {};
      s.washes = 0;
      s.washedBy = 0;
    } else if (k === "partners") {
      ST.partners = {};
      ST.met = [];
    } else if (k === "sore") {
      for (const x of SORE_SPOTS) ST.sore[x] = 0;
      ST.careUntil = 0;
      s.aftercareGot = 0;
      s.aftercareGiven = 0;
    } else if (k === "touch") {
      s.fisted = 0;
      s.fingered = 0;
      s.licked = 0;
      s.spanked = 0;
      s.bellyRubs = 0;
    } else if (k === "scenes") {
      s.scenes = 0;
      s.bestSceneMl = 0;
      ST.lastRecap = null;
      ST.recaps = [];
    } else if (k === "ach") {
      ST.ach = {};
      ST.moodsUsed = [];
      ST.dryOnce = false;
    } else if (k === "log") ST.log = [];
  }
  function statSummary() {
    const s = ST.stats, a2 = anatomy(P());
    return [
      anaWord(a2),
      "belly " + Math.round(bellyFrac() * 100) + "%",
      "ass used " + s.uses.butt + "×",
      a2.pussy ? "pussy used " + s.uses.vulva + "×" : "",
      "throat " + s.uses.throat + "×",
      s.loadsIn ? s.loadsIn + " loads taken" : "",
      a2.cock && s.loadsGiven ? s.loadsGiven + " loads given" : "",
      ST.preg ? "pregnant" : "",
      s.births ? s.births + " births" : ""
    ].filter(Boolean).join(" · ");
  }
  function statsText() {
    const s = ST.stats, a2 = anatomy(P());
    return [
      "Body: " + anaWord(a2) + " (from " + a2.source + ")",
      "Belly " + Math.round(bellyFrac() * 100) + "% (stage " + ourBellyStage() + ") · loads taken " + s.loadsIn + " (" + amountSay(s.mlTaken) + ") · swallowed " + amountSay(s.swallowed) + " · overfills " + s.overfills,
      "Ass: used " + s.uses.butt + "×, biggest " + (s.biggest.butt || "-") + ", trained " + ST.gape.butt.trained.toFixed(1) + (a2.pussy ? " · Pussy: used " + s.uses.vulva + "×, biggest " + (s.biggest.vulva || "-") + ", squirts " + s.squirts : "") + " · Throat: used " + s.uses.throat + "×",
      (a2.cock ? "Cock: " + s.loadsGiven + " loads given (" + amountSay(s.mlGiven) + ") · " : "") + "fucked/pegged/toyed " + s.fucked + "/" + s.pegged + "/" + s.toyed + " · orgasms " + s.orgasms + (s.ruined ? " (" + s.ruined + " ruined)" : ""),
      "Breasts: " + amountSay(ST.breast.milk) + " milk, milked " + amountSay(s.milked) + " · bred " + s.bred + ", births " + s.births + " · loads on you " + s.loadsOn + " · washes " + s.washes,
      "Sore: " + SORE_SPOTS.map((k) => SORE_NAME[k] + " " + soreOf(k).toFixed(0)).join(", ") + " · scenes " + (s.scenes || 0) + " · achievements " + achCount() + "/" + ACH.length + " · mood " + MOOD_NAME[moodWith(0)],
      "Caged " + dur2(s.ms.cage) + " · belted " + dur2(s.ms.belt) + " · plugged " + dur2(s.ms.plug) + " · the full list is under All stats in the settings window"
    ].join("\n");
  }

  // src/management/36-backup.js
  var PRIVATE = /^(on|consentMode|whitelist|blacklist|allow[A-Z]\w*|maxLoadMl|shareStats|remote\w*|irl\w*|key(Hold|Holder|HolderName|LastBeg)|ck[A-Z]\w*|upd\w*|newsSeen|phoneBtnPos|msg\w*|itemX|itemY)$/;
  var okKey = (k, full) => Object.prototype.hasOwnProperty.call(DEFAULTS, k) && DEFAULTS[k] !== null && typeof DEFAULTS[k] !== "undefined" && (full || !PRIVATE.test(k)) && !/^(updTold|updSeen|updLog)$/.test(k);
  function backupMake(kind2) {
    const full = kind2 === "backup", s = {};
    for (const k of Object.keys(DEFAULTS)) if (okKey(k, full) && !(full && /^(irlLovIp|irlXtId)$/.test(k))) s[k] = S[k];
    return { app: "bnb-playmates", v: VERSION, kind: full ? "backup" : "setup", mn: full ? W.Player.MemberNumber : 0, at: (/* @__PURE__ */ new Date()).toISOString(), s };
  }
  function backupApply(text) {
    let f;
    try {
      f = JSON.parse(String(text).slice(0, 4e5));
    } catch (e) {
      return { ok: false, msg: "That isn't a Playmates file." };
    }
    if (!f || f.app !== "bnb-playmates" || !f.s || typeof f.s !== "object" || Array.isArray(f.s)) return { ok: false, msg: "That isn't a Playmates file." };
    const full = f.kind === "backup" && Number(f.mn) === W.Player.MemberNumber, take = {};
    let skipped = 0;
    for (const [k, v] of Object.entries(f.s)) {
      const d = DEFAULTS[k];
      if (!okKey(k, full) || /^(irlLovIp|irlXtId)$/.test(k) || keySettingLocked(k)) {
        skipped++;
        continue;
      }
      if (Array.isArray(d)) {
        if (!Array.isArray(v)) {
          skipped++;
          continue;
        }
        take[k] = v.slice(0, 200).map((x) => typeof x === "number" ? Number.isFinite(x) ? x : 0 : String(x).slice(0, 60));
      } else if (typeof d === "number") {
        if (!Number.isFinite(Number(v))) {
          skipped++;
          continue;
        }
        take[k] = clamp(Number(v), -1e9, 1e9);
      } else if (typeof d === "boolean") {
        if (typeof v !== "boolean") {
          skipped++;
          continue;
        }
        take[k] = v;
      } else if (typeof d === "string") {
        if (typeof v !== "string") {
          skipped++;
          continue;
        }
        take[k] = v.slice(0, 60);
      } else skipped++;
    }
    Object.assign(S, take);
    save();
    return { ok: true, n: Object.keys(take).length, skipped, full, msg: "Took in " + Object.keys(take).length + " settings" + (skipped ? " (" + skipped + " left out)" : "") + (full ? "" : ". Consent, remote control, key and safety settings are never taken from a shared file.") };
  }
  function backupDownload(kind2) {
    try {
      const b = backupMake(kind2), blob = new Blob([JSON.stringify(b, null, 1)], { type: "application/json" }), a2 = document.createElement("a");
      a2.href = URL.createObjectURL(blob);
      a2.download = "bnb-playmates-" + b.kind + ".json";
      document.body.appendChild(a2);
      a2.click();
      a2.remove();
      setTimeout(() => URL.revokeObjectURL(a2.href), 4e3);
      local("Saved " + Object.keys(b.s).length + " settings to bnb-playmates-" + b.kind + ".json.");
    } catch (e) {
      local("Couldn't make the file: " + (e && e.message));
    }
  }
  function backupPick(after) {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".json,application/json";
    i.onchange = async () => {
      const f = i.files && i.files[0];
      if (!f) return;
      if (f.size > 4e5) {
        local("That file is too big to be a Playmates file.");
        return;
      }
      const r = backupApply(await f.text());
      local(r.msg);
      if (r.ok && after) after();
    };
    i.click();
  }

  // src/management/37-selftest.js
  var NEED = ["Player", "ServerSend", "InventoryGet", "InventoryWear", "InventoryRemove", "CharacterRefresh", "ChatRoomCharacterUpdate", "ChatRoomSendLocal", "ChatRoomMessage", "ChatRoomCharacter", "AssetGet", "AssetGroupGet", "LZString", "ServerPlayerExtensionSettingsSync"];
  var NICE = [
    ["ServerChatRoomGetAllowItem", "Game toys (the game's item permissions)"],
    ["InventoryBlockedOrLimited", "Game toys (blocked and limited items)"],
    ["InventoryItemHasEffect", "Locks, toys"],
    ["InventoryGroupIsBlocked", "Locks, toys"],
    ["InventoryLock", "Key lock"],
    ["InventoryUnlock", "Key lock"],
    ["InventoryAdd", "Custom items"],
    ["AssetAdd", "Custom items"],
    ["ServerAccountBeep", "Friend beeps, update notices, check-in beeps"],
    ["ActivitySetArousal", "Arousal, orgasm"],
    ["ActivityOrgasmPrepare", "Orgasm"],
    ["ActivityOrgasmRuined", "Orgasm"],
    ["CommandCombine", "The /pm command"],
    ["PreferenceRegisterExtensionSetting", "The Extensions button in Preferences"],
    ["CraftingDescription", "Crafted toys"],
    ["FarmhandCompanion", "BnB link (drawing)"],
    ["FarmhandDispensary", "BnB link (loads)"],
    ["ServerSocket", "Friend beeps"]
  ];
  var has = (n) => {
    try {
      return typeof W[n] !== "undefined" && W[n] !== null;
    } catch (e) {
      return false;
    }
  };
  function selftestText() {
    const out = [], miss = [], missNice = [];
    for (const n of NEED) if (!has(n)) miss.push(n);
    for (const [n, what] of NICE) if (!has(n)) missNice.push(n + " (" + what + ")");
    out.push("Playmates " + VERSION + " self-test · game " + (W.GameVersion || "version unknown"));
    out.push(miss.length ? "✗ Missing and needed: " + miss.join(", ") : "✓ All " + NEED.length + " needed game functions are there");
    out.push(missNice.length ? "✗ Missing, one feature each: " + missNice.join("; ") : "✓ All " + NICE.length + " optional ones are there");
    out.push((hookState.room ? "✓" : "✗") + " room messages hooked · " + (hookState.orgasm ? "✓" : "✗") + " orgasm hooked · " + (hookState.sdk ? "✓ mod SDK" : "· direct patch (no mod SDK)"));
    let ok = false;
    try {
      const t = W.Player && W.Player.ExtensionSettings;
      ok = !!t;
    } catch (e) {
    }
    out.push((ok ? "✓" : "✗") + " account storage reachable · save is " + Math.round(JSON.stringify({ s: S, st: ST }).length / 1024) + " KB");
    out.push("In a room: " + (W.ChatRoomData ? W.ChatRoomData.Name : "no") + " · " + peers.size + " other Playmates user" + (peers.size === 1 ? "" : "s") + " seen");
    out.push(!miss.length ? missNice.length ? "Works, with the gaps above." : "Everything the script needs is here." : "Playmates will misbehave on this game version. Send this report along with /pm debug.");
    return out;
  }

  // src/ui/13-commands.js
  function findChar(q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return null;
    if (q === "me" || q === "self") return P();
    const n = Number(q);
    if (n) return charOf(n);
    return room().find((c) => c && (String(c.Nickname || "").toLowerCase() === q || String(c.Name || "").toLowerCase() === q)) || room().find((c) => c && (String(c.Nickname || "").toLowerCase().startsWith(q) || String(c.Name || "").toLowerCase().startsWith(q))) || null;
  }
  function statusText() {
    const b = ST.belly;
    return "Belly: " + amountSay(liquidTotal()) + (airTotal() ? " + " + amountSay(airTotal()) + " toy" : "") + " of " + amountSay(bellyCap()) + " (" + Math.round(bellyFrac() * 100) + "%, stage " + ourBellyStage() + ") · pussy " + amountSay(b.vulva.ml) + ", ass " + amountSay(b.butt.ml) + ", stomach " + amountSay(b.stomach.ml) + "\nBreasts: " + amountSay(ST.breast.milk) + " milk of " + amountSay(milkCap()) + (lactating() ? " (lactating)" : "") + ", +" + ourCups() + " cups\n" + (ST.preg ? "Pregnant by " + ST.preg.sireName + ": " + Math.round(pregProgress() * 100) + "%" : "Not pregnant") + (S.allowBreed ? "" : " (breeding off)") + "\nStretch: +" + amountSay(ST.stretch) + " belly, +" + ST.breast.stretchCups.toFixed(1) + " cups" + (S.gapeOn ? gapeStatus() : "");
  }
  function debugText() {
    const C2 = P(), out = [], c = chastity(C2);
    out.push("Cage: " + (c.cage ? "yes" : "no") + " · belt: " + (c.belt ? "yes" : "no") + " · pussy plugged: " + plugged(C2, "vulva") + " · ass plugged: " + plugged(C2, "butt") + " · body: " + anaWord(anatomy(C2)) + " (from " + anatomy(C2).source + "; game says penis " + gamePenis(C2) + ", vagina " + gameVagina(C2) + ", flat " + gameFlat(C2) + ")");
    let n = 0;
    for (const it of C2.Appearance || []) {
      if (!it || !it.Craft || !it.Asset) continue;
      n++;
      const t = craftText(it), ty = toyFromItem(it);
      out.push("• " + it.Asset.Group.Name + " / " + it.Asset.Name + ' read as: "' + t.slice(0, 160) + '" → ' + (ty ? "TOY: " + Object.keys(ty.a).join(", ") + " · " + amountSay(ty.ml) + " of " + ty.kind + " · max " + amountSay(ty.max) + " · power " + ty.power : "no Playmates keywords matched"));
    }
    if (!n) out.push("No crafted items are worn. Playmates only reads items made in the Crafting screen; normal items have no keywords.");
    out.push("Running v" + VERSION + (W.BnBPlaymatesLoader ? " (auto-updating, from " + W.BnBPlaymatesLoader.from + ")" : " (installed copy)") + " · master switch " + (S.on ? "on" : "OFF") + " · in a chat room: " + inRoom() + " · narration: " + S.narrate + " · belly stage " + ourBellyStage() + " (" + amountSay(liquidTotal()) + " of " + amountSay(bellyCap()) + ") · auto toys about every " + (Number(S.autoEvery) || 3) + " min");
    out.push("Skin slots: " + ((C2.Appearance || []).filter((it) => it && it.Asset && it.Asset.Group && (STAIN_SLOT.test(it.Asset.Group.Name) || it.Asset.Group.Name === "ClothAccessory")).map((it) => it.Asset.Group.Name + "/" + it.Asset.Name + (lockedItem(it) ? " (locked)" : "")).join(", ") || "empty"));
    out.push("Companion saved messes: " + messKeys().map((k) => k + " = " + messLen(k)).join(", ") + " · Companion mess drawing loaded: " + (typeof W.__farmMessSpots === "function"));
    out.push("Stains: game splatters " + stainItems(C2, false).length + ", body writing " + stainItems(C2, true).filter((it) => it.Asset.Name === "BodyWritings").length + ", Companion drawn messes saved " + drawnMessCount());
    out.push("BnB: Companion " + (companionHere() ? "found" : "not found") + ", Dispensary " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found"));
    out.push("Hooks: mod SDK " + (sdk ? "yes" : "no (direct patch)") + " · room messages " + (hookState.room ? "hooked" : "NOT hooked") + " · orgasm " + (hookState.orgasm ? "hooked" : "NOT hooked") + " · trace entries " + TRACE.length + " (/pm trace)");
    out.push(ERRS.length ? "Last errors:\n  " + ERRS.join("\n  ") : "Errors this session: none");
    return out.join("\n");
  }
  function bridgeText() {
    const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary"), held = !!(d && d.get && d.get.__bnbpm);
    const rg = realGrow(), og = bridgeGrowOut();
    return [
      "Companion: " + (companionHere() ? "found" : "not found") + " · Dispensary: " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found (stand-in used)"),
      "Slot window.FarmhandDispensary: " + (held ? "held by Playmates" : "NOT held (something else took it; it is re-taken every 5 s)") + " · feed " + (S.on && S.companionFeed ? "on" : "OFF") + " · stack " + S.bridgeStack,
      "Belly stage: ours " + ourBellyStage() + ", Dispensary " + realStage() + " → sent " + bridgeStageOut(),
      "Cups: ours +" + ourCups() + ", Dispensary +" + (Number(rg.cup) || 0) + " → sent +" + og.cup + " · ass step sent " + og.ass
    ].join("\n");
  }
  function boundText() {
    const one = (C2) => {
      const r = restrictions(C2);
      return nameOfC(C2) + ": hands " + (r.hands ? "free" : "BOUND") + ", mouth " + (r.mouth ? "free" : "GAGGED") + (r.pose ? ", pose " + r.pose : "") + (r.why.length ? " (" + r.why.join(", ") + ")" : "");
    };
    const rows = [one(P())];
    for (const c of room()) if (c && c !== P()) {
      const r = restrictions(c);
      if (!r.hands || !r.mouth || r.pose) rows.push(one(c));
    }
    rows.push("Read from worn items (names, craft text, effects) and poses — best effort, because item names differ between asset packs. Bound lines only change narration about your own hands; they never block game actions. If your bindings are not detected, put them on and run /pm bound again, then tell me the item names.");
    return rows.join("\n");
  }
  function commands() {
    if (typeof W.CommandCombine !== "function") return;
    W.CommandCombine([{
      Tag: "pm",
      Description: "[status | stats | actions | bound | mood [sweet|dirty|rough] | recap | ach | plug | unplug | sore | body [auto|pussy|cock|both] | page | phone | arcade | pet | key | tetris | item | update | remote | safeword | out [area] | in | toy <who> <inflate|deflate|squirt|buzz|thrust|pump> | toys | milk | wash [who] | rinse [who] | trace | debug | bridge]: BnB Playmates",
      Action: (args) => {
        const a2 = String(args || "").trim(), lw = a2.toLowerCase();
        let m;
        if (!a2 || lw === "status") {
          local(statusText());
          return;
        }
        if (lw === "actions") {
          const rows = ACTIONS.map((x) => `${x.label}: ${Array.isArray(LINES[x.key]) ? LINES[x.key].length : 0} narration lines`);
          local(`🎭 Action coverage (${ACTIONS.length} recognized game actions)
${rows.join("\n")}
This counts configured narration variants. Bondage Club item names can vary by asset; run /pm trace while trying an action to confirm what this client detects.`);
          return;
        }
        if (/^(?:bound|restraints?)$/.test(lw)) {
          local(boundText());
          return;
        }
        if (/^(page|settings|open)$/.test(lw)) {
          openPage();
          return;
        }
        if (lw === "remote") {
          openRemote();
          return;
        }
        if (lw === "phone") {
          openPhone("home");
          return;
        }
        if (lw === "arcade") {
          openPhone("arcade");
          return;
        }
        if (lw === "pet") {
          openPhone("pet");
          return;
        }
        if (lw === "key") {
          openPhone("key");
          return;
        }
        if (lw === "tetris") {
          openPhone("tetris");
          return;
        }
        if (lw === "update" || lw === "updates") {
          local("Checking GitHub for a newer version…");
          updateCheck(true).then(() => local(updateStatus()));
          return;
        }
        if (/^items?(?:\s|$)/.test(lw)) {
          itemCmd(a2.replace(/^items?\s*/i, ""));
          return;
        }
        if (/^(safeword|safe|red|reset)$/.test(lw)) {
          safeword();
          return;
        }
        if (lw === "ok") {
          safetyOk();
          return;
        }
        if (lw === "pause") {
          safetyPause("pause");
          return;
        }
        if (lw === "selftest") {
          for (const l of selftestText()) local(l, /^✗/.test(l) ? "#ff9a9a" : void 0);
          return;
        }
        if (m = /^export(?:\s+(backup))?$/.exec(lw)) {
          backupDownload(m[1] || "setup");
          return;
        }
        if (m = /^out(?:\s+(face|forehead|chest|tummy|belly|hair|thighs|back))?$/.exec(lw)) {
          setNextFinish({ mode: "on", area: m[1] === "belly" ? "tummy" : m[1] || null });
          local("Next time you finish, you'll pull out" + (m[1] ? " onto their " + m[1] : "") + ".");
          return;
        }
        if (lw === "in") {
          setNextFinish({ mode: "in" });
          local("Next time you finish, it's going inside.");
          return;
        }
        if (/^(?:in\s+plug|plug)$/.test(lw)) {
          finishPick("plug");
          return;
        }
        if (lw === "unplug") {
          const had = sealed("vulva") || sealed("butt");
          unseal();
          local(had ? "The plug comes out." : "Nobody plugged you.");
          return;
        }
        if (m = /^mood(?:\s+(sweet|dirty|rough))?$/.exec(lw)) {
          if (m[1]) setMood(m[1]);
          else local("Mood: " + MOOD_NAME[moodWith(0)] + ". /pm mood sweet|dirty|rough. A scene uses whichever of you picked last.");
          return;
        }
        if (lw === "recap") {
          if (scene) local("📝 So far: " + recapText(scene), "#d8c0f0");
          else local(ST.lastRecap ? "📝 " + ST.lastRecap.text + " (" + ago(ST.lastRecap.at) + ")" : "No scene yet.", "#d8c0f0");
          return;
        }
        if (/^(?:ach|achievements?)$/.test(lw)) {
          local("🏆 " + achCount() + " / " + ACH.length + ": " + ACH.map(([id, t]) => (ST.ach[id] ? "✓ " : "· ") + t).join(", "));
          return;
        }
        if (lw === "sore") {
          local("Sore: " + SORE_SPOTS.filter((k) => k !== "vulva" || hasVagina(P())).map((k) => SORE_NAME[k] + " " + soreOf(k).toFixed(1) + " (" + soreWord(soreOf(k)) + ")").join(" · ") + (now() < (ST.careUntil || 0) ? " · aftercare: healing 3× faster" : ""));
          return;
        }
        if (m = /^(?:ass|hole|holes|gape|stretch)(?:\s+(close|reset))?$/.exec(lw)) {
          if (m[1]) {
            gapeClose(m[1] === "reset");
            bridgeNudge();
          }
          local((m[1] === "reset" ? "Training reset. " : m[1] === "close" ? "Closed back up to your trained size. " : "") + gapeStatus().trim());
          return;
        }
        if (m = /^trace(?:\s+(live|clear|off))?$/.exec(lw)) {
          if (m[1] === "clear") {
            TRACE.length = 0;
            local("Trace cleared.");
            return;
          }
          if (m[1] === "off") {
            setTraceLive(false);
            local("Live trace off.");
            return;
          }
          if (m[1] === "live") {
            setTraceLive(!traceLive);
            local(traceLive ? "Live trace on: every action Playmates sees prints here. /pm trace live again to stop." : "Live trace off.");
            return;
          }
          local(TRACE.length ? "Last " + TRACE.length + " actions Playmates saw (newest last):\n" + TRACE.map(traceFmt).join("\n") : "Nothing seen yet. Do something with another character in a chat room, then run /pm trace again.");
          return;
        }
        if (lw === "debug") {
          local(debugText());
          return;
        }
        if (lw === "stats") {
          local(statsText());
          return;
        }
        if (m = /^body(?:\s+(auto|pussy|cock|both))?$/.exec(lw)) {
          if (m[1]) {
            S.anatomy = m[1];
            anaCache.clear();
            save();
            helloSoon();
          }
          local("Body: " + anaWord(anatomy(P())) + " (from " + anatomy(P()).source + "). Set it with /pm body auto|pussy|cock|both.");
          return;
        }
        if (lw === "bridge") {
          local(bridgeText());
          return;
        }
        if (lw === "toys") {
          const t = myToys();
          local(t.length ? t.map((x) => x.label + " [" + x.group + "]: " + toyActs(x).join(", ") + (x.a.auto ? ", auto" : "") + (x.a.lactate ? ", lactation" : "")).join("\n") : "No crafted toys with Playmates keywords on you.");
          return;
        }
        if (m = /^toy\s+(\S+)\s+(inflate|deflate|squirt|buzz|thrust|pump|milk|empty|leak|climax)$/i.exec(a2)) {
          const C2 = findChar(m[1]);
          if (!C2) {
            local("Who? A name or member number in this room.");
            return;
          }
          if (C2.MemberNumber === me()) {
            if (keyBlocks("toys")) {
              local("Your keyholder doesn't let you play with your own toys while you're locked in.");
              return;
            }
            const ty = myToys().find((x) => toyActs(x).includes(m[2].toLowerCase()));
            if (!ty || !toyAct(ty, m[2].toLowerCase(), me())) local("None of your toys can do that.");
            return;
          }
          if (!peers.has(C2.MemberNumber)) {
            local(nameOfC(C2) + " isn't running BnB Playmates.");
            return;
          }
          send("toy", { act: m[2].toLowerCase() }, C2.MemberNumber);
          return;
        }
        if (m = /^(wash|rinse|clean|shower)(?:\s+(.+))?$/.exec(lw)) {
          const mode = m[1] === "rinse" ? "rinse" : "wash", who2 = m[2] ? findChar(m[2]) : null;
          if (m[2] && !who2) {
            local("Who? A name or member number in this room.");
            return;
          }
          if (!who2 || who2.MemberNumber === me()) {
            washBody(mode, me());
            return;
          }
          if (!peers.has(who2.MemberNumber)) {
            local(nameOfC(who2) + " isn't running BnB Playmates, so it can't wash them.");
            return;
          }
          send("wash", { mode }, who2.MemberNumber);
          local("Washing " + nameOfC(who2) + "...");
          return;
        }
        if (lw === "milk") {
          local("Milk: " + amountSay(ST.breast.milk) + " / " + amountSay(milkCap()) + (lactating() ? ", lactating" : ", not lactating"));
          return;
        }
        local("/pm status · stats · actions · bound · mood [sweet|dirty|rough] · recap · ach · sore · plug · unplug · body [auto|pussy|cock|both] · debug · bridge · trace [live|clear] · ass [close|reset] · page · safeword · pause · ok · selftest · export [backup] · out [face|chest|tummy|back|thighs|hair] · in · toys · toy <who> <action> · milk · wash [who] · rinse [who]");
      }
    }]);
  }
  function safeword() {
    for (const h of HOLES) scaleHole(h, 0);
    ST.belly.air = {};
    ST.breast.milk = 0;
    ST.preg = null;
    ST.breast.lactUntil = 0;
    gapeClose(false);
    setNextFinish(null);
    setLastOut(null);
    lastIn.clear();
    unseal();
    setScene(null);
    remotePause();
    klockSafeword();
    irlStop(true);
    save();
    bridgeNudge();
    helloSoon();
    local("Safeword: belly emptied, toys deflated, milk and pregnancy cleared. (Stretch and stats are kept; reset them on the page.)");
    refreshPage();
  }

  // src/advanced/20-overview.js
  var ACH_PROGRESS = {
    ten_partners: (s, st) => [(st.met || []).length / 10, (st.met || []).length + " so far"],
    gallon: (s) => [s.mlTaken / 3785, amountSay(s.mlTaken) + " so far"],
    litre_scene: (s) => [(s.bestSceneMl || 0) / 1e3, "best " + amountSay(s.bestSceneMl || 0)],
    stretched: (s, st) => [Math.max(st.gape.butt.trained, st.gape.vulva.trained) / 6, "trained " + Math.max(st.gape.butt.trained, st.gape.vulva.trained).toFixed(1)],
    gaping: (s, st) => [Math.max(st.gape.butt.trained, st.gape.vulva.trained) / 8.5, "trained " + Math.max(st.gape.butt.trained, st.gape.vulva.trained).toFixed(1)],
    dairy_queen: (s) => [s.milked / 5e3, amountSay(s.milked) + " so far"],
    caged_day: (s) => [s.ms.cage / (24 * HOUR), dur2(s.ms.cage) + " so far"],
    plugged_day: (s) => [s.ms.plug / (24 * HOUR), dur2(s.ms.plug) + " so far"],
    ruined: (s) => [s.ruined / 5, s.ruined + " so far"],
    hundred: (s) => [s.orgasms / 100, s.orgasms + " so far"],
    spanked: (s) => [(s.spanked || 0) / 50, (s.spanked || 0) + " spanks so far"],
    caregiver: (s) => [(s.aftercareGiven || 0) / 5, (s.aftercareGiven || 0) + " so far"],
    stud: (s) => [s.loadsGiven / 25, s.loadsGiven + " so far"],
    throat: (s) => [s.uses.throat / 25, s.uses.throat + " so far"],
    scenes: (s) => [(s.scenes || 0) / 10, (s.scenes || 0) + " so far"],
    mood: (s, st) => [(st.moodsUsed || []).length / 3, (st.moodsUsed || []).length + " of 3 moods"]
  };
  function achProgress(id) {
    const f = ACH_PROGRESS[id];
    if (!f) return null;
    try {
      const [p, t] = f(ST.stats, ST);
      return [clamp(Number(p) || 0, 0, 1), t];
    } catch (e) {
      return null;
    }
  }
  function nextAch() {
    let best = null;
    for (const [id, title, how] of ACH) {
      if (ST.ach[id]) continue;
      const p = achProgress(id);
      if (!p) continue;
      if (!best || p[0] > best.p) best = { id, title, how, p: p[0], text: p[1] };
    }
    return best;
  }
  var ruler = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;
  function fullWord(f) {
    return f < 0.03 ? "empty" : f < 0.2 ? "a little full" : f < 0.42 ? "a third full" : f < 0.62 ? "half full" : f < 0.85 ? "very full" : f <= 1.02 ? "full to the brim" : "overfilled";
  }
  function soreWords(v) {
    return v < 1 ? "not sore" : v < 4 ? "a little tender" : v < 6 ? "a little sore" : v < 8 ? "sore" : "aching";
  }
  function headline() {
    const C2 = P(), f = bellyFrac(), a2 = anatomy(C2);
    const plugs = ["butt", "vulva"].filter((h) => (h === "butt" || a2.pussy) && plugged(C2, h));
    const parts = [ST.preg ? "pregnant" + (f >= 0.2 ? " and " + fullWord(f) : "") : fullWord(f), soreWords(soreMax())];
    const last2 = plugs.length ? "your " + plugs.map(holeWord).join(" and ") + (plugs.length > 1 ? " are" : " is") + " plugged" : "nothing is plugged";
    return "You're " + parts.join(", ") + ", and " + last2 + ".";
  }
  function soreFade() {
    const m = soreMax();
    if (m < 0.05) return "";
    const r = (SORE_RECOVER[S.soreRecover] || 1.2) * (now() < (ST.careUntil || 0) ? 3 : 1);
    return dur2(m / r * HOUR);
  }
  var litres = (ml) => ml >= 1e3 ? (ml / 1e3).toFixed(ml >= 1e4 ? 0 : 1) + " L" : Math.round(ml) + " mL";
  var TORSO = "M118 62C100 66 70 78 62 100C56 130 70 170 92 215C104 240 108 262 104 290C98 330 70 362 66 400C64 420 80 432 150 432C220 432 236 420 234 400C230 362 202 330 196 290C192 262 196 240 208 215C230 170 244 130 238 100C230 78 200 66 182 62C172 70 128 70 118 62Z";
  function figureSvg(interactive = false) {
    const C2 = P(), a2 = anatomy(C2), cap2 = bellyCap(), held = liquidTotal() + airTotal(), f = bellyFrac();
    const top = 432 - clamp(f, 0, 1.25) * 182, wave = `M40 ${top}C80 ${top - 8} 110 ${top + 8} 150 ${top}C190 ${top - 8} 220 ${top + 8} 260 ${top}V440H40Z`;
    const ty = (ml) => 408 - ml / cap2 * 138;
    let ticks = "", labels = "";
    for (let i = 0; i <= 12; i++) {
      const y = 408 - i * 11.5;
      ticks += `M258 ${y.toFixed(1)}h${i % 4 === 0 ? 12 : 6}`;
    }
    for (let i = 1; i <= 3; i++) labels += `<text x="290" y="${(ty(cap2 * i / 3) + 4).toFixed(1)}">${esc(litres(cap2 * i / 3))}</text>`;
    const arrowY = clamp(ty(Math.min(held, cap2 * 1.1)), 262, 408);
    const pl = ["butt", "vulva"].filter((h) => (h === "butt" || a2.pussy) && plugged(C2, h)).map((h) => holeWord(h) + (sealed(h) ? "" : " (" + plugLabel(C2, h) + ")"));
    const fill = f > 1 ? "#ff9aa8" : ST.preg ? "#cdb7f6" : "#f2b5c4";
    const notes = [];
    if (a2.breasts) notes.push([150, "Milk", amountSay(ST.breast.milk) + " of " + amountSay(milkCap()), "M0 184H60L96 176", "breasts"]);
    notes.push([318, ST.preg ? "Pregnant" : "Belly", ST.preg ? Math.round(pregProgress() * 100) + "% along" : "Stage " + ourBellyStage() + " of 4", "M0 344H52L" + (top > 400 ? 84 : 96) + " " + Math.round(clamp(top + 6, 300, 420)), "belly", litres(held) + " of " + litres(cap2)]);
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
      <g font-family="Hanken Grotesk,system-ui,sans-serif" font-size="12.5">${notes.map(([y, t, v, p, route2, detail]) => `<g ${interactive ? `data-tab="${route2}" role="button" tabindex="0" aria-label="Open ${esc(t)} settings"` : ""}>${p ? `<path d="${p}" stroke="#c64f70" fill="none"></path>` : ""}<text x="0" y="${y}" fill="#e194a8">${esc(t)}</text><text x="0" y="${y + 17}" fill="#fff" font-weight="600">${esc(v)}</text>${detail ? `<text x="0" y="${y + 33}" fill="#f0c3ce" font-size="11.5">${esc(detail)}</text>` : ""}<rect x="-4" y="${y - 16}" width="164" height="${detail ? 56 : 40}" fill="transparent"></rect></g>`).join("")}</g>
    </g></svg>`;
  }
  var CONSENT_OPTS = [
    ["owner", "Cautious.", "Only your owner and lovers."],
    ["whitelist", "Trusted.", "Your whitelist, owner and lovers."],
    ["friends", "Friends only.", "Friends, whitelist, owner and lovers. Everyone else is narrated but nothing changes on your body."],
    ["everyone", "Open.", "Everyone except people you have blocked."]
  ];
  function consentOpts() {
    return `<div class="pm-opts">${CONSENT_OPTS.map(([v, t, d]) => `<label class="pm-opt ${S.consentMode === v ? "sel" : ""}"><input type="radio" name="pm-consentMode" data-k="consentMode" value="${v}" ${S.consentMode === v ? "checked" : ""}><i></i><div><b>${t}</b> ${esc(d)}</div></label>`).join("")}</div>`;
  }
  var MOOD_THEME = {
    sweet: { c: "#f2b5c4", bg: "rgba(242,181,196,.10)", line: "rgba(242,181,196,.45)", glow: "rgba(242,181,196,.40)", blurb: "Slow, tender and caring." },
    dirty: { c: "#ff7189", bg: "rgba(225,59,92,.13)", line: "rgba(255,113,137,.50)", glow: "rgba(255,113,137,.45)", blurb: "Flirty and explicit — the default." },
    rough: { c: "#d4536e", bg: "rgba(125,31,58,.24)", line: "rgba(212,83,110,.55)", glow: "rgba(190,70,100,.50)", blurb: "Hard and fast. Soreness builds faster, hurts less." }
  };
  var DOSE_LABEL = {
    denial: "Denial Serum",
    sedative: "Sedative",
    needy: "Needy Nectar",
    hairtrigger: "Hair Trigger",
    bitterroot: "Bitterroot",
    moo: "Moo Juice",
    hiccup: "Hiccup Fizz",
    feather: "Featherlight",
    heat: "Heat",
    suggestible: "Suggestible",
    letdown: "Let-Down",
    fillout: "Fill-Out",
    airhead: "Airhead Elixir",
    kit: "Kit",
    tongue: "Animal Tongue",
    babble: "Babble Brew",
    deepthroat: "Deep Throat Drops",
    rut: "Rut",
    tender: "Tender",
    honey: "Honey Tongue",
    golden: "Golden Hour",
    musk: "Blue Ribbon Musk",
    echo: "Echo Elixir",
    growcup: "Udder Growth",
    growass: "Booty Growth",
    gape: "Ass Growth",
    growcock: "Cock Growth",
    growballs: "Balls Growth",
    reducing: "Reducing Serum",
    weakknees: "Weak Knees",
    surecatch: "Sure-Catch Serum",
    seed: "Seed",
    purge: "Purge"
  };
  var doseLabel = (id) => (typeof DOSE_LABEL[id] === "string" ? DOSE_LABEL[id] : String(id || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())) || "Dose";
  var timeLeft = (ms) => ms > 0 ? dur2(ms) : "any moment";
  function dispensaryCard() {
    if (!realDispensary()) return "";
    const d = bridge.real;
    let doses = [], paras = [];
    try {
      const r = typeof d.doses === "function" ? d.doses() : null;
      doses = (Array.isArray(r) ? r : []).filter((x) => x && x.id != null).slice(0, 8);
    } catch (e) {
    }
    try {
      const r = typeof d.parasites === "function" ? d.parasites() : null;
      paras = (Array.isArray(r) ? r : []).filter((x) => x && typeof x === "object").slice(0, 8);
    } catch (e) {
    }
    const doseTags = doses.map((x) => {
      let part = "";
      try {
        const one = typeof d.dose === "function" ? d.dose(String(x.id)) : null;
        if (one && one.p) part = one.p === "cup" ? "tits" : String(one.p).slice(0, 12);
      } catch (e) {
      }
      return `<span class="pm-tag">${esc(doseLabel(String(x.id)) + (part ? " (" + esc(part) + ")" : ""))} · ${esc(timeLeft(Number(x.left) || 0))} left</span>`;
    }).join("");
    const paraTags = paras.map((x) => {
      const by = Number(x.by) > 0 ? " · from " + esc(nameOf(Number(x.by))) : "";
      return `<span class="pm-tag">${esc(String(x.label || x.kind || "Parasite").slice(0, 40))}${by} · ${esc(timeLeft((Number(x.until) || 0) - now()))} left</span>`;
    }).join("");
    const cell2 = (label3, tags, empty) => `<div><span style="font-size:11px;color:var(--muted)">${esc(label3)}</span><div style="margin-top:6px">${tags || `<span class="pm-muted">${esc(empty)}</span>`}</div></div>`;
    return `<section class="pm-dash-card pm-card"><div class="pm-access-head"><div><h3>Farm Dispensary</h3><p>What the farm has you on, read live</p></div><button class="pm-text-link" data-tab="bnb">BnB link ↗</button></div>
    <div class="pm-vibe" style="grid-template-columns:1fr 1fr;margin-top:10px">${cell2("Doses", doseTags, "Nothing dosed right now.")}${cell2("Parasites", paraTags, "No parasites in you.")}</div></section>`;
  }
  function overviewHtml(silhouetteMode2 = "subtle") {
    const C2 = P(), a2 = anatomy(C2), cg = chastity(C2), held = liquidTotal() + airTotal();
    const capacity = bellyCap(), fraction = clamp(held / Math.max(1, capacity), 0, 1);
    const lvl2 = ballsLevel(), eta = ballsEta(), load = a2.cock ? Math.round((Number(S.loadMl) || 120) * pentUpX() * loadFactor(lvl2)) : 0;
    const sore = soreMax(), mood = moodWith(0), wish = desire();
    const mt = MOOD_THEME[mood] || MOOD_THEME.dirty;
    const chastityLabel = cg.cage ? "Caged" + (cg.belt ? " + belted" : "") : cg.belt ? "Belted" : "Free";
    const plugs = ["butt", "vulva"].filter((h) => (h === "butt" || a2.pussy) && plugged(C2, h)).map((h) => holeWord(h) + (sealed(h) ? "" : " (" + plugLabel(C2, h) + ")"));
    const na = nextAch();
    const earlier = ST.log.slice(-3).reverse();
    const stage = ST.preg ? Math.round(pregProgress() * 100) + "%" : ourBellyStage() + " of 4";
    const access = consentOpts();
    return `<div class="pm-dashboard">
    <section class="pm-physical pm-card" aria-label="Physical state">
      <div class="pm-card-head"><h3>Physical State</h3><div class="pm-mode" role="group" aria-label="Silhouette mode"><button class="${silhouetteMode2 === "subtle" ? "on" : ""}" data-figure-mode="subtle" aria-pressed="${silhouetteMode2 === "subtle"}">Subtle view</button><button class="${silhouetteMode2 === "interactive" ? "on" : ""}" data-figure-mode="interactive" aria-pressed="${silhouetteMode2 === "interactive"}">Interactive</button></div></div>
      <div class="pm-figure-wrap">${figureSvg(silhouetteMode2 === "interactive")}</div>
      ${silhouetteMode2 === "interactive" ? `<p class="pm-interactive-hint">Select a highlighted callout to open its settings.</p>` : ""}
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
        <button class="pm-vital" data-tab="giving"><span>Next load</span><strong class="pm-numeric">${load ? esc(amountSay(load) + (eta ? ", full in " + dur2(eta) : ", ready")) : "Not applicable"}</strong><small>${load ? "Estimated refill time" : "No cock detected"}</small></button>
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

  // src/ui/19-partners-page.js
  function relationOf(mn) {
    const p = P() || {};
    if (S.blacklist.includes(mn) || Array.isArray(p.BlackList) && p.BlackList.includes(mn)) return "blacklisted";
    if (p.Ownership && p.Ownership.MemberNumber === mn) return "owner";
    if (Array.isArray(p.Lovership) && p.Lovership.some((l) => l && l.MemberNumber === mn)) return "lover";
    if (S.whitelist.includes(mn) || Array.isArray(p.WhiteList) && p.WhiteList.includes(mn)) return "whitelisted";
    if (Array.isArray(p.FriendList) && p.FriendList.includes(mn)) return "friend";
    return "nobody special";
  }
  var CONSENT_NAME = { everyone: "Everyone", friends: "Friends+", whitelist: "Whitelist+", owner: "Owner & lovers" };
  function partnerCard(mn, p) {
    const holes = Object.entries(p.holes || {}).sort((a2, b) => b[1] - a2[1]);
    const fav = holes.length ? holes.slice(0, 2).map(([h, n]) => holeWord(h) + " ×" + n).join(", ") : "-";
    const acts = Object.entries(p.acts || {}).sort((a2, b) => b[1] - a2[1]).slice(0, 4).map(([k, n]) => {
      const A = ACTIONS.find((x) => x.id === k);
      return (A ? A.label : k === "care" ? "aftercare" : k) + " ×" + n;
    }).join(", ");
    const ok = allowed(Number(mn)), rel = relationOf(Number(mn)), here = !!charOf(Number(mn)), pm = peers.has(Number(mn));
    const tags = `<span class="pm-tag">${esc(rel)}</span>${here ? `<span class="pm-tag">in this room</span>` : ""}${pm ? `<span class="pm-tag">runs Playmates</span>` : ""}`;
    return `<div class="pm-card"><h3>${esc(p.name || "#" + mn)} <span class="pm-muted">#${mn}</span></h3>
    <div>${tags}</div>
    ${statRow("Can use you", ok ? "yes" : "no", "Your consent mode: " + (CONSENT_NAME[S.consentMode] || S.consentMode) + ". Everything that changes your body checks this.")}
    ${statRow("Times", String(p.n || 0), "First " + (p.first ? ago(p.first) : "?") + " · last " + ago(p.last))}
    ${statRow("Favourite holes", fav, "Theirs in you, yours in them.")}
    ${p.mlIn || p.mlOut ? statRow("Cum", (p.mlIn ? amountSay(p.mlIn) + " in you" : "") + (p.mlIn && p.mlOut ? " · " : "") + (p.mlOut ? amountSay(p.mlOut) + " in them" : "")) : ""}
    ${acts ? statRow("Most often", acts) : ""}
    ${statRow("Last", p.what || "-")}
    <div class="pm-btns" style="margin:10px 0 4px">
      <button class="pm-b sm" data-pwl="${mn}">${S.whitelist.includes(Number(mn)) ? "Remove from whitelist" : "Whitelist"}</button>
      <button class="pm-b sm" data-pbl="${mn}">${S.blacklist.includes(Number(mn)) ? "Unblock" : "Block"}</button>
      <button class="pm-b sm" data-pforget="${mn}">Forget</button></div></div>`;
  }
  function partnersHtml() {
    const list = Object.entries(ST.partners).sort((a2, b) => b[1].last - a2[1].last);
    if (!list.length) return `<div class="pm-card pm-muted">Nobody yet. Everyone you play with gets a card here: how often, favourite holes, how much, and whether your consent settings let them use you.</div>`;
    return `<div class="pm-muted" style="margin:0 0 10px">${list.length} people (the 40 most recent are kept) · ${(ST.met || []).length} different people since you started counting.</div><div class="pm-sgrid">${list.map(([mn, p]) => partnerCard(mn, p)).join("")}</div>`;
  }
  function partnerButton(el) {
    const mn = Number(el.dataset.pwl || el.dataset.pbl || el.dataset.pforget);
    if (!mn) return false;
    if (el.dataset.pwl) S.whitelist = S.whitelist.includes(mn) ? S.whitelist.filter((x) => x !== mn) : S.whitelist.concat([mn]);
    else if (el.dataset.pbl) S.blacklist = S.blacklist.includes(mn) ? S.blacklist.filter((x) => x !== mn) : S.blacklist.concat([mn]);
    else if (el.dataset.pforget) {
      if (W.confirm && !W.confirm("Forget this person's card?")) return true;
      delete ST.partners[mn];
    }
    save();
    return true;
  }

  // src/ui/14-page.js
  var CSS5 = `
#pm-page{--bg:#1d0e15;--ink:#f7e9ec;--text:#ead3d8;--muted:#d9bcc3;--dim:#a98893;--soft:#c9a7b1;--line:#3d1d29;--line2:#4a2430;--dot:#6a3a47;
 --pink:#f2b5c4;--rose:#c8566f;--wine:#7d1f3a;--gold:#e8c86a;--sel:#2e1520;--red:#b44a5f;--redink:#ffc2c2;
 position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1420px,90vw);height:min(900px,91vh);z-index:2147483000;
 background:var(--bg);color:var(--ink);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;
 font:15px/1.45 'Hanken Grotesk',system-ui,sans-serif;box-shadow:0 18px 60px #000c;font-variant-numeric:tabular-nums}
#pm-page *{box-sizing:border-box}
#pm-page .pm-grain{position:absolute;inset:0;width:100%;height:100%;opacity:.09;mix-blend-mode:screen;pointer-events:none}
#pm-page .pm-dash{position:absolute;inset:8px;border:1px dashed #5a2f3b;border-radius:16px;pointer-events:none}
#pm-page .h,#pm-page .pm-hl,#pm-head h2{font-family:'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;font-weight:700;letter-spacing:-.02em;color:#fff}
#pm-head{position:relative;min-height:72px;flex:none;display:flex;align-items:center;gap:18px;padding:0 26px;border-bottom:1px solid var(--line);background:#190f14}
#pm-head h2{margin:0;font-size:22px}
#pm-head .pm-brand{display:flex;align-items:center;gap:9px;white-space:nowrap}
#pm-head .pm-ver{font-size:13px;color:var(--dim)}
#pm-head .pm-current-mood{font-size:10px;font-weight:600;color:#ff91a5;background:#3a1926;border:1px solid #633045;border-radius:999px;padding:3px 7px;white-space:nowrap}
#pm-head .pm-find-wrap{position:relative;width:min(280px,24vw);flex:none}
#pm-find{display:block;width:100%;height:36px;background:#21151b;border:1px solid var(--line2);border-radius:10px;padding:7px 12px;color:var(--ink);font:inherit;font-size:13px;outline:none}
#pm-find::placeholder{color:var(--dim)}#pm-find:focus{border-color:var(--rose);box-shadow:0 0 0 3px #e13b5c1f}
#pm-find-pop{position:absolute;z-index:5;left:0;right:0;top:calc(100% + 8px);max-height:min(420px,60vh);overflow:auto;padding:7px;background:#21151b;border:1px solid var(--line2);border-radius:12px;box-shadow:0 12px 32px #000b}
#pm-find-pop:empty{display:none}
.pm-search-hit{width:100%;display:flex;align-items:center;gap:10px;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}
.pm-search-hit:hover,.pm-search-hit:focus-visible{background:#38202b;color:#fff;outline:1px solid var(--rose)}
.pm-search-hit span{flex:1;min-width:0}.pm-search-hit small{display:block;color:var(--muted);font-size:11px}
.pm-search-empty{padding:10px;color:var(--muted);font-size:12px}
#pm-head .pm-sp{flex:1}
.pm-mood{display:flex;align-items:center;gap:14px;font-size:14px;color:var(--muted)}
.pm-slider{position:relative;width:210px;height:38px}
.pm-slider .tr{position:absolute;left:6px;right:6px;top:9px;height:3px;border-radius:2px;background:linear-gradient(90deg,var(--pink),var(--rose) 55%,var(--wine))}
.pm-slider button{all:unset;position:absolute;top:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;color:var(--soft)}
.pm-slider button i{display:block;width:11px;height:11px;border-radius:50%;margin-top:5px}
.pm-slider button.on{color:#fff;font-weight:600}
.pm-slider button.on i{width:15px;height:15px;margin-top:3px;background:var(--bg)!important;border:3px solid #fff}
.pm-slider button:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:4px}
#pm-page button.pm-safe{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;color:var(--redink);border:1.5px solid var(--red);border-radius:999px;padding:8px 18px 8px 14px;font-weight:600;font-size:14px}
#pm-page button.pm-safe:hover{background:#3a121c}
#pm-page button.pm-close{all:unset;cursor:pointer;color:var(--text);font-weight:500;font-size:14px;padding:9px 4px}
#pm-page button.pm-close:hover{color:#fff}
#pm-wrap{position:relative;flex:1;display:flex;min-height:0}
#pm-nav{width:228px;flex:none;padding:18px 12px 22px;overflow-x:hidden;overflow-y:auto;border-right:1px solid var(--line);background:#180f14}
#pm-nav .nh{font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);margin:18px 9px 7px;font-weight:700}
#pm-nav .pm-nav-group:first-child .nh{margin-top:0}
#pm-nav button{all:unset;display:flex;align-items:center;gap:11px;position:relative;padding:9px 11px;font-size:13px;color:var(--text);border-radius:8px;cursor:pointer;width:100%;box-sizing:border-box;white-space:nowrap}
#pm-nav button:hover{background:#261a20;color:#fff}
#pm-nav button.on{color:#fff;font-weight:600;background:#3a1926}
#pm-nav button.on:before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:3px;background:#e13b5c;border-radius:2px}
#pm-nav .pm-nav-icon{width:18px;flex:none;text-align:center;color:#c39aa7;font-size:15px}
#pm-nav button.on .pm-nav-icon{color:#ff7189}
#pm-nav button.pm-nav-toggle{justify-content:space-between;margin:18px 9px 7px;padding:0;width:calc(100% - 18px);font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);font-weight:700}
#pm-nav .pm-nav-toggle .pm-nav-icon{flex:initial}
#pm-body{flex:1;min-width:0;overflow:auto;padding:20px 24px 36px}
#pm-page code{background:#2a1019;border:1px solid var(--line2);border-radius:5px;padding:0 5px;color:#ffd9a8;font-size:13px}
/* sections */
.pm-card{border-top:1px solid var(--line);padding:16px 0 8px;margin:0}
.pm-card:first-child{border-top:0;padding-top:4px}
#pm-page h3{display:flex;align-items:center;gap:8px;margin:0 0 6px;font:700 19px/1.2 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;letter-spacing:-.01em;color:#fff}
.pm-grid,.pm-sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:0 40px;margin-bottom:6px}
.pm-sgrid .pm-card:first-child,.pm-grid .pm-card:first-child{padding-top:16px;border-top:1px solid var(--line)}
.pm-sgrid>.pm-card:nth-child(-n+2),.pm-grid>.pm-card:nth-child(-n+2){border-top:0;padding-top:4px}
.pm-pagehead{margin:0 0 14px}
.pm-pagehead .pm-hl{font-size:30px;line-height:1.1}
/* settings rows */
.pm-row{display:flex;align-items:center;gap:16px;padding:10px 0;border-top:1px solid var(--line)}
.pm-card>.pm-row:first-of-type,.pm-card>h3+.pm-row{border-top:0}
.pm-row .pm-l{flex:1;min-width:0}
.pm-row .pm-l b{display:block;font-weight:600;color:#fff}
.pm-row .pm-l small{display:block;color:var(--muted);font-size:13px;margin-top:2px;line-height:1.4}
/* stat rows with a dotted leader */
.pm-srow{padding:6px 0}
.pm-srow .pm-sl{display:flex;align-items:baseline;gap:8px}
.pm-srow .pm-sl>b{font-weight:500;color:var(--text)}
.pm-srow .pm-sl u{flex:1;min-width:16px;border-bottom:1px dotted var(--dot);text-decoration:none;transform:translateY(-3px)}
.pm-srow .pm-sl>span{font-weight:600;color:#fff;text-align:right;max-width:62%;overflow-wrap:anywhere}
.pm-srow small{display:block;color:var(--dim);font-size:12.5px;margin-top:1px;line-height:1.35}
.pm-lead{display:flex;align-items:baseline;gap:8px;font-size:15px;padding:7px 0}
.pm-lead u{flex:1;border-bottom:1px dotted var(--dot);text-decoration:none;transform:translateY(-3px)}
.pm-lead b{font-weight:600;color:#fff}
/* controls */
#pm-page button.pm-b{font:inherit;font-size:14px;cursor:pointer;border-radius:999px;border:1.5px solid var(--dot);background:transparent;color:var(--text);padding:6px 16px;min-height:32px}
#pm-page button.pm-b:hover{border-color:var(--pink);color:#fff}
#pm-page button.pm-b.red{border-color:var(--red);color:var(--redink);font-weight:600}
#pm-page button.pm-b.sm{font-size:12.5px;min-height:26px;padding:2px 12px}
#pm-page button.pm-b.on{background:var(--sel);border-color:var(--pink);color:#fff}
#pm-page button:disabled{opacity:.4;cursor:default}
#pm-page input[type=number],#pm-page input[type=text]:not(#pm-find),#pm-page select{font:inherit;font-size:14px;background:transparent;color:#fff;border:0;border-bottom:1.5px solid var(--dot);border-radius:0;padding:4px 2px;max-width:200px;outline:none}
#pm-page input[type=number]{width:90px;text-align:right}
#pm-page input:focus,#pm-page select:focus{border-bottom-color:var(--gold)}
#pm-page select option{background:var(--bg)}
.pm-sw{position:relative;width:42px;height:24px;flex-shrink:0}
.pm-sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}
.pm-sw span{position:absolute;inset:0;border:1.5px solid var(--dot);border-radius:24px;transition:.15s}
.pm-sw span:before{content:"";position:absolute;width:14px;height:14px;left:4px;top:3.5px;background:var(--dot);border-radius:50%;transition:.15s}
.pm-sw input:checked+span{border-color:var(--pink);background:var(--sel)}
.pm-sw input:checked+span:before{transform:translateX(17px);background:var(--pink)}
.pm-sw input:focus-visible+span{outline:2px solid var(--gold);outline-offset:2px}
.pm-seg{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;max-width:56%}
.pm-seg label{position:relative;cursor:pointer}
.pm-seg input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.pm-seg span{display:block;padding:4px 12px;border:1.5px solid var(--line2);border-radius:999px;font-size:13px;color:var(--muted);white-space:nowrap}
.pm-seg input:checked+span{border-color:var(--pink);background:var(--sel);color:#fff;font-weight:600}
.pm-seg input:focus-visible+span{outline:2px solid var(--gold);outline-offset:2px}
.pm-opts{margin-top:4px}
.pm-opt{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.45;color:var(--muted);cursor:pointer;position:relative}
.pm-opt input{position:absolute;opacity:0;width:14px;height:14px;margin:3px 0 0}
.pm-opt i{width:14px;height:14px;border-radius:50%;border:2px solid #8a5260;flex:none;margin-top:3px;box-sizing:border-box}
.pm-opt.sel i{border-color:var(--pink);background:radial-gradient(var(--pink) 45%,transparent 50%)}
.pm-opt.sel{color:#fff}.pm-opt b{color:#fff;font-weight:600}
.pm-opt input:focus-visible~i{outline:2px solid var(--gold);outline-offset:2px}
/* meters: a tape-measure bar */
.pm-meter{height:10px;border-radius:2px;background:#2a1019;position:relative;overflow:hidden;margin:6px 0 4px}
.pm-meter i{display:block;height:100%;background:var(--pink);border-radius:2px}
.pm-meter:after{content:"";position:absolute;left:0;right:0;top:5px;height:5px;background:repeating-linear-gradient(90deg,transparent 0 9px,var(--bg) 9px 10px);opacity:.55}
.pm-meter.gold i{background:var(--gold)}
.pm-meter.milk i{background:#f4ead8}
.pm-meter.preg i{background:#cdb7f6}
.pm-meter.over i{background:#ff8fa3}
.pm-stat{display:flex;justify-content:space-between;color:var(--muted);font-size:13px}
.pm-tag{display:inline-block;font-size:12px;padding:1px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--text);margin:0 4px 3px 0}
.pm-ok{color:#a8e0b8}.pm-warn{color:var(--gold)}.pm-bad{color:#ff8fa3}
.pm-muted,.pm-sub{color:var(--muted);font-size:14px}
.pm-sec{font-size:16px;font-weight:600;color:#fff;margin:20px 0 4px}
.pm-kw li{margin:5px 0;color:var(--muted)}
.pm-kw p{margin:6px 0}
.pm-btns{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
/* overview */
.pm-ov{display:flex;gap:6px;min-height:100%}
.pm-ov-fig{width:370px;flex:none;margin:-16px 0 0 -16px}
.pm-ov-main{flex:1;min-width:0;padding-top:0}
.pm-hl{font-size:32px;line-height:1.1;max-width:520px}
.pm-leads{margin-top:14px}
.pm-ov-two{display:flex;gap:34px;margin-top:2px}.pm-ov-two>div{flex:1;min-width:0}
.pm-lg{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--muted);padding:5px 0}.pm-lg span:last-child{color:var(--dim);white-space:nowrap}
.pm-achs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:0 34px}
.pm-ach{padding:10px 0;border-top:1px solid var(--line);opacity:.62}.pm-ach.got{opacity:1}
.pm-ach-t{display:flex;justify-content:space-between;gap:8px}.pm-ach-t b{color:#fff;font-weight:600}.pm-ach-t span{color:var(--dim);font-size:13px;white-space:nowrap}
.pm-ach .pm-sub{font-size:13px}
.pm-hit{color:var(--dim);font-size:12px;margin:14px 0 0}
/* thin wine-and-rose scrollbars */
#pm-nav,#pm-body{scrollbar-width:thin;scrollbar-color:var(--rose) var(--line)}
@supports not (scrollbar-color:auto){
 #pm-nav::-webkit-scrollbar,#pm-body::-webkit-scrollbar{width:8px}
 #pm-nav::-webkit-scrollbar-track,#pm-body::-webkit-scrollbar-track{background:var(--line)}
 #pm-nav::-webkit-scrollbar-thumb,#pm-body::-webkit-scrollbar-thumb{background:var(--rose);border-radius:8px}
}
/* "more below" fade, hidden once you reach the end */
#pm-wrap{--nav:236px}
#pm-wrap:after{content:"";position:absolute;left:var(--nav);right:10px;bottom:0;height:44px;background:linear-gradient(transparent,var(--bg));pointer-events:none;z-index:1;transition:opacity .15s}
#pm-wrap.end:after{opacity:0}
@media (max-width:760px){#pm-wrap:after{left:0}}
/* the milking machine art */
.pm-art{display:flex;align-items:center;gap:18px;padding:6px 0 12px;border-bottom:1px solid var(--line);color:var(--muted);font-size:13px;line-height:1.5}
.pm-art svg{width:210px;max-width:46%;height:auto;flex:none}
@media (max-width:760px){.pm-art{flex-direction:column;align-items:flex-start}}
/* toy keyword lists */
.pm-kwl{margin:8px 0 4px}
.pm-kwr{display:grid;grid-template-columns:minmax(150px,38%) 1fr;gap:6px 24px;padding:9px 0;border-top:1px solid var(--line)}
.pm-kwr:first-child{border-top:0}
.pm-kww{display:flex;flex-wrap:wrap;gap:4px 6px;align-content:flex-start}
.pm-kwd{color:var(--muted);font-size:14px;line-height:1.45}
@media (max-width:760px){.pm-kwr{grid-template-columns:1fr}}
/* Card dashboard */
.pm-dashboard{display:grid;grid-template-columns:minmax(290px,.78fr) minmax(0,1.35fr);gap:16px;align-items:stretch}
.pm-dashboard-main{display:flex;flex-direction:column;gap:12px;min-width:0}
.pm-dashboard .pm-card{margin:0;padding:16px;background:#1f1218;border:1px solid #352029;border-radius:13px}
.pm-dashboard .pm-card h3{margin:0;color:#fff;font-size:15px;letter-spacing:0}
.pm-physical{display:flex;flex-direction:column;min-width:0}
.pm-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pm-mode{display:flex;gap:2px;padding:3px;background:#150d11;border:1px solid var(--line2);border-radius:8px}
.pm-mode button{border:0;background:transparent;color:var(--muted);padding:5px 8px;border-radius:6px;font:inherit;font-size:11px;cursor:pointer}
.pm-mode button.on{background:#39202b;color:#fff}
.pm-figure-wrap{display:flex;justify-content:center;align-items:center;flex:1;min-height:460px;overflow:hidden}
.pm-form{display:block;width:min(100%,390px);height:auto;max-height:calc(100vh - 190px);overflow:visible}
.pm-form--interactive g[data-tab]{cursor:pointer;pointer-events:all}
.pm-form--interactive g[data-tab]:hover text:last-of-type,.pm-form--interactive g[data-tab]:focus text:last-of-type{fill:#ff7189!important;text-decoration:underline}
.pm-form--interactive g[data-tab]:focus{outline:none;filter:drop-shadow(0 0 5px #e13b5c)}
.pm-interactive-hint{margin:0;text-align:center;color:var(--muted);font-size:11px}
.pm-mood-banner{display:flex;align-items:center;gap:16px;padding:15px 18px;cursor:pointer;border:1px solid var(--moodline);border-left:4px solid var(--mood);background:linear-gradient(115deg,var(--moodbg),#21141a 72%)}
.pm-mood-banner:hover{filter:brightness(1.12)}
.pm-mood-banner:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.pm-mood-orb{width:46px;height:46px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,var(--moodbg),transparent 72%);box-shadow:0 0 20px var(--moodglow),inset 0 0 8px var(--moodglow)}
.pm-mood-orb i{width:16px;height:16px;border-radius:50%;background:var(--mood);box-shadow:0 0 12px var(--mood)}
.pm-mood-copy{display:flex;flex-direction:column;gap:1px;min-width:0}
.pm-mood-kicker{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.pm-mood-name{font-family:'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;font-weight:700;letter-spacing:-.02em;font-size:26px;line-height:1.15;color:var(--mood)}
.pm-mood-blurb{font-size:12px;color:var(--muted);line-height:1.35}
.pm-mood-cta{margin-left:auto;flex:none;color:var(--mood);font-size:12px;font-weight:600;white-space:nowrap;opacity:.9}
.pm-mood-banner:hover .pm-mood-cta{opacity:1;text-decoration:underline}
.pm-status-banner{background:linear-gradient(115deg,#32151f,#21141a)!important;border-color:#5a2636!important}
.pm-status-head{display:flex;align-items:center;gap:10px}.pm-status-head>i{width:8px;height:8px;border-radius:50%;background:#61d49b;box-shadow:0 0 10px #61d49b80;flex:none}
.pm-status-head h3{font-size:18px!important;line-height:1.3}
.pm-status-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.pm-status-pills button{border:1px solid #50313e;background:#2a1a21;color:var(--muted);border-radius:999px;padding:4px 9px;font:inherit;font-size:11px;cursor:pointer}
.pm-status-pills button:hover{color:#fff;border-color:var(--rose)}
.pm-vitals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}
.pm-vital{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;text-align:left;border:0;border-radius:8px;padding:3px;background:transparent;color:var(--text);font:inherit;cursor:pointer}
.pm-vital:hover{background:#291820}.pm-vital>span,.pm-vibe button>span{font-size:11px;color:var(--muted)}
.pm-vital>strong{font-size:13px;color:#fff;font-weight:600;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.pm-vital>small{font-size:10px;color:var(--muted)}
.pm-vital .pm-meter{width:100%;height:5px;margin:2px 0 0;border-radius:99px;background:#38232d}
.pm-vital .pm-meter b{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#c83251,#f2607b)}
.pm-vibe{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:14px}
.pm-vibe button{display:flex;flex-direction:column;align-items:flex-start;gap:7px;border:0;background:transparent;text-align:left;color:var(--text);font:inherit;cursor:pointer}
.pm-vibe button:hover .pm-chip{filter:brightness(1.2)}
.pm-chip{display:inline-flex;align-items:center;border:1px solid transparent;border-radius:6px;padding:3px 9px;font-size:11px}
.pm-chip-free{color:#8ce0b1;background:#173527;border-color:#28583d}.pm-chip-mood{color:#ff8aa0;background:#401c2a;border-color:#633045}.pm-chip-desire{color:#f4c27a;background:#3b2a1b;border-color:#5d4325}
.pm-access-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.pm-access-head p{margin:3px 0 0;color:var(--muted);font-size:11px}
.pm-text-link{border:0;background:transparent;padding:3px 0;color:#ff7189;font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
.pm-text-link:hover{text-decoration:underline;color:#ffa1b2}
.pm-dashboard .pm-opts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:12px}
.pm-dashboard .pm-opt{min-height:86px;padding:9px;gap:7px;border:1px solid #47313a;border-radius:9px;background:#251820;font-size:10px;line-height:1.35}
.pm-dashboard .pm-opt.sel{border-color:#e13b5c;box-shadow:0 0 0 1px #e13b5c44;background:#341a25}
.pm-dashboard .pm-opt i{width:12px;height:12px;margin-top:1px}
.pm-dashboard .pm-opt b{display:block;font-size:11px;margin-bottom:3px}
.pm-bottom-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pm-bottom-grid .pm-card{min-width:0}
.pm-ach-title{margin-top:12px;color:#fff;font-weight:600;font-size:13px}
.pm-bottom-grid .pm-card p{margin:3px 0;color:var(--muted);font-size:10px}
.pm-dashboard .pm-meter{height:6px;border-radius:99px;background:#38232d}.pm-dashboard .pm-meter i{background:linear-gradient(90deg,#c83251,#f2607b)}.pm-dashboard .pm-meter:after{display:none}
.pm-dashboard .pm-vital:nth-child(2)>strong{white-space:normal;overflow:visible;font-size:12px;line-height:1.25}
.pm-dashboard .pm-lg{font-size:11px;padding:5px 0;border-top:1px solid #38252d}.pm-dashboard .pm-lg:first-of-type{margin-top:8px}
.pm-dashboard .pm-lg time{color:var(--muted);white-space:nowrap;font-size:10px}
.pm-empty-activity{margin-top:10px!important}
.pm-numeric{font-variant-numeric:tabular-nums lining-nums}
@media (max-width:1024px){.pm-dashboard{grid-template-columns:minmax(240px,.72fr) minmax(0,1.28fr)}.pm-dashboard .pm-opts{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-figure-wrap{min-height:390px}}
@media (max-width:1024px){#pm-page{width:100vw;height:100vh;left:0;top:0;transform:none;border-radius:0}.pm-dashboard{grid-template-columns:1fr}.pm-figure-wrap{min-height:360px}.pm-form{max-height:440px}#pm-wrap{flex-direction:column}#pm-nav{width:auto;max-height:180px;padding:7px 12px;display:flex;flex-wrap:wrap;gap:3px;overflow:auto;border-right:0;border-bottom:1px solid var(--line)}#pm-nav .pm-nav-group{display:contents}#pm-nav .nh{display:none}#pm-nav button{width:auto;padding:7px 10px}#pm-nav button.on:before{display:none}#pm-body{padding:14px 16px 22px}#pm-head{gap:10px;padding:10px 14px}#pm-head .pm-sp{display:none}}
@media (max-width:640px){#pm-head{flex-wrap:wrap;min-height:0;padding:10px 12px}.pm-brand{order:0}.pm-find-wrap{order:3;width:100%!important}.pm-mood{order:1;margin-left:auto}.pm-mood .pm-slider{width:148px}.pm-mood .pm-slider button{font-size:10px}.pm-safe{order:2;padding:6px 9px!important;font-size:12px!important}.pm-close{font-size:12px!important}.pm-vitals{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-dashboard .pm-opts{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-bottom-grid{grid-template-columns:1fr}.pm-vibe{gap:4px}.pm-status-head h3{font-size:15px!important}.pm-figure-wrap{min-height:300px}.pm-form{width:min(100%,340px);max-height:370px}}
@media (max-width:640px){.pm-mood-banner{padding:12px 14px;gap:12px}.pm-mood-orb{width:38px;height:38px}.pm-mood-orb i{width:13px;height:13px}.pm-mood-name{font-size:21px}.pm-mood-cta{display:none}}
`;
  var box = null;
  var tab2 = "overview";
  var query = "";
  var moreOpen = true;
  var silhouetteMode = "subtle";
  var NAV = [
    ["NOW", [["overview", "Overview", "⌂"], ["room", "Scene & Mood", "◷"], ["partners", "Partners", "♙"]]],
    ["MY BODY", [["belly", "Body & Belly", "◉"], ["gape", "Stretch & Soreness", "↗"], ["breasts", "Breasts & Breeding", "♧"]]],
    ["RULES", [["consent", "Consent", "◎"], ["remote", "Remote Control", "▯"], ["safety", "Safety & Backup", "⛨"], ["giving", "Giving", "♢"], ["toys", "Toys", "◇"]]],
    ["MORE", [["items", "Items", "⬡"], ["ach", "Achievements", "☆"], ["stats", "All Stats", "▤"], ["narration", "Narration", "▱"], ["bnb", "BnB Link", "↗"]]],
    ["DIAGNOSTICS", [["log", "Session Log", "≡"]]]
  ];
  var TABS = NAV.flatMap(([, items]) => items);
  var ROWS2 = {
    consent: [
      ["on", "Playmates on", "Master switch for everything this script does.", "bool"],
      ["gameToys", "Game toys in the Remote app", "Lets the Remote app change the game's own vibrators on you and on people in the room (intensity and modes), using the game's item permissions. Off hides the section.", "bool"],
      ["phoneLock", "Phone lock screen", "The phone opens on a lock screen with the time and anything waiting for you. Off: it opens straight on the home screen.", "bool"],
      ["phoneWall", "Mood wallpaper", "The phone's home and lock screens take the colour of your mood (Sweet, Dirty, Rough).", "bool"],
      ["phoneDnd", "Do not disturb", "Silences phone pop-ups and sounds (messages, pet, key timer). Red dots stay. Scene: only while a scene is going on.", "sel", [["off", "Off"], ["scene", "During scenes"], ["always", "Always"]]],
      ["phoneBtn", "Phone button", "A small round phone button on the game screen. Tap it for the Remote app and Settings. Drag it wherever it suits you.", "bool"],
      ["keyDesire", "Key timer raises desire", "While a Key app timer runs, your desire climbs (up to +25) the closer it gets to the end.", "bool"],
      ["keyBegEvery", "Beg limit (min)", "At least this long between two begging messages to your keyholder.", "num", [1, 720]],
      ["keyHold", "Hold other people's keys", "Let friends who run Playmates ask you to be their keyholder. Every request has to be accepted by you.", "bool"],
      ["keyBadge", "Key: red dot", "Show a red dot on the phone when your key timer has run out.", "bool"],
      ["tetStake", "Tetris stake", "Play Tetris for a stake: if a game ends below the goal, the thing you pick happens. Off until you choose. You can also switch it on the Tetris start screen.", "sel", [["off", "Off"], ["mood", "Change my mood"], ["toy", "Buzz one of my toys"]]],
      ["tetGoal", "Tetris goal (points)", "The score to beat when you play for a stake.", "num", [100, 1e5]],
      ["petBadge", "Pet: red dot", "Show a red dot on the phone when your pet needs you.", "bool"],
      ["petAlerts", "Pet: reminders in chat", "A short note in chat when your pet is hungry, tired, dirty or sick (at most every 2 hours each).", "bool"],
      ["petSocial", "Pet: say hi", "Pets of other Playmates players in the room can say hi to yours, and yours to theirs.", "bool"],
      ["msgOn", "Messages", "The Messages app on the phone: chat with friends who are online (it uses the game's friend beeps). Chats stay in this browser.", "bool"],
      ["msgDnd", "Do not disturb", "No tune, shake or pop-up when a message arrives. They still land in the app with a red dot.", "bool"],
      ["msgSound", "Message tune", "Play a little tune when a message arrives.", "bool"],
      ["msgTune", "Tune", "Pick one. The Messages app has a Play button too.", "sel", [["chime", "Chime"], ["bubbles", "Bubbles"], ["purr", "Purr"], ["marimba", "Marimba"], ["classic", "Classic"]]],
      ["msgVolume", "Tune volume", "0 to 100.", "num", [0, 100]],
      ["msgVibrate", "Vibrate", "The phone and its button shake, and a real phone buzzes if your browser allows it.", "bool"],
      ["msgReceipts", "Read receipts", "Show when your message was read, and let people with Playmates see when you have read theirs. Needs Playmates on both sides. Off: your messages go out as plain text.", "bool"],
      ["msgToast", "Pop-up preview", "A small pop-up shows who messaged and what they said. Tap it to open the chat, or press Reply to answer right there.", "bool"],
      ["msgOnline", "Friend online pop-up", "A small pop-up when a friend comes online while you're playing. The Messages app also keeps its online list up to date by itself.", "bool"],
      ["consentMode", "Who can use me", "Who may cum in/on you, breed you, milk you and work your toys.", "sel", [["everyone", "Everyone (not blacklisted)"], ["friends", "Friends, whitelist, owner, lovers"], ["whitelist", "Whitelist, owner, lovers"], ["owner", "Owner and lovers only"]]],
      ["allowInside", "Cum inside me", "Off: loads land on you instead.", "bool"],
      ["allowOn", "Cum on me", "Off (with inside off): nothing changes on your body.", "bool"],
      ["allowBreed", "Breeding", "Loads in your pussy can get you pregnant. Off to start.", "bool"],
      ["allowMilking", "Milking", "Allowed people can drink from you (Suck/Lick on breasts or nipples).", "bool"],
      ["allowToys", "Others can work my toys", "Allowed people (and a toy's crafter) can trigger your crafted toys.", "bool"],
      ["allowInflate", "Inflation", "Inflatable toys can pump up your belly.", "bool"],
      ["shareStats", "Share my stats", "People in the room with Playmates see your stat summary in their Room tab.", "bool"],
      ["maxLoadMl", "Biggest load I accept (mL)", "Loads other people send you are capped to this size. 1 gallon is about 3785.", "num", [10, 4e4]],
      ["whitelist", "Extra whitelist", "Member numbers, comma separated (on top of the game's whitelist).", "list"],
      ["blacklist", "Blacklist", "Member numbers, comma separated. Always blocked.", "list"]
    ],
    giving: [
      ["finish", "Where I finish", "When you cum while penetrating someone. /pm out [area] overrides it once.", "sel", [["inside", "Inside"], ["outside", "Pull out (on them)"], ["random", "Random"]]],
      ["loadMl", "Load size (mL)", "Your base load. ~5 realistic, 120 porn, 1000+ hyper.", "num", [1, 2e4]],
      ["partnerLoadMl", "Partner load size (mL)", "How much we guess a partner WITHOUT Playmates came with, when they finish in or on you. 0 = use your own load size above.", "num", [0, 2e4]],
      ["pentUp", "Pent-up loads", "Loads grow the longer since your last orgasm (up to 3x, more in chastity).", "bool"],
      ["squirt", "Squirt when I cum", "If you have a pussy. Licked at the time? It goes in their face.", "bool"],
      ["squirtMl", "Squirt size (mL)", "", "num", [1, 5e3]],
      ["finishAsk", "Ask where to finish", "When you're close while inside someone, chat shows buttons: inside, inside + plug them, or pull out onto their face, chest or belly.", "bool"],
      ["sealMin", "Plug stays in (min)", "How long a plug you put in someone after cumming holds it all in (their setting decides theirs).", "num", [1, 1440]],
      ["ballsOn", "Balls that refill", "Cumming empties your balls; loads are smaller until they refill. Shown on Giving and the Overview.", "bool"],
      ["ballsRefill", "Balls refill in (hours)", "From empty to full.", "num", [0.25, 72]]
    ],
    belly: [
      ["growBelly", "Belly grows", "Fullness and pregnancy round out your drawn belly (needs the Companion).", "bool"],
      ["bellyCap", "Belly capacity (mL)", "How much fills you to stage 4. Stretch adds to it.", "num", [200, 4e4]],
      ["drainHalfLife", "Leak-out speed (min)", "Half-life of cum in an unplugged pussy/ass. Plugs and belts hold it in.", "num", [1, 1440]],
      ["digestHalfLife", "Digest speed (min)", "Half-life of what went down your throat.", "num", [5, 2880]],
      ["stretchOn", "Stretching", "Overfilling stretches you: you hold more next time.", "bool"],
      ["stretchRate", "Stretch speed", "", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
      ["stretchRecover", "Stretch recovery", "Shrinks back while you're under half full.", "sel", [["none", "Never (permanent)"], ["slow", "Slow"], ["normal", "Normal"]]],
      ["stretchShow", "Show stretch", "A heavily stretched belly keeps a soft curve even when empty.", "bool"]
    ],
    breasts: [
      ["growChest", "Breasts grow", "Milk, pregnancy and stretch add cup sizes to the drawn body.", "bool"],
      ["lactation", "Lactation", "", "sel", [["off", "Off"], ["pregnancy", "From pregnancy (and toys)"], ["always", "Always"]]],
      ["milkRate", "Milk per hour (mL)", "", "num", [1, 5e3]],
      ["milkCap", "Breast capacity (mL)", "Overfull breasts leak (bare) and stretch.", "num", [50, 2e4]],
      ["maxMilkCups", "Cups when full", "Extra cup sizes at full capacity.", "num", [0, 8]],
      ["maxStretchCups", "Max permanent stretch (cups)", "", "num", [0, 6]]
    ],
    breeding: [
      ["fertile", "Fertile", "Needs Breeding on (Consent) and a pussy.", "bool"],
      ["contraception", "Contraception", "Loads never take.", "bool"],
      ["conceiveChance", "Chance per load (%)", "", "num", [0, 100]],
      ["pregDays", "Pregnancy length (days, real time)", "", "num", [0.05, 60]],
      ["litterMax", "Most babies at once", "", "num", [1, 6]]
    ],
    narration: [
      ["narrate", "Narration", "Room: everyone sees the lines. Only me: just you. Off: silent (status still updates).", "sel", [["room", "Room"], ["local", "Only me"], ["off", "Off"]]],
      ["narrateNoPM", "Narrate partners without Playmates", "By default your script narrates only your own side — what you do and what happens to you. Turn this on and it will also narrate a partner's side when they aren't running Playmates, so the moment isn't silent. Off by default.", "bool"],
      ["ambient", "Ambient lines", "Precum/leaking (chastity aware), drips, sloshing, full breasts.", "bool"],
      ["ambientEvery", "Ambient every (min)", "", "num", [2, 120]],
      ["fuckLines", "Lines while being fucked", "Short lines about your body while someone penetrates you (cage and no cage, per hole).", "bool"],
      ["fuckEvery", "Seconds between fucking lines", "", "num", [8, 600]],
      ["plugLines", "Plug lines", "Held-in lines while plugged full, and a gush when a plug comes out.", "bool"],
      ["mood", "Mood", "Sweet, Dirty or Rough lines. A scene uses whichever of you picked last, so changing it changes the narration for both of you. /pm mood sweet|dirty|rough.", "sel", [["sweet", "Sweet"], ["dirty", "Dirty"], ["rough", "Rough"]]],
      ["actLines", "Lines for touching", "Fingering, fisting, oral, breasts, spanking, belly rubs and aftercare get lines too.", "bool"],
      ["actExtended", "More action responses", "Adds optional reactions for tickling, foot play and stepping.", "bool"],
      ["reactionStyle", "Adaptive body reactions", "Repeated play and soreness change your reactions: tender, sore, then asking for a pause. This only changes narration; consent still controls body effects.", "sel", [["quiet", "Quiet (later reactions)"], ["adaptive", "Adaptive"], ["expressive", "Expressive (earlier reactions)"]]],
      ["actEvery", "Seconds between touching lines", "Per person and action.", "num", [5, 600]],
      ["desireLines", "Desire lines", "Your game's arousal meter drives desire most; lock time, waiting and the Key timer add context. Recent orgasms make you more satisfied and oversensitive.", "bool"],
      ["desireEvery", "Desire lines every (min)", "Base gap between them. The needier you are, the more often.", "num", [1, 60]],
      ["desireTouch", "Reactions to touch", "Your body reacts to headpats, touch, oral, spanking, belly play, tickling and more as desire rises.", "bool"],
      ["heatSurges", "Random heat surges", "Occasional extra ambient desire lines when you're Needy or more. They share the desire line setting and never change gameplay effects.", "bool"],
      ["recap", "Scene recap", "When a scene ends you get a short summary: who did what, how much, how stretched. /pm recap.", "bool"],
      ["recapRoom", "Recap to the room", "Also narrate the recap to the room.", "bool"],
      ["sceneIdle", "A scene ends after (min)", "Minutes with nothing happening.", "num", [2, 120]],
      ["achNotes", "Achievement notes", "A note in chat when you unlock one. They're all on the Achievements page either way.", "bool"]
    ],
    bnb: [
      ["companionFeed", "Feed the BnB Companion", "Your belly stage and cups go to the Companion's drawn body (and to everyone in the room with it).", "bool"],
      ["bridgeStack", "With BnB's Dispensary too", "Max: the bigger belly wins. Add: both stack (capped at 4).", "sel", [["max", "Bigger wins"], ["add", "Add together"]]],
      ["bnbBreedLines", "BnB's breeding lines", "When BnB's Dispensary books a load (its breed-anywhere is on and the partner is on your dose ladder), it narrates the load itself. Yield: Playmates stays quiet about that load instead of saying two things — your body, stats and scenes still update. Always: narrate both, like before.", "sel", [["auto", "Yield to BnB"], ["always", "Always narrate"]]],
      ["updCheck", "Update notices", "Now and then (every 6 hours) read the version and the change list from GitHub, and beep you when a newer version is out or after it has updated. It only downloads two small files from raw.githubusercontent.com and sends nothing about you. Violentmonkey does the actual updating.", "bool"],
      ["pageFonts", "Page fonts", "Load this window's fonts (Bricolage Grotesque, Hanken Grotesk) from Google Fonts. Off: your system fonts are used.", "bool"]
    ]
  };
  ROWS2.gape = [
    ["gapeOn", "Hole stretching", "Toys in your ass or pussy open it to their size, use trains it, and it recovers over time.", "bool"],
    ["gapeTrain", "Training speed", "How fast being stretched becomes your new usual size.", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
    ["gapeRecover", "Long-term recovery", "How fast your trained size shrinks once nothing has been in it for 6 hours.", "sel", [["none", "Never (permanent)"], ["slow", "Slow (1/4 size a day)"], ["normal", "Normal (3/4 size a day)"], ["fast", "Fast (2 sizes a day)"]]],
    ["gapeOpenSpeed", "Opening speed (sizes/hour)", "How fast a toy opens you up to its size.", "num", [0.5, 60]],
    ["gapeCloseSpeed", "Closing speed (sizes/hour)", "How fast the open hole tightens back to your trained size after a toy comes out.", "num", [0.1, 30]],
    ["gapeHurt", "Too-big toys hurt", "Oversized toys give aching lines and lower arousal instead of raising it.", "bool"],
    ["cockSize", "Cock / strap-on size (1-10)", "Size used when someone penetrates you.", "num", [1, 10]],
    ["soreOn", "Soreness", "Rough or repeated use, fisting, big toys and spanking make you sore for a while. Strong soreness changes reactions and reduces pleasure regardless of mood.", "bool"],
    ["soreRecover", "Soreness heals", "Aftercare from someone (petting, hugs, kisses after a scene) heals it three times faster for half an hour.", "sel", [["slow", "Slowly"], ["normal", "Normally"], ["fast", "Quickly"]]],
    ["gapeFeed", "Feed BnB's drawn ass", "Passes your trained ass size to the Companion's ass-growth slot (it may not be drawn yet).", "bool"]
  ];
  ROWS2.wash = [
    ["allowWash", "Others can wash me", "Allowed people can wash or rinse you with /pm wash <you> or the Room tab.", "bool"],
    ["washInk", "Wash off body writing", `Also remove BnB's body writing ("BREEDER" and so on). A full wash only; a rinse never does.`, "bool"],
    ["washMesses", "Wash the Companion's drawn messes", "The goo the Companion draws on you comes off too.", "bool"],
    ["washBnb", "Use BnB's own wash", "Runs the Companion's own wash on your screen only, so the drawn goo comes off right away. Off: its saved list is emptied and the goo leaves on your next reload.", "bool"]
  ];
  ROWS2.body = [
    ["anatomy", "Body type", 'Auto reads your game body and crafted items ("futa", "real cock"...). Pick one to decide it yourself; Both = futa (cums and squirts).', "sel", [["auto", "Auto"], ["pussy", "Pussy"], ["cock", "Cock"], ["both", "Both (futa)"]]],
    ["breasts", "Breasts", "Auto: flat-chested bodies have none (no milk card, no cup growth lines).", "sel", [["auto", "Auto"], ["yes", "Yes"], ["no", "No (flat)"]]]
  ];
  ROWS2.remote = [
    ["allowToys", "Others can work my toys", "The master switch. Off: nobody can use your crafted toys remotely.", "bool"],
    ["remoteWho", "Who can work them", "Everyone else has to ask first, and you answer in the Remote app on your phone (the round phone button, or /pm remote).", "sel", RC_WHO],
    ["remoteCrafter", "A toy's crafter can use it", "Whoever crafted a toy can always work it, unless you block them or turn this off.", "bool"],
    ["remoteMax", "Most commands per person per minute", "Stops anyone flooding you.", "num", [1, 60]],
    ["remoteLockFrom", "Who may ask to lock these settings", "They still need your OK every time, and a lock can't stop the safeword.", "sel", [["owner", "Owner and lovers"], ["whitelist", "Whitelist, owner, lovers"]]],
    ["remoteAllow", "Always allow (member numbers)", "These people can work your toys whatever the setting above says.", "list"],
    ["remoteDeny", "Never allow (member numbers)", "These people never can, not even if they ask.", "list"]
  ];
  ROWS2.safety = [
    ["ckOn", "Safety check-in", 'While a key lock, remote control or a scene is active, ask "are you OK?" every so often. No answer in time pauses remote control for an hour, stops real toys and tells your keyholders.', "bool"],
    ["ckEvery", "Ask every", "", "sel", [[30, "30 min"], [60, "1 h"], [120, "2 h"]]],
    ["ckGrace", "Time to answer", "", "sel", [[3, "3 min"], [5, "5 min"], [10, "10 min"]]]
  ];
  ROWS2.toys = [
    ["autoEvery", "Auto toys every (min)", "How often a toy with auto / random / possessed / timer acts on its own (power makes it faster).", "num", [0.5, 120]]
  ];
  var esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function rowHtml2([k, label3, help, type, opt]) {
    if (k === "consentMode") return `<div class="pm-row" data-row="${k}" style="display:block"><div class="pm-l"><b>${esc(label3)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${consentOpts()}</div>`;
    let ctl2 = "";
    if (type === "bool") ctl2 = `<label class="pm-sw"><input type="checkbox" data-k="${k}" aria-label="${esc(label3)}" ${S[k] ? "checked" : ""}><span></span></label>`;
    else if (type === "sel") ctl2 = `<div class="pm-seg" role="radiogroup" aria-label="${esc(label3)}">${opt.map(([v, l]) => `<label><input type="radio" name="pm-${k}" data-k="${k}" value="${v}" ${S[k] === v ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`;
    else if (type === "num") ctl2 = `<input type="number" data-k="${k}" data-num="1" min="${opt[0]}" max="${opt[1]}" step="any" value="${esc(S[k])}" aria-label="${esc(label3)}">`;
    else if (type === "list") ctl2 = `<input type="text" data-k="${k}" data-list="1" placeholder="12345, 67890" value="${esc((S[k] || []).join(", "))}" aria-label="${esc(label3)}">`;
    return `<div class="pm-row" data-row="${k}"><div class="pm-l"><b>${esc(label3)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${ctl2}</div>`;
  }
  var rowsCard = (title, rows) => rows && rows.length ? `<div class="pm-card">${title ? `<h3>${esc(title)}</h3>` : ""}${rows.map(rowHtml2).join("")}</div>` : "";
  var pageHead = (title, sub) => `<div class="pm-pagehead"><div class="pm-hl">${esc(title)}</div>${sub ? `<div class="pm-sub" style="margin-top:6px">${sub}</div>` : ""}</div>`;
  var meter = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;
  function milkerBlock(t) {
    const j = jarState(t);
    return `<div class="pm-art">${milkerSvg(j.ml / j.cap, !!t.a.auto)}<div><b>${esc(t.label)}</b><br>Jar: ${esc(amountSay(j.ml))} of ${esc(amountSay(j.cap))}<br><span class="pm-muted">Milk draws cum from your balls into the jar. Empty jar pours it out.</span></div></div>`;
  }
  function toysListHtml() {
    const toys = myToys();
    return `<div class="pm-card"><h3>Your crafted toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.group)} · ${Object.keys(t.a).map((k) => `<span class="pm-tag">${k}</span>`).join("")}</small></div>${toyActs(t).map((a2) => `<button class="pm-b sm" data-toy="${esc(t.key)}" data-act="${a2}">${a2}</button>`).join(" ")}</div>${t.a.cockmilk ? milkerBlock(t) : ""}`).join("") : `<div class="pm-muted">None. Craft an item with the keywords below and wear it.</div>`}</div>`;
  }
  function roomHtml() {
    const list = [...peers.entries()].filter(([mn]) => charOf(mn));
    if (!list.length) return `<div class="pm-card"><h3>Playmates in this room</h3><div class="pm-muted">Nobody else in this room is running BnB Playmates (or they haven't said hello yet).</div></div>`;
    return `<div class="pm-card" style="padding-bottom:0"><h3>Playmates in this room</h3></div>` + list.map(([mn, p]) => `<div class="pm-card"><div class="pm-row"><div class="pm-l"><b>${esc(nameOf(mn))} <span class="pm-muted">#${mn}</span></b><small>belly stage ${p.stage | 0} · +${p.cups | 0} cups${p.preg ? " · pregnant" : ""} · mood ${esc(MOOD_NAME[p.mood] || "Dirty")} (scene: ${esc(MOOD_NAME[moodWith(mn)])}) · v${esc(p.ver)}</small></div>
    <button class="pm-b sm" data-out="${mn}">Pull out on them next</button> <button class="pm-b sm" data-wash="${mn}">Wash them</button></div>
    <div class="pm-muted">${(() => {
      const C2 = charOf(mn);
      return C2 ? "Body: " + esc(anaWord(anatomy(C2))) : "";
    })()}${p.sum ? "<br>" + esc(p.sum) : ""}</div>
    ${(p.toys || []).map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.key)}</small></div>${(t.acts || []).map((a2) => `<button class="pm-b sm" data-rtoy="${mn}" data-key="${esc(t.key)}" data-act="${esc(a2)}">${esc(a2)}</button>`).join(" ")}</div>`).join("") || `<div class="pm-muted">No toys.</div>`}</div>`).join("");
  }
  var KW_TOYS = [
    ["inflatable · expanding · swells", "Pumps your belly up (and deflates it). “up to 3 L” sets the max."],
    ["squirting · injects · floods", "Squirts a liquid inside you: cum, milk, slime, honey or water. “500ml” sets how much each time. In the nipple or breast slot it fills your breasts."],
    ["breeding · potent", "Its cum can get you pregnant (the sire is the crafter)."],
    ["vibrating · buzzing", "Raises arousal."],
    ["thrusting · moving · squirming", "Raises arousal more."],
    ["milker · breast pump · suction", "Milks you."],
    ["cock milker · penis milker · milking sleeve · stroker", "Milks cum from your balls into its jar, a little less each time they're empty. “jar 500ml” sets the jar size. Buttons: Milk and Empty jar. Needs a cock that isn't caged."],
    ["lactation · let-down", "Makes you lactate while worn."],
    ["auto · random · possessed · timer", "Acts on its own every few minutes."],
    ["leaky · dripping · oozing", "Leaks its liquid on its own every few minutes (words like “stops leaking” are ignored)."],
    ["forced orgasm · makes you cum", "Its climax action pushes you over the edge (never random)."],
    ["gentle · strong · brutal", "Sets the power."]
  ];
  var KW_PLUGS = [
    ["hollow · tunnel · leaky · draining", "Stops the item sealing, so cum is not held in."],
    ["cock cage · chastity cage", "Counts as a cage."],
    ["chastity belt", "Counts as a belt."]
  ];
  var KW_SIZES = [
    ["tiny · small", "Moves the size down."],
    ["big · thick", "Moves it up."],
    ["huge · monster", "Moves it up a lot."],
    ["size 8", "Sets the size exactly (1 to 10)."],
    ["trainer · stretcher · gaper", "Trains you twice as fast."],
    ["cruel", "Hurts and trains faster."]
  ];
  var kwList = (rows) => `<div class="pm-kwl">${rows.map(([w, d]) => `<div class="pm-kwr"><div class="pm-kww">${w.split(" · ").map((x) => `<code>${esc(x)}</code>`).join(" ")}</div><div class="pm-kwd">${esc(d)}</div></div>`).join("")}</div>`;
  function toysHtml() {
    return `<div class="pm-card"><h3>Crafting toys</h3>
    <p class="pm-muted">Craft any item (plug, dildo, vibrator, nipple clamps, gag...) and put these words in its <b>name or description</b>. Wear it (or have it put on you) and the script finds it. You get a note in chat when it does, and <code>/pm debug</code> shows how every crafted item was read.</p>
    <p class="pm-muted">Amounts are small next to your belly capacity (2 L by default): <code>100ml</code> is a few percent, so no belly shows until it adds up. Use bigger amounts like <code>500ml</code>, or lower Belly capacity on the Body and belly page. The belly and breasts are only drawn if BnB's Companion is installed.</p>${kwList(KW_TOYS)}</div>
  <div class="pm-card"><h3>Plugs, cages and belts</h3>
    <p class="pm-muted">Anything worn in the butt or pussy slot plugs that hole: cum stays in, you get “held in” lines, and pulling it out lets most of it gush out. Hyphens and underscores count as spaces.</p>${kwList(KW_PLUGS)}
    <p class="pm-muted">If a craft does nothing, type <code>/pm debug</code> to see exactly how it was read. BnB's Dispensary owns the words <code>horny</code>, <code>hungry</code> and its seed/breeding gear, so those aren't read here.</p></div>
  <div class="pm-card"><h3>Sizes and stretching</h3>
    <p class="pm-muted">Whatever is worn in the butt or pussy slot has a size from 1 to 10: plugs about 3, beads and eggs about 2, dildos about 5, pump-ups grow with their inflation. These words change it. See the Stretch and soreness page.</p>${kwList(KW_SIZES)}</div>
  <div class="pm-card"><h3>Strap-ons and dildos that cum</h3>
    <p class="pm-muted">A crafted strap-on or dildo used with the game's <b>Penetrate</b> action, with <code>cum</code> / <code>ejaculating</code> / <code>squirting</code> / <code>breeding</code> in its craft and an amount (e.g. <code>750ml</code>), fills them when the wearer cums. <code>/pm toy &lt;who&gt; &lt;action&gt;</code> works others' toys (if they allow you).</p></div>`;
  }
  function bnbHtml() {
    const comp = companionHere(), disp = realDispensary(), mah = !!W.__MAH_LOADED__;
    return `<div class="pm-card"><h3>What's loaded</h3>
    <div class="pm-row"><div class="pm-l"><b>Farmhand Companion</b><small>Draws the belly, breasts and messes for you and everyone with it.</small></div>${comp ? "<span class='pm-ok'>found</span>" : "<span class='pm-warn'>not found</span>"}</div>
    <div class="pm-row"><div class="pm-l"><b>Farmhand's Dispensary</b><small>Optional. Its seed, growth and pregnancy merge with ours.</small></div>${disp ? "<span class='pm-ok'>found v" + esc(bridge.real.version || "?") + "</span>" : "<span class='pm-muted'>not installed (stand-in used)</span>"}</div>
    <div class="pm-row"><div class="pm-l"><b>Bridge</b><small>Belly stage we hand the Companion / extra cups.</small></div><span>${W.FarmhandDispensary && W.FarmhandDispensary.seedBelly ? W.FarmhandDispensary.seedBelly() : "-"} / +${W.FarmhandDispensary && W.FarmhandDispensary.grow ? W.FarmhandDispensary.grow().cup | 0 : "-"}</span></div>
    ${mah ? `<div class="pm-row"><div class="pm-l"><b class="pm-warn">BC Master Addon is also running</b><small>Turn off its "Feed the Farmhand Companion" (Body Proportions) so the two don't fight over the drawn body.</small></div></div>` : ""}
    <p class="pm-muted">Drawn body not changing? In the Companion: Preferences → Extensions → Farmhand Companion → switch the drawn body on, and pick "belly: auto". Messes need its "Farm can mark my body" toggle.</p></div>`;
  }
  function gapeHtml() {
    const card2 = (h) => {
      const g2 = ST.gape[h];
      return `<div class="pm-card"><h3>${holeName(h)} stretch</h3>${meter(g2.open / 10, g2.open > g2.trained + 0.5 ? "over" : "")}<div class="pm-stat"><span>Open now ${g2.open.toFixed(1)} / 10 (${gapeLabel(g2.open)})</span><span>Trained ${g2.trained.toFixed(1)} (${gapeLabel(g2.trained)})</span></div><div class="pm-muted" style="margin-top:6px">${plugItem(P(), h) ? "Something is in it right now." : "Empty."}</div></div>`;
    };
    return `<div class="pm-grid">${card2("butt")}${hasVagina(P()) ? card2("vulva") : ""}</div><div class="pm-btns"><button class="pm-b" data-do="gapeClose">Close up (back to trained)</button><button class="pm-b" data-do="gapeReset">Reset training</button></div><p class="pm-muted">Open is how wide you are right now; it follows whatever is in you and tightens back on its own once it is out. Trained is your usual size: use pushes it up slowly, and it only comes back down after hours with nothing in you (set the speed below). Also: <code>/pm ass</code>, <code>/pm ass close</code>, <code>/pm ass reset</code>.</p>`;
  }
  function pageHtml(t) {
    const a2 = anatomy(P());
    switch (t) {
      case "overview":
        return overviewHtml(silhouetteMode);
      case "room":
        return pageHead("Scene and mood", "Pick a mood: a scene uses whichever of you picked last, so it changes the narration for both of you.") + `<div class="pm-card"><h3>Mood</h3><div class="pm-btns" style="margin-top:4px">${MOODS.map((m) => `<button class="pm-b ${moodWith(0) === m ? "on" : ""}" data-mood="${m}">${MOOD_NAME[m]}</button>`).join("")}</div><div class="pm-muted">Sweet is slow and tender, Dirty is the default, Rough is hard (and soreness builds faster, but hurts less).</div></div>` + statsHtml(["scenes"]) + roomHtml() + `<div class="pm-card"><h3>Finishing</h3><div class="pm-btns" style="margin-top:4px"><button class="pm-b" data-finish="in">Stay in next time</button><button class="pm-b" data-finish="plug">Stay in + plug them</button><button class="pm-b" data-do="pullout">Pull out next time</button></div><div class="pm-muted">When you're close, chat also asks with buttons (Giving → Ask where to finish).</div></div>`;
      case "partners":
        return pageHead("Partners", "Everyone you've played with: how often, favourite holes, and whether your consent settings let them use you.") + partnersHtml();
      case "belly":
        return pageHead("Body and belly") + `<div class="pm-sgrid">${statsHtml(["body", "belly"], true)}</div>` + rowsCard("Belly settings", ROWS2.belly) + statsHtml(["mess"]) + washHtml() + rowsCard("Washing", ROWS2.wash);
      case "gape":
        return pageHead("Stretch and soreness") + gapeHtml() + `<div class="pm-sgrid">${statsHtml(["butt", "vulva", "throat", "sore"], true)}</div>` + rowsCard("Stretch settings", ROWS2.gape);
      case "breasts":
        return pageHead(a2.breasts ? "Breasts and breeding" : "Breeding") + `<div class="pm-sgrid">${statsHtml(["breasts", "breed"], true)}</div>` + rowsCard("Breasts", ROWS2.breasts) + rowsCard("Breeding", ROWS2.breeding);
      case "remote":
        return pageHead("Remote control", "Let other players work your crafted toys, only as far as you allow. Your owner or a lover can ask to lock these settings, and you decide whether to accept.") + remotePageExtras() + `<fieldset style="border:0;padding:0;margin:0;min-width:0" ${remoteLocked() || keyBlocks("set") ? "disabled" : ""}>${keyBlocks("set") ? `<p class="pm-help">Your keyholder has locked these while you're locked in.</p>` : ""}${rowsCard("Access", ROWS2.remote)}</fieldset>`;
      case "safety":
        return pageHead("Safety and backup", "A one-tap pause, an optional check-in, and your settings in a file.") + `<div class="pm-card"><h3>Pause</h3><p class="pm-help">${esc(safetyLine())} Pausing stops remote control for an hour, stops real toys and tells your keyholders. It doesn't open a lock: the safeword does that.</p><div class="pm-btns">${safetyDue() ? `<button class="pm-b on" data-do="skOk">I'm OK</button>` : ""}<button class="pm-b red" data-do="skPause">Pause everything for 1 h</button></div></div>` + rowsCard("Check-in", ROWS2.safety) + `<div class="pm-card"><h3>Backup</h3><p class="pm-help"><b>Setup</b> is safe to share: your taste settings only. Who may touch you (consent, remote control, real toys, key, check-in) never goes in or out of a shared file. <b>Backup</b> is all your settings, for you; only your own member number takes it back in whole. Stats, locks and your pet stay with your account.</p><div class="pm-btns"><button class="pm-b" data-do="bkSetup">Download setup</button><button class="pm-b" data-do="bkBackup">Download backup</button><button class="pm-b" data-do="bkLoad">Load a file…</button></div></div>`;
      case "consent":
        return pageHead("Consent", "Anything that changes your body checks this first. People it doesn't allow are still narrated, but nothing happens to you.") + rowsCard("", ROWS2.consent);
      case "giving":
        return pageHead("Giving") + `<div class="pm-sgrid">${statsHtml(["cock", "balls", "giving", "touch"], true)}</div>` + rowsCard("Giving", ROWS2.giving);
      case "toys":
        return pageHead("Toys", "Craft an item with the right words in its name or description, wear it, and it shows up here.") + toysListHtml() + rowsCard("Toy settings", ROWS2.consent.filter((r) => /Toys|Inflate/.test(r[0])).concat(ROWS2.toys)) + toysHtml();
      case "ach":
        return achHtml();
      case "items":
        return pageHead("Items", "Real items you can wear in the game. They come with Playmates, so only people running it can see them.") + itemsHtml() + rowsCard("Items", [["itemsOn", "Custom items", "Playmates adds its own items to the game, like the cock milker. Reload the game after changing this.", "bool"], ["itemPanel", "Settings panel on the item screen", "A small panel with Wear, Milk, Empty jar and Line it up appears when you open the penis slot in the game's item screen.", "bool"]]);
      case "stats":
        return pageHead("All stats", "Every card in one place. Each one has its own reset.") + statsHtml() + `<div class="pm-btns"><button class="pm-b red" data-do="resetStats">Reset all stats</button><button class="pm-b" data-do="resetStretch">Reset stretch</button></div>`;
      case "narration":
        return pageHead("Narration") + rowsCard("", ROWS2.narration);
      case "bnb":
        return pageHead("BnB link", "Playmates rides on BnB Farms: the Companion draws your belly, breasts and messes.") + bnbHtml() + rowsCard("", ROWS2.bnb);
      case "log":
        return logHtml();
      case "search":
        return searchHtml();
    }
    return "";
  }
  var ROW_PAGE = { consent: "consent", giving: "giving", belly: "belly", breasts: "breasts", breeding: "breasts", narration: "narration", bnb: "bnb", gape: "gape", wash: "belly", body: "belly", toys: "toys", remote: "remote", safety: "safety" };
  function searchHtml(dropdown = false) {
    const q = query.trim().toLowerCase();
    const hits = [];
    for (const [group, rows] of Object.entries(ROWS2)) for (const r of rows) if ((r[1] + " " + (r[2] || "") + " " + r[0]).toLowerCase().includes(q) && !hits.some((h) => h[1][0] === r[0])) hits.push([group, r]);
    const pageName = (g2) => (TABS.find(([id]) => id === ROW_PAGE[g2]) || [, ""])[1];
    if (dropdown) return hits.length ? hits.slice(0, 10).map(([g2, r]) => `<button class="pm-search-hit" data-go-tab="${ROW_PAGE[g2] || "consent"}" data-find-key="${esc(r[0])}"><span>${esc(r[1])}<small>${esc(pageName(g2))}</small></span><b aria-hidden="true">↗</b></button>`).join("") : `<div class="pm-search-empty">${query.trim() ? "No matching settings. Try another word." : "Type to search settings."}</div>`;
    return pageHead(hits.length ? hits.length + " setting" + (hits.length > 1 ? "s" : "") + " for “" + query.trim() + "”" : "Nothing matches “" + query.trim() + "”", hits.length ? "" : "Try a shorter word, like belly, plug, mood or wash.") + (hits.length ? `<div class="pm-card">${hits.map(([g2, r]) => rowHtml2(r) + `<div class="pm-hit" style="margin:-6px 0 4px">on ${esc(pageName(g2))}</div>`).join("")}</div>` : "");
  }
  var GRAIN = `<svg class="pm-grain" aria-hidden="true"><filter id="pm-g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"></feTurbulence><feColorMatrix values="0 0 0 0 1  0 0 0 0 .8  0 0 0 0 .85  0 0 0 .9 0"></feColorMatrix></filter><rect width="100%" height="100%" filter="url(#pm-g)"></rect></svg>`;
  var MOOD_DOT = { sweet: "var(--pink)", dirty: "var(--rose)", rough: "var(--wine)" };
  function headHtml() {
    const m = moodWith(0);
    const pos2 = { sweet: "left:0", dirty: "left:50%;transform:translateX(-50%)", rough: "right:0" };
    return `<div id="pm-head"><div class="pm-brand"><h2>Playmates</h2><span class="pm-ver">v${esc(VERSION)}</span></div>
    <div class="pm-find-wrap"><input id="pm-find" type="search" placeholder="Find a setting…" aria-label="Find a setting" aria-keyshortcuts="/ Control+K Meta+K" aria-expanded="${!!query.trim()}" aria-controls="pm-find-pop" value="${esc(query)}"><div id="pm-find-pop" role="listbox" aria-label="Setting search results">${query.trim() ? searchHtml(true) : ""}</div></div>
    <div class="pm-sp"></div><div class="pm-mood"><span>Mood</span><div class="pm-slider" role="radiogroup" aria-label="Mood"><div class="tr"></div>${MOODS.map((x) => `<button role="radio" aria-checked="${m === x}" class="${m === x ? "on" : ""}" style="${pos2[x]}" data-mood="${x}"><i style="background:${MOOD_DOT[x]}"></i>${MOOD_NAME[x]}</button>`).join("")}</div><b class="pm-current-mood">${MOOD_NAME[m] || "Dirty"}</b></div>
    <button class="pm-safe" data-do="safeword"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="12" r="4"></circle><path d="M12 12h9M18 12v4"></path></svg>Safeword</button>
    <button class="pm-close" data-do="phone">Phone</button><button class="pm-close" data-do="close">Close</button></div>`;
  }
  var LOG_PRE = "white-space:pre-wrap;word-break:break-word;font:12px/1.55 ui-monospace,Consolas,monospace;color:var(--text);background:#170a11;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:0;max-height:340px;overflow:auto";
  function logPeersHere() {
    return room().filter((c) => c && peers.has(c.MemberNumber)).map(nameOfC);
  }
  function logStateText() {
    const pm = logPeersHere();
    return "Mood: " + (MOOD_NAME[moodWith(0)] || "Dirty") + " · Playmates in this room: " + (pm.length ? pm.join(", ") : "none") + "\n\n" + statusText() + "\n\n" + debugText() + "\n\n" + boundText() + "\n\n" + bridgeText();
  }
  function sessionLogText() {
    const L = [];
    L.push("=== BnB Playmates session log ===");
    L.push("Version: v" + VERSION + (W.BnBPlaymatesLoader ? " (auto-updating, from " + W.BnBPlaymatesLoader.from + ")" : " (installed copy)"));
    L.push("Time: " + (/* @__PURE__ */ new Date()).toLocaleString());
    L.push("Master switch: " + (S.on ? "on" : "OFF") + " · in a room: " + (inRoom() ? "yes" : "no") + " · narration: " + S.narrate);
    L.push("Hooks: sdk=" + hookState.sdk + " room=" + hookState.room + " orgasm=" + hookState.orgasm);
    L.push("");
    L.push("--- STATUS / BODY / ITEMS / SYSTEM ---");
    L.push(logStateText());
    L.push("");
    L.push("--- RECENT EVENTS (last " + TRACE.length + ", oldest first) ---");
    L.push(TRACE.length ? TRACE.map(traceFmt).join("\n") : "(none)");
    L.push("");
    L.push("--- ERRORS ---");
    L.push(ERRS.length ? ERRS.join("\n") : "(none)");
    return L.join("\n");
  }
  function logCopyFallback(text, done) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      done();
    } catch (e) {
      local("Couldn't copy automatically — use Download log instead.", "#ff8fa3");
    }
  }
  function logCopy() {
    const text = sessionLogText();
    const done = () => local("Session log copied to the clipboard — paste it to get help.");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => logCopyFallback(text, done));
    else logCopyFallback(text, done);
  }
  function logDownload() {
    const blob = new Blob([sessionLogText()], { type: "text/plain" });
    const a2 = document.createElement("a");
    a2.href = URL.createObjectURL(blob);
    a2.download = "bnb-playmates-session-log-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".txt";
    document.body.appendChild(a2);
    a2.click();
    a2.remove();
    local("Session log downloaded.");
  }
  function logHtml() {
    const pm = logPeersHere();
    const head2 = "v" + VERSION + " · " + (inRoom() ? "in a room" : "not in a room") + " · master " + (S.on ? "on" : "OFF") + " · hooks sdk " + (hookState.sdk ? "✓" : "✗") + " / room " + (hookState.room ? "✓" : "✗") + " / orgasm " + (hookState.orgasm ? "✓" : "✗") + (pm.length ? " · Playmates peers: " + pm.join(", ") : " · no other Playmates players here");
    return pageHead("Session log", "Everything Playmates knows right now, the recent events it saw and any errors. Export it and paste it to get precise help.") + `<div class="pm-btns" style="margin:8px 0"><button class="pm-b" data-do="logCopy">Copy log</button><button class="pm-b" data-do="logDownload">Download log</button><button class="pm-b" data-do="logRefresh">Refresh</button></div><div class="pm-card"><p class="pm-help">${esc(head2)}</p></div><div class="pm-card"><h3>Right now</h3><pre style="${LOG_PRE}">${esc(logStateText())}</pre></div><div class="pm-card"><h3>Recent events · last ${TRACE.length}</h3>${TRACE.length ? `<pre style="${LOG_PRE}">${esc(TRACE.map(traceFmt).join("\n"))}</pre>` : `<p class="pm-muted">Nothing yet — do something with another character in a room.</p>`}</div><div class="pm-card"><h3>Errors</h3>${ERRS.length ? `<pre style="${LOG_PRE}">${esc(ERRS.join("\n"))}</pre>` : `<p class="pm-muted">No errors this session.</p>`}</div>`;
  }
  function navHtml2() {
    return NAV.map(([g2, items]) => {
      if (g2 === "MORE") return `<div class="pm-nav-group"><button class="pm-nav-toggle" data-nav-toggle="more" aria-expanded="${moreOpen}"><span>${esc(g2)}</span><span class="pm-nav-icon" aria-hidden="true">${moreOpen ? "⌄" : "›"}</span></button>${moreOpen ? items.map(([id, l, icon]) => `<button data-tab="${id}" class="${tab2 === id ? "on" : ""}"><span class="pm-nav-icon" aria-hidden="true">${icon}</span>${esc(l)}</button>`).join("") : ""}</div>`;
      return `<div class="pm-nav-group"><div class="nh">${esc(g2)}</div>${items.map(([id, l, icon]) => `<button data-tab="${id}" class="${tab2 === id ? "on" : ""}"><span class="pm-nav-icon" aria-hidden="true">${icon}</span>${esc(l)}</button>`).join("")}</div>`;
    }).join("");
  }
  function draw() {
    if (!box) return;
    if (tab2 === "search" && !query.trim()) tab2 = "overview";
    const scroll = box.querySelector("#pm-body") ? box.querySelector("#pm-body").scrollTop : 0;
    const find = box.querySelector("#pm-find"), hadFocus = find && document.activeElement === find, caret = find ? find.selectionStart : 0;
    box.innerHTML = GRAIN + `<div class="pm-dash"></div>` + headHtml() + `<div id="pm-wrap"><div id="pm-nav">${navHtml2()}</div><div id="pm-body">${pageHtml(tab2)}</div></div>`;
    box.querySelector("#pm-body").scrollTop = scroll;
    fadeCheck();
    if (hadFocus) {
      const f = box.querySelector("#pm-find");
      f.focus();
      try {
        f.setSelectionRange(caret, caret);
      } catch (e) {
      }
    }
  }
  function fadeCheck() {
    const b = box && box.querySelector("#pm-body"), w = box && box.querySelector("#pm-wrap");
    if (b && w) w.classList.toggle("end", b.scrollHeight - b.scrollTop - b.clientHeight < 8);
  }
  function onBoxClick(e) {
    const el = e.target.closest("button,[data-tab]");
    if (!el) return;
    if (el.dataset.goTab) {
      tab2 = el.dataset.goTab;
      const key = el.dataset.findKey;
      query = "";
      draw();
      box.querySelector("#pm-body").scrollTop = 0;
      if (key) requestAnimationFrame(() => {
        const target = box && Array.from(box.querySelectorAll("[data-k]")).find((x) => x.dataset.k === key);
        if (target) {
          target.scrollIntoView({ block: "center", behavior: "smooth" });
          target.focus({ preventScroll: true });
        }
      });
      return;
    }
    if (el.dataset.navToggle === "more") {
      moreOpen = !moreOpen;
      draw();
      return;
    }
    if (el.dataset.figureMode) {
      silhouetteMode = el.dataset.figureMode;
      draw();
      return;
    }
    if (el.dataset.tab) {
      if (el.closest("svg") && silhouetteMode !== "interactive") return;
      tab2 = el.dataset.tab;
      query = "";
      draw();
      box.querySelector("#pm-body").scrollTop = 0;
      return;
    }
    if (el.dataset.finish) {
      finishPick(el.dataset.finish);
      return;
    }
    if (el.dataset.toy && keyBlocks("toys")) {
      local("Your keyholder doesn't let you play with your own toys while you're locked in.");
      draw();
      return;
    }
    if (el.dataset.toy) {
      const t = myToys().find((x) => x.key === el.dataset.toy);
      if (t) toyAct(t, el.dataset.act, me());
      draw();
      return;
    }
    if (el.dataset.item) {
      itemDo(el.dataset);
      draw();
      return;
    }
    if (el.dataset.do === "rcOpen") {
      openRemote();
      return;
    }
    if (el.dataset.do === "skPause" || el.dataset.do === "skOk") {
      safetyClick(el.dataset.do);
      draw();
      return;
    }
    if (el.dataset.do === "bkSetup") {
      backupDownload("setup");
      return;
    }
    if (el.dataset.do === "bkBackup") {
      backupDownload("backup");
      return;
    }
    if (el.dataset.do === "bkLoad") {
      backupPick(() => {
        anaCache.clear();
        bridgeNudge();
        helloSoon();
        draw();
      });
      return;
    }
    if (el.dataset.do === "logCopy") {
      logCopy();
      return;
    }
    if (el.dataset.do === "logDownload") {
      logDownload();
      return;
    }
    if (el.dataset.do === "logRefresh") {
      draw();
      return;
    }
    if (/^rc[A-Z]/.test(el.dataset.do || "")) {
      rcDo(el.dataset);
      draw();
      return;
    }
    if (el.dataset.rtoy) {
      send("toy", { key: el.dataset.key, act: el.dataset.act }, Number(el.dataset.rtoy));
      return;
    }
    if (el.dataset.wash) {
      send("wash", { mode: "wash" }, Number(el.dataset.wash));
      local("Washing " + nameOf(Number(el.dataset.wash)) + "...");
      return;
    }
    if (el.dataset.reset) {
      if (W.confirm && !W.confirm("Reset these stats?")) return;
      resetCard(el.dataset.reset);
      save();
      draw();
      return;
    }
    if (el.dataset.pwl || el.dataset.pbl || el.dataset.pforget) {
      if (partnerButton(el)) {
        anaCache.clear();
        draw();
      }
      return;
    }
    if (el.dataset.mood) {
      setMood(el.dataset.mood);
      draw();
      return;
    }
    if (el.dataset.out) {
      setNextFinish({ mode: "on", area: null });
      local("Next time you finish, you'll pull out.");
      return;
    }
    switch (el.dataset.do) {
      case "close":
        closePage(true);
        break;
      case "phone":
        openPhone("home");
        break;
      case "safeword":
        if (W.confirm && !W.confirm("Safeword: empty you, take out plugs and stop everything?")) break;
        safeword();
        draw();
        break;
      case "resetStretch":
        ST.stretch = 0;
        ST.breast.stretchCups = 0;
        save();
        bridgeNudge();
        draw();
        break;
      case "gapeClose":
        gapeClose(false);
        bridgeNudge();
        draw();
        break;
      case "gapeReset":
        gapeClose(true);
        bridgeNudge();
        draw();
        break;
      case "wash":
        washBody("wash", me());
        draw();
        break;
      case "rinse":
        washBody("rinse", me());
        draw();
        break;
      case "resetStats":
        ST.stats = freshStats();
        ST.partners = {};
        ST.log = [];
        ST.met = [];
        ST.ach = {};
        ST.recaps = [];
        ST.lastRecap = null;
        save();
        draw();
        break;
      case "pullout":
        setNextFinish({ mode: "on", area: null });
        local("Next time you finish, you'll pull out.");
        break;
    }
  }
  function onBoxChange(e) {
    const el = e.target, k = el.dataset && el.dataset.k;
    if (!k) return;
    if (keySettingLocked(k)) {
      local("Your keyholder has locked your key, remote and real-toy settings while you're locked in.");
      draw();
      return;
    }
    if (/^remote/.test(k) && remoteLocked()) {
      local("These settings are locked. Take control back first (Rules, Remote control).");
      draw();
      return;
    }
    if (k === "mood") {
      setMood(el.value);
      draw();
      return;
    }
    if (el.type === "radio" && !el.checked) return;
    if (el.type === "checkbox") S[k] = el.checked;
    else if (el.dataset.num) {
      const r = Object.values(ROWS2).flat().find((x) => x[0] === k), o = r ? r[4] : [0, 1e9];
      S[k] = clamp(Number(el.value) || 0, o[0], o[1]);
    } else if (el.dataset.list) S[k] = String(el.value).split(/[\s,;]+/).map(Number).filter((n) => n > 0).slice(0, 200);
    else S[k] = el.value;
    anaCache.clear();
    save();
    bridgeNudge();
    helloSoon();
    if (el.type !== "number" && el.type !== "text") draw();
  }
  function openBox() {
    if (box) {
      draw();
      return;
    }
    if (!document.getElementById("pm-style")) {
      const s = document.createElement("style");
      s.id = "pm-style";
      s.textContent = CSS5;
      document.head.appendChild(s);
    }
    if (S.pageFonts !== false && !document.getElementById("pm-fonts")) {
      const l = document.createElement("link");
      l.id = "pm-fonts";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Hanken+Grotesk:wght@400;500;600&display=swap";
      document.head.appendChild(l);
    }
    box = document.createElement("div");
    box.id = "pm-page";
    box.addEventListener("click", onBoxClick);
    box.addEventListener("change", onBoxChange);
    box.addEventListener("scroll", fadeCheck, true);
    box.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if ((e.key === "Enter" || e.key === " ") && e.target.matches('[data-tab][role="button"]')) {
        e.preventDefault();
        e.target.click();
        return;
      }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.id !== "pm-find";
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) || e.key === "/" && !typing && e.target.id !== "pm-find") {
        e.preventDefault();
        const f = box.querySelector("#pm-find");
        f.focus();
        f.select();
        return;
      }
      if (e.key === "Escape" && e.target.id === "pm-find" && query) {
        e.preventDefault();
        query = "";
        e.target.value = "";
        tab2 = "overview";
        draw();
        return;
      }
      if (e.key === "Enter" && e.target.id === "pm-find") {
        const hit = box.querySelector(".pm-search-hit");
        if (hit) {
          e.preventDefault();
          hit.click();
        }
      }
    });
    box.addEventListener("input", (e) => {
      if (e.target.id !== "pm-find") return;
      query = e.target.value;
      draw();
    });
    document.body.appendChild(box);
    draw();
  }
  function closePage(viaButton) {
    if (box) {
      box.remove();
      box = null;
    }
    if (viaButton && W.CurrentScreen === "Preference" && typeof W.PreferenceSubscreenExtensionsClear === "function") {
      try {
        W.PreferenceSubscreenExtensionsClear();
      } catch (e) {
      }
    }
  }
  function refreshPage() {
    if (box) {
      const a2 = document.activeElement;
      if (a2 && box.contains(a2) && /^(SELECT|INPUT)$/.test(a2.tagName) && a2.type !== "radio" && a2.type !== "checkbox") return;
      draw();
    }
  }
  function openPage() {
    try {
      if (typeof W.PreferenceSubscreenExtensionsOpen === "function") {
        W.PreferenceSubscreenExtensionsOpen(MOD);
        return;
      }
    } catch (e) {
    }
    openBox();
  }
  function registerPage() {
    if (typeof W.PreferenceRegisterExtensionSetting !== "function") {
      warn("no Extensions menu in this game version; use /pm page");
      return;
    }
    try {
      W.PreferenceRegisterExtensionSetting({
        Identifier: MOD,
        ButtonText: "BnB Playmates",
        load: () => openBox(),
        run: () => {
        },
        click: () => {
        },
        exit: () => {
          closePage(false);
          return true;
        },
        unload: () => closePage(false)
      });
    } catch (e) {
      warn("Extensions page:", e);
    }
  }

  // src/physical/31-chastity.js
  var KB = "BnBPMKey";
  var MARK = "Playmates lock";
  var GEAR = {
    belt: { label: "chastity belt", groups: ["ItemPelvis"], prefer: ["MetalChastityBelt", "LeatherChastityBelt", "PolishedChastityBelt", "SleekLeatherChastityBelt"], re: /belt/i },
    cage: { label: "chastity cage", groups: ["ItemPenis", "ItemVulva"], prefer: ["ChastityCage", "CockCage", "PenisCage", "MetalChastityCage"], re: /cage/i }
  };
  var PRESETS2 = [["1 h", HOUR], ["4 h", 4 * HOUR], ["12 h", 12 * HOUR], ["1 day", DAY], ["3 days", 3 * DAY], ["7 days", 7 * DAY], ["No time", 0]];
  var KL = { sel: null, confirm: false, asking: null, dep: null, more: null, showPin: null, sw: 0, hconf: {}, info: "", sig: "", seenSeal: false, lostAt: 0, relaxedAt: 0 };
  var dur3 = (ms) => {
    const m = Math.max(1, Math.ceil(ms / MIN));
    return m >= 2880 ? Math.floor(m / 1440) + " days " + Math.round(m % 1440 / 60) + " h" : m >= 60 ? Math.floor(m / 60) + " h " + m % 60 + " min" : m + " min";
  };
  var gname = (g2) => (GEAR[g2] || GEAR.belt).label;
  function findGear(kind2) {
    const g2 = GEAR[kind2];
    if (!g2) return null;
    const all = Array.isArray(W.Asset) ? W.Asset : [], inG = all.filter((a3) => a3 && a3.Group && g2.groups.includes(a3.Group.Name));
    const chaste = (a3) => [].concat(a3.Effect || []).includes("Chaste");
    const a2 = g2.prefer.map((n) => inG.find((x) => x.Name === n)).find(Boolean) || inG.find((x) => chaste(x) && g2.re.test(x.Name)) || inG.find((x) => g2.re.test(x.Name) && /chastity|cage/i.test(x.Name)) || (kind2 === "belt" ? inG.find(chaste) : null);
    return a2 ? { group: a2.Group.Name, asset: a2.Name } : null;
  }
  var chasteOf = (a2) => {
    try {
      return [].concat(a2.Effect || []).includes("Chaste");
    } catch (e) {
      return false;
    }
  };
  var kindsFor = (a2) => [a2.pussy || !a2.cock ? "belt" : null, a2.cock ? "cage" : null].filter(Boolean);
  var labelOf = (a2) => String(a2 && (a2.Description || a2.Name) || "").replace(/([a-z])([A-Z])/g, "$1 $2").slice(0, 40);
  function gearList(kind2) {
    const g2 = GEAR[kind2];
    if (!g2) return [];
    const all = Array.isArray(W.Asset) ? W.Asset : [];
    const ok = all.filter((a2) => a2 && a2.Group && g2.groups.includes(a2.Group.Name) && /^[A-Za-z0-9_]{1,60}$/.test(String(a2.Name)) && (kind2 === "belt" ? chasteOf(a2) || g2.re.test(a2.Name) && /chastity/i.test(a2.Name) : g2.re.test(a2.Name) && (chasteOf(a2) || /chastity|cage/i.test(a2.Name))));
    const rank = (a2) => {
      const i = g2.prefer.indexOf(a2.Name);
      return i < 0 ? 99 : i;
    };
    return ok.sort((x, y) => rank(x) - rank(y)).slice(0, 12).map((a2) => ({ kind: kind2, group: a2.Group.Name, asset: a2.Name, label: labelOf(a2) }));
  }
  var gearOptions = (an) => (an ? kindsFor({ cock: !!an.c, pussy: !!an.p }) : []).flatMap(gearList);
  var assetLabel = (group, name) => {
    const a2 = (Array.isArray(W.Asset) ? W.Asset : []).find((x) => x && x.Group && (!group || x.Group.Name === group) && x.Name === name);
    return a2 ? labelOf(a2) : labelOf({ Name: name });
  };
  var myAnat = () => {
    const a2 = anatomy(P());
    return { c: !!a2.cock, p: !!a2.pussy };
  };
  var craftFor = (L, asset) => ({ Name: gname(L.gear)[0].toUpperCase() + gname(L.gear).slice(1) + " (" + MARK + ")", Description: "Locked with the Playmates Key app. Only " + (L.holderName || "the keyholder") + " (or the timer, or the safeword) opens it.", MemberNumber: me(), Property: "Normal", Item: asset, Lock: "", Private: false });
  function equip(L) {
    const C2 = P();
    if (!C2 || typeof W.InventoryWear !== "function") return "The game can't put it on right now.";
    const pick2 = L.choice && gearList(L.gear).find((o) => o.group === L.choice.group && o.asset === L.choice.asset);
    const g2 = pick2 || findGear(L.gear);
    if (!g2) return "I can't find a " + gname(L.gear) + " in this game's item list.";
    L.group = g2.group;
    L.asset = g2.asset;
    try {
      if (typeof W.InventoryGroupIsBlocked === "function" && W.InventoryGroupIsBlocked(C2, g2.group)) return "Something is blocking that spot.";
      const old = typeof W.InventoryGet === "function" ? W.InventoryGet(C2, g2.group) : null;
      if (old && !(old.Craft && String(old.Craft.Name || "").indexOf(MARK) >= 0) && typeof W.InventoryItemHasEffect === "function" && W.InventoryItemHasEffect(old, "Lock", true)) return "What you're wearing there is locked by someone else.";
      const craft = craftFor(L, g2.asset);
      W.InventoryWear(C2, g2.asset, g2.group, void 0, void 0, me(), craft);
      const it = W.InventoryGet(C2, g2.group);
      if (it) {
        it.Craft = craft;
        if (typeof W.InventoryLock === "function") {
          try {
            W.InventoryLock(C2, it, padAsset(L.lockId), L.holder, false);
          } catch (e) {
            warn("lock:", e);
            try {
              W.InventoryLock(C2, it, "MetalPadlock", L.holder, false);
            } catch (e2) {
            }
          }
        }
      }
      try {
        if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2, true, false);
      } catch (e) {
      }
      if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
    } catch (e) {
      warn("equip:", e);
      return "Couldn't put it on: " + String(e && e.message || e).slice(0, 80);
    }
    return "";
  }
  function unequip(L) {
    const C2 = P();
    if (!C2 || !L || !L.group) return;
    try {
      const it = typeof W.InventoryGet === "function" ? W.InventoryGet(C2, L.group) : null;
      if (it && typeof W.InventoryUnlock === "function") {
        try {
          W.InventoryUnlock(C2, it);
        } catch (e) {
        }
      }
      if (it && it.Asset && it.Asset.Name === L.asset) W.InventoryRemove(C2, L.group);
      try {
        if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2, true, false);
      } catch (e) {
      }
      if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
    } catch (e) {
      warn("unequip:", e);
    }
  }
  var worn2 = (L) => {
    const C2 = P(), it = C2 && L && L.group && typeof W.InventoryGet === "function" ? W.InventoryGet(C2, L.group) : null;
    return !!(it && it.Asset && it.Asset.Name === L.asset);
  };
  var sealCore = (L) => ({ id: L.id, holder: L.holder, holderName: L.holderName, gear: L.gear, group: L.group, asset: L.asset, choice: L.choice ? { group: L.choice.group, asset: L.choice.asset } : null, start: L.start, end: L.end, pen: L.pen || 0, hideOk: !!L.hideOk, pin: L.pin ? { salt: L.pin.salt, h: L.pin.h } : null, lockId: L.lockId || "", rules: { toys: !!(L.rules && L.rules.toys), set: !!(L.rules && L.rules.set) }, deps: (L.deps || []).map((d) => ({ mn: d.mn, name: d.name })) });
  var sealSig = (c) => JSON.stringify([c.id, c.holder, c.holderName, c.gear, c.group, c.asset, c.choice && [c.choice.group, c.choice.asset], c.start, c.end, c.pen, !!c.hideOk, c.pin && [c.pin.salt, c.pin.h], c.lockId, !!(c.rules && c.rules.toys), !!(c.rules && c.rules.set), (c.deps || []).map((d) => [d.mn, d.name])]);
  var reseal = (L) => {
    ST.kseal = L ? { id: L.id, core: sealCore(L) } : null;
  };
  function restoreCore(L, c) {
    L.holder = c.holder;
    L.holderName = c.holderName;
    L.gear = c.gear;
    L.group = c.group;
    L.asset = c.asset;
    L.choice = c.choice ? { group: c.choice.group, asset: c.choice.asset } : null;
    L.start = c.start;
    L.end = c.end;
    L.pen = c.pen;
    L.hideOk = !!c.hideOk;
    L.pin = c.pin ? { salt: c.pin.salt, h: c.pin.h } : null;
    L.lockId = c.lockId;
    L.rules = { toys: !!(c.rules && c.rules.toys), set: !!(c.rules && c.rules.set) };
    L.deps = (c.deps || []).map((d) => ({ mn: d.mn, name: d.name }));
  }
  function kSend(mn, t, data2) {
    mn = Number(mn);
    if (!mn) return false;
    try {
      if (peers.has(mn) && charOf(mn)) {
        send(t, data2 || {}, mn);
        return true;
      }
      if (typeof W.ServerSend === "function") {
        W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: KB, Message: KB + ":" + JSON.stringify(Object.assign({ t }, data2 || {})) });
        return true;
      }
    } catch (e) {
      warn("key send:", e);
    }
    return false;
  }
  function klockBeep(from, text) {
    try {
      const m = /^BnBPMKey:(\{.*\})$/.exec(String(text || ""));
      if (m) {
        const o = JSON.parse(m[1]);
        if (o && typeof o.t === "string" && /^k[A-Z][a-z]+$/.test(o.t)) klockMsg(o, from);
      }
    } catch (e) {
      warn("key beep:", e);
    }
  }
  var PENS = [["Off", 0], ["10 min", 10], ["30 min", 30], ["1 h", 60]];
  var PEN_CAP = 24 * HOUR;
  var DEPS_MAX = 3;
  var EVT = { gearfail: "couldn't wear the chastity you picked, so the old one stays on", tamper: "took it off, and it went back on", pin: "tried a wrong code", pause: "paused everything for an hour", missed: "didn't answer a safety check-in, so everything was paused", seal: "changed the saved lock settings, and they were put back" };
  var clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  var cyrb = (str) => {
    let h1 = 3735928559, h2 = 1103547991;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
    h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  function mkPin() {
    const pin = String(1e5 + Math.floor(Math.random() * 9e5)), salt = Math.random().toString(36).slice(2, 10);
    return { pin, salt, h: cyrb(salt + ":" + pin) };
  }
  var logE = (L, s) => {
    L.log = L.log || [];
    L.log.push({ t: now(), s: clip(s, 80) });
    if (L.log.length > 30) L.log.shift();
  };
  var targets = (L) => [L.holder].concat((L.deps || []).map((d) => d.mn));
  var tell = (L, t, data2) => {
    for (const mn of targets(L)) kSend(mn, t, Object.assign({ id: L.id }, data2 || {}));
  };
  var stateMsg = (L) => ({ state: "on", end: L.end, gear: L.gear, asset: L.asset, tier: L.lockId || "", anat: myAnat(), rules: L.rules, hide: !!L.hide, hideOk: !!L.hideOk, pin: !!L.pin, pen: L.pen || 0, deps: (L.deps || []).map((d) => ({ mn: d.mn, name: d.name })), acks: L.cmds || {} });
  var STATE_HEARTBEAT = 3e4;
  var stateSentAt = /* @__PURE__ */ new Map();
  var tellState = (L) => {
    stateSentAt.set(L.id, now());
    tell(L, "kState", stateMsg(L));
  };
  var syncKey = (L) => {
    if (ST.key && ST.key.lock) {
      ST.key.end = L.end || ST.key.end;
      ST.key.open = !L.end;
      ST.key.notified = false;
    }
  };
  var lvl = (L, from) => !L ? 0 : from === L.holder ? 2 : (L.deps || []).some((d) => d.mn === from) ? 1 : 0;
  var left = (L) => L.hide ? "hidden" : dur3(Math.max(0, L.end - now()));
  function penalize(L, why2) {
    let add = 0;
    if (L.pen && L.end) {
      add = Math.min(L.pen, Math.max(0, Math.floor((PEN_CAP - (L.penAdded || 0)) / MIN)));
      if (add > 0) {
        L.end += add * MIN;
        L.penAdded = (L.penAdded || 0) + add * MIN;
        syncKey(L);
      }
    }
    logE(L, (why2 === "pin" ? "Wrong code" : "It came off") + (add ? ": +" + add + " min" : ""));
    tell(L, "kEvt", { e: why2, add });
    if (add) {
      reseal(L);
      tellState(L);
    }
    return add;
  }
  function tryPin(code) {
    const L = ST.klock;
    if (!L || !L.pin) return "";
    if (now() < (L.pinLock || 0)) return "Too many wrong codes. Try again in " + dur3(L.pinLock - now()) + ".";
    code = String(code || "").replace(/\D/g, "");
    if (code.length !== 6) return "A code is six digits.";
    if (cyrb(L.pin.salt + ":" + code) === L.pin.h) {
      release("code");
      return "";
    }
    L.pinBad = (L.pinBad || 0) + 1;
    const add = penalize(L, "pin");
    let msg = "Wrong code." + (add ? " +" + add + " min." : "");
    if (L.pinBad >= 3) {
      L.pinBad = 0;
      L.pinLock = now() + 5 * MIN;
      msg += " Locked out for 5 minutes.";
    }
    save();
    return msg;
  }
  var gearFor = () => {
    const a2 = anatomy(P());
    return a2.cock && !a2.pussy ? "cage" : "belt";
  };
  var sel = () => KL.sel || (KL.sel = { gear: gearFor(), ms: 4 * HOUR, holder: 0, pen: 0, hideOk: false, pin: false, tier: "" });
  function askLock() {
    const s = sel(), mn = Number(s.holder) || 0;
    if (ST.klock) return "You're already locked in.";
    if (!mn) return "Pick a keyholder first.";
    if (!(peers.has(mn) && charOf(mn))) return nameOf(mn) + " has to be here in the room and running Playmates.";
    const pid = s.tier || "";
    if (pid && !owned(pid)) return "You don't own a " + tierName(pid) + " yet. Get one in the Playmate Locks app.";
    const id = 1e5 + Math.floor(Math.random() * 899999), terms = { gear: s.gear, ms: s.ms, pen: s.pen || 0, hideOk: !!s.hideOk, pin: !!s.pin };
    KL.asking = Object.assign({ mn, id, at: now(), pad: pid }, terms);
    if (!kSend(mn, "kReq", Object.assign({ id }, terms))) {
      KL.asking = null;
      return "That didn't send.";
    }
    KL.asking.sentAt = now();
    return "";
  }
  function startLock(A, m) {
    m = m || {};
    const pin = A.pin && typeof m.salt === "string" && typeof m.ph === "string" && /^[a-z0-9]{1,16}$/.test(m.salt) && /^[a-z0-9]{1,16}$/.test(m.ph) ? { salt: m.salt, h: m.ph } : null;
    const L = { id: A.id, gear: A.gear, group: "", asset: "", holder: A.mn, holderName: nameOf(A.mn), start: now(), end: A.ms ? now() + A.ms : 0, deps: [], cmds: {}, pen: A.pen || 0, penAdded: 0, hideOk: !!A.hideOk, hide: false, pin, pinBad: 0, pinLock: 0, log: [], out: false, tamper: 0, rules: { toys: false, set: false }, choice: null };
    L.lockId = kTier(A.pad) && owned(kTier(A.pad)) ? kTier(A.pad) : "";
    const why2 = equip(L);
    if (why2) {
      local("Couldn't lock you in: " + why2);
      kSend(A.mn, "kState", { id: A.id, state: "off", why: "it couldn't be put on" });
      return false;
    }
    if (L.lockId) S.locksOwned[L.lockId] = Math.max(0, have(L.lockId) - 1);
    logE(L, "Locked in; " + L.holderName + " holds the key");
    ST.klock = L;
    reseal(L);
    ST.key = { start: L.start, end: L.end || L.start + 7 * DAY, begs: 0, lastBeg: 0, notified: false, lock: true, open: !L.end };
    S.keyHolder = A.mn;
    S.keyHolderName = L.holderName;
    save();
    tellState(L);
    const terms = " While locked, " + L.holderName + " picks your chastity and decides whether you may play with your own toys; your key, remote and real-toy settings are locked." + (L.pen ? " Each time it comes off" + (pin ? " or a wrong code is tried" : "") + " adds " + L.pen + " min." : "") + (pin ? " It also opens with a six-digit code only " + L.holderName + " has." : "");
    local("🔒 You're locked in a " + gname(L.gear) + ". " + (L.end ? "It opens in " + dur3(L.end - now()) + " or when " + L.holderName + " gives you the key." : "Only " + L.holderName + " can open it.") + terms + " The safeword always opens it.");
    return true;
  }
  function release(why2, who2) {
    const L = ST.klock;
    if (!L) return;
    unequip(L);
    ST.klock = null;
    reseal(null);
    KL.relaxedAt = now();
    if (ST.key && ST.key.lock) ST.key = null;
    save();
    for (const mn of targets(L)) kSend(mn, "kState", { id: L.id, state: "off", why: why2, acks: L.cmds || {} });
    local(why2 === "timer" ? "🔓 Your time is up. The lock opens." : why2 === "key" ? "🔓 " + (who2 || "Your keyholder") + " gave you the key. You're free." : why2 === "code" ? "🔓 The code opened it. You're free." : why2 === "safeword" ? "🔓 Safeword: the lock is open." : "🔓 The lock is open.");
    try {
      drawPhone();
    } catch (e) {
    }
  }
  var wornLockCrafts = () => {
    const C2 = P();
    if (!C2 || !Array.isArray(C2.Appearance)) return [];
    const out = [];
    for (const g2 of ["ItemPelvis", "ItemPenis", "ItemVulva"]) {
      const it = typeof W.InventoryGet === "function" ? W.InventoryGet(C2, g2) : C2.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g2);
      if (it && it.Craft && String(it.Craft.Name || "").indexOf(MARK) >= 0) out.push({ g: g2, it });
    }
    return out;
  };
  function stripLockCrafts() {
    const found = wornLockCrafts();
    const C2 = P();
    for (const { g: g2, it } of found) {
      try {
        if (typeof W.InventoryUnlock === "function") W.InventoryUnlock(C2, it);
      } catch (e) {
      }
      try {
        if (typeof W.InventoryRemove === "function") W.InventoryRemove(C2, g2);
      } catch (e) {
      }
    }
    if (found.length && C2) {
      try {
        if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2, true, false);
        if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
      } catch (e) {
      }
    }
    return found.length;
  }
  var klockSafeword = () => {
    KL.asking = null;
    KL.confirm = false;
    KL.dep = null;
    release("safeword");
    try {
      stripLockCrafts();
    } catch (e) {
      warn("safeword strip:", e);
    }
    try {
      lockItemsSafeword();
    } catch (e) {
      warn("safeword locks:", e);
    }
  };
  function klockMsg(m, from) {
    from = Number(from);
    if (!from || from === me() || (S.blacklist || []).includes(from)) return;
    const id = Number(m.id) || 0, L = ST.klock, ok = !!L && L.id === id, who2 = ok ? lvl(L, from) : 0;
    if (["kOpen", "kAdd", "kSub"].includes(m.t)) {
      if (!ok) {
        kSend(from, "kState", { id, state: "off", why: "not active", acks: Number.isSafeInteger(Number(m.op)) ? { [from]: Number(m.op) } : {} });
        return;
      }
      if (who2 < 1) return;
      if (m.op != null) {
        const op = Number(m.op);
        if (!Number.isSafeInteger(op) || op < 1) return;
        L.cmds = L.cmds && typeof L.cmds === "object" ? L.cmds : {};
        if (op <= (Number(L.cmds[from]) || 0)) {
          tellState(L);
          return;
        }
        L.cmds[from] = op;
        save();
      }
    }
    switch (m.t) {
      case "kReq": {
        if (S.keyHold === false) {
          kSend(from, "kAck", { id, ok: false });
          return;
        }
        const active = ST.kholds[from];
        if (active && active.id === id && active.role !== "dep") {
          kSend(from, "kAck", { id, ok: true, salt: active.pinSalt, ph: active.pinHash });
          return;
        }
        const pending = ST.kreqs[from];
        if (pending && pending.id === id) {
          pending.at = now();
          save();
          return;
        }
        if (!rateOk(from, "kReq", 2e4) || Object.keys(ST.kreqs).length >= 5 && !ST.kreqs[from]) return;
        const pen = PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0;
        ST.kreqs[from] = { id, name: nameOf(from), gear: m.gear === "cage" ? "cage" : "belt", ms: clamp(Number(m.ms) || 0, 0, 30 * DAY), pen, hideOk: !!m.hideOk, pin: !!m.pin, role: m.role === "dep" ? "dep" : "holder", at: now() };
        save();
        local("🔑 " + nameOf(from) + (m.role === "dep" ? " asks you to be able to open their lock too" : " asks you to hold their key") + ". Answer in the Key app on your phone.");
        break;
      }
      case "kAck": {
        const A = KL.asking;
        if (A && A.mn === from && A.id === id) {
          KL.asking = null;
          if (m.ok) startLock(A, m);
          else local(nameOf(from) + " said no, so nothing was locked.");
          break;
        }
        const D = KL.dep;
        if (D && D.mn === from && ok && D.id === id) {
          KL.dep = null;
          if (m.ok && L.deps.length < DEPS_MAX && !L.deps.some((d) => d.mn === from)) {
            L.deps.push({ mn: from, name: nameOf(from) });
            logE(L, nameOf(from) + " can open it too");
            reseal(L);
            save();
            tellState(L);
            local("🔑 " + nameOf(from) + " can open your lock too.");
          } else local(nameOf(from) + " said no.");
        }
        break;
      }
      case "kOpen":
        if (who2 >= 1) release("key", nameOf(from));
        break;
      case "kAdd":
      case "kSub": {
        if (who2 < 1) return;
        const ms = clamp(Number(m.ms) || 0, 0, 7 * DAY);
        if (!ms) return;
        if (!ms) {
          tellState(L);
          return;
        }
        if (m.t === "kAdd") L.end = L.end ? Math.min(L.end + ms, now() + 30 * DAY) : now() + ms;
        else if (L.end) L.end = Math.max(now() + MIN, L.end - ms);
        else return;
        syncKey(L);
        logE(L, nameOf(from) + (m.t === "kAdd" ? " added " : " took off ") + dur3(ms));
        reseal(L);
        save();
        tellState(L);
        local("🔒 " + nameOf(from) + (L.hide ? " changed your time." : " set your time: " + dur3(L.end - now()) + " left."));
        break;
      }
      case "kHide": {
        if (who2 !== 2 || !L.hideOk) return;
        L.hide = !!m.on;
        logE(L, L.hide ? "Time hidden" : "Time shown");
        save();
        tellState(L);
        local("🔒 " + nameOf(from) + (L.hide ? " hid your time." : " shows your time again."));
        break;
      }
      case "kDeputy": {
        if (who2 !== 2) return;
        const mn = Number(m.mn);
        if (!mn || mn === me() || mn === L.holder) return;
        if (m.on) {
          if (L.deps.length >= DEPS_MAX || L.deps.some((d) => d.mn === mn) || !(peers.has(mn) && charOf(mn))) return;
          KL.dep = { mn, id: L.id, at: now() };
          kSend(mn, "kReq", { id: L.id, role: "dep", gear: L.gear, ms: L.end ? Math.max(0, L.end - now()) : 0, pen: L.pen || 0, hideOk: !!L.hideOk, pin: false });
        } else if (L.deps.some((d) => d.mn === mn)) {
          L.deps = L.deps.filter((d) => d.mn !== mn);
          kSend(mn, "kState", { id: L.id, state: "off", why: "removed" });
          logE(L, nameOf(mn) + " can no longer open it");
          reseal(L);
          save();
          tellState(L);
        }
        break;
      }
      case "kGear": {
        if (who2 !== 2) return;
        const opt = gearOptions(myAnat()).find((o) => o.group === String(m.group) && o.asset === String(m.asset));
        if (!opt || opt.group === L.group && opt.asset === L.asset) {
          tellState(L);
          return;
        }
        const was = { gear: L.gear, choice: L.choice, group: L.group, asset: L.asset };
        unequip(L);
        L.gear = opt.kind;
        L.choice = { group: opt.group, asset: opt.asset };
        const why2 = equip(L);
        L.fix = now();
        if (why2) {
          Object.assign(L, was);
          equip(L);
          logE(L, "Couldn't wear " + opt.label + ": " + why2);
          tell(L, "kEvt", { e: "gearfail" });
          local("🔒 " + nameOf(from) + " picked a " + opt.label + ", but it couldn't go on (" + why2 + "). The old one stays.");
        } else {
          logE(L, nameOf(from) + " put you in: " + opt.label);
          local("🔒 " + nameOf(from) + " put you in a " + opt.label + ".");
        }
        reseal(L);
        save();
        tellState(L);
        break;
      }
      case "kRule": {
        if (who2 !== 2) return;
        const r = { toys: !!m.toys, set: !!m.set }, was = L.rules || {};
        if (r.toys === !!was.toys && r.set === !!was.set) return;
        L.rules = r;
        logE(L, nameOf(from) + ": own toys " + (r.toys ? "allowed" : "not allowed") + ", settings " + (r.set ? "open" : "locked"));
        reseal(L);
        save();
        tellState(L);
        local("🔒 " + nameOf(from) + (r.toys !== !!was.toys ? r.toys ? " lets you play with your own toys again." : " took your own toys away from you." : r.set ? " lets you change your key and remote settings." : " locked your key and remote settings."));
        break;
      }
      case "kPin": {
        if (who2 !== 2 || !L.pin || !/^[a-z0-9]{1,16}$/.test(String(m.salt)) || !/^[a-z0-9]{1,16}$/.test(String(m.h))) return;
        L.pin = { salt: String(m.salt), h: String(m.h) };
        L.pinBad = 0;
        L.pinLock = 0;
        logE(L, "New code");
        reseal(L);
        save();
        local("🔑 " + nameOf(from) + " changed your code.");
        break;
      }
      case "kEvt": {
        const h = ST.kholds[from];
        if (!h || h.id !== id || !EVT[m.e] || !rateOk(from, "kEvt:" + m.e, 1500)) return;
        const add = clamp(Number(m.add) || 0, 0, 24 * 60), s = EVT[m.e] + (add ? " (+" + add + " min)" : "");
        h.log = (h.log || []).concat([{ t: now(), s }]).slice(-20);
        save();
        local("🔑 " + h.name + " " + s + ".");
        break;
      }
      case "kState": {
        const h = ST.kholds[from];
        if (!h || h.id !== id) return;
        if (m.state === "on") {
          const first = !h.ok;
          h.ok = true;
          h.end = Number(m.end) || 0;
          h.seen = now();
          h.silentNoted = false;
          const ack = m.acks && typeof m.acks === "object" ? Number(m.acks[me()]) : NaN;
          if (h.pend && (!h.pend.op || !m.acks || ack === Number(h.pend.op))) {
            h.pend = null;
            h.pendAt = 0;
          }
          h.hide = !!m.hide;
          h.hideOk = !!m.hideOk;
          h.pinOn = !!m.pin;
          h.pen = PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0;
          h.tier = kTier(m.tier);
          h.anat = m.anat && typeof m.anat === "object" ? { c: !!m.anat.c, p: !!m.anat.p } : null;
          h.asset = /^[A-Za-z0-9_]{1,60}$/.test(String(m.asset)) ? String(m.asset) : "";
          h.rules = m.rules && typeof m.rules === "object" ? { toys: !!m.rules.toys, set: !!m.rules.set } : null;
          if (m.gear === "belt" || m.gear === "cage") h.gear = m.gear;
          h.deps = (Array.isArray(m.deps) ? m.deps : []).slice(0, DEPS_MAX).filter((d) => d && Number(d.mn)).map((d) => ({ mn: Number(d.mn), name: clip(d.name, 40) }));
          save();
          if (first) local("🔑 " + nameOf(from) + " is locked in. You " + (h.role === "dep" ? "can open it too" : "hold the key") + ".");
        } else {
          delete ST.kholds[from];
          save();
          local("🔓 " + nameOf(from) + "'s lock ended (" + clip(m.why || "opened", 40) + ").");
        }
        break;
      }
      case "kLost": {
        const h = ST.kholds[from];
        if (!h || !h.ok || h.role === "dep" || !rateOk(from, "kLost", 3e4)) return;
        kSend(from, "kRestore", { id: h.id, gear: h.gear, end: h.end || 0, pen: h.pen || 0, hideOk: !!h.hideOk, salt: h.pinSalt || "", ph: h.pinHash || "", tier: h.tier || "", asset: h.asset || "", deps: (h.deps || []).map((d) => ({ mn: d.mn, name: d.name })) });
        break;
      }
      case "kRestore": {
        if (from !== (Number(S.keyHolder) || 0) || ST.klock) return;
        const gear = m.gear === "cage" ? "cage" : m.gear === "belt" ? "belt" : null;
        if (!gear) return;
        const salt = /^[a-z0-9]{1,16}$/.test(String(m.salt)) ? String(m.salt) : "", ph = /^[a-z0-9]{1,16}$/.test(String(m.ph)) ? String(m.ph) : "";
        const tier = kTier(m.tier), asset = /^[A-Za-z0-9_]{1,60}$/.test(String(m.asset)) ? String(m.asset) : "";
        const opt = asset ? gearOptions(myAnat()).find((o) => o.asset === asset) : null;
        const end = Number(m.end) > now() ? Number(m.end) : 0;
        const deps = (Array.isArray(m.deps) ? m.deps : []).slice(0, DEPS_MAX).filter((d) => d && Number(d.mn) && Number(d.mn) !== me() && Number(d.mn) !== from).map((d) => ({ mn: Number(d.mn), name: clip(d.name, 40) }));
        const id2 = Number.isSafeInteger(Number(m.id)) && Number(m.id) > 0 ? Number(m.id) : 1e5 + Math.floor(Math.random() * 899999);
        const L2 = { id: id2, gear, group: "", asset: "", holder: from, holderName: nameOf(from), start: now(), end, deps, cmds: {}, pen: PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0, penAdded: 0, hideOk: !!m.hideOk, hide: false, pin: salt && ph ? { salt, h: ph } : null, pinBad: 0, pinLock: 0, log: [], out: false, tamper: 1, rules: { toys: false, set: false }, choice: opt ? { group: opt.group, asset: opt.asset } : null, lockId: tier };
        const why2 = equip(L2);
        if (why2) {
          kSend(from, "kState", { id: L2.id, state: "off", why: "it couldn't be put on" });
          local("Couldn't put your lock back: " + why2);
          break;
        }
        logE(L2, "Your lock was rebuilt from " + L2.holderName + "'s key after the saved data was lost");
        ST.klock = L2;
        reseal(L2);
        KL.seenSeal = true;
        ST.key = { start: L2.start, end: L2.end || L2.start + 7 * DAY, begs: 0, lastBeg: 0, notified: false, lock: true, open: !L2.end };
        save();
        tellState(L2);
        local("🔒 Your lock was put back from " + L2.holderName + "'s key. " + (L2.end ? "It opens in " + dur3(L2.end - now()) + "." : "Only " + L2.holderName + " can open it.") + " The safeword always opens it.");
        break;
      }
    }
    try {
      drawPhone();
    } catch (e) {
    }
  }
  function holdAnswer(mn, ok) {
    const r = ST.kreqs[mn];
    if (!r) return;
    delete ST.kreqs[mn];
    const ack = { id: r.id, ok: !!ok };
    if (ok) {
      const E = { id: r.id, name: r.name, gear: r.gear, start: now(), end: r.ms ? now() + r.ms : 0, seen: now(), pend: null, ok: false, role: r.role, pen: r.pen, hideOk: r.hideOk, hide: false, pin: "", pinSalt: "", pinHash: "", pinOn: false, log: [], deps: [] };
      if (r.pin && r.role === "holder") {
        const p = mkPin();
        E.pin = p.pin;
        E.pinSalt = p.salt;
        E.pinHash = p.h;
        ack.salt = p.salt;
        ack.ph = p.h;
      }
      KL.more = null;
      KL.showPin = null;
      ST.kholds[mn] = E;
    }
    kSend(mn, "kAck", ack);
    save();
  }
  function holdCmd(mn, t, ms) {
    const h = ST.kholds[mn];
    if (!h) return;
    h.opSeq = (Number(h.opSeq) || 0) + 1;
    h.pend = { t, ms: ms || 0, op: h.opSeq };
    h.pendAt = now();
    save();
    kSend(mn, t, { id: h.id, ms: ms || 0, op: h.opSeq });
    KL.info = t === "kOpen" ? "Sent the key to " + h.name + "." : (t === "kAdd" ? "Sent +" : "Sent -") + dur3(ms) + " to " + h.name + ".";
  }
  var klockHeld = (mn) => !!(ST.kholds && ST.kholds[mn]);
  function klockGiveKey(mn) {
    if (!klockHeld(mn)) return false;
    holdCmd(Number(mn), "kOpen", 0);
    return true;
  }
  function holdDo(mn, t, data2) {
    const h = ST.kholds[mn];
    if (h && h.role !== "dep") kSend(mn, t, Object.assign({ id: h.id }, data2 || {}));
  }
  function klockPeer(mn) {
    mn = Number(mn);
    if (!mn) return;
    const L = ST.klock;
    if (L && targets(L).includes(mn)) kSend(mn, "kState", Object.assign({ id: L.id }, stateMsg(L)));
    const h = ST.kholds[mn];
    if (h && h.pend) kSend(mn, h.pend.t, { id: h.id, ms: h.pend.ms || 0, op: h.pend.op });
  }
  function klockTick() {
    const t = now(), L = ST.klock;
    for (const [mn, r] of Object.entries(ST.kreqs)) if (t - r.at > 15 * MIN) delete ST.kreqs[mn];
    if (KL.asking && t - KL.asking.at > 3 * MIN) {
      KL.asking = null;
      local("No answer from your keyholder, so nothing was locked.");
    } else if (KL.asking && t - (KL.asking.sentAt || KL.asking.at) >= STATE_HEARTBEAT) {
      const A = KL.asking;
      if (kSend(A.mn, "kReq", Object.assign({ id: A.id }, A))) A.sentAt = t;
    }
    if (KL.dep && t - KL.dep.at > 3 * MIN) KL.dep = null;
    if (L) {
      const seal = ST.kseal;
      if (seal && seal.core && seal.id === L.id) {
        if (sealSig(sealCore(L)) !== sealSig(seal.core)) {
          restoreCore(L, seal.core);
          L.tamper = (L.tamper || 0) + 1;
          logE(L, "The saved lock settings were tampered with and restored");
          tell(L, "kEvt", { e: "seal" });
          local("🔒 Your lock settings were changed in the saved data and put back. " + L.holderName + " has been told.");
          reseal(L);
          save();
        }
      } else if (!seal || !seal.core) {
        if (!KL.seenSeal) {
          KL.seenSeal = true;
          reseal(L);
        }
      } else reseal(L);
      if (L.end && t >= L.end) release("timer");
      else if (t - (stateSentAt.get(L.id) || L.start) >= STATE_HEARTBEAT) tellState(L);
      else if (!worn2(L)) {
        if (!L.out && t - L.start > 3e4) {
          L.out = true;
          L.tamper = (L.tamper || 0) + 1;
          const add = penalize(L, "tamper");
          save();
          local("🔒 It came off" + (add ? ": +" + add + " min." : "."));
        }
        if (t - (L.fix || 0) > 8e3) {
          L.fix = t;
          const why2 = equip(L);
          if (t - (L.noteAt || 0) > MIN) {
            L.noteAt = t;
            local(why2 ? "🔒 Couldn't put the " + gname(L.gear) + " back on: " + why2 : "🔒 The lock held: your " + gname(L.gear) + " is back on.");
          }
        }
      } else if (L.out) {
        L.out = false;
        save();
      }
    } else {
      const kh = Number(S.keyHolder) || 0;
      if (kh && wornLockCrafts().length && t - KL.relaxedAt > 2 * MIN && t - KL.lostAt > 2 * MIN) {
        KL.lostAt = t;
        kSend(kh, "kLost", {});
      }
    }
    for (const [mn, h] of Object.entries(ST.kholds)) if (!h.ok && t - h.start > 5 * MIN) delete ST.kholds[mn];
    for (const [mn, h] of Object.entries(ST.kholds)) if (h.pend && t - (h.pendAt || 0) > 3e4) {
      h.pendAt = t;
      kSend(Number(mn), h.pend.t, { id: h.id, ms: h.pend.ms || 0, op: h.pend.op });
    }
    for (const [mn, h] of Object.entries(ST.kholds)) if (h.ok && !h.silentNoted && h.seen && t - h.seen > 3 * MIN) {
      h.silentNoted = true;
      local("🔑 " + h.name + " hasn't checked in for a while — their lock may have been opened or the data changed.");
      save();
    }
    const sig = (L ? Math.floor(((L.end || 0) - t) / MIN) + "|" + worn2(L) + "|" + (L.log || []).length + "|" + !!L.hide + "|" + (L.deps || []).length + "|" + Math.floor(((L.pinLock || 0) - t) / 3e4) : "-") + "|" + Object.keys(ST.kreqs).length + "|" + Object.values(ST.kholds).map((h) => Math.floor(((h.end || 0) - t) / MIN) + String(!!h.pend) + (h.log || []).length + !!h.hide + (h.deps || []).length).join(",") + "|" + !!KL.asking;
    const ch = sig !== KL.sig;
    KL.sig = sig;
    return ch;
  }
  var klockBadge = () => Object.keys(ST.kreqs).length;
  var klockLine = () => {
    const L = ST.klock;
    return !L ? "" : L.end && !L.hide ? "Locked, " + dur3(Math.max(0, L.end - now())) + " left" : L.end ? "Locked, time hidden" : "Locked, no time";
  };
  function klockClick(d) {
    const a2 = d.kl, s = sel();
    if (a2 === "pad") {
      KL.info = "";
      const x = tierOf(d.id);
      if (!d.id) s.tier = "";
      else if (x && !owned(x.id)) KL.info = "You don't own a " + x.name + " yet. Get one in the Playmate Locks app.";
      else if (x) {
        s.tier = x.id;
        Object.assign(s, x.t);
      }
    } else if (a2 === "gear") s.gear = d.g === "cage" ? "cage" : "belt";
    else if (a2 === "time") s.ms = Number(d.ms) || 0;
    else if (a2 === "holder") s.holder = Number(d.mn) || 0;
    else if (a2 === "pen") s.pen = PENS.some(([, v]) => v === Number(d.m)) ? Number(d.m) : 0;
    else if (a2 === "hideok") s.hideOk = !s.hideOk;
    else if (a2 === "pinon") s.pin = !s.pin;
    else if (a2 === "psave") {
      KL.info = "";
      const el = document.getElementById("pm-kl-psave");
      const nm2 = el ? String(el.value || "").trim().slice(0, 40) : "";
      if (!nm2) KL.info = "Give the preset a name first.";
      else {
        const list = S.kpresets || (S.kpresets = []);
        if (list.length >= 8) KL.info = "Eight presets is the max — delete one first.";
        else {
          list.push({ name: nm2, gear: s.gear, ms: s.ms, pen: s.pen, hideOk: s.hideOk, pin: s.pin, tier: s.tier });
          save();
          KL.info = "Saved the preset “" + nm2 + "”.";
        }
      }
    } else if (a2 === "pload") {
      const p = (S.kpresets || [])[Number(d.i)];
      if (p) {
        KL.info = "";
        s.gear = p.gear === "cage" ? "cage" : "belt";
        s.ms = Math.min(Math.max(0, Number(p.ms) || 0), 40 * 864e5);
        s.pen = PENS.some(([, v]) => v === Number(p.pen)) ? Number(p.pen) : 0;
        s.hideOk = !!p.hideOk;
        s.pin = !!p.pin;
        const pt = p.tier || "";
        if (!pt || owned(pt)) s.tier = pt;
      }
    } else if (a2 === "pdel") {
      const list = S.kpresets || [];
      const i = Number(d.i);
      if (list[i]) {
        list.splice(i, 1);
        save();
        KL.info = "";
      }
    } else if (a2 === "ask") {
      KL.info = "";
      if (!s.holder) KL.info = "Pick a keyholder first.";
      else KL.confirm = true;
    } else if (a2 === "cancel") {
      KL.confirm = false;
      KL.asking = null;
    } else if (a2 === "yes") {
      KL.confirm = false;
      KL.info = askLock();
    } else if (a2 === "accept") holdAnswer(Number(d.mn), true);
    else if (a2 === "decline") holdAnswer(Number(d.mn), false);
    else if (a2 === "give") {
      const k = d.mn;
      if (KL.hconf[k] && now() < KL.hconf[k]) {
        KL.hconf[k] = 0;
        holdCmd(Number(k), "kOpen", 0);
      } else KL.hconf[k] = now() + 5e3;
    } else if (a2 === "add") holdCmd(Number(d.mn), "kAdd", Number(d.ms) || HOUR);
    else if (a2 === "sub") holdCmd(Number(d.mn), "kSub", Number(d.ms) || HOUR);
    else if (a2 === "hide") {
      const h = ST.kholds[Number(d.mn)];
      if (h) {
        h.hide = !h.hide;
        save();
        holdDo(Number(d.mn), "kHide", { on: h.hide });
      }
    } else if (a2 === "more") KL.more = KL.more === d.mn ? null : d.mn;
    else if (a2 === "dep") holdDo(Number(d.mn), "kDeputy", { mn: Number(d.who), on: d.on === "1" });
    else if (a2 === "newcode") {
      const h = ST.kholds[Number(d.mn)];
      if (h && h.pinOn && h.role !== "dep") {
        const p = mkPin();
        h.pin = p.pin;
        h.pinSalt = p.salt;
        h.pinHash = p.h;
        save();
        holdDo(Number(d.mn), "kPin", { salt: p.salt, h: p.h });
        KL.showPin = d.mn;
      }
    } else if (a2 === "showpin") KL.showPin = KL.showPin === d.mn ? null : d.mn;
    else if (a2 === "gearpick") {
      const h = ST.kholds[Number(d.mn)];
      if (h && h.role !== "dep") {
        KL.info = "Sent to " + h.name + ".";
        holdDo(Number(d.mn), "kGear", { group: String(d.g), asset: String(d.a) });
      }
    } else if (a2 === "rule") {
      const h = ST.kholds[Number(d.mn)];
      if (h && h.role !== "dep" && h.rules && (d.r === "toys" || d.r === "set")) {
        h.rules = Object.assign({}, h.rules, { [d.r]: !h.rules[d.r] });
        save();
        holdDo(Number(d.mn), "kRule", h.rules);
      }
    } else if (a2 === "forget") {
      delete ST.kholds[Number(d.mn)];
      save();
    } else if (a2 === "code") {
      const el = document.getElementById("pm-kl-pin");
      KL.info = tryPin(el ? el.value : "");
    } else if (a2 === "safeword") {
      if (now() < KL.sw) {
        KL.sw = 0;
        klockSafeword();
      } else KL.sw = now() + 5e3;
    }
    drawPhone();
  }
  var when = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  var logHtml2 = (log2, n) => log2 && log2.length ? `<div class="ky-note" style="margin-top:6px">${log2.slice(-n).reverse().map((e) => esc(when(e.t) + "  " + e.s)).join("<br>")}</div>` : "";
  function holdExtras(mn, h) {
    if (!h.anat || !h.rules) return `<div>Chastity and rules: ${esc(h.name)} needs Playmates 0.26 or newer.</div>`;
    const opts = gearOptions(h.anat), cur = h.asset ? opts.find((o) => o.asset === h.asset) : null;
    const body = h.anat.c && h.anat.p ? "cock and pussy" : h.anat.c ? "cock" : "pussy";
    const pick2 = opts.length ? opts.map((o) => `<button data-kl="gearpick" data-mn="${mn}" data-g="${esc(o.group)}" data-a="${esc(o.asset)}" class="${o.asset === h.asset ? "" : "dim"}" aria-pressed="${o.asset === h.asset}">${esc(o.label)}</button>`).join("") : "<span>No chastity items found in this game.</span>";
    const rule = (r, on, off) => `<button data-kl="rule" data-mn="${mn}" data-r="${r}" class="${h.rules[r] ? "dim" : ""}" aria-pressed="${!h.rules[r]}">${h.rules[r] ? on : off}</button>`;
    return `<div style="margin-top:4px">Chastity (${esc(body)}): <b>${esc(cur ? cur.label : h.asset ? assetLabel("", h.asset) : gname(h.gear))}</b></div><div>${pick2}</div>
    <div style="margin-top:4px">While locked</div><div>${rule("toys", "Own toys: allowed", "Own toys: not allowed")}${rule("set", "Settings: open", "Settings: locked")}</div>`;
  }
  function klockBody() {
    const L = ST.klock, t = now(), out = [], room2 = [...peers.keys()].filter((mn) => charOf(mn));
    for (const [mn, r] of Object.entries(ST.kreqs)) {
      const terms = r.role === "dep" ? "" : (r.pen ? " Each removal or wrong code adds " + r.pen + " min." : "") + (r.hideOk ? " You may hide the time." : "") + (r.pin ? " It also opens with a code you'll get." : "");
      out.push(`<div class="rc-s"><h4>${esc(r.name)} ${r.role === "dep" ? "asks you to be able to open their lock too" : "asks you to hold their key"}</h4><div class="ky-note">A ${esc(gname(r.gear))}, ${r.ms ? esc(dur3(r.ms)) : "no time set, so only you can open it"}.${esc(terms)} You can open it any time from this app.</div><button data-kl="accept" data-mn="${mn}">Accept</button><button class="red" data-kl="decline" data-mn="${mn}">Decline</button></div>`);
    }
    const holds2 = Object.entries(ST.kholds);
    if (holds2.length) out.push(`<div class="rc-s"><h4>Keys you hold</h4>${holds2.map(([mn, h]) => {
      const main = h.role !== "dep", more2 = KL.more === mn;
      const tm = h.hide && !main ? "hidden" : h.end ? esc(dur3(Math.max(0, h.end - t))) + " left" : "no time set";
      const subs = h.end ? `<button data-kl="sub" data-mn="${mn}" data-ms="${HOUR}">-1 h</button><button data-kl="sub" data-mn="${mn}" data-ms="${6 * HOUR}">-6 h</button>` : "";
      const adds = (h.deps || []).map((x) => `<span class="ky-note">${esc(x.name)}${main ? ` <button class="dim" data-kl="dep" data-mn="${mn}" data-who="${x.mn}" data-on="0">Remove</button>` : ""}</span>`).join(" ");
      const cand = room2.filter((c) => c !== Number(mn) && !(h.deps || []).some((x) => x.mn === c));
      const detail = more2 ? `<div class="ky-note" style="margin-top:6px">${main && h.hideOk ? `<button data-kl="hide" data-mn="${mn}">${h.hide ? "Show their time" : "Hide their time"}</button>` : ""}${main && h.pinOn ? `<button data-kl="showpin" data-mn="${mn}">${KL.showPin === mn ? "Hide code" : "Show code"}</button><button data-kl="newcode" data-mn="${mn}">New code</button>${KL.showPin === mn ? `<b> ${esc(h.pin || "")}</b>` : ""}` : ""}
      ${h.pen ? `<div>Penalty: ${h.pen} min per removal or wrong code.</div>` : ""}${main ? holdExtras(mn, h) : ""}${main ? `<div>Others who can open it: ${adds || "none"}</div>${(h.deps || []).length < DEPS_MAX && cand.length ? cand.map((c) => `<button class="dim" data-kl="dep" data-mn="${mn}" data-who="${c}" data-on="1">+ ${esc(nameOf(c))}</button>`).join("") : ""}` : ""}${logHtml2(h.log, 6)}</div>` : "";
      return `<div style="margin:6px 0"><b>${esc(h.name)}</b> <span class="ky-note">${esc(gname(h.gear))}, ${tm}${main ? "" : ", you can open it too"}${h.pend ? ", waiting for it to arrive" : ""}${h.silentNoted ? ", no check-in for a while" : ""}</span><div><button data-kl="give" data-mn="${mn}">${KL.hconf[mn] && t < KL.hconf[mn] ? "Tap again to give the key" : "Give the key"}</button><button data-kl="add" data-mn="${mn}" data-ms="${HOUR}">+1 h</button><button data-kl="add" data-mn="${mn}" data-ms="${6 * HOUR}">+6 h</button><button data-kl="add" data-mn="${mn}" data-ms="${DAY}">+1 day</button>${subs}<button class="dim" data-kl="more" data-mn="${mn}">${more2 ? "Less" : "More"}</button>${h.pend ? `<button class="dim" data-kl="forget" data-mn="${mn}">Forget</button>` : ""}</div>${detail}</div>`;
    }).join("")}</div>`);
    if (L) {
      const frac = L.end ? clamp((t - L.start) / (L.end - L.start), 0, 1) : 0, worn0 = worn2(L), names2 = [L.holderName].concat((L.deps || []).map((d) => d.name));
      const timeLine = L.end ? L.hide ? `<div class="ky-note">The time is hidden by ${esc(L.holderName)}. It opens when the time is up, or when ${esc(L.holderName)} gives you the key.</div>` : `<div class="ky-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><i style="width:${Math.round(frac * 100)}%"></i></div><div class="ky-note">${esc(left(L))} left, or when ${esc(L.holderName)} gives you the key.</div>` : `<div class="ky-note">No time set. Only ${esc(L.holderName)} can open it.</div>`;
      const pinBox = L.pin ? `<div class="ky-note" style="margin-top:6px">${t < (L.pinLock || 0) ? "Locked out of the code for " + esc(dur3(L.pinLock - t)) + "." : "It also opens with the six-digit code " + esc(L.holderName) + " holds."}</div><div><input id="pm-kl-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Code" aria-label="Six-digit code"><button data-kl="code">Open</button></div>` : "";
      out.unshift(`<div class="rc-s"><h4>Locked in</h4><div class="ky-big">${esc(L.asset ? assetLabel(L.group, L.asset) : gname(L.gear))}</div>${timeLine}<div class="ky-note">It won't come off any other way${worn0 ? "" : " (it's coming back on)"}. ${esc(names2.length > 1 ? names2.join(", ") + " hold the key" : L.holderName + " holds the key")}.${L.pen ? " A removal or wrong code adds " + L.pen + " min" + (L.penAdded || 0 ? " (+" + Math.round(L.penAdded / MIN) + " so far)" : "") + "." : ""}</div><div class="ky-note" style="margin-top:4px">${esc(L.holderName)} picks your chastity. Your own toys: ${L.rules && L.rules.toys ? "allowed" : "not allowed"}. Key, remote and real-toy settings: ${L.rules && L.rules.set ? "open" : "locked"}.</div>${pinBox}${KL.info ? `<div class="ky-info" role="status">${esc(KL.info)}</div>` : ""}${logHtml2(L.log, 5)}<button class="red" data-kl="safeword">${t < KL.sw ? "Tap again: safeword, open the lock" : "Safeword: open the lock"}</button></div>`);
      return { html: out.join(""), locked: true };
    }
    const s = sel(), a2 = anatomy(P()), gears = [a2.pussy || !a2.cock ? "belt" : null, a2.cock ? "cage" : null].filter(Boolean), who2 = s.holder && !room2.includes(s.holder) ? 0 : s.holder;
    const termsTxt = (s.pen ? " Each removal or wrong code adds " + s.pen + " min." : "") + (s.hideOk ? " " + nameOf(who2) + " may hide the time." : "") + (s.pin ? " It also opens with a code only " + nameOf(who2) + " has." : "");
    const pres = S.kpresets || [];
    let form;
    if (KL.asking) form = `<div class="rc-s"><h4>Waiting for ${esc(nameOf(KL.asking.mn))}</h4><div class="ky-note">They have to accept before anything is locked.</div><button data-kl="cancel">Cancel</button></div>`;
    else if (KL.confirm) form = `<div class="rc-s"><h4>Lock yourself in?</h4><div class="ky-note">A ${esc(gname(s.gear))} will go on and a padlock will lock it, ${s.ms ? "for " + esc(dur3(s.ms)) : "with <b>no time set</b>"}.${esc(termsTxt)} ${esc(nameOf(who2))} has to accept first. After that it only comes off when ${s.ms ? "the time is up or " : ""}${esc(nameOf(who2))} gives you the key. While locked, ${esc(nameOf(who2))} can change which chastity you wear and decides whether you may play with your own toys, and your key, remote and real-toy settings are locked. The safeword always opens it.</div><button class="red" data-kl="yes">Yes, lock me in</button><button data-kl="cancel">Cancel</button></div>`;
    else form = `<div class="rc-s"><h4>Lock yourself in</h4><div class="ky-note">A real ${esc(gears.map(gname).join(" or "))} in the game that only comes off when the time is up or your keyholder gives you the key.</div>
    <div class="ky-note" style="margin-top:6px">Lock</div><button data-kl="pad" data-id="" class="${s.tier ? "dim" : ""}" title="The free basic lock">Plain</button>${TIERS.map((x) => `<button data-kl="pad" data-id="${x.id}" title="${esc(x.blurb)}" class="${s.tier === x.id ? "" : "dim"}">${esc(x.name)}${owned(x.id) ? " ×" + have(x.id) : " 🔒"}</button>`).join("")}<div class="ky-note">${esc(s.tier ? tierOf(s.tier).blurb : "The free basic lock: you set the terms below.")}</div>
    ${gears.length > 1 ? `<div class="ky-note" style="margin-top:6px">Wear</div>${gears.map((g2) => `<button data-kl="gear" data-g="${g2}" class="${s.gear === g2 ? "" : "dim"}">${esc(gname(g2))}</button>`).join("")}` : ""}
    <div class="ky-note" style="margin-top:6px">For how long</div>${PRESETS2.map(([l, ms]) => `<button data-kl="time" data-ms="${ms}" class="${s.ms === ms ? "" : "dim"}">${l}</button>`).join("")}
    <div class="ky-note" style="margin-top:6px">Time added each time it comes off or a wrong code is tried</div>${PENS.map(([l, v]) => `<button data-kl="pen" data-m="${v}" class="${s.pen === v ? "" : "dim"}">${l}</button>`).join("")}
    <div class="ky-note" style="margin-top:6px">Extras</div><button data-kl="hideok" class="${s.hideOk ? "" : "dim"}">Keyholder may hide the time: ${s.hideOk ? "on" : "off"}</button><button data-kl="pinon" class="${s.pin ? "" : "dim"}">Opens with a code too: ${s.pin ? "on" : "off"}</button>
    <div class="ky-note" style="margin-top:6px">Presets</div>${pres.length ? pres.map((p, i) => `<button data-kl="pload" data-i="${i}" title="Fill the form with this preset">${esc(p.name)}</button><button class="dim" data-kl="pdel" data-i="${i}" title="Delete this preset" aria-label="Delete ${esc(p.name)}">✕</button>`).join("") : `<span class="ky-note">None saved. Set the terms above, give them a name, and save.</span>`}<div style="margin-top:4px"><input id="pm-kl-psave" maxlength="40" autocomplete="off" placeholder="Preset name" aria-label="Preset name"><button data-kl="psave">Save these as a preset</button></div>
    <div class="ky-note" style="margin-top:6px">Keyholder (here in the room, running Playmates)</div>${room2.length ? room2.map((mn) => `<button data-kl="holder" data-mn="${mn}" class="${who2 === mn ? "" : "dim"}">${esc(nameOf(mn))}</button>`).join("") : `<div class="ky-note">Nobody here is running Playmates.</div>`}
    <div style="margin-top:8px"><button data-kl="ask" ${who2 ? "" : "disabled"}>Lock me in…</button></div></div>`;
    if (!KL.confirm && who2 !== s.holder) s.holder = who2;
    if (KL.confirm && !who2) KL.confirm = false;
    out.unshift(form + (KL.info ? `<div class="ky-info">${esc(KL.info)}</div>` : ""));
    return { html: out.join(""), locked: false };
  }
  function klockAlert(e) {
    const L = ST.klock;
    if (!L || !EVT[e]) return 0;
    logE(L, "I " + EVT[e]);
    save();
    tell(L, "kEvt", { e });
    return targets(L).length;
  }

  // src/game/42-lock-screen.js
  var LS = { f: null, tab: "overview", draft: null, conf: 0, key: "", dis: "", anim: false };
  var ROLE_OPTS = [["", "Nobody by role"], ["anyone", "Anyone running Playmates"], ["friend", "Friends and closer"], ["whitelist", "Whitelisted people and closer"], ["family", "Family and closer"], ["lover", "Lovers and closer"], ["owner", "Only my owner"]];
  var PEN_OPTS = [[0, "No penalty"], [5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"]];
  var HRS = [[0, "No timer"], [1, "1 hour"], [2, "2 hours"], [4, "4 hours"], [8, "8 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"], [168, "7 days"]];
  var TABS2 = [["overview", "Overview", "🔒"], ["access", "Keyholders", "👥"], ["code", "Code", "🔢"], ["timer", "Lock & timer", "⏳"], ["protection", "Protection", "🛡️"], ["setup", "Setup", "⌛"], ["history", "History", "▤"], ["note", "Note", "📝"]];
  var CSS6 = `#pm-lockbox{--bg:#14060d;--card:#240d18;--row:#31111f;--ink:#fff0f4;--dim:#c799a8;--line:#57283b;--accent:#ff6f91;--gold:#f0c674;position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;color:var(--ink);font:15px/1.5 'Outfit','Hanken Grotesk',system-ui,sans-serif;background:#000b;backdrop-filter:blur(3px)}
#pm-lockbox *{box-sizing:border-box}
#pm-lockbox .ls-shell{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);grid-template-rows:minmax(0,1fr);gap:24px;width:min(880px,96vw);height:min(660px,94vh);overflow:hidden;padding:24px;border-radius:36px;background:var(--card);box-shadow:0 30px 80px #000c,0 0 0 1px #ff6f9144}
#pm-lockbox .ls-side{display:flex;flex-direction:column;align-items:center;text-align:center;overflow:auto;min-height:0}
#pm-lockbox .ls-name{font-size:25px;line-height:1.2}#pm-lockbox small{color:var(--dim);font-size:13px}
#pm-lockbox .ls-dial{flex:none;width:220px;height:220px;margin:18px 0 12px;border-radius:50%;border:9px solid var(--accent);display:grid;place-items:center;box-shadow:0 0 40px -12px var(--accent),inset 0 0 40px -18px var(--accent)}
#pm-lockbox .ls-dial img{width:125px;height:125px;object-fit:contain;animation:lb-breathe 4s ease-in-out infinite}
#pm-lockbox .ls-time{font-size:32px;font-weight:700;font-variant-numeric:tabular-nums}
#pm-lockbox .ls-act{width:100%;margin-top:12px}#pm-lockbox .ls-act .lb-c{border:0}
#pm-lockbox .ls-main{overflow:auto;min-height:0;padding:44px 2px 2px}
#pm-lockbox .ls-sec{background:var(--row);border-radius:20px;margin-bottom:10px}
#pm-lockbox .ls-nav>button{all:unset;display:flex;justify-content:space-between;align-items:center;width:100%;min-height:52px;padding:0 18px;border-radius:20px;cursor:pointer;font-weight:600;box-sizing:border-box}
#pm-lockbox .ls-nav>button i{font-style:normal;font-size:20px;color:var(--accent)}
#pm-lockbox .ls-body{padding:0 18px 14px}#pm-lockbox .ls-body.in{animation:lb-in .35s cubic-bezier(.2,.9,.3,1.2)}
#pm-lockbox .ls-x{position:absolute;top:16px;right:20px;z-index:1;width:36px;height:36px;border-radius:50%;border:0;background:var(--row);color:var(--ink);cursor:pointer}
#pm-lockbox .lb-h{margin:12px 0 2px;font-weight:600;color:var(--accent)}#pm-lockbox .lb-h:empty{margin:6px 0 0}
#pm-lockbox .lb-r{display:flex;gap:14px;align-items:center;justify-content:space-between;min-height:42px;padding:8px 0;border-top:1px solid var(--line)}#pm-lockbox .lb-r:first-child{border-top:0}
#pm-lockbox .lb-r .k{color:var(--dim)}#pm-lockbox .lb-r .v{text-align:right;min-width:0}#pm-lockbox .lb-r.col{display:block}#pm-lockbox .lb-sub{color:var(--dim);font-size:13px}
#pm-lockbox .yes{color:#a8e0b8;font-weight:700}#pm-lockbox .no{color:var(--dim)}
#pm-lockbox input,#pm-lockbox select{max-width:100%;min-width:130px;padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:inherit}
#pm-lockbox .lb-r.col input{width:100%;margin-top:6px}#pm-lockbox input[type=checkbox]{min-width:0;width:22px;height:22px;accent-color:var(--accent)}
#pm-lockbox .lb-c>button,#pm-lockbox .lb-r.col button{font:inherit;cursor:pointer;margin:6px 6px 0 0;min-height:40px;padding:0 16px;border-radius:99px;border:1px solid var(--line);background:var(--bg);color:var(--ink);transition:transform .2s}
#pm-lockbox button:active:not(:disabled){transform:scale(.96)}
#pm-lockbox .lb-c>.lb-btn{display:block;width:100%;margin:6px 0 0;min-height:52px;font-weight:600}
#pm-lockbox .lb-c>.lb-btn.save{border:0;background:var(--accent);color:#1a0710}
#pm-lockbox .lb-c>.lb-btn.red{border-color:var(--accent);background:linear-gradient(90deg,#d93f6b,#d93f6b) left/100% 100% no-repeat,var(--bg);animation:lb-drain 5s linear forwards}
#pm-lockbox .lb-toast{margin:0 0 10px;padding:11px 14px;border-radius:14px;border:1px solid var(--accent)}
#pm-lockbox .lb-code{font:700 17px ui-monospace,monospace;letter-spacing:.12em}
#pm-lockbox button:focus-visible,#pm-lockbox input:focus-visible,#pm-lockbox select:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@keyframes lb-breathe{50%{transform:scale(1.07)}}@keyframes lb-in{from{opacity:0;transform:translateY(-8px)}}@keyframes lb-drain{to{background-size:0 100%}}
@media (max-width:760px){#pm-lockbox .ls-shell{display:block;overflow:auto;width:100%;height:100%;border-radius:0;padding:18px}#pm-lockbox .ls-side,#pm-lockbox .ls-main{overflow:visible}#pm-lockbox .ls-main{padding-top:16px}#pm-lockbox .ls-dial{width:170px;height:170px}#pm-lockbox .ls-dial img{width:95px;height:95px}}
@media (prefers-reduced-motion:reduce){#pm-lockbox *{animation:none!important;transition:none!important}}`;
  var fkey = (f) => f.mn + ":" + f.g;
  var clock2 = (ms) => {
    const t = Math.ceil(ms / 1e3);
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  };
  var itemName = (f) => f.it.Asset && (f.it.Asset.Description || f.it.Asset.Name) || "item";
  function openLockScreen(f) {
    LS.f = f;
    LS.tab = "overview";
    LS.draft = null;
    LS.conf = 0;
    LS.key = "";
    LS.dis = "";
    LI.msg = "";
    LI.shown++;
    const doc = W.document;
    if (!doc.getElementById("pm-lockbox-style")) {
      const st = doc.createElement("style");
      st.id = "pm-lockbox-style";
      st.textContent = CSS6;
      doc.head.appendChild(st);
    }
    let el = doc.getElementById("pm-lockbox");
    if (!el) {
      el = doc.createElement("div");
      el.id = "pm-lockbox";
      wire(el);
      doc.body.appendChild(el);
    }
    render2();
  }
  function closeLockScreen(fromFallback) {
    const f = LS.f;
    LS.f = null;
    LS.draft = null;
    if (f && fromFallback) LS.dis = fkey(f);
    const el = W.document.getElementById("pm-lockbox");
    if (el) el.remove();
    if (f && focusNow() && typeof W.DialogLeaveFocusItem === "function") {
      LS.dis = fkey(f);
      try {
        W.DialogLeaveFocusItem();
      } catch (e) {
        warn("leave focus:", e);
      }
    }
  }
  var tabsFor = (t) => TABS2.filter(([id]) => id === "overview" || id === "access" && (tierHas(t, "roles") || tierHas(t, "holders") || tierHas(t, "sole")) || id === "code" && tierHas(t, "code") || id === "timer" && tierHas(t, "timer") || id === "protection" && tierHas(t, "guard") || id === "setup" && tierHas(t, "setup") || id === "history" && tierHas(t, "log") || id === "note" && tierHas(t, "note"));
  function draftOf(f, w) {
    if (!LS.draft) {
      const s = w.s;
      const fresh4 = w.self && !(ST.plocks && ST.plocks[pkey(f.mn, f.g)]);
      LS.draft = { note: s.note, roleMin: s.roleMin, nums: s.nums.join(", "), ctype: s.ctype || "pin", newCode: "", clearCode: false, pen: s.pen, hrs: null, hide: s.hide, hideSettings: s.hideSettings, guard: fresh4 || !s.lockName && !s.guardName ? true : s.guard, tamperPenalty: s.tamperPenalty, tamperAlert: s.tamperAlert };
    }
    return LS.draft;
  }
  var card = (rows) => `<div class="lb-c">${rows}</div>`;
  var head = (t) => `<div class="lb-h">${t}</div>`;
  var kv = (k, v, cls) => `<div class="lb-r${cls ? " " + cls : ""}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  var ctl = (k, control, hint2) => `<div class="lb-r"><span class="k">${k}${hint2 ? `<div class="lb-sub">${hint2}</div>` : ""}</span><span class="v">${control}</span></div>`;
  var roleText = (w) => w.s.roleMin ? esc(ROLE_NAME[w.s.roleMin] || w.s.roleMin) + (w.s.roleMin === "anyone" ? "" : " and closer") : "Only the placer";
  var nm = (n) => esc(nameOf(n) || "#" + n);
  function overview(f, w) {
    const sure = now() < LS.conf, name = f.C.Name || nameOf(f.C.MemberNumber), L = ST.klock, t = w.tier, s = w.s;
    const hasTimer = tierHas(t, "timer"), hasCode = tierHas(t, "code");
    let rows = kv("Placed by", w.placer ? nm(w.placer) + " (" + w.placer + ")" : "Unknown") + kv("Lock", esc(f.lock.desc));
    if (tierHas(t, "roles")) rows += kv("Role with the key", roleText(w));
    const hidden = tierHas(t, "hidden") && s.hideSettings && w.self && !w.manage;
    if (hidden) rows = kv("Placed by", w.placer ? nm(w.placer) + " (" + w.placer + ")" : "Unknown") + kv("Lock", esc(f.lock.desc)) + kv("Settings", "Hidden by the placer");
    if (!hidden && tierHas(t, "holders") && s.nums.length) rows += kv("Keyholders", s.nums.map((n) => "#" + n).join(", "));
    if (!hidden && hasTimer) rows += kv("Unlock time", s.hide && w.self && !w.manage ? "Hidden" : s.end ? left2(Math.max(0, s.end - now())) + " left" : "No timer");
    if (!hidden && hasCode) rows += kv("Combination", s.hasCode ? s.ctype === "pw" ? "Password" : "6-digit PIN" : "None") + (s.hasCode && s.pen ? kv("Penalty", "A wrong try adds " + s.pen + " min") : "");
    if (w.self && L && !w.viaKey) rows += kv("Key held by", esc(L.holderName || "Your keyholder") + " (Key app)");
    let h = head("Status") + card(rows);
    let ways = kv("With the key", w.key || w.byRole ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', w.key || w.byRole ? "" : "dim");
    if (hasTimer) ways += kv("When the timer ends", s.end ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', s.end ? "" : "dim");
    if (hasCode) ways += kv("With the combination", s.hasCode ? '<span class="yes">✓</span>' : '<span class="no">✕</span>', s.hasCode ? "" : "dim");
    if (!hidden) h += head("Ways to unlock") + card(ways);
    if (s.note) h += head("Note") + card(`<div class="lb-r col">“${esc(s.note)}”</div>`);
    let act3 = "";
    if (w.key) act3 += `<button class="lb-btn ${sure ? "red" : ""}" data-lb="open">${sure ? "Tap again to unlock" : "Unlock"}</button>`;
    else if (w.byRole) act3 += `<button class="lb-btn ${sure ? "red" : ""}" data-lb="open">${sure ? "Tap again to ask" : "Ask to unlock"}</button><div class="lb-r col"><span class="lb-sub">${esc(name)}'s game checks whether you're close enough.</span></div>`;
    if (w.byCode && !w.key && !(w.self && w.isPlacer)) act3 += `<div class="lb-r col"><span class="k">${s.ctype === "pw" ? "Password" : "6-digit PIN"}</span><input id="lb-code" autocomplete="off" maxlength="32" placeholder="${s.ctype === "pw" ? "the password" : "000000"}"></div><button class="lb-btn" data-lb="opencode">Unlock with the code</button>`;
    if (!act3) act3 = `<div class="lb-r col">${w.self ? "You're locked out. Only someone the settings give a key to can open it. The safeword (/pm safeword) always frees you." : "You don't hold the key to this one."}</div>`;
    return h + head("Unlock") + card(act3);
  }
  function plPresetsRow() {
    const list = S.plpresets || [];
    return head("Presets") + card((list.length ? list.map((p, i) => `<button data-lb="plapply" data-i="${i}" title="Fill the settings with this preset">${esc(p.name)}</button><button class="dim" data-lb="pldel" data-i="${i}" title="Delete this preset" aria-label="Delete ${esc(p.name)}">✕</button>`).join("") : `<div class="lb-r col"><span class="lb-sub">None saved yet. Fill in the settings, give them a name, and save them as a preset.</span></div>`) + `<div class="lb-r col"><span class="k">Save what's filled in as a preset</span><input id="lb-presave" maxlength="40" placeholder="Preset name" autocomplete="off"><button data-lb="plpsave">Save preset</button></div>`);
  }
  function editable(f, w, what) {
    w = Object.assign({}, w, { isPlacer: true });
    const d = draftOf(f, w), t = w.tier, k = pkey(f.mn, f.g), pl = ST.plcodes && ST.plcodes[k] || "";
    const sel2 = (key, opts, cur) => `<select data-d="${key}">${opts.map(([v, n]) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${n}</option>`).join("")}</select>`;
    let h = "";
    const presets = ["access", "code", "timer", "protection", "note"].includes(what) ? plPresetsRow() : "";
    if (what === "access") {
      if (tierHas(t, "sole")) h += head("Sole key") + card(ctl("Who may open it", "Only the person who placed it and the wearer's owner") + '<div class="lb-r col">If the placer is not on the wearer’s whitelist, the wearer must accept when the placer asks to open it.</div>');
      if (tierHas(t, "roles")) h += head("Role with the key") + card(ctl("Who may open it", sel2("roleMin", ROLE_OPTS, d.roleMin))) + `<div class="lb-sub" style="margin:6px 4px 0">The wearer's game checks how close they are to the wearer: friend, whitelist, family, lover, then owner.</div>`;
      if (tierHas(t, "holders")) h += head("Keyholders") + card(`<div class="lb-r col"><span class="k">Member numbers who also hold the key (commas, up to 10)</span><input data-d="nums" value="${esc(d.nums)}" placeholder="12345, 67890"></div>`);
    } else if (what === "code") {
      h += head("Combination") + card(ctl("Kind of code", sel2("ctype", [["pin", "6-digit PIN"], ["pw", "Password (6 to 32 characters)"]], d.ctype)) + `<div class="lb-r col"><span class="k">${w.s.hasCode ? "A new code (leave empty to keep the current one)" : "The code"}</span><input data-d="newCode" autocomplete="off" maxlength="32" value="${esc(d.newCode)}"></div>` + (w.s.hasCode ? `<div class="lb-r col">Current code: ${pl ? `<span class="lb-code">${esc(pl)}</span>` : "set earlier (only you can see it, on the game where you set it)"}</div>` + ctl("Remove the code", `<input type="checkbox" data-d="clearCode"${d.clearCode ? " checked" : ""}>`) : ""));
      h += head("Penalty") + card(ctl("Penalty time after a wrong try", sel2("pen", PEN_OPTS, d.pen)));
    } else if (what === "timer") {
      h += head("Timer") + card(ctl("Counted from when you save", sel2("hrs", [["", "Keep it as it is" + (w.s.end ? " (" + left2(Math.max(0, w.s.end - now())) + " left)" : "")]].concat(HRS), d.hrs === null ? "" : d.hrs)) + (tierHas(t, "retime") ? ctl("Hide the timer from the wearer", `<input type="checkbox" data-d="hide"${d.hide ? " checked" : ""}>`) : "") + (tierHas(t, "hidden") ? ctl("Hide lock settings from the wearer", `<input type="checkbox" data-d="hideSettings"${d.hideSettings ? " checked" : ""}>`) : ""));
    } else if (what === "protection") {
      h += head("Anti-removal") + card((w.isPlacer ? ctl("Restore the lock if it is removed", `<input type="checkbox" data-d="guard"${d.guard ? " checked" : ""}>`) : kv("Restore if removed", d.guard ? "Enabled" : "Disabled")) + '<div class="lb-r col"><span class="lb-sub">The wearer’s Playmates client checks the lock and puts it back if it disappears. This is best-effort client-side protection; the safeword still opens it.</span></div>');
      if (tierHas(t, "punish")) h += head("Tamper consequences") + card((w.canManageProtection ? (tierHas(t, "timer") ? ctl("Add to an active timer", sel2("tamperPenalty", PEN_OPTS, d.tamperPenalty)) : kv("Timer penalty", "This lock has no countdown timer")) + ctl("Alert keyholders when it is restored", `<input type="checkbox" data-d="tamperAlert"${d.tamperAlert ? " checked" : ""}>`) : kv("Timer penalty", d.tamperPenalty ? d.tamperPenalty + " minutes when an active timer is set" : "None") + kv("Keyholder alert", d.tamperAlert ? "On" : "Off")) + '<div class="lb-r col"><span class="lb-sub">Only authorized keyholders can change these consequences. Alerts go to the placer and keyholders currently in the room.</span></div>');
    } else if (what === "setup") h += head("Setup window") + card('<div class="lb-r col">Finish setup before the countdown ends. After that you are locked out.</div>');
    else if (what === "history") h += head("Recent changes") + card('<div class="lb-r col">' + ((w.s.log || []).slice().reverse().map((e) => esc(e.s)).join("<br>") || "No changes recorded yet.") + "</div>");
    else h += head("Note") + card(`<div class="lb-r col"><span class="k">Shown to anyone who looks at the lock</span><input data-d="note" maxlength="140" value="${esc(d.note)}"></div>`);
    if (what === "access" && tierHas(t, "sole") && !tierHas(t, "roles") && !tierHas(t, "holders")) return h + presets;
    return h + head("") + card(`<button class="lb-btn save" data-lb="save">Save changes</button>`) + presets;
  }
  function readonly(w, what) {
    const s = w.s;
    if (what === "access") return tierHas(w.tier, "sole") ? head("Sole key") + card(kv("Who may open it", "Only the person who placed it and the wearer's owner") + '<div class="lb-r col">If the placer is not on the wearer’s whitelist, the wearer must accept when the placer asks to open it.</div>') : head("Role with the key") + card(kv("Who may open it", roleText(w))) + (s.nums.length ? head("Keyholders") + card(kv("Member numbers", s.nums.map((n) => "#" + n).join(", "))) : "");
    if (what === "code") return head("Combination") + card(kv("Code", s.hasCode ? s.ctype === "pw" ? "Password" : "6-digit PIN" : "None") + (s.hasCode ? kv("Penalty", s.pen ? "A wrong try locks them out for " + s.pen + " min" : "None") : ""));
    if (what === "timer") return head("Timer") + card(kv("Unlock time", s.end ? s.hide && w.self && !w.manage ? "Hidden" : left2(Math.max(0, s.end - now())) + " left" : "No timer"));
    if (what === "setup") return head("Setup window") + card('<div class="lb-r col">' + (s.setupAt && now() < s.setupAt + SETUP_MS ? "Setup is open." : "The 2-minute setup window is closed.") + "</div>");
    if (what === "history") return head("Recent changes") + card('<div class="lb-r col">' + ((s.log || []).slice().reverse().map((e) => esc(e.s)).join("<br>") || "No changes recorded yet.") + "</div>");
    if (what === "protection") return head("Lock protection") + card(kv("Restore if removed", s.guard ? "Enabled" : "Disabled") + (tierHas(w.tier, "punish") ? kv("Timer penalty", s.tamperPenalty ? s.tamperPenalty + " minutes" : "None") + kv("Keyholder alert", s.tamperAlert ? "On" : "Off") : ""));
    return head("Note") + card(`<div class="lb-r col">${s.note ? "“" + esc(s.note) + "”" : "No note."}</div>`);
  }
  var ACCENT = { role: "#ff9ab3", cipher: "#8fd8ff", chrono: "#ff6f91", sole: "#f0c674", vault: "#c9a0ff" };
  function html() {
    const f = LS.f, w = who(f), s0 = w.s, secret = tierHas(w.tier, "hidden") && s0.hideSettings && w.self && !w.manage;
    const tabs = secret ? TABS2.filter(([id]) => id === "overview" || id === "note" && tierHas(w.tier, "note")) : tabsFor(w.tier), name = f.C.Name || nameOf(f.C.MemberNumber);
    if (!tabs.some(([id]) => id === LS.tab)) LS.tab = "overview";
    const editing = w.manage;
    const all = overview(f, w), cut = all.lastIndexOf(head("Unlock")), status = all.slice(0, cut), unlock = all.slice(cut + head("Unlock").length);
    const body = LS.tab === "overview" ? status : editing ? editable(f, w, LS.tab) : readonly(w, LS.tab);
    const msg = LI.msg && now() - LI.msgAt < 15e3 ? `<div class="lb-toast" role="status">${esc(LI.msg)}</div>` : "";
    const timed = !secret && tierHas(w.tier, "timer") && s0.end;
    const open2 = tierHas(w.tier, "setup") && w.placer === f.mn && s0.setupAt ? Math.max(0, s0.setupAt + SETUP_MS - now()) : 0, win = w.setupLeft || open2;
    const time = win ? clock2(win) : !timed ? "Locked" : s0.hide && w.self && !w.manage ? "Time hidden" : left2(Math.max(0, s0.end - now()));
    const who0 = w.self ? "You (" + f.mn + ")" : esc(name) + " (" + f.mn + ")";
    return `<div class="ls-shell" style="--accent:${ACCENT[w.tier] || "#ff6f91"}"><button class="ls-x" data-lb="close" aria-label="Close">✕</button>
    <aside class="ls-side"><b class="ls-name">${esc(f.lock.desc)}</b><small>${who0} · ${esc(itemName(f))}</small>
      <div class="ls-dial"><img src="${esc(f.lock.art)}" alt=""></div>
      <div class="ls-time">${time}</div><small>${w.setupLeft ? "left to set up, then you are locked out" : win ? "until the wearer is locked out" : timed ? "until it opens by itself" : "until someone with a way in opens it"}</small>
      <div class="ls-act">${unlock}</div></aside>
    <main class="ls-main">${msg}${tabs.map(([id, n]) => `<section class="ls-sec${LS.tab === id ? " on" : ""}"><div class="ls-nav"><button data-lb="tab" data-t="${id}" aria-expanded="${LS.tab === id}"><span>${n}</span><i aria-hidden="true">${LS.tab === id ? "−" : "+"}</i></button></div>${LS.tab === id ? `<div class="ls-body${LS.anim ? " in" : ""}">${body}</div>` : ""}</section>`).join("")}</main></div>`;
  }
  function render2() {
    const el = W.document.getElementById("pm-lockbox");
    if (!el || !LS.f) return;
    const h = html();
    if (h === LS.key) return;
    const at = [".ls-shell", ".ls-main"].map((q) => {
      const n = el.querySelector(q);
      return n ? n.scrollTop : 0;
    });
    const typed = ["lb-presave", "lb-code"].map((id) => {
      const n = el.querySelector("#" + id);
      return [id, n ? n.value : ""];
    });
    el.innerHTML = h;
    LS.key = h;
    LS.anim = false;
    for (const [id, v] of typed) {
      const n = el.querySelector("#" + id);
      if (n && v) n.value = v;
    }
    [".ls-shell", ".ls-main"].forEach((q, i) => {
      const n = el.querySelector(q);
      if (n) n.scrollTop = at[i];
    });
  }
  function wire(el) {
    el.addEventListener("click", (e) => {
      if (e.target === el) {
        closeLockScreen();
        return;
      }
      const b = e.target.closest ? e.target.closest("button") : null;
      if (!b || b.disabled || !LS.f) return;
      const f = LS.f, a2 = b.dataset.lb, w = who(f);
      if (a2 === "close") closeLockScreen();
      else if (a2 === "tab") {
        LS.anim = LS.tab !== String(b.dataset.t);
        LS.tab = String(b.dataset.t);
        LS.key = "";
        render2();
      } else if (a2 === "save") {
        const bad = saveFor(f, draftOf(f, w));
        if (bad) {
          LI.msg = bad;
          LI.msgAt = now();
        } else LS.draft = null;
        LS.key = "";
        render2();
      } else if (a2 === "open") {
        if (now() < LS.conf) {
          LS.conf = 0;
          unlockNow(f, "");
        } else LS.conf = now() + 5e3;
        LS.key = "";
        render2();
      } else if (a2 === "opencode") {
        const c = el.querySelector("#lb-code");
        unlockNow(f, c ? c.value : "");
        LS.key = "";
        render2();
      } else if (a2 === "plpsave") {
        const inp = document.getElementById("lb-presave");
        const pname = inp ? String(inp.value || "").trim().slice(0, 40) : "";
        if (!pname) {
          LI.msg = "Give the preset a name first.";
          LI.msgAt = now();
        } else {
          const list = S.plpresets || (S.plpresets = []);
          if (list.length >= 8) {
            LI.msg = "Eight presets is the max — delete one first.";
            LI.msgAt = now();
          } else {
            const dr = draftOf(f, w);
            list.push({ name: pname, note: String(dr.note || "").slice(0, 140), roleMin: dr.roleMin || "", nums: String(dr.nums || "").split(/[^0-9]+/).filter(Boolean).map(Number), ctype: dr.ctype === "pw" ? "pw" : "pin", pen: Number(dr.pen) || 0, hrs: dr.hrs == null ? 0 : Number(dr.hrs), hide: !!dr.hide, guard: !!dr.guard, tamperPenalty: Number(dr.tamperPenalty) || 0, tamperAlert: dr.tamperAlert !== false });
            save();
            LI.msg = "Saved the preset " + pname + ".";
            LI.msgAt = now();
          }
        }
        LS.key = "";
        render2();
      } else if (a2 === "plapply") {
        const p = (S.plpresets || [])[Number(b.dataset.i)];
        if (p) {
          const cur = LS.draft;
          LS.draft = { note: p.note || "", roleMin: p.roleMin || "", nums: (p.nums || []).join(", "), ctype: p.ctype || "pin", newCode: "", clearCode: false, pen: p.pen || 0, hrs: p.hrs != null ? Number(p.hrs) : null, hide: !!p.hide, hideSettings: cur ? !!cur.hideSettings : !!(w && w.s && w.s.hideSettings), guard: !!p.guard, tamperPenalty: p.tamperPenalty || 0, tamperAlert: p.tamperAlert !== false };
          LI.msg = "Applied the preset " + p.name + ". Check it, then press Save changes.";
          LI.msgAt = now();
        }
        LS.key = "";
        render2();
      } else if (a2 === "pldel") {
        const list = S.plpresets || [];
        const i = Number(b.dataset.i);
        if (list[i]) {
          list.splice(i, 1);
          save();
        }
        LS.key = "";
        render2();
      }
    });
    const upd = (e) => {
      const t = e.target, k = t && t.dataset && t.dataset.d;
      if (!k || !LS.f) return;
      const d = draftOf(LS.f, who(LS.f));
      d[k] = t.type === "checkbox" ? t.checked : k === "hrs" ? t.value === "" ? null : Number(t.value) : k === "pen" ? Number(t.value) : t.value;
      if (k === "clearCode" || k === "ctype") {
        LS.key = "";
        render2();
      }
    };
    el.addEventListener("input", upd);
    el.addEventListener("change", upd);
    el.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && e.target && e.target.id === "lb-code") {
        e.preventDefault();
        const b = el.querySelector('[data-lb="opencode"]');
        if (b) b.click();
      } else if (e.key === "Escape") closeLockScreen();
    });
    for (const ev of ["keyup", "keypress", "wheel", "mousedown", "pointerdown"]) el.addEventListener(ev, (x) => x.stopPropagation());
  }
  function lockScreenTick() {
    const doc = W.document;
    if (LS.f) {
      const f2 = LS.f, C2 = f2.C, it = typeof W.InventoryGet === "function" ? W.InventoryGet(C2, f2.g) : f2.it;
      if (!it || !it.Property || !ITEMS.some((x) => x.name === it.Property.LockedBy)) {
        LS.f = null;
        LS.draft = null;
        const el2 = doc.getElementById("pm-lockbox");
        if (el2) el2.remove();
        return;
      }
      f2.it = it;
      f2.lock = ITEMS.find((x) => x.name === it.Property.LockedBy) || f2.lock;
      const el = doc.getElementById("pm-lockbox"), ae = doc.activeElement;
      if (el && !(ae && el.contains(ae) && /INPUT|SELECT/.test(ae.tagName))) render2();
      return;
    }
    const f = focusNow();
    if (!f || !f.lock) {
      LS.dis = "";
      return;
    }
    if (LS.dis === fkey(f)) return;
    openLockScreen(f);
  }

  // src/game/lock-art.js
  var ART_CIPHER = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAABdFElEQVR42u39d7Re53neCf+eZ5e319P7AQ56Jwj2AnZKpESJEgFVy7ItS7ZjO9VO4oxD0skkGU/i2HGXZTVLlglQjaLYCwCSANH7Qcfpvby97PrMH/sFrcknz0zyRWBZ3GthAesAeM8++7n3Xa/rujXeu5d4dOtW/Y7Pf17u2bPH/5/9kB07dmhr1qzRdu++A9it3nMP6b32A23btk3btm0b27dv937y61/63Oe6zFhomXJUn+04nbF4PCMgKjXN9D3lKuVVpRClqmXNakKMaJp2+diZMyO7d++uX/kMpZTcvn272Llzpw+o9w3gHXbwTz75pKdUcC6f/vSnMy2p+H225dxTrzubBXIZQiQt28dyfYQQ6JqO5TjBg1AK3dBQysfQNTSpnHgsMmaaxglD116cLRSe+cY3vjEMIITgkUce0Xbu3Om9bwBv8/Xoo4/Kxx57TAkhFMCv/uovb40I/Req1fp9dcvrcBxFKpUhlc2SSKWceDKpkomECofDIhKJ4CuoVm0c12F2bhbLcpiZmRPzczO6Va+JkK4IGQLTECXDMF61PeevvvK1rz0D+Eop8dhjj4nHH3/cf98A3oZ737Fjh7zi6j+1ffuHO5ub/qXncIvQwyQzTfQu6XeWLOlX/f29sq2jFdPQhW5oOI4n6jUbx3Epl6v4SgIS27GxLA/Q8Ly6qlbL6tTgeXXw0FHGR4YMQzpkU2Gy2dThUrH4X77yzW9+54r3ebd6g3erAUghhK+U4gN3331NX0/vf0jFkh/o6V1C95Kl3pr1a/yOzjaZSMaF53pYdZvp6XmGL48yNzdH3baw6ja5xRy1Wl3pIZ1wJIbva0I3QmSaMvT0dJNIxDBCEZKJOPNz0+q11/b7B/bvx63njfamBErZL08tLv7WU089dbRhBO+63EC8G2N9420z/tEXfvF3I2bst5LJTPi+Bz7ort6wjmQqLgGq5SpDl0aYHJ9iYWGR4eFhJiYmsGwLIQVKQalUJBpLKKlplMtlhNRFNBon29RMJJ6iWnOIJ9OsWbeWFcv6aW2KUyos8tzzu/zDBw/5Ic0xHbtUdVz7d779xBN/JIRAKSUB/30D+Bke/tq1a3vuvOnGv0lEU1uzzR3+z3/p572W1hYN36daqXHu9DnGxya5ePmSmpme5tLlS6JcLWM7DvV6nVK5iFJKCRBCatRqNTzPIxKNqlQqLRLxBI4LkWic3v4BhBYhmmhi3bo13Hzjenq7spw+fY5XXnndPXxgv66LmtSk+to3/vbbvwbUH330UfluyQvEu+3wP/CBuzas6B34vqFFly5ZttL65M9t05tamkWlVOHC2QuMDo+qQr7AkSNHxflL58gXCsznFkEpTFPHdRwc20HTJNFoBN/zcVwXTddxPQ/LspBSo1qrEwqFVCKRJJNtFZ3dS8hkO2hu6+K222/h+muWYGqKV3cfUjueeMKrlRbMkMme/UcOf/z8+fPzwLvCE2jvpsN/6KGHtvS3dz5v1enesHmL9cnPbjOyzU1ifHiUoweOcuLYKc6eO8sb+15jeHRYzM7NUi4XaU3FaEtFaU5GWdrVzIaBHtYs6aSvJU1TKk46GSUaNgkbBsloiHQsimGGUEqJcqVCLr8gioVFSoUFfM9VY2PTomZrNDc3sWZVrwiF03JiYsYqFYsDvd2d94ua/N5MbqbcMAL1vgH8Lzj8O++8c+Pqvt7nKzWvZePm6+xPfuYRPdOcFUMXLnPq+GmOHj3GwcMHOXXmlBgaHRXzCwtETY1NA110NiWxXZdq3aJQqjAyM68Gh8Y4cWHYPzc6qcZn59XE9JyaW1wUddsRvu8TMjWiYZNIyBC6blAql6lUy5SKC6JSylMulRgen6evp5uVK3owjahWrdn2wtxsV19/+y3HTp78zqOPPurt3r37/RDwP13jg3xMKXX99Xe03bxp+RuFYm3p0hVr7V/7jS/qTS1NnD56gmNHTqrzF86Lg4cPMTY5TrlcwtAkva1ZutsyzMwvcHlyTi0Uq6pu277relJKqRm6LsKhELphIBD4ngcCqnXLr9drnlI+yVhMZtNJ0ZROAZJcqYrteYRMk9a2HlauvZa+/pU88IFb6OlIs2/fCZ5//jlnZvxSKJEI7/jqt/7mEzt27NC2b9/+jq0O3skeQPyjHTvkunXr+MSH7v+u7fhbMm3d1sc//pC+dPlScf70WQ7vP8zQ8DD7Dx1gbHJc1Os1YqZBZ3OGar3OsQtD6vTQpGe5SiTjCb2jtUXraGmW7c1Ntc629tmu9tap1qbMREs6Ndfb1Vro7mj3u9qaI11tbXo6ldLqjiunZ+ed+XxBmIYmmtJJDE3Hsh2KhRyVUh7dDDE+nWfp0qW0tSbQhKkNj47ZEm/jtRvXF3/nd39377Zt27TBwUH1vgf4H7h2bNumbd+50/vFz3zid1pS2f99Mle3t297RH/gofsZunCJg/sPc+H8RXa/sUfNzM2Ker1GMhrC1CRT84vM5vJeKpGQfZ2dWjQcwlf+fuH7z7i2vbfuVS4vjs8vXM7lqoDbiNV6Z2civrxzSUdTNrtWN8wP2S4ftmw3dXFkjPGZaScaCmn9ne2YZohcpQZK0N7Zw5JlG1mzYTMf/dDtKKvG4UPH/J07d6iWTESNT83e9syLPz7wyCPvzGaReKe2d3/v937Pf+Cee9atXT5waGwqp92+9U6x/VMfF0LCvj37OHLkBAcOH2B0YoxKpUw8bOK5DpNz83hKuKsHlprN6aTre+6OXGHhT/YePbXvf/Q+UqlQ/9033vabyVTqs3MLhZY3jx53PN+Vy/t6RTKeYKFYwQN6egZYtuo6+vr7+fxnH2BqdIIf/ODH3vFj+43WbPz1P/3qV+9QSikhxDuuKpDvRAN4LJi80d/T+fu5fDHUP7DMv/G6jSLbnObcqbNcujTM8Ngwk9NTOLZFLGTguQ5jM3MqFIl5t27eaPZ0tByYnJ6+48e7dn9m79FT+4QQbN26Vd+2bZvW+LnFP/BLbtu2TduxbZtWKFjD33v+pX/2wuuvXNvZmn3ykQfvMzLJtBq8NKTK1QqdzWlMTWN2ZoKpsXOUy0WefXE/7V1t3HXXbVo4mrQLhdKtn9++/QtCCL/xvd/PAf7fsv7tf/Zn/vaPfOT+TDzyeMkWzm0336hvuWEThWKZN/ce5MLFS1waukyhWEDiI5TP5NyCyqQz3o0b1prlcuEPf/Tyrk9Pzc0NN+KvANTIyIjfiMX/T/FYDQ4Oqp3Bv5OPbt2qPX3qbP7IqdM7V61cUl23YsV984t5f3Rymo6WJtGUTlGu1rDtCkJoWK5g3dqVZFMxrJrN0RMnRdQUG/Vo9GsvvvRS/fF3mNd9x3mANWvWKIBMKv7bhXKdjrZ2utqzpFvbOHH4GCMjEyzkFpidm0UqRdjUmV5YVNFY3Ltty0azXM7/6xf37v+nSilnG1yJu/+zrtd/fPduF5A7duzQvr3zqf9zZn7+S/fcdpOeSSX9wUtDKhLS6etspVatMXTpNHa1yPMvvEEkHmfjhjWyu7vXWShUepe2tTwiQG3dulV73wD+H97+xx9/3P/kQx/c4tr21nLd8dpbmrTevm7qxUXGRieYmJpidm4OhUKXsJAv4iP9mzeuNWfmZ//zM7vf+E+PPvqoLoRgJ/yvSrr87du3e1/84heN7/742b9aLOb+xd23XG/YjusPT0zS2ZwhmYjhew4z0+OcPHmWiel5WttbWL1ihfCFruq2+6uAsWvXLu99A/iHDQCAdDLzuUrN0mKxhNfR1kJ7bz/T49MIITANyezcHKauIaUgVyx5m1YuMwxdvPrsrtd/e8eOHdrjjz/u/Szq7i9/+cvuo48+qv/d9370Xzzff+HWazcal0anPMuqs2HFUgSQn5/E82q88eZJovEEy1cMaKlUyqvWrM3Xb958rRBCbXsHhd53kgGI7du3eytXrkw4rvNwtW6TSSW0jo5mYZomR44NcuTEaeq1EplEFF1I8sUizU1Z2dXa5Lxy8MA/EUKo7du38zNsuqjHH39cKaXEK/te+yc9nW1WUzopj5+7pHpbMrQ3Z3E9l1q1xMjwGPlihfbWDKuWLfOVkCIdjXwMYHbrVvG+Afz/vv0S4MZ16651Xa/bMEJuOpmgs6eXQi7H8MgYtusxOjVLpVqloyWF5djuit4uLVcsPjExMXviiUce0fhf5/b/ocvbuXOnHBmZPlOqVf/yuo1rtPGZOW9mYYFr1ywnZIZUrVxQnlPl/PlLhGMJYrG4CIWjGIZxNyDfSWFAvnOSv1kBoOvqdsuyicdjXiwaJdPSTC6XZ3ZuAc9zcV0XwzBUpVpVITOkNaUT7rnzl/4rILbv3HlV7nX79u0KEGdHJv9bSyZdTUYj+lSuqPq624nHQmjSE4vzc1wemiIcjROPxaSQOgpWfGDr9Z0N+Jp83wD+b7X/HX7QmRLXWI6D7/myJZsSyURCLcwtUqvbVCoV6pZFUyrBYqHkNafTmlDem2dHR480wKBX683ylVJi7969l2zX3besv0deGBr1Ojs76OtsZ2Z2lrpVZXpmnlyuTCwWFclEwlWKeCKe2dzweOJ9A/iJ+C8CAIXmOs4S23FJxGOipa0FaegMDw1TKpXQpMR1HRLhEI7nqd72Juq12qsAj91xx1VNrB577A4JiJpdf7m3u4OFhbyamp2lp6NFJOIxXMdibn6OQrlCc0sz4XDYczwfDa4FWDM7+74B/PfXRz96d9px3XbbcdGkIJNO4NkWhVIVqekUSyVCpkkyEROe64tYJEypah0FGGxtvarDlsHBVgWoubnCG8lYFN3QtOHRcbViaa9qbcpQr1Upl/KUSiXi8SghQxeW42Lb3gDA2qt8v+9oA3i00R2LyEiLUqQ1XfcjpimkUFTLJWrVGgiF7Tik4nGasyls29ZQyl2sloYBdu7ceVUfaAMAysjs7KVIyCzEwmHNdhWtba1Ck7Lh1jQWF/N4rqeUUvi+QgnRBnC60fB63wCAwUY8DCk3IYUwXcfzle8RCUdQQpLL51G+QkhJOpmgVKkoKdFikVBtZnFu4e2cpB0/fnwhFA4vxKIRkSuWVDSRQBMSAfiew/xCDl8pYRqG9Hwfz3WbAfF7v/d7/vsG8N9dmgzFhEB4vkckFhPxZIpCoUypXEFqkuamDEr5OK5HPBpF13X78uWidaVGfxsyFwBLSlGKRCIUCkUc26a1pRlNE3i+i23byjQNdEPH83zATwBmI2kV7xvAT1y264Yc1yUcDimrbuHadXQN4rEosWiE6ZlZpJTEYnGUUuia5kLFfZtuV/m+LwBl6nrF0DV8hQqHwkRjEXzPQ9cCqpkpBUIp4SuFEDKUzWZD7/cBftrNKKX7vsIwDAwdEBpCKRyrymIuj67pSCHxXQ8pJZ56Z4BsXNfzQSGlIBQ2ScXjSBmAggv5ojB0SSIeRUpBtV7T4/H4+63gn+5RPRchqNctgdTw8Mkt5snnS0gBvvLwlY9tW8HwXntn3L6mSdswDOq1GiifeDJBIpGgWqkilMLQdWzHQQgBClLvD4N++mVouuc6DgjQNQ3fc9E0AQhc18V1PYQQhKNREGA7jvj7UPw2IqqUslB+4J08D10KiqUysViMSCzK4PnLlMtVpBAogVxwXfm+AfzU/pptSAFSCJXLF5CAEY5gBJg+rLpFJBwmGo3ieR6+6zee/9tzuzt37hSN3MVSCHTDwIxEqVYrDeJJiHyhgKcEmqbheh6+r0RcqfeHQT/t8vyggLZsC10IDDPEzPQMruvi+4qWlhYc16WQz6PrBpphyHdCJl2p1T3lK6QQVEolMtk0hmGQyxVwHAcjZOL5Pq7jIEC4fuR9D/BTkynf9x3XRZcaZiiE49hMTc0Qj0VpaW7C82zyhSKhcPB3tVpNvBMMQAPleC5WvR5wCywXx3FxHJtSqUitVsfxvEaeI4SKvu8BfnoZ6AnXR+D7PgpYmFskm4rT1JSmUCiQzxeJRiMYuk6tbuG5DrFY7G1/mMp3PdHAnelSw3ds6vU6kUiYcDiC5bjKsW0838P1fK6IWbxvAP/9g3QdIaXEME00XVO5cpV0OsOlC5epVKpEIhFKpTKWZRGJhAEhG3Tst9lzIQzDwPM8crkcng+RSIRatYZtO6CEkFIoPSCVaKbrvmPKQP0dlQMKKT3XxbZsbNsS3R0tTM3O4/o+hmHgui6elDiNkkqg7Gq16rzthut5nu24eJ6P8n0isSiObWNZdTzPxjB0lK+E5/n4Uvi6pvnve4Cf9iZZFrZto+sSgcBzXOKxKJ6v8JVPrVZFComu6ziuixWUgW9jCNjZaAS5rue6hAxDhUIh6rUaQtPRNA1UEM5cz8dxHQRKyfdDwD/wJmlKCCFQSGzHxbLr5AtFEBLXcVEKNF1HaLpSvqJuWe+I+67Wa65lW0hdR0kNfB/PdXBch3rdUrVqVSmlGobgvc8L4B+AhAulGQiB5/tUazU81yURj+G6gZcPhYJ+QKVcFlekgmKxmPZ2OoBHH31UOnVbgsB2XIHySCZimKaBoWsAolwqCSkFuqbh+UrZrqu9U1hC7wQDEGvWrNF27tzpVesVz7YtXNdFkxKJpFwsUqtb1G0L13PxXRfluxRKZWr1ulapVMqB2svVDwW5TEY+/vjjfqVm1V3Xp27ZykdDSokUAoFACLAsi1KlTK1Ww3UcuVCrlXbu3Ok9+g4giWhvf/9fsGvXLu/Bu7b+k3Ak8quu53cmU0mh67pwfY+JBgpYaBLXdSlXytQsS2TSCd9x7NDSvp6On/+lX36qMQ4WV5PA+i/+4A+869at3NLR3fXbU3MLqXA0KnP5org0PMrM3LyqWXUhhcJ26hiaL3RDwzA1ejtaNzdnMh3ffvPAG48++qjcvfvtk6B9O+ORUEohhNAe+xe/8Uf1Wu3XKlUL04x42UxKDKxYQUtnD4tzs0xPzTAyPonrK+qWjWmY9LWn1fClc/Ly8JBY0tP11Nkzw7/x0uHDo42fSf2sD//xxx9Xv/GFn3sonUj8t+Hhsd5Issltb++QnV2dFIplpqdnqdRs4qkM0WiEvq4W5iZGGRkbI59bkEJ5tLU2/Yc/+utv/ZuAOPz2JIb620gBF1JK/3Mf/8j/EVLerx06c9FG6iKRSGiGGaK3vYWb7r+bQy+/xN59hxidmKJcqWKGQnT39JOKRkRfe4t6/eAxOxGOPGR59lcfhfHBbdvET/DwpVKKxx57jL/H8g2KNT8FjvXTvt4glbJjxw7V0Aj2ANY2yKbFhfz2lT3dvXvnT1ktImxsWJPhs5/ezte/8QQzcznK1SpmoczK1Zuo1XzSyQRHc0UKpZpdrZRIx6K/88HbbpsC/vTtEpt8uwxArF27ViiltKguPj48MeXNLBRENBrRzHCUhVyRSq0CuIyNTTA9lwepU6nVkIZJoVhSjt9KJB4TU3OLoikZ8yLhcOxx8D9wtBQC1DYQO8ET/wtGhT/xGQIQpwNEryqXK9qlkXE1ny9JTQ+jGYEK2fTsIrPz80HZKg0Ug6Sv20R/bw/zuReoWnV9ZnbBzcTCvi79Twkh/mTHjh3svEq8hrc9BHzxi180vvzlLztbtmz64MqOth8tFMrUHF9IKcmk04R0ye233oRmGJwavMD4zAK5XB5fKZRSGIZJX0cW16mz98AxX9eFZuryh6uWr/p3O55++khDsJEH7rln9V233vgHJ0+fEaWqVdcEvud5nhJChEOGrkDTkG4sFnMr9apyLFv3fSWElOiG4fuu69mW5axZtSpVtyrH/stffOV/u/LZn/7Yx/qK+dyzluutHJ+e9Xu6u2V7SzMDAwNcHB7n0tAwmm4ghcQwQyxf2ovm18SJMxdVpVqhWi6rSEiTzcn4/GKpduOhkycvb926Vd8dsJHfswbwlr7vQx/84OfuvuW6P83ly5FiqYxphoRumkSFzyc//zl0M8yZ0+cRukmhWBKFQllJKViYn6NQKlGr10EIouEo1WrJn5ue0J974bmpUrn8sZrrWgldD998801fXzmwdEV//wCnzw8RTSSwLQvfV8SiESLhMK7vY9s2ni8olYKeAygcx0Epn3QiSXd7hj1vvMZCvvCfBo8ffyKaMKtKRv99T3f3tgcf+LBt2a6ejMdJNzeRXyxiRsIkkxkikTCZTBrD0EinEjRn4+z82yc4cOQYiWQc16qrVDIlwqY2Mzoxuv0Hz730+qOPbtUff/zqGYG4uogvpYQQ6hc+86l/tWXd6v84PjGtFgsV37ItITQDXep8/GMf5s67tnJ4/1EWSjXyxTKTkzOk06mAaFEsUimXKJWKBMDKIGzXaxUvnYxosUhUarrh+0rJ5196ESk055996ZdYvnYj4zM5JVCiWq7go1Q4HBH1ap6QrrgwPKOWLluB73vUqnV8HzRdo7ujSTz1/Sd46sVXVXtrq3nHrbf6Sim3Wre0WDzO2PiU0HWTpmwToXCYWDxJNJpg1aoV1C2HkBnMCKLhEMuX9YBy+eM//jOOnTpFOBxC+r6fjEf1bDpeyOcLn/rus88+++jWrfrjV8kTaFerZNqzZ4//2GOPyYcf/NBf3LBu1b9cyJWc6fmcEggZjsbIJBI88IF7uP/hhzh/apCFUg3LcigWS6TSCcrlMrNzc0gBnucGLWEpERIKpQJr16yWvd1LlO1DPJEmFIn5xWLRb21p0u7bequs2648dvyYnJqekuNT03JickpcuHRBXLN2QNxyw3Xyjdf2yNGpaZlbzMuhoSHhOFUtX8zJdDwqI15dTi8Wxfr11/idXUuFFopqkWiCjo5usbC4iNQkTdkmPF/R29tPb283hUIRhML3fQQSTYOJyVkKhQr33L2VernEwsI8jueKSrXq+p6KZFLxT2cy6amvv/b6oR3btmk7Bwff/Qawbds27c///M99pVT8kx/5yPc/+eC9n+zv7rBdhLZsSZ9csWwpK5cPcPMNm7j1wYeYHR1idHwu4AEISCbjzC8sBtPAcIhqpYLveQFewLUazJs4uUKJE6cHxdT0DGPj4+TyJWyrLoaGh6jWaqKzrZXX9x1kWV8b5WoVz1PMTE0I3y6L9uZmvvf0c8zlCmhSsmblEuFYZc6cGyYRi/Hyvn1qfGqGtrYOOTEzzcVLF9XloSExMjKC7TqEzDCO69HT00PIDLOwsKBy+TymERKa1PA9B89VxBNRHNdlfi7PQw/cQ29bGjyPvp4uGYlE/aZMhiVdHR+RQvP+z+ef362UEo8//rh4N1cBV0qnni9+9jN/e+f119xqW2X7qRcP6DXbaWjz2hRKZaKGzmempvjgw48QGZunVCjg+R5j49NUqjUMXSeXq+A4DtVaDU1KDN2kt6ePSCSqQIjlSwcolooN9DDiOzv3KoVGd2e3shwXPRxhaGhUrFu9gp3PvCIy2WaSiTTVah1pmOBJKtUy2WSUZ547RHf/KhzXIR5PUCyXuXT5AjfffDvxeEKEQ2Gi0YhSvhKhcJjOzk4Mw6BareM4LqlUkkQirlzHEVpjE4lt2RSKRbq72nCdCt/9/g8YHp8imUyglJKRkKm62lrc9atX/jtT13uEEL9KADP4mfU2xM96k8eD99238c4br/n+DRvW9h88esx+dtdefWpugWqlgtQ0EvE4bS0tVOsWG5b18vOf+zStvcsolB3OX7iMbQfsmlq1Ri6fV6GQiec5QgqdeFRj12u78DxFKBTCdV2q1Sq6bjAyOkq5WuFLn/u8uuXGLbz8+n4qdZvhoUvi4ftuI57MYIRDDHS0MHhhmHypSt1xSCQSHDt2lCOnz7Np0xaE8ujpaFYvvbqbIydPiO6ubgzDIB6PE4/FMHSNulVnYEkvN950Nxcuj2Homspm0wAinUphGia2Y1O3bLo72sBa5KXnfsTTu/bheB61aoVSqYSUkuZsVl23cb23cmCJObe4+MSp4dc+f8cdn7cff/xx9bMwgp+ZAVwpaR688/a/ePjeW79UKZdqT764L2TZNrFIhO0Pf5Ryrcb3f/QMjmuTSSVZtbSfzetXcujkeT73C79IrlDn0uVRbMvGCiBgStMknuuLVCLMn/zZH6pIIi3WrlyFwCccieB7LolEhmwqwb133UEqGefpF3apqdkFNF1jbnZeaF6Jro42yjUH17EQmk61WsO2bAzTZGp2hni6naZME47r0pRJs3bFgCoWcuLSyAjFchnfc/AVlCs1pKZz8OB+rtm4ns989pcZm5giGolihgxsyyYaiVCu1OjsaGbo0lmeffZZ+rta1bHBM2Jmdo7ly1fwwfvu49yZQfbt34uHxuqBPq+/q914ZteuGy8MT+xvhGvvXdcImp9fLB0/fd4XUmpCariOzac+8RC//Nv/imP73mBw8BxvHNxPPBolEYvQlG1iYmaR//ZHf8Ijj3ycJUt6OXf+EuFQCM9zmZ2bZ6Cvmz/9iz9EGFFx/aaNzExP8aVf/Cz9fUsZn5hBmmHKpRJnLw5z6vRZ6o5DLB6nXC4jpYYUIXp6uqmUawgh8BUUylUKhaISIManZkgmk/j4mKZJvljildf3iVXLlrNu3Sai0QjK8+nr7eDpZ57i0LFTXHPNZvYf2E8i9m0+8rGfY3xikpaWLLbj4LkeS3vbOPDmazzz8i6aslkVDoXxlML1PB554F6++Jv/mDd3vcr02GXOjIwzu1iUhWLZr1u++a7uBPqa9E3TlFJqeL6PLgW5XIEff/NPefrlNxkaG8NxHOqWRSaZQCiPeCJOuVzlO3/3BHfesZX1a9Zz5Ngp8vmCWLV8QH37W1+hVLFZvWoph48do2q5/JN/9bv88s/9PGPzRWzbwvM8DN1ACEEoHKJaqQrbspCaRPkaR44epVSpBz0Az0dJSTQSEYVCnqrlYeomsjGAclwHqeucu3yZU+fOoesasXiS3Xv38NVvfpVly9bA1BQbNmzk5T2vkUqluPPejzI3t0BLS5a29mZ+8P2dvLb/EFLTlS4lnu+LWi24nzODp/jdf/mvGZuZZWoxj+e5mKaBLnwphPAAtr0FP3mXGUBzKqVa00l/ZrGArunUfJ+z58/x2v5DTC3kcR0bJ5B9wfEVkXgCKSThcAjf93nmuRe4u26xYe16fH85f/3VPxdHB89x/ZYteI7Fj3/wPZ7c8T1+/0/+hBNnTnPdDbeo8xeGRCKWQEiBEBLP91HKUbF4QkQjEer1OlOTw4RCCWLJMHXLBkEANrUVyzrbkJoetICFQtcF4VBI+coXjm1hmiF6Otr4m799hoGBVXzlT/6QSjHPP/vX/xurVq3le0/9iNbWdu6858M49RLf/s43OXT0BJFIFF8F6CZd11EIHNfh3MXz2O45JudyRA2BYYTwPI/utiaGJ6b8d6UHuAPYDUhdFpKZhJSaoGU+jZSCQ6fOsm6gm1pEcmh4kq6OroAKrhRmOIoQAqlpGLqBYRi8tGsPIVNjdnqcZ19+VW3edI04eeo0f/jv/g2XzpxkcXGevp5O9h89zq03XCea01F8RAAl8100Q4pIJh7M6AWYmkl65aogo1IK1/OxbQfbtmltbUHXdeqWTb1uEQubCKFjWXVh6Dp6WKezJcv5s0e5ODLOJz/2MMcOH6YplWDtyhUcPnmalStX8+Wv/jWrl/Ww/8hpDh45QTaTpm7ZCCGEYZgowDBMdD3E0TMXWLu0h0zMYGqhQEtLu8rGwsL3bdKpVLmBPVHvtk7gFZBGsjmdemJ5f8+9125Y59m2J0emZjh78RKuY9PZ0UE2ncG2LT5671Y2X7ORb3z3Oaq1OiiF5Tgs6evhtdd3s//YCbVu5Uphu4rW5iZ++1c/z99+/xkuXb7EhZFRNm/cSGc6wqv7j9HSlMF13SAEmCZKKaq1euNrYBgGCIFtWeiG0aCdgRQSIQWO4yKkxDAMpBC4DVy/5/n4vk9/ZwcXJueRvkV7U5aOzn66Otv44QuvEDY10skEJ08e56brriORaWN2YZGQaWA7Lu0tTXRkU7z0xj6UUjiOzeLiPKZp0tXRSTYecSenJ83h8an/aHnev2kAd7x3GyJIbd26VQL5mzas+0vHdsV3n31J6Rp0tzZz/cYN3LD5GjpaWzEMAyGkqtVtpKbj2Da+7+MrRXdHO2+8+Tonz15Qq5cvZ2JmjlLNIhoJs7iwwOj4OCfPnUfqYZKxGL19y1i/dgN1y6ZYrlCp1piam2cuV8BH4guJEjqekrgeSCOC4wuEZoA0cJHYLuhmBKmb5Asl5hdzlMsViqUybS0tbLn2BvoHluO5DjVXcOzMOar1clCKOhbzuSLjExMsX76CY6dP41RzNGcz+EoFrGY3OEupaWiaRiqVpq+3X/V09aiOpgyXR0dEqWqxad2qF37W2IafaQ7QGujgCD2ky01rVlA77rHnwGHuu+1mFkoVdN3Ad2tUaxaACIXDaLqGpusYSDramtl3cB/HTg7S2d4mZhdyfPCee9i4cT2vv/YahXyR2cUciVSGgaXLiYRCxKJRYtEYluOTybZw+uwgrudxz223s279RrWYz4uAbOohBWiajmNZKClxXQ/HDoxQapJkMsWe11/l4qULNGUydHd0EQqFaW1uRpPB+tne7m416nuiVCpRzOdY1r+EG66/ntfffJOR4ct0dXTy5tFj3H799bS1tDI9O0ckEgEZrK4FpSzbFrpukEomqdcrqlSti1UDS3CsWijopsLPalJ8NfAAqrUp67Ukk357awsTU9NomuTGDas5ce4ydRUwgTUpCYWC23Edl472VvYe2MfhYyfo6exkoVDinltv5lMP3M3I1AwbVq+iVLWIhcNoRhjfC6jjhmngK0U8FqM520w0EiYcjnLqzGmOnzoRlF4NfQGlFPV6HU1KEGCaJp4XiD4IITB0HQWkUynSySTdnV0o5REOh7Hq5aArWa2IcCRCIp4kGo1zzYZ1VIpF7rn5Bp6uVpicnqSrvZ3XDx7kzltupimTwvd9QoaJ73vYjksoHCaViIuBrlYOHT9GKBT2E9GYbwUW8jOsAa4SIMSWkfqmTeulMEz3iGnw+qHjGIZGZ2sLHc1pQpEYvucjPAdDgzUrB3j25Zc4dPQYHa1tVOoO69aspVzK88d//VU629oJhSJksxnampsZn8+h60HTJRCPEEgpcD0XTepsWLOONw68icAXITOkwqGQMAwDqWncdP11pJNJLg2PcGl4BKmhLKuO6zgUy2W6OjpJpTJUywVcz0XXJKZpUKsGntlxHEDQlElhOQ4zCwvkFuZZXJhD6jrppjZyxUVampp45fXXuee2W8mkusgVS+i6oVqyaRIRk0Ihz579+/F8wfL+XgZ62uXo1EL5XT0MGgymWfLYyZMT54fH+uPR8DVrBrrdcCgk65bF1Ow8l8cmWMznMTTBLTddz4o1a/j9P/oTDh49TlO2iXA4wpZNG8nni8zk8pwfHuP8pctsWL0Cw4wwOTVBqWbjOg7NmQTd7e3MLuTJ5RcxDYN8sUBHSytzC3Okkkl6u3tZuXKl6Gzv4tf/0a/R3dPN8ZOn+Ne//VuYoSjlao10KoNhBEsokrEECIHyXNKpNKZp0NvdQ7VaZvDCRcKhCLZjsaK/l0rVplhY5MDRoyyUKnjoxGNxOlpbyeXzxKJRLl6+zA3XrKWvq4vpqTFRLhe4PDIq6rZNJByivSnjG7o0jpw5+4dvHjvxFUAMDg7679ZG0JUEpnrs9JnPnr94ScXjyc8oabo97U1aZ3Oa1ekklWqd2fkF/vDL3yD3B3/GydNn6Gxvp1x3uPX6tdx2/bX8wVe+zT2334LyHZ7f9Tqjk9Pccl0Pc4uLVKo26WQ6EGhQPkI2YFxCoHwfw9RRShEJR4klEiKTaSIVS7Jp4wb+65/8KReHRpmZX+DWW2/l9JlzWFYN13WplEs4nktIi1JtcBNMw8TQDcxQUKubpo7UokxNT9HTM8DpMzMIPcRH7r2XXKHIuYtDfPjerbzwSonRySmioQjf3PEk69es4OLwKJlkQnS3NVOqVJlZLHnnhicNqexdNdv5p1cDr3E1eAFq69atuhCCGzZt2Ll59XKRybRwesLj6b1D7Hz5MCcvT9Df28NH7r2dD229mfXr1qOQrF6xkovDo9i1Cv/p3/xzbtywnMNHjxKORFm9bCkXLl+kUK7wkXvvolwtvzUzM6QMuIMB6vgKIxfH87Bth2KxyOTMFJVymbBhUKlWMDTJ7MwU+UKecrlMuVLBbqCCrvAUBAqpaUgBYUMnEjaJx6IoBZdHRlBWic72DuLxBEOXL6g1/V189uMfYWpijLmFHNmWTixP0NrWhe9K1gz0U63XOXJhmpNDZRar0l/W20tPe+tzArg2eEHVux4Uunv3bh8QC8X8WDIUKd133apoItuqnj88IUZmq0zXS3ztB3vo3XeYf/9b/4g//cAD/Je//DqTM7NKN0LiT/7mCTpbsgyNTzCfr7LtoQfo6+3ke88+z+c+9hEmJiYpV8romiQcMTFMA1DogXJX0JL2/eAQfR+rVgWp8eqre/j4wx9lYMkS2trb+e5TP0ZKQd1xESg0TYJSeH4gTSMEOJ5LpilDSLPxXI+5+XlMQ6dsuxw9dZI7brudmqc4fuo0QyNDqimTYXx6VnR09mIaBnfedjs3b1rLiy89y3P7TuDqLWB20dEa4va1bdrw0AV3uuyfU8Dhq7B69moSQ5QRjhaiodAn9h453tbdnPI///A94sS5yxTrHi3tA6pkCb739NPcvGml+PB9d/Pjl/dg6prYvGEdM7kSkUiUT3z8o3S3ZHhpz14+9IH7iZohfvjiS9ieorejlb6ebqbnFpmenSESiTAzO4NVrzMzP4cUgmKpyPTsLAsL8xw4fJBde17j8tBlvvGtbzM8MkIut0i5VFKWVcf3XFGpVHA9T0XDIRGLxoiEw9x23SZ+/OyzXBybJBmP4dp1woZOqWapifFR0dfZRkdbh6h7CtuD1pZWITWT3o42PveJj/Pqy8/wxPP7MTIr0UIJYmGDbXeuVcdPHtVGZ2crq1f0/d7Q6GTuanActKtIQVNrlixpu2nT6n+dTGXC+46fVamwFPfeuI7Xjl/CkxHSLb14vhDHj+/nvluvp1KxxMlzF7CqZT7z0Q+RzTZx7uwZxqdmuOHazaqwsCCeevEFJucWaW9rpzmdYKC/j7mFHFPT04RCIeYXFymWywHX0PexrIB65vounucxMTXF6Ng4ruOA7+M4Nq7nBhR0lKjVLUKhEE3ptNA1nd6eLrKJKC+8vh+kRkj6rFyxgq6ObkzpicV8gUujY9StOm1tHSKdSIqZuVl0TeORB+9Xi9NT4q+ffBonuoRQNEHdsnj4jvUsTl0QB0+d8zevWRVJmKEfnRseHdq2bZv8WS+cvFq8AB+g5/jxaX/DynEJqS0b1qkfvLpP/O6alWy9djnPH1sQplUmkmxheDrPq2/sY93KAd44dJjFUpW/2fEkH73/Hj5w5+1MLxR49bU3xKlzZ3E8WNrXG6hwikCMSZeBdJBtB4nbDddex5uHDpBKJAhHoiqdShGNxoTneWxYv5a21mZ14uQgF4dGUMoXhWKBSrUm7HqVzlSabLZZlIt5opEYvu9zfmSSUDiKWS1z05YbWJ3R0RdOMtbbg1A+xZqDGcuosGmK4yePoocS9Pd2kYhExPN7X2OhqpPuaadSLtDXGqerKcy3Xxpk6ZIBUa9byvOqBYA1V0H/+KqRQ5VSYid4U/Pzc6lEDN+x1NL+fnYfPMa9W5ajuXlcGcI3Y/hGmgtjc0RjUfq7OtF1nbl8mede2cWRI0dJmBpf+rlPq9/+1V9l88aNhEIhlALXcQjrIoj1UqAA5Ss0TQuGS2aI9vYOVqxYyUDfUv7xP/p1br3tVnX67AV+89d/Tdx33/0i09RCJtNMIhZXemMYVa/XsR0HwzAwzRCikRCm4lG6RJ47V55Xv/IfO7k+9iod8RS68GlORsXwyGWMUAwtQPpQrNQYvDiEnugCIXFcnxW9bQwNXSISTytdCmk7dWd6rlwCePy9xA5+7LHHBMCl4cni8MQkLZkk2ViEidlF4hGDlGHhS1MZoZjSI0mmcnWqlQrNTVkKhQLtHZ0slgNg6N/98Cl++OOnhVUtc9/NN6A1yr9o2CRiBsukPM9D13UQYNWDxo7UNARKVCtVPM9j2YplPPPci2LP63vF4NlzDCztp1QooRoaRZrUsCwb13EDI5IS27ZwbItyuYwmhPLzc6q/+zx6do61PXFqtQpK+aB8FvMF0ulmdE2Siscol4qqYoEwYkgjqjQ8mpIGC4uLCCmQAmYXi87MdL7Oe5UevnJgicqXqswu5uhqb2FxMU+tWqKrrQnbrgvf95BGVJUqNYSmYRoGSinCoRBV20NIjd6ubn7w8m6Gx8dZzOVYtbSPUrmM4ymUEmiaHmRPjRLOc53G4dWp1WoUi0WxmFukUi412rE2UkoK+TylcpGaVcN2Ahia5/sIGQhX1S0LTQZhRmg6juNwZFHx/It94sjvT/D0yGZyjqUs2+PiyCitLa3U6nWEUIRCYRzPFZZvEApH0TSJr8Czbep1m1Q8TqVaEVJKr2ugyX/PcQOvEC1d13dj0RgLhRKrdA1D15BSx7eqOG4Uz3eF44OmGeB7QTNHeZTKZTra2hmemOTk2Qt0tHdz+sJF7ry5BeW6eK6LAhwVoHikpuE16v8rgdR3fTzPQ2qSSq3G3n1v8slHPk5fTw9L+/r48tf/Bk3Xqderwvc8lO8hhQkEdLBA7NHHDEcolcuEDE1QKvPnb4ZVKrpUzBYuUqpahBJZOtIZpmbnGzRosG2bkB4OQpOQOFZFCOVgOTZSCgwpUQoMM+S7Rdu7WgroV50c6rg2uq7jeR5WvabCYVNEo1GmZhcwY034MpjTh8MmhqE3RCL9Ri3vcXhwiP6eLrLpNEOjo40lUhqWVVcCge0pceXAfM9HSo1arUq9XidsmuRzOWq1GkJK/uqrX2PZsgGymQy/89hjTE3PIoWgXq/hOA6e72Nb9bfcvyY1coUiN1/fxU1btrBn3z7CoRS5SpV8tYzUDLr7l3HXjTcwny/w7YtPE44m8Rwbq1YjFY8SNg0WHQtTCynf8USuUCaTSjExMxvgEdCkr2zxE5gK9Z4yAEPTlOcrWpoyLBbyLOnrYWZulvGFCsmY1lAGcUlGTIQQlEslLNvBcVxChsFnP7GNpZ1t/OU3vgUIOttaGR4bxfF8lFLCcRyEJhut4EBH+OLwMHXbZiGfZz6fR4pgWKTpOucunn+LARwKhVC+d6V5pFCKsuuKuOvSnM0GauChEOVylZVL+3njwAE8JbCVJlAabdmsWrViuTh19iynz50lGgnTlE0zNJInXyzQ3dVNczrG+EQNTE1opsnI5By3ru9laGyMsGlQqlu+EZf+e9YDeI3XOR2PcO7yqPiNz9/FV77zXTwjTShkYIbD1KtlWpr6cB2X+cV5qnWH22+6jtu2rGdyepGDR45x5tIQ2z/yYarVCi+9sZ/mptagVSckng++UoExCcmKZSs4deYUqUQSMxxWsUhERKJRHNenp7uLpmyG4dExZufm8TyXWi3wAJVyWRimQVtLO9VyMbh/12V2cZFCPofjOAH1SwpMXSdkaBTyZU6cOauOX7gkPnzvfbRkMpw5f57h8TGWLV3Oir4Ojg5fQpFQIcMQY3MLLOTzZNMpFgsFoqbply3lv5c1goQmYM+h4zzy4Q9yeWiY3ceHaW7tUppQlPJ5NAEbVvZTrVsMnr/A7Tdex9Zr13Ho+CCXh4fYd+gQ69euw5SKP/r6t1i1ajXRSJhiuUKtbtEQnEYJgeO5KptKYRgmoUiUjvYO0d+/lI7WTj69bTu/8PM/R0tLC//8N36dm264iZbmdpqaWkgkUgIpiYYjeK6LZdvBGhhfoRQIKXFcF8d1EULDcV3qlo1mGGrp0mVk01nKhRyJWIxVy5czOjHJ9OwMqwYGyER9HLsuhBRIM8Ghs8P093QRMsMUSiWvORRy37MGIDVNaYbBb/3qF8Cp89iffpNodoBQJC7q1aoSCjrSJku7Wtl74BC253P/7Tdx5NRZZmbm2LV3H4lMM2tWDDCbK/KFz/8ipi5YzOcJh8NomobveTiui+d6SCFEpVLFdhw0TcMwTeKRGKl4grvvuZOXXt3FX3/9b5hdWOSG67YEBy0lisCD1Op16lYdIRvxRAgc10X5wR4A3w8IO9V6nXyxKPK5RbGkb4m49YbrGJmeZmxygtuuv45IJMqho4dUNBZjy8ouKuUiUgpM02Su4KvdB46zdsUytay/N3RxZib2nlUIsW0bgWJk6CKt2WZ+9ec/wzP7R5gtFgiHDLEwN8G9dywhEgqx99Bhbrp2E3a9zvnLI1SqZR77N/8SUzPU4JnzLOYWxbPP/ZiJ2UU629up1WqBiAQiAHc23ljd0DF0XTm2LaqVKotGnlg4gud5LC4s4nsu1VoVwwhRKpWCA61UsB2baDjy1iBIqSArk1IL8AK+H+AAfR/dCDG9mCeTWcB2PVavWs2a1eu4dPkiY2Oj3HHTTfz4pRfF2QsXuXHDKl45dB7XacJ1XRLprNhy7QqVy89TLpfMqKaFcu/VJBARsIP++Js7ufXaDfzcRx+kJZ3gT598A0/rRWeeO7asYf+Bw1TqFrfecJ06duKUyBdybNmwlm984xs4jkdLa5vQjQiaHqKttRUamzl0w0TXdTQp8TyPKwKNylfCdhqEVNfBLrmcOXOW++66g2q1yrpVK9nx/acQEhzbvqLt3zjwQKjS9Vw0XQMEjuOgG4bylS8810P5vvrI/R8QdcdlYX6WXXteRSDIZDIk4nEVi4RFb0cHB48dZeOnP0l/c5TLeRddOXz0jmsJqSrP7R8Udduptnd1Fifm569KEiivfhKolNQ01qxcqYbHp/nKju/TmY3xsTvWYJWmSYcFva1pdu0/pNauXK6Kubw4cOIUzU1NLFbqyEiKoalZ8cLuPeQWpjENiWVZKD8Y23qug9RkMBcIhBoplcvYTlB+go9dr+F7Ll/9+je5cOkyN994I1/9m7/ljb370BpNH60h7Og4AV/gyloS3wvg475Syvd9fF8p0zCwHYfDRw9z9twZTp09RygSZfmqNSocjauJ6Rlx9sJ5li3pZ3pujsmpGdYu68PJz3DzpgHVng6rF/e8Trnu0JTJ6LnJSeNqCXi8HSHAR9Mp1yxx5803sPfoSb77/Kt89uEPsefoBcKhOMJzOHd5SDzyoQ/y6t43+cgH7uP6zdcwPTNHOBzmtuuv45lXXuXF199ENwyW9i+lXq+hfIVt25TLFVzPJRKJoOsaFy5doFqvMzMzxdT0JEqBUsGSp12v7/77ElXXG6ojIKVAl5KiZQeTvZYWTNNA+T627eK4wfDJ0HRs1yEWT4jhqVk81+FXfvELNGebGZmYFE2ZFlavXMubB/dRrlaJRSIMj4/R1d5MKOSxqr9DHDx8WFXqNvF4HIUUEOE9mwP4BI0a3/cJRWN0di9Vz+/eyz03bRH3XbeCy2Nj1GoWQkgWc4ssW7aU7uYMf7fzSXzfo7Ozk2QizdqBASYmpzANs+HGBIZpUKtZeH7Q8bMsG6UUfX391C+eIxGNI6RGKGQSj8XwfB/TMEklE0zPzgYQccemVK7geS74npK6IbLZJuX7nrgSkC3bRiklUELZjiNM08DxfKLhKA/eeyeGJjl97hyL89OUywU0abC8fxlTs1MNTEKJbCLG0p5WcgtznLpwSWSzzX7VCkYAVVUV71kDCEfColKzCYVCKhwyVSwcwRFZsevIIB+8dTO+W2dyZg7DNLFdj+5shr/89t8xND5BOplg2eIi69asQ0gNXfigFKahU6kFnT9dN0BIfN/HsW0U0N3RyejYqIrE4qIp20RLUxORUISB5cu4ZuNaZmZmyWazfPeHTzM7N4cZKmBZNvMLczRlsioeT7I4P6McxxU+EAqHcB1Leb6LbpjK8wOZeCEFbr0qFnJFpqfHmRwf4eLIKFIKCoUcS5euQGo6lhNUec3pBBOTExQsSW8iIWq2hRRSxYTwc+/VMtC1HSWFBBXEUx8lQi19HLlUoF6t0dnSErB2HZd4LMa+Q4c4deEy7W2daEaEWCyOqWtUK2Vy+UKgHSiFEkLg+V4QwxsaQoZhIKWkWCjiOLaIhkJkkknV09WtWptb+OQjD3Pq7Dn+4I//jEw2ywc/cD9CSBKJFKZpYui6qNVqol6vBbteZCBj3+gUipBp4rhOsBo2FBKu63Hy7DnlORbxcISp+UWMcBJpRDl5/jxWrUQ0FqNWq6EQKNdiZiGHL6MYmh5oC0uhan+vGvreSwKFUFJeybR9H0fpROJpFuqGOj00jibB0A3CIRPXtjl5/jLLli6jv6eXpkyGFQNLsOoVXnptD8VqnZamJqq1mrDsOoah43tuQ7kjYPfatoOua+i6QbVapW7bYm5xkcVigXq9ztjYuJKaxsULFxAoypUK9XoNy7Iau/7Add1GXiDfwhcm4xEc10XTdEBQtyyVSqW4PDHF6/t2oWHT2pQllUrT1dWLHooxPjWFIQWxeBzb9TE0wUzewgjHgxxTCKQQ6mrKxl79RhCy8f6gDF0nZOgoz1J6OMqJi5OYuoZhaITDISampvEVNGezzC8sYJghvvm9p/nqzh9Sd2FJX38QqxHoUkf5SkVjUXRdAyGCdnBjuaTnebjKp1ytMLcwL0YnxsmXyqxdvUrEoxHWr1/LpUuXsep16vUatmOhlI8XAEpEkPEHtO6e9jYM3aBRGgjf94Khn++LlpZ2phfK6u+efpaFYhXDMLFtm1gsgY8A5RMJR6jUqpTKJYqWwDRChEwTTUrUVV6CqL8N+5Z9SbD1IxwO43kFrHqFbHMb56dm1ej0jOju7KKlqYmFxQXSqTSu5zOwdCkrlvYFX88tUq1UiUbCOLalEAIfhOf5IhQONUQfPHRNR9d1fOWjlCJkmkjfV1L5ImSa6itf/ar48Ac/wD/7zV/n8NETHDxyhGQyQaVaQZPB9ooAVxCshFO+D8qjUq1QrFQQCGXbttA0GewC8Hxq1aro7Orm+utvpK0pi0DyxqFDhEMRPB/qdp2mTBP5hSlmciV8mYQGI9lXCoG6qh7g6jeCpESiIYQQlqtEua4QuEIaISyjWe0+co5fWbZMbVi1Ujz13PNKM8NC0wQf3HozvtBIJ+L86OVXEZpGqRzg+a+sZqHR+XO9hpORAtdxGDx7hkq1ijM5yWSAG1SAsB2HH/346WDO77qEw+GgDez7AR1cKRyrRqVWpa25OaCNewqkRiQcRin/LQ8TfF+flpY2IiGDvtYMzS2d5IsFupozjMwsUrcdlYonREtTVp0+eZDZoifMeAZUDc9TgZBFoKL+3q0CPNfDa8RR5Svla4bQQzGQOolkmhPjU+qNw0fFTdduUc/t2kOhXGVdcwZdk5w4d54zFy7y8Q9/mFQsynOv7Ob46dNkUkmk1Bqf6aE1jOLKaxSNxdGLRaLRKIZhoOs6oVDora2jIphSohqaPY7jYNm2UJ6DUopUOovR6C6GDJNoOExuwVG+Cg5NCkGtXuOerVu5fvM1zM3Nc+DwIS4Nj7BmzUbi0Si+O8ViqSo2r19PbnGWM8NTQsQG0M0Qfr0UzBSC7eJEVOS9awCu8oWUWuCONQ3NCKNpOm69Qn5+Ct3M8o2nXqM1mxV33XwT33n6ORXSdWZnZsTYxDQ3XXMNP37mKSanZ9mwahUhQ8OyA0iX5wcQMNEwMM/1UMCalasolopk0hlSySSRcIRQKKzaO9rF1ltvolws4niKZ1/aRbFUpFwuUavXKJWKpOJxUqkMCwszDeSxolgpU67UhAClycB7xGNRwprH//EHv4/j2Nx2462k02ny+YVga3ilTGtbO6sHlvIXX/uKKNR1zIhGrVYhJmkkqkEj6idCwM98FnD1x8E+QtN0pJRYtoNt1XHqNTS3wm9+4ha+/ftfEv/8136eZ/bsV+3NGTXQ28Xw2DilSoVsKsWOH/6Al994U00tFnjz+AmKpZIwDFO4XgDcjITMRvkXvES6plEtl7HtABcYjyfo6eqhvblN/MoXf5m5XIE//quvsn7DWj784AcJh6MkEklCoWCyWKvXqVSrKF81ZgAuhWIZx3VQCuH7KqCkex5/+/0fMF+skqtYvLDrZZx6Ddd2yRdy1B2HW7dcwxv731Q9S1er3/71L6hf/OA6WqIuTtBUxPM8BEJ6IU97z1YBum6i6Tq+72FoEqlsqqUcv/2pG/ntX3hQLGmN8EufeIh//+jvivGZedYO9DO3mBe6rlMo5jhzeYiVK1axYumACkfi6GYYy6ojhcT1PDzfa0DIROOh+ggpkVJg2TaWbYlKvSpsxwbfZXBwENtx1eCZs4QMnXK5iFUP1MMCTqBAEGj+Shkke7qmB+IOAqQmqFZrVOsWLa1dtDS30Ne7BFtJdXH4Mi0tzcwtLDLQ14tp6KzecK3Y/tGPibAGmViYezf3EtVc6pbTuG/FezoJlBLl2BZKCKKmRLgVVnVGuWNjH3/97e+pkbFxTMMQfb196r67tjK7WBTjM/McOn6CSDRKIpEmHIqIZCLB3Vu3cv7iRebm55iZnUMAth2smfdcF2mGANVo3Qb1fLVWVcViEd/3hasUbW2tVCplenp6uHhpCMu28f1AKQQCMQnP8wNIuQyEpxzXfavEtG2HDevWk8mkySYTnD5zlgvDw6q5uZVwOEKlXCBXyPPZDzxAR3snM9MTvPLy0+TzeRGPJ+hoztKTCdRGNU2ilPLFVWwEXf1ZgO8JqRkYmkZYl2J8Yoota5dz5MRpvvZ332V8eka0tTSzoq9LRMJRbrz+Rh64606+/9xzdIYjJOJxbMdh87q1NEXjrB4YQDk1RsZGG4jeYLuY43lIL0AVB0Me/wqwUyhfKdM0efK7P+Teu7ayfs0aYVsOr73xJslEnEKhEABLfB9pSKXpmvCqHo7jBpm/FIQMA99XhEOGSkeEaEpEKFVqdLW3Mz03S75cIZNKqkNHj/DJRz4hent6+e73n1TT01PCNHTOjYwRCRncsGE9sbBJxXEwDTPAHVTeqgLee3iAkGmIiu3T1tQkcoVFzl8a4wO338S5S6OcHRoWkexK8q4BeoiOtlb2vL6HlcuW89ADH+KZ559FArFwmJipcfbSeb7z/SexXZ+O9vZgytdo1UoZjIR932d0fJRqvQZ5qFQrSCGEaZocPHyInd/dQTqTYWpqOlj3JgNFMM8LeIK+64hgaKQHCB7DQNM0YrEwmpTYjiv+9gdPK00oPvrgh0UqncV1bKE8V9m2ze23biUVjagdTz4hIpEIK1es5PCJU4hYn8ovTop8uYpQUK9VA9Vx2yIWE4rF9yom0Ff0treyZqCLJ595GWWmOXd5mK7WVm6+YSstnQPk7AiGEaerrQWk5NW9b/Dm3j3cesMNdHV1kS/k8XyfkfFxXAXLli4jFokFunRCNH4PNn8IBIVy5a2+gOM4+IDtOMQTMeqOw+j4RKMxFXoL/q1pkrAZdPGUEEQikYbWgIfrOjh2IHAppaaWLl1GPJlmePgymhBUajXVlMmwYf0GkVuY4S+//hWxkFukXqsKQyrqKoLSIqxat4E1q1azWKowPrNAWzZBLBLx6/I9iAresWOHD4jPffRDzRoW33n6JWZqGZp7ezlwfoa2lMaGJU2cevEIqcwKZgsV/uBrO5hfrJJqSnHk7BuMTs1y99bb+cFzL3LqzFlisSjxWEJFw2FRqlQCDV/fR6mgbes3trRuueYaDhw+RDQSIZPJYpom4VBQft5w3WaaMmkGz13g9JlzeL5PuVLBcSzy+Twd7Z1kMk3Mz88ElYBSGLrGYqGOYRhKqUCHIBSKinQqzfz8LL4Pd9x8E6/ufoVjgxdEpqWTkfkqg0M5ulrCWG4EH4Hh5ZkYdRifK1L341waGVfrBnqjpiETIyMj0/+DIeB/KlzoV3FBpAD89qaWhZIXwtGyJDKtynWVQE/xnVcvYFfmSbYsJRo2ODqcU0u714jf/71HMAyD0YlZ9uzbx49ffInrN61ncnqWTCKGJqVQDYUv33VQnhfgARvSr1KT1Gv1Bn4vTDqToSWdxZA62z65jVKlyLe/8wT//Dd/nd17A70AITXK5TK6EYBJS+VSowoAT/nUahau6+A6Dr6phOt5StM0eru7OXfxMhtWLReHjx6mtXuAf/WhT5BMRHFtizcOHOX5N45hxloI64Y4OXSekxenMGKtaGaIkcWcmlk4Luv1chtwgf85OZ53ngFs27ZNW7NmjRo8fPjTm9av+dDETNEZnpyTuYolSjWPfKFGONuCaG4nHEtTrtZIxQzxv/3Kw4R0OH3uLCHT5OP3bqVg3cKxEydpyPjS0tSMZdmYhkGtofcnpAhatCIgiQYwLoHtuliWpYQQwtB02tua+dHXn+H4qUEGz52nt7uTUrmMIFDv9DwPNPnW8/378KChiQA5LETASm7OZnAcj1QqQUdnN5vbujA1wfDwWS7bNol4ivUDnYxPTnN22kO6NUKJVlyriqkLYmElEumUv7RnuTnQ0/r1HT9+bvPi4mLpZ50IXhUDuOeee+SXvvQl57e+8HOfXNnbHknHw/aH7tgi9EiUUrFEvlShWLOYWyxy8tQ59gyWGGiNUZib5FtPvcTo2Ag+kmQ8yqql/fT3L6Utu565hQVamyoMT0ximiF8FYhDB1k/b1HKgiGcj2NbVGs15nKLytAMUbcsdF2nUi4Ti0bI5QuUyyVMXcO2LXzfw1d6w4PJgBPQ+EzT1N9Sw3Ucl2V9vSgh6e3tp1TI89RTOxgZH8d2fEzDoLkpw/XXbCEsbDR8VvY0k0mEiUcMsqk4sbCBIYWcXVjwlOcPXLtm+eqX3jiw//bbb/+ZrpLTr8bb/6UvfclZt2rd1tb2jnt2/OhFd6FQ1pcv7Q+Uu0ImrS1ZOjvauPeW2/jy4iTHTp+lUIwwN58nYkgm8y56pIWZap2zlw8i5V7uvGEz69auDeRfFuapWxZSRANWr+00+uqCYFOZFJqmoQcAEeErpRzls2fvfh7+8IN0trexfPkK/vyvvko8FsO260rTNBG88fKKvgF+I7cQAkzTQAghXM+ju7OdVCyGkpK9e1/j+NmzQAI93oQeDVOyKgyksrRmkxw+cQLdVVyzaiOr+to5NniOXG6ei4s5SpUKi/mC39GSlct72/+VUurhXbt2eVeGkrzbJGIUiO2Dg/7alWvv/4XtH/qOVasnL07MqLamJpFtyjKfy1Op1skXy4yMT2FXK/zSFz7PiePHmJiaZnhySoU0JebrIaLN/SgR4sZr1/OLn97O6OQ0p06dYGlPJ4auc3lsgt7ONtpbWyiUqszMzWIYpppfXBCxSJjxyUmuoIbqtZrwPJeTp04yeOYshUKBJ777fYZHhrBti3K5JOpWnWq1Aspv9AQ82ltaSSbipNNZBKgz588LITWuWbta4Cte3/8mS5av5sMPfJR4PM5U3seItSClUOmwJ0ZGR7gwOs2NWzbx6Yc/xF9/6+/UpbEJCsUynlKkUxkhhRD5YtFrbWpeu2X96szDv/+fX370i19UP6sF0/rP8s0XO3d6H7jrrof/6S9/5nu5uXn1nadf9vB9+fCD9xCPxZiemSUWixGJRrAtm4GlPaQyae6/4y4qNUddHBnn0oyFZzSjhEYmYartd18jpmamWdXfQW9bE0NjI6zo7+PkuQs4rkvYDDVGtArPc4Xve2pkfFS0trcjFDi2g2VZ5PJ5pZTP6PiocF2PcCiM3kAR6bpOOBQmEU9g1WvkCzmS8QRCCAwjaGL5ti9czyMbj5KMhjl08jS333obIU0ydOEk/a0pRjKC4aICERKX52vYlRy333ILH7rvA4TCMT587x1iZGJaRSIRgqGkwLZq7Nl/UDt5/nL9Ew/e/Y//3UD/md99/PG/fPTRR/XHH3/cfdcYwGywXxe7WuxbnBjmyNlRu1itG7dsXs+JkycZvDiEoQdUrQC6ZbNpzQq+MLCCcDTGHbdtpbXlNCfOXGChrrFo+cRMRxw9eohv/PBFPM9n4+oVrFk+wOzCIi3ZNKVKhWgsRsQ0KZfKtLd30JJtEpdGR9nct4Q1q9dSKpcxDAPl++IKCViTEsfz30IR+0rhui7RcJgDhw5QrdVZv3oNruth2zbhsIlTB9d1aG/KMDQyQltLC6dOHVMHj58UILjjuk24tQJ2xaO1JUvGNLjx/utZv3YD5XJZZZMhcejoESZmF4Rh6DiOi2XZpBIxMdDTxelLI/Lk4DnftaotALt27Xp35gC261cn54tqsVgWq/q7sesVXjhwlGKpjBAQDUfQpFS26wnhw+5nnsIw42i6Kbq7+3E9j1OnB5FhndlqhO/tPo6Z6CSU6ef42KiqWYNi85oVGIZJpVIlbOrE41HWr13D0Nik2rJps4hGo9SqNU6cPIHjuCoAcmjiSj8/6Pd7aHrwOJTvB++jgng8xtK+Ppb1L2F8YpKbr7+W+VwFTTeC1S6GjmM7TI9e4tj5WRFt3aSkHhLHh6cpWiZd3W2ktRz3334Tbe09LObLLOtr5aVnn2Xw0ihWoEZGsVRCk0LlyzGWGQa9HW1Yri99z6+9qxtBpm5KHcU1q5YyOZ9nz/7DlMplVg3005TJcmzwLEIKmpuyRGMxKjWLnc+/wm233kYsGqe3Z4BIJMrho0fRExlGrV5iqQi+8sl2rGB0/iLLSmU0ERA5WjMpXnj9IMuWrSSdyYpTZ86yeuUqfF9RKlfQdS0QkGgITkihYZgGlWoVKeVbWAIFKM8jFovhOjZz8wt87jOfUmfOX2RqcoalPc1Cl5JatUbY1Lg0mVNm0wBGLIOnNMrKpL9VJxuzeOi+BwiFU5QrFdXRmhDf2fkk65b1q3gsJtxiEcuyWLNiJZ7niNHxMTU8Mc2KJX20ZlJqZrZuvKsNIJ6IJAaW9YnzQ6PqjcPHKddqbFq5jD/+87+gWq3zx3/433ju1VdEKBLF81wSiSRCCH749NPctXUr2WwWx/XUddduEcdPHkNriTFVC6NrSumGxNcTTCwU6WpOse/COV7avZu+rk6Onz7Dkp4uPrPtY3gK6tUaumE2JGNUwBzWBJ7tUKnViUbj1Os1pB7U+T9ZSei6wYol3by8+w2mFgqsW7GUl/a8TN0OdgMv5BaoqjjxeAbXA88ps7wjQWtC8dEP3k/N1pTtuoR0Jb71nScwQ2HhqyCtzxfyfOi+e3n08X/H6ePH+OM/+s/i3Ogk54dGaU3HRSwW0d6VBtCQh2Vidmb3X37re16l7hpBJeXJTDpJaXaYQ6cuM7mYR9MkhUKRcGQ5oIiEIyoctsRzL73EzTdcT3fPErGwEOV60+T4yWMIlWOyEhWu7SJCCSpWgXq9qmwP8f2XdnPXjdcz0NfD7EKOA0dPUa1WA2EnGdTy9XoNlFKer0QmFeem6zbztW8/QWdXN6Zp4gZkzwCmLQN5mKHhEWzbESv6e9h/cC8HTpwlmUgqCHQBpZnAdW2E8ljVkyIb8fjUtkdULlclnUowNTXC9556WkVjMUKhkPA9D0Ewom5Lx7h89hQnBwdxfIHvOiqRymhvHjlWHZuY/OFPPs93UxmoADk1MzfuuN74QG/XQ6Zh+tPzCyTCBi+99Kr44fOvMjk5Ti6fIxyJMdDTxbpl/ZwZnRGVSoVIJMLQyAjhkMGSvl6SqSZ6u7oYungSw69SdkNYlktXRuJaFdBNkUym2XvwAJvXruDGLdcyu7BILBpVyWRSxBMJdBkso4pGokJqmrr7thtEPBSiWK1hOS7xaAwpJbFYjHQqRaQhG5PNZrl2w2p2vbGbV97YR0/PEhUKR/DsKpFIjOmyRjwaoTsNK3oy4vOf/SyFYl309XeJ48cPiWdeeFHEG95NCE20ZJJMzMwwv7iA9B2ef/lV9rx5ANuuKttVblMqZswvzP3mfKn8TOOc/HdjCPAbG0S/KqC6Zf2a7wz09bgXRsfUuv5O0dcS48zQIo7nk4gF0zwjHMW2A1FGBaRSKY4cO4FVt9WDDzwgpidMPvLgR3jhlReQuRLjdZ9kLMXly8OkMm20NTcp23HEj154mWJulrl8BV8pgZDU6kEnMKB/KwzTEJuW9zA1n0eTcO7sSQQBKzgajRCLRhs5gUdhcYqzp/az+8AxWls7SCSSQinUYmGejqaISJq+6kgqNq3q42MPPUw8liSRTPK3f/stjpwcJJVKo2macF0PqWnoRgjP8zHMkDo/PCJWL+nByEYYm1nwWrPNocXFhT8Ym134iysbWHm3agWPjIz4W7du1Y+dPHWiUi5Pr1jS/RDC8I6cvSymF3OiWLXo6ewkGo3S1tLM+rWr2XvoBG4DpevYLk3ZZpXLFzg9eFpsumYjmUwz2VSaiYkhEmHJzMw4aLpoymSRQpBIJES+WGLvkROMTE4zPj3HmUuXmc8V6OrsYuOmTRjhCPsPH6VarXD/XXfx19/6FvmqxTWbriGVzjAxOc3xM+e4PDamJucWuDQyJkYmZ2huaqUp20IoHMbQNeE4riiUizSl42L9iiV89tOfobmlTbhWib/66tc4dfYimUym0UxS0BCjyiSTDI2OIoQUhXKFqblFZnIltynTZErhPXvywuVf2LZtm3zmmWd+pnpBVw1+fMWS25vSv3bnTdf/qZCmMzQ+KROJhGhQstW161aL+7bezNe+9wKLhSISoa4IMiggl8uRSSXFhx54EJRgZHSYV/a8Si5fVIZhCE3TiEWjOI6tbNvGsurCV4pELMbGtavo6+5i1cAAi7lFXM9Xc/my2P3abrZet5nvvvgqv/ZLX0D4rpqZnWU+VxT5UpF8sajGJiZELpdHSImm6yqbaULTdTE/P0cmnVFKKbFiaS+PPLyNZCKJryz+83/9b8ws5Emn0w2KmQi8i65jGCY9bU0cPH6MSqVKyDSoW3Wvs6XZcKzK4MGTp29RShWuTFB5L8jFX/EEp8+c2z+7mCsu6Wx9IJtt8uq2IxQIXyE6WptYt3IZh09fpF6vYxjmW8mEaRhC13VRKpc5NXialcuWkk5miEZi5Et5YVk2tmNjGAa2ZQulEGbIRAihNKGEcuvUqxV15vw58Udf/grnzg6KFf29KtvcLCYnxtWqVasZunhefPmbXxd7D+wX7S3NTEyMUyrmxGIuj2aEgkWPmiaEgGKxKBLxJMlEQgz09XD31ntoaW2mXJzjP/3nP1J1V4lEIo5tewqlME0ThBCO6ypd12jJZMX0zAx1ywKE39XWqrlWJXfgxKn7hRDjjz32mMZ7bF/AW0YweObs3um5edXf3Xl3UzrtLOaLUjdMMdDTwcrlSzlw/CyO52JoBp7vEQmHsW1boHiL6jV45izLlvZx/TUbkEJyYehSAwzq4TXUQuqWjRRSzOcKnLl4mYnpGTE+MUHZ9ihbLkPDl1nS1UkknqRUyPHsq6+wUKoJqZvUq0XOXB5mYnYRIxTFNEM4jovreQghhWGYmKZJMhbiH//yL7F69XIGB0/z53/9DTwhhWkE9+55LpoWIImkkEJKianrIh2PMTU7rSzbUq3ZrMKty1PnzzxiO96bjdzM472ICt69e7e3FfTd+eLv/XjXHveB22/935f2dDnjM/Na3XaQDUq3RCCEEoZxRYkrwPkpFLrUlQoZYt+be3lt9wusXr6aFf29HDpxijvuuQcU6IaObVm4roduBLj9QrFEuVwikUxiWza7Xt8jhkZGuf3GG/nm7lepOIoH7v8gmqZTLBXpWbKabLYJ27ED7QFDR9MkQgXdwoNHjvDRe2/j0sWz/OCpJxmfLuChBcxmzw2WZWua8FVDtk75KhhXmyoWi4IQIpNMepqyzOPnzv7TUtV+tnEm7nuXGwhqN3jbQNtZrv6HF1/bF7vn1ht/p7ej1dalpocby5gM00TXNUwzTLVawzQNXMfFcmwQQjQl4+rYiSPi8tg4+UKJQqlAS1OGB++8lanZOZAayvOgwRcg0CfC91XARLIt7FqZs+fPsmxJDxMz8+oXP/VJsWLZcnKlWsA3ROD6XtBlNPWAGQQozycRj3D81DHePLgfu26x79hJtt54HZ1trUxOzxCJhAkZIeq2hSmlCljEgd6wrhvEo6ZIRMNOrVIMnb008pelSu0Pr/bhX9Uk8B/43hrgNiXjf3DnzTf90w/dfbt9zZbN+h99ZSe5QpFYJIISUK6UCRshZbm2qNctOlpbOH36OGcuXaa/p4dENMTew0f5jV/6RTUzVxT5cjkoKU1TBQBORzQmbsFOYEDTNbraWzl74RzHTxznkY88TGtLC7v3HQgUxxsdQdd132oI+X6wkl4pn2g4rFA+r+55Wdxy7UbyVYupqSnuuOUWypYgVywEdLXA+JQgYBeHwmF6Otv5yJ3XeX/59W+Zh04N7lkoFO5upDr+1QCCvt0e4CcbRR6gLRQr/+ylN95M9nS2/tItt9xgr+rr0Eengkmh4zg0pRPgeQKBikbC4uDhQ5wfGqatuYW2bIo3jxxTd992q9iyerk4E5kgHI0Fev4y2PodioTRREDi0LRAOcQXAun7JNas5Pr1q1i9fDnHz17ixms34XuB3r8fgJgRjffEcRyElIRMA5RPV3NGzM1NcuLsBbZsWE8uX+Tg0SPcecstZFNxVatbjTGvEoZmKlCYpsE9t9/onRo8YR48NXjBct3tjbdeXu3Df7s9wH+/ZdzPJJLf/8InH/ro4mLeHp/L6SCU53lCyKCE0qRQ6USM/cdOCdtTLO3p5PLoKJ5CffDWG8T+46cbvADV+MEUiADH57g2nudjNsbPV1bNRk2DZf29DF4cwnY9pWmaEELgua7yfIWQUlzZHq6UrzQpkVLD8z1MTRP93d0cOn2GpmSMvt5+Lg6PsmZpJz6SfLGC1HRc30Mo0DSpNCHVxjUD/PilXfbFscnbgcMNT+i9XQ//nXBJBaoHwvG+rhezqeQt58emHSmEvMLv0/VgeYTnefR1tgtNN7CtOsfPX+LDW29i8NIIc4XA9TuuE6htqEA0OkD0CgUCKYTwGrCuRnKmPNdFSCmUUurKCy9UA00mRGNhhFJXgFkKhRQSBaIlk6a9KcvRs+fYsHIFPR1tnLl4iYnZeWh8bxpUL99XKhaN+JlYxJyYyz9SKBe++3bE/XdKCPi/tYwDfWdRy5Rqn1i+tPf1zfFE7/T8oosQ0veDo2kwd0StVlfL+po5eWGBVCKuUEoVaxaJWFS5ritCRsA+FlK+tTRC1zTVWCUjAlyfCLyF7ykhRAD4DBSglAJ0XRdAg/3jCM/3lC6DhREKH00Gyy6C1TJgaJrobs2IUiFPpWbR0dKM7ys8L1CrUICQmtfdmgmPTk7/23fC4b+TPMBPGqS7tKPlli0b171eKteo1K1A8s11EQhikTDhkEnI0GlKRHnixT1sWbsC11PU7GDDp+97XFH00hqLpIMdAbKh9C1o6EFSq1uBBIz29+BPTQYCE4au47iB8HRDCKqhExRoEHmuRzIeZXpuHikFd1+/icNnh4iYJpbjvCVAoQg8UVMyztzC3FcOn7n4y43OqPd2xP13sgG81TK+dt3KXzGl9uuLxZJsCDUrXdMlAkKGoVCeikWioan5hfOzudyPmpMJ5QvN10A5vqeuBFVDasLDAx8EwvcFXsPhoBRS0zTl+57vez5SQ0ipS3xfKYQnNSk8z5NIkEjh+I4SnvARmtI0VL3uKNPUzflcoXX10t5PGZoWqls2juf5Ukgc38d1XKnp0jd03Qjp+v7DZ87/wqOPPuo+/vjj6u0+/HekAfwUmpN2xYP+xP36jT9LwHkH3bP2ExWO+CnP2LlarN93uwGwbds27cknn/T+v+wjBLSt//92KIGt/x/+zVue6if+z+6A+vb/Gsv/7b/9t/Kd8uZfuf4vWvLRtc6TVBUAAAAASUVORK5CYII=";
  var ART_ROLE = "data:image/png;base64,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";
  var ART_CHRONO = "data:image/png;base64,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";
  var ART_SOLE = "data:image/png;base64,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";

  // src/game/41-lock-items.js
  var FAM2 = "Female3DCG";
  var GROUP = "ItemMisc";
  var ITEMS = [
    { tier: "cipher", name: "BnbCipherPadlock", desc: "Cipher Padlock", art: ART_CIPHER },
    { tier: "role", name: "BnbRoleLatch", desc: "Role Latch", art: ART_ROLE },
    { tier: "chrono", name: "BnbChronoPadlock", desc: "Chrono Padlock", art: ART_CHRONO },
    { tier: "sole", name: "BnbSolePadlock", desc: "Sole-Key Padlock", art: ART_SOLE },
    { tier: "vault", name: "BnbSovereignVault", desc: "Sovereign Vault", art: ART_SOLE }
  ];
  var LI = { plSent: 0, plSendFailed: 0, plGot: 0, prevHooked: false, prevDrew: 0, imgHooked: false, imgAsked: 0, imgLast: "", domHooked: false, domFixed: 0, mo: null, done: false, why: "", ok: {}, seeded: 0, panelOn: false, shown: 0, msg: "", msgAt: 0, hooked: false, wipeNoted: /* @__PURE__ */ new Set() };
  var ours = (n) => ITEMS.some((x) => x.name === n);
  var reg = (n) => typeof W.AssetGet === "function" && !!W.AssetGet(FAM2, GROUP, n);
  function lockItemsInit() {
    if (S.lockItemsOn === false) {
      LI.why = "switched off (/pm item locks on)";
      return;
    }
    try {
      for (const it of ITEMS) EXTRA_ART[it.name] = it.art;
      if (typeof W.AssetGet !== "function" || typeof W.AssetGroupGet !== "function") {
        LI.why = "the game's asset functions aren't there";
        return;
      }
      const G = W.AssetGroupGet(FAM2, GROUP);
      if (!G) {
        LI.why = "there's no " + GROUP + " group";
        return;
      }
      if (typeof W.AssetAdd !== "function") {
        LI.why = "this game version has no AssetAdd";
        return;
      }
      for (const it of ITEMS) {
        if (!reg(it.name)) {
          try {
            W.AssetAdd(G, { Name: it.name, Value: -1, Random: false, Difficulty: 0, Time: 5, RemoveTime: 5, IsLock: true, Wear: false }, W.AssetFemale3DCGExtended || {});
          } catch (e) {
            warn("lock item:", e);
          }
          const a2 = reg(it.name) ? W.AssetGet(FAM2, GROUP, it.name) : null;
          if (a2) a2.Description = it.desc;
        }
        LI.ok[it.name] = reg(it.name);
      }
      seedPictures();
      watchImages();
      if (!LI.prevHooked) LI.prevHooked = !!hook("DrawAssetPreview", 5, (args, next2) => {
        const r = next2(args);
        try {
          previewOverlay(args);
        } catch (e) {
        }
        return r;
      });
      if (!LI.imgHooked) LI.imgHooked = !!hook("DrawGetImage", 5, (args, next2) => {
        const a2 = artFor(args[0]);
        if (a2) {
          LI.imgAsked++;
          LI.imgLast = String(args[0]).slice(-70);
          if (a2.ready) return a2.img;
        }
        return next2(args);
      });
      if (!LI.panelOn) {
        LI.panelOn = true;
        setInterval(() => {
          try {
            plockTick();
          } catch (e) {
            warn("plock:", e);
          }
        }, 2e3);
        setInterval(() => {
          try {
            lockScreenTick();
          } catch (e) {
            warn("lock screen:", e);
          }
        }, 600);
      }
      if (!LI.hooked) {
        LI.hooked = !!hook("DialogExtendItem", 5, (args, next2) => {
          const f = lockFrom(args[0], args[1]);
          if (f && f.lock) {
            try {
              openLockScreen(f);
              return;
            } catch (e) {
              warn("lock screen:", e);
            }
          }
          return next2(args);
        });
      }
      LI.done = true;
      lockItemsSync();
    } catch (e) {
      warn("lock items:", e);
      LI.why = String(e && e.message || e);
    }
  }
  var ART = /* @__PURE__ */ new Map();
  function artFor(src) {
    if (typeof src !== "string" || src.indexOf("Bnb") < 0) return null;
    const m = /(?:^|\/)Preview\/(Bnb[A-Za-z0-9]+)\.png(?:\?.*)?$/.exec(src);
    if (!m) return null;
    const it = ITEMS.find((x) => x.name === m[1]);
    if (!it) return null;
    let a2 = ART.get(it.name);
    if (!a2) {
      const img = new W.Image();
      a2 = { img, ready: false };
      img.onload = () => {
        a2.ready = img.naturalWidth > 0;
      };
      img.src = it.art;
      ART.set(it.name, a2);
    }
    return a2;
  }
  var IMG_SEL = 'img[src*="/Preview/Bnb"]';
  function fixImg(img) {
    try {
      const src = img.getAttribute("src") || "";
      if (!src || src.slice(0, 5) === "data:" || src.slice(0, 5) === "blob:") return;
      const m = /(?:^|\/)Preview\/(Bnb[A-Za-z0-9]+)\.png(?:\?.*)?$/.exec(src);
      const it = m && ITEMS.find((x) => x.name === m[1]);
      if (it) {
        img.setAttribute("src", it.art);
        LI.domFixed++;
      }
    } catch (e) {
    }
  }
  function watchImages() {
    const doc = W.document, MO = W.MutationObserver;
    if (!doc || !doc.documentElement || !MO || LI.mo) return;
    const scan = (node) => {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === "IMG") fixImg(node);
      if (node.querySelectorAll) for (const img of node.querySelectorAll(IMG_SEL)) fixImg(img);
    };
    try {
      LI.mo = new MO((records) => {
        for (const record of records) {
          if (record.type === "attributes") scan(record.target);
          else for (const node of record.addedNodes) scan(node);
        }
      });
      LI.mo.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
      LI.domHooked = true;
      scan(doc.documentElement);
    } catch (e) {
      LI.mo = null;
    }
  }
  function previewOverlay(args) {
    if (LI.imgAsked > 0) return;
    const A = args[2], it = A && ITEMS.find((x) => x.name === A.Name);
    if (!it || typeof W.DrawImageResize !== "function") return;
    const o = args[3] || {}, w = Number(o.Width) || 225, h = Number(o.Height) || 275, side = Math.min(w - 4, h - (o.Description === false ? 4 : 54));
    W.DrawImageResize(it.art, args[0] + 2 + (w - 4 - side) / 2, args[1] + 2, side, side);
    LI.prevDrew++;
  }
  function seedPictures() {
    const cache = W.DrawCacheImage;
    if (!cache || typeof cache.set !== "function") return;
    for (const it of ITEMS) {
      try {
        const img = new W.Image();
        img.src = it.art;
        for (const k of ["Assets/Female3DCG/" + GROUP + "/Preview/" + it.name + ".png"]) {
          cache.set(k, img);
          LI.seeded++;
        }
      } catch (e) {
        warn("seed:", e);
      }
    }
  }
  function lockItemsSync() {
    const C2 = P();
    if (!LI.done || !C2 || typeof W.InventoryAdd !== "function" || !Array.isArray(C2.Inventory)) return;
    for (const it of ITEMS) {
      if (!LI.ok[it.name]) continue;
      const has2 = C2.Inventory.some((i) => i && i.Name === it.name && i.Group === GROUP), want = have(it.tier) > 0;
      try {
        if (want && !has2) W.InventoryAdd(C2, it.name, GROUP, false);
        else if (!want && has2) C2.Inventory = C2.Inventory.filter((i) => !(i && i.Name === it.name && i.Group === GROUP));
      } catch (e) {
        warn("lock item menu:", e);
      }
    }
  }
  var lockItemFor = (tierId) => {
    const it = ITEMS.find((x) => x.tier === tierId);
    return it && LI.ok[it.name] && reg(it.name) ? it.name : null;
  };
  var lockItemsStatus = () => LI.done ? ITEMS.filter((x) => LI.ok[x.name]).length + " lock items registered, " + LI.seeded + " pictures seeded, the game asked for our pictures " + LI.imgAsked + " time(s)" + (LI.imgLast ? " (last: " + LI.imgLast + ")" : "") + ", " + (LI.imgHooked ? "loader hooked" : "loader NOT hooked") + ", " + (LI.prevHooked ? "preview hooked, drew our picture " + LI.prevDrew + " times" : "preview NOT hooked") + ", DOM icon observer " + (LI.domHooked ? "on (" + LI.domFixed + " fixed)" : "unavailable") + ", cache, lock panel shown " + LI.shown + " time(s), " + PL.size + " wearer sync(s), " + PR.size + " remote-placement sync(s), lock messages sent " + LI.plSent + " / received " + LI.plGot + (LI.plSendFailed ? " (" + LI.plSendFailed + " failed send attempt(s))" : "") : "lock items not available: " + (LI.why || "not started");
  var ROLEKEYS = ["", "anyone", "friend", "whitelist", "family", "lover", "owner"];
  var PENS2 = [0, 5, 15, 30, 60];
  var pkey = (mn, g2) => mn + ":" + g2;
  var tierOfName = (n) => (ITEMS.find((x) => x.name === n) || {}).tier || "";
  var hashOk = (v) => /^[a-z0-9]{1,16}$/.test(String(v));
  function cleanS(x) {
    x = x && typeof x === "object" ? x : {};
    const e = Number(x.end) || 0, c = x.code && typeof x.code === "object" && hashOk(x.code.salt) && hashOk(x.code.h) ? { salt: String(x.code.salt), h: String(x.code.h), type: x.code.type === "pw" ? "pw" : "pin" } : null;
    const nums = (Array.isArray(x.nums) ? x.nums : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1e9).filter((n, i, a2) => a2.indexOf(n) === i).slice(0, 10);
    const rm = ROLEKEYS.includes(x.roleMin) ? x.roleMin : x.open === "anyone" ? "anyone" : "";
    return {
      may: Array.isArray(x.may) ? x.may.map(Number).filter((n) => n > 0).slice(0, 40) : null,
      note: String(x.note || "").slice(0, 140),
      end: e > 0 && e < now() + 31 * 864e5 ? e : 0,
      hide: !!x.hide,
      hideSettings: !!x.hideSettings,
      roleMin: rm,
      nums,
      code: c,
      hasCode: !!c || x.hasCode === true,
      ctype: c ? c.type : x.ctype === "pw" ? "pw" : x.ctype === "pin" ? "pin" : "",
      pen: PENS2.includes(Number(x.pen)) ? Number(x.pen) : 0,
      guard: !!x.guard,
      guardName: ours(x.guardName) ? x.guardName : "",
      guardBy: Math.max(0, Number(x.guardBy) || 0),
      guardAsset: String(x.guardAsset || "").slice(0, 60),
      guardColor: [].concat(x.guardColor || []).slice(0, 12).map((v) => String(v).slice(0, 20)),
      lockName: ours(x.lockName) ? x.lockName : "",
      tamperPenalty: PENS2.includes(Number(x.tamperPenalty)) ? Number(x.tamperPenalty) : 0,
      tamperAlert: x.tamperAlert !== false,
      setupAt: Math.max(0, Number(x.setupAt) || 0),
      log: (Array.isArray(x.log) ? x.log : []).slice(-20).map((e2) => ({ t: Number(e2.t) || 0, s: String(e2.s || "").slice(0, 100) }))
    };
  }
  function logLock(s, text) {
    s.log = (s.log || []).concat({ t: now(), s: String(text).slice(0, 100) }).slice(-20);
  }
  var pubS = (s) => {
    const o = Object.assign({}, s);
    delete o.code;
    return o;
  };
  var PLS = /* @__PURE__ */ new Map();
  var plSnap = (s) => ({ end: s.end || 0, guard: !!s.guard, guardName: s.guardName || "", guardBy: s.guardBy || 0, hasCode: !!s.hasCode, code: s.code ? { salt: s.code.salt, h: s.code.h } : null, pen: s.pen || 0, tamperPenalty: s.tamperPenalty || 0, tamperAlert: s.tamperAlert !== false, roleMin: s.roleMin || "", nums: (s.nums || []).slice() });
  var plSeal = (k, s) => {
    if (ST.plseal && s) ST.plseal[k] = { snap: plSnap(s) };
  };
  var plUnseal = (k) => {
    if (ST.plseal) delete ST.plseal[k];
  };
  var isKeyCraft = (it) => !!(it && it.Craft && String(it.Craft.Name || "").indexOf("Playmates lock") >= 0);
  var getS = (mn, g2) => {
    const k = pkey(mn, g2), mine = P() && P().MemberNumber === mn;
    return cleanS(mine && ST.plocks && ST.plocks[k] || PLS.get(k) || ST.plocks && ST.plocks[k] || null);
  };
  var mineC = (C2) => C2 === P() || C2.ID === 0;
  function adopt(C2, it) {
    if (isKeyCraft(it)) return;
    const g2 = it.Asset.Group.Name, k = pkey(C2.MemberNumber, g2), name = it.Property.LockedBy, old = ST.plocks[k];
    if (old && (old.lockName === name || old.guard)) return;
    if (old && !old.lockName) {
      old.lockName = name;
      save();
      return;
    }
    const by = Number(it.Property.LockMemberNumber) || 0;
    const n = cleanS(Object.assign({}, old ? {} : PLS.get(k), { lockName: name, guard: true, guardName: name, guardBy: by || Number(C2.MemberNumber), guardAsset: it.Asset.Name, guardColor: it.Color, setupAt: now() }));
    ST.plocks[k] = Object.assign({ by }, n);
    plSeal(k, n);
    PLS.set(k, pubS(n));
    save();
  }
  function lockFrom(a2, b) {
    const C2 = W.CurrentCharacter;
    if (!C2) return null;
    let src = [b, a2].find((x) => x && x.Property && ours(x.Property.LockedBy)) || null;
    if (!src && [a2, b].some((x) => x && x.Asset && ours(x.Asset.Name)) && C2.FocusGroup && typeof W.InventoryGet === "function") {
      const it = W.InventoryGet(C2, C2.FocusGroup.Name);
      if (it && it.Property && ours(it.Property.LockedBy)) src = it;
    }
    if (!src) return null;
    const g2 = src.Asset && src.Asset.Group && src.Asset.Group.Name || C2.FocusGroup && C2.FocusGroup.Name || "";
    return { C: C2, it: src, g: g2, lock: ITEMS.find((x) => x.name === src.Property.LockedBy), mn: mineC(C2) ? P() && P().MemberNumber : C2.MemberNumber };
  }
  var focusNow = () => lockFrom(W.DialogFocusItem, W.DialogFocusSourceItem);
  function who(f) {
    const placer = Number(f.it.Property.LockMemberNumber) || 0, self = mineC(f.C), me0 = P() && P().MemberNumber, s = getS(f.mn, f.g), tier = f.lock.tier;
    const viaKey = !self && klockHeld(f.C.MemberNumber);
    const isPlacer = !!placer && placer === me0, listed = !self && tierHas(tier, "holders") && s.nums.includes(me0);
    const setupLeft = self && isPlacer && tierHas(tier, "setup") ? Math.max(0, (s.setupAt || now()) + SETUP_MS - now()) : 0;
    const solo = self && isPlacer && !tierHas(tier, "setup") && !s.nums.length && !s.roleMin;
    const owns = !self && Number(f.C.Ownership && f.C.Ownership.MemberNumber) === me0;
    const holder = !self && (isPlacer || listed || (tierHas(tier, "sole") || tierHas(tier, "setup")) && owns || (s.may || []).includes(me0));
    const manage = holder || solo || setupLeft > 0;
    const byRole = !self && !holder && !s.may && (tierHas(tier, "sole") || tierHas(tier, "roles") && !!s.roleMin);
    return { placer, self, me0, viaKey, isPlacer, s, tier, listed, byRole, manage, setupLeft, canManageTimer: manage, canManageProtection: manage, key: manage || viaKey, byCode: tierHas(tier, "code") && s.hasCode };
  }
  var left2 = (ms) => {
    const m = Math.ceil(ms / 6e4);
    return m >= 1440 ? Math.floor(m / 1440) + "d " + Math.floor(m % 1440 / 60) + "h" : m >= 60 ? Math.floor(m / 60) + "h " + m % 60 + "m" : m + " min";
  };
  var say2 = (t) => {
    LI.msg = t;
    LI.msgAt = now();
    local(t);
  };
  var refusal = (r) => r.why === "wait" ? "Too many wrong tries: wait " + r.wait + " min." : r.why === "code" ? "Wrong code." + (r.wait ? " You can't try again for " + r.wait + " min." : "") : r.why === "need" ? "This lock needs its code." : "You don't hold the key to this lock.";
  function codeProblem(type, c) {
    return type === "pw" ? c.length >= 6 && c.length <= 32 ? "" : "A password is 6 to 32 characters." : /^\d{6}$/.test(c) ? "" : "A PIN is exactly 6 digits.";
  }
  var LOCKED_OUT = /* @__PURE__ */ new Map();
  function mayOpen(it, s, tier, from, code, g2) {
    if (holds(it, s, tier, from)) return { ok: true };
    if (tierHas(tier, "code") && s.code && code) {
      const k = g2 + ":" + from, until = LOCKED_OUT.get(k) || 0;
      if (now() < until) return { ok: false, why: "wait", wait: Math.ceil((until - now()) / 6e4) };
      if (cyrb(s.code.salt + ":" + code) === s.code.h) {
        LOCKED_OUT.delete(k);
        return { ok: true };
      }
      if (s.pen) {
        LOCKED_OUT.set(k, now() + s.pen * 6e4);
        if (tierHas(tier, "timer") && s.end) {
          s.end += s.pen * 6e4;
          const key = pkey(P().MemberNumber, g2), current = Object.assign({}, ST.plocks[key] || {}, s);
          if (tierHas(tier, "log")) logLock(current, "Wrong code; penalty added");
          ST.plocks[key] = current;
          plSeal(key, current);
          PLS.set(key, pubS(current));
          save();
          plockSend(true);
        }
      }
      return { ok: false, why: "code", wait: s.pen };
    }
    return { ok: false, why: tierHas(tier, "code") && s.code ? "need" : "no" };
  }
  function holds(it, s, tier, from) {
    if (!from || P() && from === P().MemberNumber) return false;
    return Number(it.Property.LockMemberNumber) === from || tierHas(tier, "holders") && s.nums.includes(from) || (tierHas(tier, "sole") || tierHas(tier, "setup")) && roleRankOf(from) >= ROLE_RANK.owner || tierHas(tier, "roles") && !!s.roleMin && (s.roleMin === "anyone" || roleRankOf(from) >= ROLE_RANK[s.roleMin]);
  }
  function saveFor(f, d) {
    const w0 = who(f);
    if (!w0.manage) return "You don't have permission to change these settings.";
    const w = Object.assign({}, w0, { isPlacer: true });
    const t = w.tier, prev = w.s, k = pkey(f.mn, f.g), pub = {};
    if (w.isPlacer && tierHas(t, "note")) pub.note = String(d.note || "").slice(0, 140);
    if (w.isPlacer && tierHas(t, "roles")) pub.roleMin = ROLEKEYS.includes(d.roleMin) ? d.roleMin : "";
    if (tierHas(t, "guard") && w.isPlacer) pub.guard = !!d.guard;
    if (tierHas(t, "punish") && w.canManageProtection) {
      pub.tamperPenalty = tierHas(t, "timer") && PENS2.includes(Number(d.tamperPenalty)) ? Number(d.tamperPenalty) : 0;
      pub.tamperAlert = !!d.tamperAlert;
    }
    if (tierHas(t, "guard") && w.isPlacer && d.guard) {
      pub.guardName = f.it.Property.LockedBy;
      pub.guardBy = Number(f.it.Property.LockMemberNumber) || 0;
      pub.guardAsset = String(f.it.Asset && f.it.Asset.Name || "").slice(0, 60);
    } else if (w.isPlacer && !d.guard) {
      pub.guardName = "";
      pub.guardBy = 0;
      pub.guardAsset = "";
    }
    if (tierHas(t, "setup") && w.self && prev.setupAt && now() >= prev.setupAt + SETUP_MS) return "The 2-minute setup window has ended.";
    const nums = String(d.nums || "").split(/[^0-9]+/).filter(Boolean).map(Number);
    pub.nums = w.isPlacer && tierHas(t, "holders") ? nums : prev.nums;
    pub.end = tierHas(t, "timer") && d.hrs !== null && d.hrs !== void 0 && (w.isPlacer || w.canManageTimer) ? Number(d.hrs) ? now() + Number(d.hrs) * 36e5 : 0 : prev.end;
    pub.hide = tierHas(t, "retime") && (w.isPlacer || w.canManageTimer) ? !!d.hide : prev.hide;
    pub.hideSettings = w.isPlacer && tierHas(t, "hidden") ? !!d.hideSettings : prev.hideSettings;
    let code, clear = false;
    if (w.isPlacer && tierHas(t, "code")) {
      pub.pen = PENS2.includes(Number(d.pen)) ? Number(d.pen) : 0;
      if (d.clearCode) {
        clear = true;
        delete ST.plcodes[k];
      } else if (d.newCode) {
        const bad = codeProblem(d.ctype, String(d.newCode));
        if (bad) return bad;
        const salt = Math.random().toString(36).slice(2, 10);
        code = { salt, h: cyrb(salt + ":" + d.newCode), type: d.ctype === "pw" ? "pw" : "pin" };
        ST.plcodes[k] = String(d.newCode);
      }
    }
    if (w.self) {
      const cur = Object.assign({}, ST.plocks[k] || {}), n = cleanS(Object.assign({}, cur, pub, { code: clear ? null : code || cur.code || null }));
      if (tierHas(t, "setup") && !n.setupAt) n.setupAt = now();
      if (tierHas(t, "log") && (w.isPlacer || w.canManageProtection)) logLock(n, "Settings updated");
      ST.plocks[k] = Object.assign({ by: w.placer }, n);
      plSeal(k, n);
      PLS.set(k, pubS(n));
      save();
      plockSend(true);
    } else {
      const n = cleanS(Object.assign({}, prev, pub, { hasCode: clear ? false : !!code || prev.hasCode, ctype: code ? code.type : prev.ctype }));
      if (tierHas(t, "log") && (w.isPlacer || w.canManageProtection)) logLock(n, "Settings updated");
      PLS.set(k, n);
      save();
      send("plset", { mn: f.mn, g: f.g, s: pub, code: code || null, clearCode: clear }, f.C.MemberNumber);
    }
    say2("🔒 Saved the settings on the " + f.lock.desc + ".");
    return "";
  }
  function unlockSelf(g2, byName) {
    const C2 = P();
    if (!C2 || !Array.isArray(C2.Appearance) || typeof W.InventoryUnlock !== "function") return false;
    const it = C2.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g2 && i.Property && ours(i.Property.LockedBy));
    if (!it) return false;
    const nm2 = ITEMS.find((x) => x.name === it.Property.LockedBy);
    try {
      W.InventoryUnlock(C2, it);
      delete ST.plocks[pkey(C2.MemberNumber, g2)];
      plUnseal(pkey(C2.MemberNumber, g2));
      delete ST.plcodes[pkey(C2.MemberNumber, g2)];
      PLS.delete(pkey(C2.MemberNumber, g2));
      save();
      RELEASED.set(g2, now());
      for (const e of [...PL.values(), ...PR.values()]) if (!e.mn || e.mn === C2.MemberNumber) {
        e.l = e.l.filter((x) => x.g !== g2);
        e.applied.delete(g2);
      }
      if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2, true, false);
      if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
      plockSend(true);
      local("🔓 " + (byName ? byName + " opened" : "Opened") + " your " + (nm2 ? nm2.desc : "lock") + ".");
      return true;
    } catch (e) {
      warn("unlock self:", e);
      return false;
    }
  }
  function unlockNow(f, code) {
    const w = who(f);
    if (w.viaKey) {
      klockGiveKey(f.C.MemberNumber);
      say2("🔑 You gave " + (f.C.Name || "them") + " the key. It opens when their game answers.");
      return;
    }
    if (w.self) {
      if (w.key) {
        if (!unlockSelf(f.g, "")) say2("Couldn't open it.");
        return;
      }
      if (w.isPlacer) {
        say2("You're locked out. A keyholder can open it, and /pm safeword always frees you.");
        return;
      }
      const r = mayOpen(f.it, w.s, w.tier, w.me0, String(code || ""), f.g);
      if (r.ok) {
        if (!unlockSelf(f.g, "")) say2("Couldn't open it.");
      } else say2(refusal(r));
      return;
    }
    send("plopen", { g: f.g, code: String(code || "").slice(0, 32) }, f.C.MemberNumber);
    say2("🔓 Asked " + (f.C.Name || "them") + "'s game to open the " + f.lock.desc + ".");
  }
  var PL = /* @__PURE__ */ new Map();
  var PR = /* @__PURE__ */ new Map();
  var RELEASED = /* @__PURE__ */ new Map();
  var PLOCK_TTL = 5 * 6e4;
  var mySig = "";
  var myAt = 0;
  var lastAnnounce = 0;
  var myRemote = /* @__PURE__ */ new Set();
  function locksOn(C2) {
    const out = [];
    if (!C2 || !Array.isArray(C2.Appearance)) return out;
    for (const it of C2.Appearance) if (it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group) {
      const s = getS(C2.MemberNumber, it.Asset.Group.Name);
      if (C2 === P()) s.may = (W.ChatRoomCharacter || []).map((c) => Number(c && c.MemberNumber)).filter((n) => holds(it, s, tierOfName(it.Property.LockedBy), n)).slice(0, 40);
      out.push({ g: it.Asset.Group.Name, n: it.Property.LockedBy, by: Number(it.Property.LockMemberNumber) || 0, s: pubS(s) });
    }
    return out.slice(0, 12);
  }
  function myLocks() {
    return locksOn(P());
  }
  function plockSend(force) {
    if (!LI.panelOn) return;
    if (!inRoom()) return;
    const me0 = P() && Number(P().MemberNumber), remote = [], active = /* @__PURE__ */ new Set();
    let roomLockCount = 0;
    for (const C2 of W.ChatRoomCharacter || []) {
      const mn = Number(C2 && C2.MemberNumber);
      if (!mn || mn === me0) continue;
      const l2 = locksOn(C2).slice(0, Math.max(0, 12 - roomLockCount));
      if (l2.length) {
        remote.push({ mn, l: l2 });
        active.add(mn);
        roomLockCount += l2.length;
      }
    }
    for (const mn of myRemote) if (!active.has(mn)) remote.push({ mn, l: [] });
    const l = myLocks(), payload = { l, r: remote }, sig = JSON.stringify(payload);
    if (!force && sig === mySig && now() - myAt < 6e4) return;
    if (!l.length && !remote.length && !mySig && !force) return;
    if (send("plock", payload)) {
      mySig = sig;
      myAt = now();
      LI.plSent++;
      myRemote.clear();
      for (const mn of active) myRemote.add(mn);
    } else LI.plSendFailed++;
  }
  function plockPeer() {
    if (!LI.panelOn || !inRoom()) return;
    const t = now();
    if (t - lastAnnounce < 3e3) return;
    lastAnnounce = t;
    plockSend(true);
  }
  function plockMsg(m, from) {
    if (!LI.panelOn) return;
    LI.plGot++;
    const valid = (list) => (Array.isArray(list) ? list : []).slice(0, 12).filter((x) => x && typeof x.g === "string" && /^Item[A-Za-z]{2,40}$/.test(x.g) && ours(x.n)).map((x) => ({ g: x.g, n: x.n, by: Number(x.by) || 0, s: cleanS(x.s) }));
    const l = valid(m.l);
    const old = PL.get(from);
    if (old) {
      for (const x of old.l) if (!l.some((y) => y.g === x.g)) PLS.delete(pkey(from, x.g));
    }
    for (const x of l) PLS.set(pkey(from, x.g), x.s);
    PL.set(from, { l, at: now(), applied: old ? old.applied : /* @__PURE__ */ new Map() });
    applyPl(from);
    for (const state of (Array.isArray(m.r) ? m.r : []).slice(0, 12)) {
      const mn = Number(state && state.mn);
      if (!mn || mn === from || !Array.isArray(state.l)) continue;
      const remoteOld = PR.get(from + ":" + mn), remoteLocks = valid(state.l);
      if (!remoteLocks.length && !(remoteOld && remoteOld.l.length)) continue;
      const mine = mn === Number(P() && P().MemberNumber), told = (g2) => !!PL.get(mn) && PL.get(mn).l.some((y) => y.g === g2);
      if (!mine && remoteOld) {
        for (const x of remoteOld.l) if (!told(x.g) && !remoteLocks.some((y) => y.g === x.g)) PLS.delete(pkey(mn, x.g));
      }
      if (!mine) {
        for (const x of remoteLocks) if (!told(x.g)) PLS.set(pkey(mn, x.g), x.s);
      }
      const key = from + ":" + mn, entry = { mn, from, l: remoteLocks, at: now(), applied: remoteOld ? remoteOld.applied : /* @__PURE__ */ new Map() };
      PR.set(key, entry);
      applyPlState(mn, entry);
    }
  }
  function plockSnapshot(it) {
    const p = it.Property, own = (k) => Object.prototype.hasOwnProperty.call(p, k);
    return {
      item: it,
      hadProperty: !!p,
      hadLockedBy: !!p && own("LockedBy"),
      lockedBy: p && p.LockedBy,
      hadMember: !!p && own("LockMemberNumber"),
      member: p && p.LockMemberNumber,
      hadLockEffect: !!(p && Array.isArray(p.Effect) && p.Effect.includes("Lock")),
      appliedName: "",
      appliedBy: 0
    };
  }
  function restorePlock(s) {
    const p = s.item && s.item.Property;
    if (!p || p.LockedBy !== s.appliedName || (Number(p.LockMemberNumber) || 0) !== s.appliedBy) return false;
    if (s.hadLockedBy) p.LockedBy = s.lockedBy;
    else delete p.LockedBy;
    if (s.hadMember) p.LockMemberNumber = s.member;
    else delete p.LockMemberNumber;
    if (!s.hadLockEffect && Array.isArray(p.Effect)) {
      const i = p.Effect.indexOf("Lock");
      if (i >= 0) p.Effect.splice(i, 1);
      if (!p.Effect.length && !(s.hadProperty && Object.prototype.hasOwnProperty.call(p, "Effect"))) delete p.Effect;
    }
    if (!s.hadProperty && Object.keys(p).length === 0) delete s.item.Property;
    return true;
  }
  function applyPlState(mn, e) {
    const C2 = charOf(mn);
    if (!e || !C2 || !Array.isArray(C2.Appearance) || typeof W.InventoryGet !== "function") return;
    let ch = false;
    for (const x of e.l) {
      if (C2 === P() && (e.from !== x.by || now() - (RELEASED.get(x.g) || 0) < 15e3)) continue;
      const it = W.InventoryGet(C2, x.g);
      if (!it) continue;
      let s = e.applied.get(x.g);
      if (!s && it.Property && it.Property.LockedBy === x.n && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) continue;
      if (!s || s.item !== it) {
        s = plockSnapshot(it);
        e.applied.set(x.g, s);
      }
      const p = it.Property || (it.Property = {});
      if (p.LockedBy !== x.n || (Number(p.LockMemberNumber) || 0) !== x.by || !Array.isArray(p.Effect) || !p.Effect.includes("Lock")) ch = true;
      p.LockedBy = x.n;
      p.LockMemberNumber = x.by;
      if (!Array.isArray(p.Effect)) p.Effect = [];
      if (!p.Effect.includes("Lock")) p.Effect.push("Lock");
      s.appliedName = x.n;
      s.appliedBy = x.by;
    }
    for (const [g2, s] of [...e.applied]) {
      if (e.l.some((x) => x.g === g2)) continue;
      e.applied.delete(g2);
      if (C2 !== P() && restorePlock(s)) ch = true;
    }
    if (ch) {
      if (typeof W.CharacterRefresh === "function") {
        try {
          W.CharacterRefresh(C2, false, false);
        } catch (x) {
          warn("plock refresh:", x);
        }
      }
      if (C2 === P() && inRoom() && typeof W.ChatRoomCharacterUpdate === "function") {
        try {
          W.ChatRoomCharacterUpdate(C2);
        } catch (x) {
          warn("plock room update:", x);
        }
      }
    }
  }
  function applyPl(mn) {
    applyPlState(mn, PL.get(mn));
  }
  function plsetMsg(m, from) {
    const C2 = P(), g2 = String(m.g || "");
    if (!C2 || !Array.isArray(C2.Appearance) || !/^Item[A-Za-z]{2,40}$/.test(g2)) return;
    const it = C2.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g2 && i.Property && ours(i.Property.LockedBy));
    if (!it) return;
    adopt(C2, it);
    const k = pkey(C2.MemberNumber, g2), cur = getS(C2.MemberNumber, g2), t = tierOfName(it.Property.LockedBy), raw = m.s && typeof m.s === "object" ? m.s : {}, pub = cleanS(raw);
    const placer = Number(it.Property.LockMemberNumber) || 0;
    if (!holds(it, cur, t, from)) return;
    const n0 = Object.assign({}, cur);
    for (const key of ["note", "roleMin", "nums", "pen", "guard", "guardName", "guardBy", "guardAsset", "tamperPenalty", "tamperAlert", "end", "hide", "hideSettings"]) if (key in raw) n0[key] = pub[key];
    if (tierHas(t, "code") && (m.clearCode || m.code)) {
      n0.code = m.clearCode ? null : m.code;
      n0.hasCode = !m.clearCode;
      delete ST.plcodes[k];
    }
    const n = cleanS(n0);
    if (tierHas(t, "log")) logLock(n, "Settings updated by " + nameOf(from));
    ST.plocks[k] = Object.assign({ by: placer }, n);
    plSeal(k, n);
    PLS.set(k, pubS(n));
    save();
    plockSend(true);
    local("🔒 " + nameOf(from) + " changed the settings on your lock.");
  }
  function refuseLog(C2, g2, tier, from, why2) {
    if (!tierHas(tier, "log")) return;
    const s = ST.plocks && ST.plocks[pkey(C2.MemberNumber, g2)];
    if (s && s && typeof s === "object") {
      logLock(s, "Refused " + nameOf(from) + "'s attempt (" + why2 + ")");
      save();
    }
  }
  function plopenMsg(m, from) {
    const C2 = P(), g2 = String(m.g || "");
    if (!C2 || !Array.isArray(C2.Appearance)) return;
    const it = C2.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g2 && i.Property && ours(i.Property.LockedBy));
    if (!it) return;
    adopt(C2, it);
    const tier = tierOfName(it.Property.LockedBy), placer = Number(it.Property.LockMemberNumber) || 0;
    if (tierHas(tier, "sole") && from === placer && roleRankOf(from) < ROLE_RANK.whitelist && !(typeof W.confirm === "function" && W.confirm(nameOf(from) + " placed this Sole-Key lock and is asking to open it. Allow this request?"))) {
      refuseLog(C2, g2, tier, from, "no");
      send("plno", { g: g2, why: "no" }, from);
      local("🔒 You refused " + nameOf(from) + "'s Sole-Key request.");
      return;
    }
    const r = mayOpen(it, getS(C2.MemberNumber, g2), tier, from, String(m.code || "").slice(0, 32), g2);
    if (r.ok) unlockSelf(g2, nameOf(from));
    else {
      refuseLog(C2, g2, tier, from, r.why);
      send("plno", { g: g2, why: r.why, wait: r.wait || 0 }, from);
      local("🔒 " + nameOf(from) + " tried to open your lock and was refused.");
    }
  }
  function plnoMsg(m, from) {
    say2("🔒 " + nameOf(from) + "'s lock: " + refusal({ why: String(m.why || "no"), wait: Math.min(1440, Number(m.wait) || 0) }));
  }
  function plalertMsg(m, from) {
    local("🛡️ " + nameOf(from) + " reports tampering with a protected " + String(m.lock || "Playmates lock").slice(0, 40) + ". It was restored.");
  }
  function guardTargets(C2, s, placer) {
    const out = new Set([Number(placer), ...s.nums || []].filter((n) => n > 0 && n !== Number(C2.MemberNumber)));
    for (const c of W.ChatRoomCharacter || []) {
      const n = Number(c && c.MemberNumber);
      if (!n || n === Number(C2.MemberNumber)) continue;
      const role = roleRankOf(n);
      if (s.roleMin && (s.roleMin === "anyone" || role >= ROLE_RANK[s.roleMin]) || tierHas(tierOfName(s.guardName), "sole") && role >= ROLE_RANK.owner) out.add(n);
    }
    return [...out].slice(0, 12);
  }
  function restoreGuardedLocks(C2) {
    if (!C2 || C2 !== P() || !Array.isArray(C2.Appearance) || typeof W.InventoryLock !== "function") return;
    let changed = false;
    for (const [key, raw] of Object.entries(ST.plocks || {})) {
      const cut = key.indexOf(":"), mn = Number(key.slice(0, cut)), g2 = key.slice(cut + 1);
      if (cut < 1 || mn !== Number(C2.MemberNumber) || !/^Item[A-Za-z]{2,40}$/.test(g2)) continue;
      const saved2 = raw && typeof raw === "object" ? raw : {}, s = cleanS(saved2), name = s.guardName, by = s.guardBy || Number(saved2.by) || 0;
      if (!s.guard || !ours(name)) continue;
      let it = C2.Appearance.find((x) => x && x.Asset && x.Asset.Group && x.Asset.Group.Name === g2);
      if (it && it.Property && it.Property.LockedBy === name && Number(it.Property.LockMemberNumber) === by && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) continue;
      try {
        if (s.guardAsset && (!it || it.Asset.Name !== s.guardAsset && !(it.Property && it.Property.LockedBy))) {
          if (typeof W.InventoryWear !== "function") continue;
          W.InventoryWear(C2, s.guardAsset, g2, s.guardColor.length > 1 ? s.guardColor : s.guardColor[0]);
          it = W.InventoryGet(C2, g2);
        }
        if (!it) continue;
        W.InventoryLock(C2, it, name, by || Number(C2.MemberNumber), false);
        const current = W.InventoryGet(C2, g2) || it;
        if (!current.Property || current.Property.LockedBy !== name) continue;
        const n = cleanS(Object.assign({}, saved2, { guard: true, guardName: name, guardBy: by || Number(C2.MemberNumber) }));
        if (tierHas(tierOfName(name), "timer") && n.tamperPenalty && n.end) n.end = Math.min(now() + 30 * 864e5, n.end + n.tamperPenalty * 6e4);
        if (tierHas(tierOfName(name), "log")) logLock(n, "Removed without unlocking; lock restored");
        ST.plocks[key] = Object.assign({ by: n.guardBy }, n);
        plSeal(key, n);
        PLS.set(key, pubS(n));
        save();
        changed = true;
        const lock2 = ITEMS.find((x) => x.name === name);
        if (lock2 && tierHas(lock2.tier, "punish") && n.tamperAlert) for (const target of guardTargets(C2, n, n.guardBy)) send("plalert", { g: g2, lock: lock2.desc }, target);
        local("🛡️ A removed " + (lock2 ? lock2.desc : "Playmates lock") + " was restored.");
      } catch (e) {
        warn("restore protected lock:", e);
      }
    }
    if (changed) {
      if (typeof W.CharacterRefresh === "function") {
        try {
          W.CharacterRefresh(C2, true, false);
        } catch (e) {
          warn("refresh protected lock:", e);
        }
      }
      if (inRoom() && typeof W.ChatRoomCharacterUpdate === "function") {
        try {
          W.ChatRoomCharacterUpdate(C2);
        } catch (e) {
          warn("publish protected lock:", e);
        }
      }
    }
  }
  function plockTick() {
    const C0 = P();
    if (C0 && Array.isArray(C0.Appearance)) for (const it of C0.Appearance) {
      if (!(it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group)) continue;
      const k = pkey(C0.MemberNumber, it.Asset.Group.Name), tier = tierOfName(it.Property.LockedBy), g2 = it.Asset.Group.Name;
      if (!isKeyCraft(it) && !ST.plocks[k] && !(ST.plseal && ST.plseal[k])) {
        const relayed = PLS.get(k);
        if (relayed && relayed.lockName) {
          const saved2 = cleanS(relayed);
          ST.plocks[k] = Object.assign({ by: Number(it.Property.LockMemberNumber) || 0 }, saved2);
          plSeal(k, saved2);
          if (tierHas(tier, "log")) logLock(ST.plocks[k], "Settings restored after the saved data was wiped");
          local("🔒 Your lock settings were put back from the room after the saved data was lost.");
          if (saved2.guard && ours(saved2.guardName) && saved2.tamperAlert) for (const target of guardTargets(C0, saved2, saved2.guardBy || Number(it.Property.LockMemberNumber) || 0)) send("plalert", { g: g2, lock: (ITEMS.find((x) => x.name === saved2.guardName) || {}).desc || "Playmates lock" }, target);
          save();
        } else if (!LI.wipeNoted.has(k)) {
          LI.wipeNoted.add(k);
          local("🔒 Your " + ((ITEMS.find((x) => x.name === it.Property.LockedBy) || {}).desc || "Playmates lock") + " is still on, but its saved settings are gone.");
        }
      }
      adopt(C0, it);
      let s = getS(C0.MemberNumber, g2);
      if (tierHas(tier, "setup") && !s.setupAt && !isKeyCraft(it)) {
        s.setupAt = now();
        ST.plocks[k] = Object.assign({ by: Number(it.Property.LockMemberNumber) || 0 }, s);
        save();
      }
      if (tierHas(tier, "timer") && s.end && now() >= s.end) {
        local("⏳ The timer ran out.");
        unlockSelf(g2, "");
      }
    }
    restoreGuardedLocks(C0);
    plockSend();
    for (const [mn, e] of PL) {
      if (now() - e.at > PLOCK_TTL) {
        e.l = [];
        applyPl(mn);
        PL.delete(mn);
      } else applyPl(mn);
    }
    for (const [key, e] of PR) {
      if (now() - e.at > PLOCK_TTL) {
        e.l = [];
        applyPlState(e.mn, e);
        PR.delete(key);
      } else applyPlState(e.mn, e);
    }
  }
  function lockItemsSafeword() {
    const C2 = P();
    if (!C2 || !Array.isArray(C2.Appearance) || typeof W.InventoryUnlock !== "function") return 0;
    let n = 0;
    for (const it of C2.Appearance) {
      if (it && it.Property && ours(it.Property.LockedBy)) {
        try {
          W.InventoryUnlock(C2, it);
          n++;
        } catch (e) {
          warn("safeword unlock:", e);
        }
      }
    }
    for (const k of Object.keys(ST.plocks || {})) delete ST.plocks[k];
    for (const k of Object.keys(ST.plseal || {})) delete ST.plseal[k];
    PLS.clear();
    PL.clear();
    PR.clear();
    save();
    if (n) {
      try {
        if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C2, true, false);
        if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C2);
      } catch (e) {
      }
      local("🔓 Safeword: " + n + " Playmates lock" + (n === 1 ? "" : "s") + " opened.");
    }
    return n;
  }

  // src/physical/09-room.js
  var peers = /* @__PURE__ */ new Map();
  var lastOut = null;
  var lastIn = /* @__PURE__ */ new Map();
  var mouthOnMe = /* @__PURE__ */ new Map();
  var pendingInfer = /* @__PURE__ */ new Map();
  var bnbWait = /* @__PURE__ */ new Map();
  var nextFinish = null;
  var PEN_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach" };
  var CUM_TOY = /cum|ejaculat|squirt|breed|seed|load|spurt/;
  var PEN_ASSETS = { Penis: 3, SmallDildo: 2, LargeDildo: 4, StraponPanties: 3, StrapOnSmooth: 3, StrapOnStuds: 3, Tentacles: 4, UnicornHorn: 3, DildocornHorn: 4, GrilledSausage: 2, DildoGag: 3 };
  var PEN_WORD = /dildo|strap ?on|phallus|\bcock\b|penis|tentacle|vibrator|\bknot/;
  function dictGet(D, k) {
    const e = (Array.isArray(D) ? D : []).find((x) => x && x[k] != null);
    return e ? e[k] : null;
  }
  var dictTag = (D, tag, field) => {
    const e = (Array.isArray(D) ? D : []).find((x) => x && x.Tag === tag);
    return e ? e[field] : null;
  };
  function activityFacts(data2) {
    const D = Array.isArray(data2.Dictionary) ? data2.Dictionary : [];
    const cm = /^Chat(?:Other|Self)-(\w+)-(\w+)/.exec(String(data2.Content || ""));
    const name = String(dictGet(D, "ActivityName") || dictTag(D, "ActivityName", "Text") || (cm ? cm[2] : "") || "");
    const src = Number(dictGet(D, "SourceCharacter")) || Number(dictTag(D, "SourceCharacter", "MemberNumber")) || Number(data2.Sender) || 0;
    let tgt = Number(dictGet(D, "TargetCharacter")) || Number(dictTag(D, "TargetCharacter", "MemberNumber")) || 0;
    if (!tgt && cm && /^ChatSelf/.test(String(data2.Content))) tgt = src;
    const grp = String(dictGet(D, "FocusGroupName") || (cm ? cm[1] : "") || "");
    const A = D.find((x) => x && x.Tag === "ActivityAsset");
    return { name, src, tgt, grp, assetName: A ? String(A.AssetName || "") : "", assetGroup: A ? String(A.GroupName || "") : "", craftName: A ? String(A.CraftName || "") : "" };
  }
  function penOf(f) {
    const hole = PEN_HOLE[f.grp];
    if (!hole) return null;
    const byName = /^(?:Penetrate|Insert|Thrust|Fuck|Peg)/i.test(f.name);
    const a2 = f.assetName, C2 = a2 ? charOf(f.src) : null;
    const it = C2 && (C2.Appearance || []).find((i) => i && i.Asset && i.Asset.Name === a2 && (!f.assetGroup || i.Asset.Group && i.Asset.Group.Name === f.assetGroup));
    const t = it ? craftText(it) || f.craftName.toLowerCase() : f.craftName.toLowerCase();
    const toyish = !!a2 && a2 !== "Penis" && (!!PEN_ASSETS[a2] || PEN_WORD.test(t) || PEN_WORD.test(a2.toLowerCase()));
    const byToy = !byName && toyish && hole !== "stomach" && /^(?:MasturbateItem|Masturbate(?!Hand|Tongue|Fist)|Push|Slide|Pump|Stuff|Plunge)/i.test(f.name);
    if (!byName && !byToy) return null;
    const rough = /Fast|Rough|Hard/i.test(f.name);
    if (!a2 || a2 === "Penis") return { hole, tool: "cock", cum: true, strap: false, kind: "cum", ml: 0, potent: true, rough, size: Number(S.cockSize) || 4, label: "cock" };
    const tool = /tentacle/i.test(a2 + " " + t) ? "tentacle" : /strap/i.test(a2 + " " + t) || f.assetGroup === "ItemPelvis" ? "strap" : "toy";
    const label3 = String(it && it.Craft && it.Craft.Name || f.craftName || (tool === "strap" ? "strap-on" : tool === "tentacle" ? "tentacle" : it && it.Asset && it.Asset.Description ? String(it.Asset.Description).toLowerCase() : /dildo/i.test(a2) ? "dildo" : "toy")).slice(0, 40);
    const size = it ? toySize(it).size : PEN_ASSETS[a2] || 3;
    const base = { hole, tool, strap: tool !== "tentacle", rough, size, label: label3 };
    if (!CUM_TOY.test(t)) return Object.assign(base, { cum: false });
    return Object.assign(base, { cum: true, kind: kindOf(t), ml: parseAmount(t, 250), potent: TOY_WORDS.breed.test(t) });
  }
  var fuckNext = {};
  var actSeen = {};
  var actRoughNext = {};
  var penReactNext = {};
  function fuckedNow() {
    let best = 0, at = 0;
    for (const [mn, v] of lastIn) if (now() - v.at < 6e4 && v.at > at && charOf(mn)) {
      best = mn;
      at = v.at;
    }
    return best;
  }
  function actText(giver, receiver, pen, phase) {
    const G = charOf(giver), caged = G && hasPenis(G) && chastity(G).cage, tool = pen.tool || (pen.strap ? "strap" : "cock"), c = [];
    if (pen.hole === "stomach") c.push("act_throat_" + tool + "_" + phase, "act_throat_" + tool, "act_throat_" + phase, "act_throat");
    if (tool === "strap" && caged && phase === "first") c.push("act_strap_caged");
    c.push("act_" + tool + "_" + phase, "act_" + tool, "act_toy_" + phase, "act_toy");
    const key = c.find((k) => k && !/_$/.test(k) && LINES[k]);
    if (!key) return "";
    return line(mkey(key, moodWith(giver === me() ? receiver : giver)), giver, { t: receiver, hole: pen.hole, toy: pen.label });
  }
  function bodyKey(R2, pen, isMe) {
    const pe = hasPenis(R2), cg = chastity(R2);
    const band = isMe ? sorenessBand(soreSpot(pen.hole)) : "";
    if (band && LINES["fuckin_" + pen.hole + "_" + band]) return "fuckin_" + pen.hole + "_" + band;
    if (isMe && soreOf(soreSpot(pen.hole)) >= 6 && LINES["fuckin_" + pen.hole + "_sore"]) return "fuckin_" + pen.hole + "_sore";
    let key = "fuckin_" + pen.hole + (pen.hole === "butt" && pe ? cg.cage ? "_cage" : "_free" : "");
    if (isMe && S.gapeOn && (pen.hole === "butt" || pen.hole === "vulva") && ST.gape[pen.hole]) {
      const o = ST.gape[pen.hole].open, v = o >= 7 ? "_loose" : o <= 3 ? "_tight" : "";
      if (v && (!(pen.hole === "butt" && pe) || Math.random() < 0.5)) key = "fuckin_" + pen.hole + v;
    }
    return LINES[key] ? key : LINES["fuckin_" + pen.hole] ? "fuckin_" + pen.hole : "";
  }
  function sceneStats(giver, receiver, pen) {
    const hs = holeStat(pen.hole), sz = Number(pen.size) || 0;
    if (receiver === me()) {
      ST.stats.uses[hs] = (ST.stats.uses[hs] || 0) + 1;
      if (sz > (ST.stats.biggest[hs] || 0)) ST.stats.biggest[hs] = sz;
      partnerHit(giver, (pen.tool === "cock" ? "fucked your " : pen.tool === "strap" ? "pegged your " : "toyed your ") + holeWord(pen.hole), { hole: pen.hole });
      statLog(nameOf(giver) + (pen.tool === "cock" ? " started fucking your " : pen.tool === "strap" ? " started pegging your " : " put a " + (pen.label || "toy") + " in your ") + holeWord(pen.hole));
    } else if (giver === me()) {
      if (pen.tool === "cock") ST.stats.fucked++;
      else if (pen.tool === "strap") ST.stats.pegged++;
      else ST.stats.toyed++;
      partnerHit(receiver, (pen.tool === "cock" ? "you fucked their " : pen.tool === "strap" ? "you pegged their " : "you toyed their ") + holeWord(pen.hole), { hole: pen.hole });
      statLog("You started " + (pen.tool === "cock" ? "fucking " : pen.tool === "strap" ? "pegging " : "toying ") + nameOf(receiver) + "'s " + holeWord(pen.hole));
    }
    save();
  }
  var due = (map, k, ms) => {
    if (now() < (map[k] || 0)) return false;
    map[k] = now() + ms;
    return true;
  };
  var fuckGap = () => clamp(Number(S.fuckEvery) || 40, 8, 600) * 1e3 * rnd(0.8, 1.3);
  function penLines(giver, receiver, pen) {
    if (!S.on || !S.fuckLines) return "lines off (Narration → Lines while being fucked)";
    const k = giver + ":" + receiver + ":" + pen.hole, iGive = giver === me(), iTake = receiver === me();
    const first = now() - (actSeen[k] || 0) > 3 * MIN;
    actSeen[k] = now();
    if (first) sceneStats(giver, receiver, pen);
    const other = iGive ? receiver : giver, otherHasPM = peers.has(other), mood = moodWith(other);
    sceneTouch(other, (iGive ? "gave " : "took ") + pen.tool + " " + pen.hole);
    const sayAct = iGive || iTake && !otherHasPM && S.narrateNoPM;
    let act3 = "", phase = "";
    if (sayAct && first) phase = "first";
    else if (sayAct && pen.rough && due(actRoughNext, k, 25e3)) phase = "rough";
    if (phase) act3 = actText(giver, receiver, pen, phase);
    let body = "", bodyNote = "";
    const bodyMine = iTake || iGive && !otherHasPM && S.narrateNoPM;
    if (bodyMine && due(fuckNext, "in:" + k, fuckGap())) {
      const R2 = charOf(receiver), key = R2 ? bodyKey(R2, pen, iTake) : "";
      if (key) body = line(/_sore$/.test(key) ? key : mkey(key, mood), receiver, { t: giver, hole: pen.hole });
      bodyNote = key;
    } else if (iGive && !act3 && due(fuckNext, "out:" + k, fuckGap())) {
      body = line(pen.strap ? "fuckout_strap" : "fuckout_cock", me(), { t: receiver, hole: pen.hole });
      bodyNote = "giver line";
    }
    if (iTake && allowed(giver)) {
      const spot = soreSpot(pen.hole), over2 = Math.max(0, (Number(pen.size) || 3) - ((ST.gape[pen.hole] || {}).trained || 5));
      soreAdd(spot, ((pen.rough ? 0.5 : 0.2) + over2 * 0.1) * (pen.rough ? 1.4 : 1));
      addArousal(soreOf(spot) >= 8 ? 1 : pen.rough ? 4 : 3);
      if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3);
      desireTouch(giver, "pen");
    } else if (iGive) {
      addArousal(2);
      finishPrompt(receiver, pen);
    }
    const text = [act3, body].filter(Boolean).join(" ");
    if (text) say(text, { ambient: !act3 || phase === "rough" });
    if (iTake && allowed(giver) && soreOf(soreSpot(pen.hole)) < 3) {
      const uses = scene ? Number(scene.acts["took " + pen.tool + " " + pen.hole]) || 0 : 0;
      const band = reactionBand(soreSpot(pen.hole), uses);
      if (band && due(penReactNext, k, 35e3)) say(line("react_" + band, me(), { t: giver, area: holeWord(pen.hole), act: pen.tool + " play" }), { ambient: true });
    }
    if (!text) return "penetration " + pen.hole + " by " + pen.tool + ": no line (cooldown " + Math.max(0, Math.round(((fuckNext["in:" + k] || 0) - now()) / 1e3)) + "s)";
    return "penetration " + pen.hole + " by " + pen.tool + (act3 ? ", act " + phase : "") + (body ? ", body " + bodyNote : "");
  }
  function onActivity(data2) {
    const f = activityFacts(data2);
    if (!f.name) return;
    let what = "ignored";
    try {
      what = onActivityBody(f) || "ignored";
    } catch (e) {
      what = "ERROR: " + String(e && e.message || e).slice(0, 60);
      oops("activity", e);
    }
    traceAdd(f, what);
  }
  function onActivityBody(f) {
    const pen = penOf(f);
    if (f.src === me() && f.tgt && f.tgt !== me()) {
      if (!pen) return actionSeen(f) || "mine, not penetration or a table action";
      lastOut = Object.assign({ target: f.tgt, at: now() }, pen);
      return "I give: " + penLines(me(), f.tgt, pen);
    }
    if (f.tgt !== me()) return pen ? "not me (" + pen.tool + " in " + pen.hole + ")" : "not me";
    if (!f.src || f.src === me()) return "on myself";
    let what = "";
    if (pen) {
      lastIn.set(f.src, Object.assign({ at: now() }, pen));
      if (allowed(f.src)) gapeUse(pen.hole, pen.tool === "cock" ? Number(S.cockSize) || 4 : pen.size || 3);
      what = "I take: " + penLines(f.src, me(), pen);
    }
    if (f.grp === "ItemVulva" && /Lick|Kiss|Suck|Tongue/.test(f.name)) mouthOnMe.set(f.src, now());
    let milkedNow = false;
    if ((f.grp === "ItemNipples" || f.grp === "ItemBreast") && /Suck|Lick|Nibble|Milk/.test(f.name) && ST.breast.milk > 10 && S.allowMilking && allowed(f.src)) {
      const took = Math.min(ST.breast.milk, rnd(30, 90));
      ST.breast.milk -= took;
      ST.stats.milked += took;
      ST.stats.milkedTimes++;
      partnerHit(f.src, "drank from you");
      say(line("milked", me(), { t: f.src }));
      save();
      bridgeNudge();
      what = "milked " + Math.round(took) + " mL";
      milkedNow = true;
    }
    if (!pen && !milkedNow) {
      const a2 = actionSeen(f);
      if (a2) what = what ? what + "; " + a2 : a2;
    }
    return what || "no Playmates action for this";
  }
  function pentUpX() {
    if (!S.pentUp || !ST.lastClimax) return 1;
    const h = (now() - ST.lastClimax) / HOUR;
    return clamp(1 + h / 24, 1, 3) * (chastity(P()).cage ? 1.25 : 1);
  }
  var CLIMAX_BY = { eat: "climax_tongue", finger: "climax_fingers", fingerass: "climax_fingers", fist: "climax_fist", handjob: "climax_hand", suck: "climax_mouth", spank: "climax_spank", nipples: "climax_nipples" };
  function touchedBy() {
    let best = null;
    for (const [mn, v] of lastTouch) if (now() - v.at < 4e4 && charOf(mn) && CLIMAX_BY[v.id] && (!best || v.at > best[1].at)) best = [mn, v];
    return best;
  }
  function onMyClimax() {
    if (!S.on) return;
    const C2 = P(), c = chastity(C2), ruined = !!W.ActivityOrgasmRuined;
    ST.stats.orgasms++;
    if (ruined) ST.stats.ruined++;
    sceneAdd("orgasms", 1);
    const out = lastOut && now() - lastOut.at < 9e4 && charOf(lastOut.target) ? lastOut : null;
    const strapCum = out && out.strap && out.cum;
    const fk = fuckedNow(), tb = !fk ? touchedBy() : null;
    const realCock = hasPenis(C2) && !strapCum;
    const lvl2 = realCock ? ballsDrain(ruined) : 1, dry = realCock && S.ballsOn && lvl2 < 0.25;
    if (dry) ST.dryOnce = true;
    let said = false;
    if (hasPenis(C2) && !c.cage || strapCum) {
      const ml = Math.max(1, Math.round((strapCum ? out.ml : (Number(S.loadMl) || 120) * pentUpX() * loadFactor(lvl2)) * (ruined ? 0.3 : 1)));
      if (out && out.cum) {
        const nf = nextFinish;
        let mode = nf ? nf.mode || "on" : S.finish === "random" ? Math.random() < 0.5 ? "in" : "on" : S.finish === "outside" ? "on" : "in";
        const area = nf && nf.area || { stomach: "face", vulva: "tummy", butt: "back" }[out.hole] || "tummy";
        const plug = !!(nf && nf.plug && mode === "in" && out.hole !== "stomach");
        nextFinish = null;
        ST.stats.loadsGiven++;
        ST.stats.mlGiven += ml;
        sceneAdd("loadsOut", 1);
        sceneAdd("mlOut", ml);
        sceneTouch(out.target, "");
        partnerHit(out.target, mode === "in" ? "you came in their " + holeWord(out.hole) : "you came on them", { mlOut: mode === "in" ? ml : 0 });
        statLog("You came " + (mode === "in" ? "in " + nameOf(out.target) + "'s " + holeWord(out.hole) : "on " + nameOf(out.target)) + ", " + amountSay(ml) + (plug ? " and plugged them" : ""));
        const mood = moodWith(out.target);
        if (peers.has(out.target)) send("load", { hole: out.hole, ml, kind: out.kind || "cum", mode, areas: [area], strap: !!out.strap, potent: out.potent !== false, name: nameOfC(C2), plug }, out.target);
        else {
          const tgtC = charOf(out.target);
          const tgtPlugged = mode === "in" && !plug && out.hole !== "stomach" && tgtC && plugged(tgtC, out.hole);
          const key = mode === "in" ? out.strap ? "cum_in_strap" : dry ? "cum_in_dry" : tgtPlugged ? "cum_in_plug" : "cum_in" : "cum_on";
          say(line(mkey(key, mood), me(), { t: out.target, hole: out.hole, ml, area: areaWord(area), plug: tgtPlugged ? plugLabel(tgtC, out.hole) : "" }) + (plug ? " " + line("plug_after", me(), { t: out.target, hole: out.hole }) : ""));
        }
        said = true;
      } else if (hasPenis(C2)) {
        const mood = moodWith(fk || tb && tb[0] || 0);
        const boundSelf = !tb && !fk && !ruined && !restrictions(C2).hands;
        const key = ruined ? "cum_ruined" : tb && /hand|mouth/.test(CLIMAX_BY[tb[1].id]) ? CLIMAX_BY[tb[1].id] : dry ? "cum_self_dry" : fk ? "cum_fucked_free" : plugged(C2, "butt") ? "cum_self_plug" : boundSelf ? "cum_self_bound" : "cum_self";
        say(line(mkey(key, mood), me(), { t: fk || tb && tb[0], plug: plugLabel(C2, "butt") }));
        said = true;
        leakMess("cum", ["tummy", "thighs"], clamp(ml / 150, 0.6, 2));
      }
    } else if (hasPenis(C2) && c.cage) {
      say(line(fk ? "cum_fucked_cage" : plugged(C2, "butt") ? "cum_cage_plug" : "cum_cage", me(), { t: fk, plug: plugLabel(C2, "butt") }));
      leakMess("cum", ["thighs"], 0.6);
      said = true;
    }
    if (hasVagina(C2) && S.squirt && !ruined) {
      const mouth = [...mouthOnMe.entries()].find(([mn, at]) => now() - at < 6e4 && charOf(mn));
      const mood = moodWith(fk || mouth && mouth[0] || tb && tb[0] || 0);
      ST.stats.squirts++;
      if (mouth && !c.belt) {
        ST.stats.squirtFaces++;
        partnerHit(mouth[0], "you squirted in their face");
        if (peers.has(mouth[0])) send("splash", { areas: ["face"], kind: "cum", ml: S.squirtMl, name: nameOfC(C2) }, mouth[0]);
        say(line("squirt_face", me(), { t: mouth[0] }));
      } else if (!said && tb && !c.belt && /tongue|fingers|fist|spank|nipples/.test(CLIMAX_BY[tb[1].id])) {
        say(line(CLIMAX_BY[tb[1].id], me(), { t: tb[0] }));
        leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5));
      } else {
        say(line(mkey(c.belt ? "squirt_belt" : plugged(C2, "vulva") ? "squirt_plug" : fk ? "squirt_fucked" : "squirt", mood), me(), { t: fk, plug: plugLabel(C2, "vulva") }));
        leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5));
      }
    } else if (!said && tb && !hasPenis(C2)) say(line(CLIMAX_BY[tb[1].id], me(), { t: tb[0] }));
    if (!ST.log.length || now() - ST.log[ST.log.length - 1][0] > 5e3) statLog(ruined ? "Your orgasm was ruined" : "You came" + (fk ? " while " + nameOf(fk) + " was inside you" : tb ? " from " + nameOf(tb[0]) + "'s " + (ACTIONS.find((x) => x.id === tb[1].id) || {}).label : ""));
    ST.lastClimax = now();
    achCheck();
    save();
  }
  var areaWord = (a2) => ({ face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" })[a2] || a2;
  function onOtherClimax(mn) {
    const pin = lastIn.get(mn);
    if (scene && scene.who[mn]) sceneAdd("theirs", 1);
    if (!pin || now() - pin.at > 9e4 || !pin.cum || !charOf(mn)) return;
    clearTimeout(pendingInfer.get(mn));
    pendingInfer.set(mn, setTimeout(() => {
      pendingInfer.delete(mn);
      const ml = pin.strap ? pin.ml : Number(S.partnerLoadMl) || Number(S.loadMl) || 120;
      handleLoad(mn, { hole: pin.hole, ml, kind: pin.kind || "cum", mode: "in", areas: [], strap: pin.strap, potent: pin.potent !== false }, true);
    }, peers.has(mn) ? 4e3 : 1200));
  }
  var rateAt = /* @__PURE__ */ new Map();
  var rateOk = (from, type, ms) => {
    const k = type + ":" + from, t = now();
    if (t - (rateAt.get(k) || 0) < ms) return false;
    rateAt.set(k, t);
    return true;
  };
  var TOY_ACTS_OK = /^(?:inflate|deflate|squirt|buzz|thrust|pump|milk|empty|leak|climax)$/;
  var cleanToys = (a2) => (Array.isArray(a2) ? a2 : []).slice(0, 12).filter((t) => t && typeof t === "object").map((t) => ({
    key: String(t.key || "").slice(0, 40),
    label: String(t.label || "").slice(0, 40),
    acts: (Array.isArray(t.acts) ? t.acts : []).map(String).filter((x) => TOY_ACTS_OK.test(x)).slice(0, 8)
  }));
  var cleanAreas = (a2) => (Array.isArray(a2) ? a2 : []).filter((x) => typeof x === "string").map((x) => x.slice(0, 16)).slice(0, 4);
  function handleLoad(from, m, inferred) {
    clearTimeout(pendingInfer.get(from));
    pendingInfer.delete(from);
    if (!S.on) return;
    if (!rateOk(from, "load", 1500)) return;
    const maxMl = Math.max(10, Number(S.maxLoadMl) || 5e3);
    const hole = HOLES.includes(m.hole) ? m.hole : "stomach", ml = clamp(Number(m.ml) || 100, 1, maxMl), kind2 = typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum";
    const ok = allowed(from);
    let mode = m.mode === "on" ? "on" : "in";
    if (mode === "in" && (!ok || !S.allowInside)) mode = "on";
    if (mode === "on" && (!ok || !S.allowOn)) {
      say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }).replace(/inside|deep into|into/, "into"), { private: true });
      return;
    }
    partnerHit(from, mode === "in" ? "came in your " + holeWord(hole) : "came on you", { mlIn: mode === "in" ? ml : 0 });
    sceneTouch(from, "");
    if (mode === "in") {
      sceneAdd("loadsIn", 1);
      sceneAdd("mlIn", ml);
    } else sceneAdd("mlOn", ml);
    const mood = moodWith(from);
    statLog(nameOf(from) + (mode === "in" ? " came in your " + holeWord(hole) + ", " + amountSay(ml) : " came on you") + (m.strap ? " (strap-on)" : "") + (inferred ? "" : ""));
    const speak = !inferred || S.narrateNoPM;
    if (mode === "in") {
      const wasPlugged = hole !== "stomach" && plugged(P(), hole);
      const plug = !!m.plug && hole !== "stomach" && sealHole(hole, from);
      if (speak) {
        const cumIn = (wasPlugged && !plug ? line(mkey("cum_in_plug", mood), from, { t: me(), hole, ml, plug: plugLabel(P(), hole) }) : line(mkey(m.strap ? "cum_in_strap" : "cum_in", mood), from, { t: me(), hole, ml })) + (plug ? " " + line("plug_after", from, { t: me(), hole }) : "");
        const snap = kind2 === "cum" && S.bnbBreedLines !== "always" ? seedSnap() : null;
        if (snap) {
          const room0 = W.ChatRoomData && W.ChatRoomData.Name || "", key = from + ":" + now();
          bnbWait.set(key, setTimeout(() => {
            bnbWait.delete(key);
            if (!S.on || !inRoom() || (W.ChatRoomData && W.ChatRoomData.Name || "") !== room0) return;
            if (seedBooked(snap)) traceAdd({ name: "load", src: from, tgt: me() }, "BnB's Dispensary booked this load: its line narrates it, Playmates stays quiet");
            else say(cumIn);
          }, 4e3));
        } else say(cumIn);
      }
      receiveInside(hole, ml, from, kind2, { quiet: true, potent: m.potent !== false && (!m.strap || m.potent), sireName: nameOf(from) });
      if (plug) statLog(nameOf(from) + " plugged your " + holeWord(hole));
      achCheck();
    } else {
      const areas = cleanAreas(m.areas).length ? cleanAreas(m.areas) : ["tummy"];
      if (speak) say(line(mkey("cum_on", mood), from, { t: me(), area: areaWord(areas[0]) }));
      receiveOn(areas, ml, kind2);
    }
    if (inferred) log("inferred load from", from);
  }
  function onMsg(m) {
    const from = m.from;
    if (!from || from === me()) return;
    const p = peers.get(from) || {};
    p.at = now();
    p.name = nameOf(from);
    peers.set(from, p);
    switch (m.t) {
      case "hello":
        Object.assign(p, {
          ver: String(m.ver || "").slice(0, 16),
          toys: cleanToys(m.toys),
          stage: clamp(m.stage | 0, 0, 4),
          cups: clamp(m.cups | 0, 0, 8),
          preg: !!m.preg,
          pet: cleanPet(m.pet),
          tet: cleanTet(m.tet),
          rc: cleanRc(m.rc),
          ana: m.ana && typeof m.ana === "object" ? { o: ["auto", "pussy", "cock", "both"].includes(m.ana.o) ? m.ana.o : "auto", b: ["auto", "yes", "no"].includes(m.ana.b) ? m.ana.b : "auto" } : null,
          sum: typeof m.sum === "string" ? m.sum.slice(0, 400) : ""
        });
        {
          const rev = MOODS.includes(m.mood) ? m.mood : null;
          if (rev && rev !== p.mood) {
            const picked = Number(m.moodAt) > 0 || !!p.moodSeq;
            p.mood = rev;
            p.moodAt = picked ? Math.min(now(), Number(m.moodAt) || now()) : 0;
            if (picked) p.moodSeq = moodStamp();
          }
        }
        anaCache.delete(from);
        try {
          klockPeer(from);
        } catch (e) {
        }
        try {
          plockPeer();
        } catch (e) {
        }
        if (m.ask) helloSoon(true);
        refreshPage();
        break;
      case "load":
        handleLoad(from, m, false);
        break;
      case "mood":
        if (MOODS.includes(m.mood) && rateOk(from, "mood", 1e3)) {
          p.mood = m.mood;
          p.moodSeq = moodStamp();
          p.moodAt = now();
          if (scene && scene.who[from]) local(nameOf(from) + " set the mood: " + MOOD_NAME[m.mood] + ".");
          refreshPage();
        }
        break;
      case "splash":
        if (allowed(from) && S.allowOn && rateOk(from, "splash", 1500)) {
          const ar = cleanAreas(m.areas);
          receiveOn(ar.length ? ar : ["face"], clamp(Number(m.ml) || 100, 1, Math.max(10, Number(S.maxLoadMl) || 5e3)), typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum");
        }
        break;
      case "wash": {
        if (!rateOk(from, "wash", 3e3)) break;
        if (!S.allowWash || !allowed(from)) {
          send("toyNo", { why: "wash" }, from);
          local(nameOf(from) + " tried to wash you (not allowed by your settings).");
          break;
        }
        washBody(m.mode === "rinse" ? "rinse" : "wash", from);
        break;
      }
      case "toy": {
        if (!rateOk(from, "toy", 1e3)) break;
        const ty = myToys().find((x) => x.key === m.key) || myToys().find((x) => toyActs(x).includes(m.act));
        if (!ty) {
          send("toyNo", { why: "none" }, from);
          break;
        }
        {
          const why2 = remoteCan(from, ty, String(m.act));
          if (why2) {
            send("toyNo", { why: why2 }, from);
            local(nameOf(from) + " tried to use your " + ty.label + " (" + (RC_WHY[why2] || "not allowed") + ").");
            break;
          }
        }
        if (!toyAct(ty, String(m.act), from)) send("toyNo", { why: "cant" }, from);
        break;
      }
      case "petHi":
        petMsg(m, from);
        break;
      case "arcade":
        if (rateOk(from, "arcade", 250)) onArcadeMsg(m, from);
        break;
      case "kReq":
      case "kAck":
      case "kOpen":
      case "kAdd":
      case "kSub":
      case "kHide":
      case "kGear":
      case "kRule":
      case "kDeputy":
      case "kPin":
      case "kEvt":
      case "kState":
      case "kLost":
      case "kRestore":
        klockMsg(m, from);
        break;
      case "plset":
        if (rateOk(from, "plset", 600)) plsetMsg(m, from);
        break;
      case "plopen":
        if (rateOk(from, "plopen", 600)) plopenMsg(m, from);
        break;
      case "plock":
        if (rateOk(from, "plock", 800)) plockMsg(m, from);
        break;
      case "plno":
        if (rateOk(from, "plno", 400)) plnoMsg(m, from);
        break;
      case "plalert":
        if (rateOk(from, "plalert", 1e3)) plalertMsg(m, from);
        break;
      case "msgRead":
        if (rateOk(from, "msgRead", 300)) gotRead(from, Number(m.id) || 0);
        break;
      case "rcAsk":
      case "rcAnswer":
      case "rcLockReq":
      case "rcLockAck":
      case "rcSet":
      case "rcRelease":
      case "rcResetOk":
      case "rcEnd":
        remoteMsg(m, from);
        break;
      case "toyNo":
        local("Couldn't: " + (Object.assign({ none: "they have no toy that does that", cant: "the toy can't do that right now", wash: "their settings don't let you wash them" }, RC_WHY)[m.why] || "no"));
        break;
    }
  }
  var helloT = null;
  var lastHello = 0;
  function helloSoon(force) {
    clearTimeout(helloT);
    helloT = setTimeout(() => hello(false), force ? 300 + Math.random() * 1200 : 2500);
  }
  function hello(ask) {
    if (!inRoom() || !S.on) return;
    lastHello = now();
    send("hello", {
      ver: VERSION,
      ask: !!ask,
      stage: ourBellyStage(),
      cups: ourCups(),
      preg: !!ST.preg && pregStage() >= 1,
      ana: { o: S.anatomy || "auto", b: S.breasts || "auto" },
      sum: S.shareStats ? statSummary() : null,
      mood: S.mood,
      moodAt: Number(S.moodAt) || 0,
      rc: rcSummary(),
      pet: petSummary(),
      tet: tetSummary(),
      toys: myToys().map((t) => ({ key: t.key, label: t.label, acts: toyActs(t) }))
    });
    try {
      plockSend(true);
    } catch (e) {
    }
  }
  function setLastOut(v) {
    lastOut = v;
  }
  function setNextFinish(v) {
    nextFinish = v;
  }

  // src/game/02-game-helpers.js
  var P = () => W.Player;
  var me = () => W.Player && W.Player.MemberNumber || 0;
  var inRoom = () => W.CurrentScreen === "ChatRoom" && typeof W.ServerSend === "function";
  var room = () => W.ChatRoomCharacter || [];
  var charOf = (mn) => (mn === me() ? P() : room().find((c) => c && c.MemberNumber === mn)) || null;
  var nameOfC = (C2) => C2 ? String(C2.Nickname || C2.Name || "Someone") : "Someone";
  var nameOf = (mn) => nameOfC(charOf(mn));
  var inv = (C2, g2) => {
    try {
      return typeof W.InventoryGet === "function" ? W.InventoryGet(C2, g2) : (C2.Appearance || []).find((i) => i.Asset && i.Asset.Group && i.Asset.Group.Name === g2);
    } catch (e) {
      return null;
    }
  };
  function pronouns(C2) {
    const n = String((inv(C2, "Pronouns") || {}).Asset ? inv(C2, "Pronouns").Asset.Name : "");
    if (/HeHim/i.test(n)) return { he: "he", him: "him", his: "his" };
    if (/SheHer/i.test(n)) return { he: "she", him: "her", his: "her" };
    return { he: "they", him: "them", his: "their" };
  }
  function gamePenis(C2) {
    try {
      if (typeof C2.HasPenis === "function") return !!C2.HasPenis();
    } catch (e) {
    }
    const p = inv(C2, "Pussy");
    return !!(p && p.Asset && /Penis/i.test(p.Asset.Name));
  }
  function gameVagina(C2) {
    try {
      if (typeof C2.HasVagina === "function") return !!C2.HasVagina();
    } catch (e) {
    }
    const p = inv(C2, "Pussy");
    return !!(p && p.Asset && !/Penis/i.test(p.Asset.Name));
  }
  function gameFlat(C2) {
    try {
      if (typeof C2.IsFlatChested === "function") return !!C2.IsFlatChested();
    } catch (e) {
    }
    const b = inv(C2, "BodyUpper");
    return !!(b && b.Asset && /flat/i.test(b.Asset.Name));
  }
  var FUTA_WORD = /\b(?:futa(?:nari)?|hermaphrodite|herm|intersex|dickgirl)\b/;
  var COCK_WORD = /\b(?:real|living|bio(?:logical)?|grown|working|attached) (?:cock|dick|penis)\b/;
  var PUSSY_WORD = /\b(?:real|living|bio(?:logical)?|grown|working) (?:pussy|vagina|cunt)\b/;
  var anaCache = /* @__PURE__ */ new Map();
  function anatomy(C2) {
    if (!C2) return { cock: false, pussy: false, both: false, breasts: false, source: "none" };
    const mn = Number(C2.MemberNumber) || 0, hit = anaCache.get(mn);
    if (hit && now() - hit.at < 5e3) return hit.a;
    let ov = "auto", bo = "auto";
    if (mn && mn === me()) {
      ov = S.anatomy || "auto";
      bo = S.breasts || "auto";
    } else {
      try {
        const p = peers.get(mn);
        if (p && p.ana) {
          ov = p.ana.o;
          bo = p.ana.b;
        }
      } catch (e) {
      }
    }
    let cock = gamePenis(C2), pussy = gameVagina(C2), source = "game body";
    let cc = false, cp = false;
    for (const it of C2.Appearance || []) {
      if (!it || !it.Craft) continue;
      const t = craftText(it);
      if (FUTA_WORD.test(t)) {
        cc = cp = true;
        break;
      }
      if (COCK_WORD.test(t)) cc = true;
      if (PUSSY_WORD.test(t)) cp = true;
    }
    if (cc && !cock) {
      cock = true;
      source = "crafted item";
    }
    if (cp && !pussy) {
      pussy = true;
      source = "crafted item";
    }
    if (ov === "pussy") {
      pussy = true;
      cock = false;
      source = "setting";
    } else if (ov === "cock") {
      cock = true;
      pussy = false;
      source = "setting";
    } else if (ov === "both") {
      cock = pussy = true;
      source = "setting";
    }
    if (!cock && !pussy) pussy = true;
    const breasts = bo === "yes" ? true : bo === "no" ? false : !gameFlat(C2);
    const a2 = { cock, pussy, both: cock && pussy, breasts, source };
    anaCache.set(mn, { at: now(), a: a2 });
    return a2;
  }
  var hasPenis = (C2) => anatomy(C2).cock;
  var hasVagina = (C2) => anatomy(C2).pussy;
  var anaWord = (a2) => (a2.both ? "pussy and cock" : a2.cock ? "cock" : "pussy") + (a2.breasts ? ", breasts" : ", flat chest");
  var effectsOf = (it) => it ? [].concat(it.Asset && it.Asset.Effect || [], it.Property && it.Property.Effect || []) : [];
  function chastity(C2) {
    let belt = false, cage = false;
    for (const g2 of ["ItemPelvis", "ItemVulva", "ItemVulvaPiercings", "ItemButt"]) {
      const it = inv(C2, g2);
      if (!it || !it.Asset) continue;
      const fx2 = effectsOf(it), nm2 = it.Asset.Name || "", ct = craftText(it);
      const ctCage = /\b(?:cock|penis|dick|cum) ?cage\b|chastity cage|\bcaged\b/.test(ct), ctBelt = /chastity belt|chastity/.test(ct);
      if (fx2.includes("Chaste") || /chastity|cage|belt/i.test(nm2) || ctCage || ctBelt) {
        if (hasPenis(C2) && (/cage|chastity/i.test(nm2) || ctCage || g2 === "ItemVulva" || g2 === "ItemVulvaPiercings")) cage = true;
        if ((fx2.includes("Chaste") || ctBelt && !ctCage) && g2 === "ItemPelvis") belt = true;
      }
    }
    return { cage, belt, any: cage || belt };
  }
  var BIND_STRONG = /handcuff|shackle|manacle|fetter|hogt(?:ie|ied|y)|straitjacket|shibari|mummy|zip ?tie|captured|suspended/i;
  var BIND_SLOT_WORD = /handcuff|cuff|shackle|manacle|fetter|rope|chain|wire|tape|bind|bound|restrain|hobble|hogt|straitjacket|shibari|mummy|ziptie/i;
  var GAG_WORD = /\bgags?\b|\bgagged\b|muzzle|bit[- ]?gag|ball[- ]?gag|ring[- ]?gag|panty[- ]?gag/i;
  var BIND_POSE = /hogtie|hobble|mummy|shibari|suspend|straitjacket|captured|\bbound\b|\btied\b/i;
  var HAND_SLOT = /^(?:ItemHands|ItemArms|ItemLegs|ItemFeet)$/;
  var MOUTH_SLOT = /^(?:ItemMouth|ItemMouth2|ItemMouth3|ItemHead|ItemHood)$/;
  function restrictions(C2) {
    const out = { hands: true, mouth: true, pose: "", why: [] };
    if (!C2) return out;
    const poses = [].concat(C2.Pose || []).map((x) => typeof x === "string" ? x : String(x && (x.Name || x.Asset && x.Asset.Name) || "")).filter(Boolean);
    const pose = poses.find((p) => BIND_POSE.test(p));
    if (pose) {
      out.hands = false;
      out.pose = pose;
      out.why.push("pose " + pose);
    }
    for (const it of C2.Appearance || []) {
      if (!it || !it.Asset) continue;
      const g2 = String(it.Asset.Group && it.Asset.Group.Name || "");
      const nm2 = String(it.Asset.Name || "");
      const txt = (nm2 + " " + craftText(it)).toLowerCase();
      const fx2 = effectsOf(it).map(String).join(" ").toLowerCase();
      const label3 = nm2 || g2;
      if (GAG_WORD.test(txt) && MOUTH_SLOT.test(g2) || /gag/.test(fx2)) {
        if (out.mouth) {
          out.mouth = false;
          out.why.push("gag " + label3);
        }
      }
      if (BIND_STRONG.test(txt) || BIND_SLOT_WORD.test(txt) && HAND_SLOT.test(g2) || /bind|restrain|cuff|hogtie|hobble/.test(fx2)) {
        if (out.hands) {
          out.hands = false;
          out.why.push("bind " + label3);
        }
      }
    }
    return out;
  }
  var OPEN_PLUG = /\b(?:hollow|tunnel|open ?ended|leaky|drain(?:s|ing)?|unsealed|funnel)\b/;
  var plugItem = (C2, hole) => {
    const g2 = hole === "vulva" ? "ItemVulva" : hole === "butt" ? "ItemButt" : null;
    const it = g2 && inv(C2, g2);
    return it && it.Asset ? it : null;
  };
  var plugged = (C2, hole) => {
    if (hole !== "vulva" && hole !== "butt") return false;
    if (C2 === P() && sealed(hole)) return true;
    const it = plugItem(C2, hole);
    if (it) return !OPEN_PLUG.test(craftText(it));
    return hole === "vulva" && chastity(C2).belt;
  };
  var plugLabel = (C2, hole) => {
    const it = plugItem(C2, hole);
    return it ? String(it.Craft && it.Craft.Name || it.Asset && it.Asset.Description || "plug").slice(0, 40) : "plug";
  };
  function holeExposed(C2, h) {
    if (inv(C2, "Panties") || inv(C2, "ClothLower")) return false;
    const c = chastity(C2);
    return h === "butt" ? !c.belt : !c.any;
  }
  var nipsBare = (C2) => !inv(C2, "Bra") && !inv(C2, "Cloth") && !inv(C2, "ItemNipples") && !inv(C2, "ItemBreast");
  function arousal() {
    const A = P() && P().ArousalSettings;
    return A && A.Active !== "Inactive" && A.Active !== "NoMeter" ? A : null;
  }
  function addArousal(n) {
    const A = arousal();
    if (!A || typeof W.ActivitySetArousal !== "function") return;
    try {
      const v = clamp((Number(A.Progress) || 0) + n, 0, 100);
      W.ActivitySetArousal(P(), v);
      if (v >= 98 && !(Number(A.OrgasmStage) > 0) && typeof W.ActivityOrgasmPrepare === "function") W.ActivityOrgasmPrepare(P());
    } catch (e) {
    }
  }
  function craftText(item) {
    if (!item || !item.Craft) return "";
    let d = item.Craft.Description || "";
    try {
      if (W.CraftingDescription && typeof W.CraftingDescription.Decode === "function") d = W.CraftingDescription.Decode(d);
    } catch (e) {
    }
    return ((item.Craft.Name || "") + " | " + d).toLowerCase().replace(/[_\-]+/g, " ");
  }
  function parseAmount(t, fallback) {
    const m = /(?<![\w.,])(?:(\d+(?:[.,]\d+)?)\s*|(a|an|one|two|three)\s+)(ml|millilit\w*|l|lit(?:er|re)s?|gal(?:lon)?s?|cups?|oz|ounces?)\b/i.exec(String(t || ""));
    if (!m) return fallback;
    const words = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const n = m[1] ? parseFloat(m[1].replace(",", ".")) : words[m[2].toLowerCase()];
    const u = m[3].toLowerCase();
    const mult = /^ml|^milli/.test(u) ? 1 : /^l/.test(u) ? 1e3 : /^gal/.test(u) ? 3785 : /^cup/.test(u) ? 240 : 30;
    return clamp(Math.round(n * mult), 1, 4e4);
  }
  var amountSay = (ml) => ml >= 3785 ? (ml / 3785).toFixed(1).replace(/\.0$/, "") + " gallons" : ml >= 1e3 ? (ml / 1e3).toFixed(1).replace(/\.0$/, "") + " L" : Math.round(ml) + " mL";
  function statLog(text) {
    try {
      ST.log.push([now(), String(text).slice(0, 140)]);
      if (ST.log.length > 25) ST.log.splice(0, ST.log.length - 25);
    } catch (e) {
    }
  }
  function partnerHit(mn, what, x) {
    mn = Number(mn) || 0;
    if (!mn || mn === me()) return;
    const p = ST.partners[mn] || (ST.partners[mn] = { name: "", n: 0, last: 0, what: "", first: now(), holes: {}, acts: {}, mlIn: 0, mlOut: 0 });
    if (!p.holes) p.holes = {};
    if (!p.acts) p.acts = {};
    const nm2 = charOf(mn) ? nameOf(mn) : "";
    p.name = String(nm2 || p.name || "#" + mn).slice(0, 40);
    p.n++;
    p.last = now();
    p.what = String(what || "").slice(0, 40);
    if (x && x.hole) p.holes[x.hole] = (p.holes[x.hole] || 0) + 1;
    if (x && x.act) p.acts[x.act] = (p.acts[x.act] || 0) + 1;
    if (x && x.mlIn) p.mlIn = (Number(p.mlIn) || 0) + x.mlIn;
    if (x && x.mlOut) p.mlOut = (Number(p.mlOut) || 0) + x.mlOut;
    if (Array.isArray(ST.met) && !ST.met.includes(mn)) {
      ST.met.push(mn);
      if (ST.met.length > 2e3) ST.met.shift();
    }
    const ks = Object.keys(ST.partners);
    if (ks.length > 40) {
      ks.sort((a2, b) => ST.partners[a2].last - ST.partners[b].last);
      for (const k of ks.slice(0, ks.length - 40)) delete ST.partners[k];
    }
  }
  var holeStat = (h) => h === "stomach" ? "throat" : h;
  var holeWord = (h) => h === "butt" ? "ass" : h === "vulva" ? "pussy" : h === "stomach" ? "throat" : String(h || "hole");
  function allowed(mn, mode) {
    mn = Number(mn) || 0;
    if (!mn || mn === me()) return true;
    if (S.blacklist.includes(mn)) return false;
    const p = P() || {};
    const owner = p.Ownership && p.Ownership.MemberNumber === mn;
    const lover = Array.isArray(p.Lovership) && p.Lovership.some((l) => l && l.MemberNumber === mn);
    const white = S.whitelist.includes(mn) || Array.isArray(p.WhiteList) && p.WhiteList.includes(mn);
    const friend = Array.isArray(p.FriendList) && p.FriendList.includes(mn);
    switch (mode || S.consentMode) {
      case "everyone":
        return !(Array.isArray(p.BlackList) && p.BlackList.includes(mn));
      case "friends":
        return owner || lover || white || friend;
      case "whitelist":
        return owner || lover || white;
      case "owner":
        return owner || lover;
      default:
        return false;
    }
  }

  // src/advanced/18-scene-achievements.js
  var scene = null;
  function sceneTouch(mn, what, n) {
    mn = Number(mn) || 0;
    if (!mn || mn === me()) return;
    if (!scene) scene = {
      start: now(),
      last: now(),
      who: {},
      acts: {},
      mlIn: 0,
      mlOut: 0,
      mlOn: 0,
      loadsIn: 0,
      loadsOut: 0,
      orgasms: 0,
      theirs: 0,
      care: 0,
      soreMax: 0,
      open0: { butt: ST.gape.butt.open, vulva: ST.gape.vulva.open },
      openMax: { butt: ST.gape.butt.open, vulva: ST.gape.vulva.open }
    };
    scene.last = now();
    scene.who[mn] = nameOf(mn);
    lastSceneWith[mn] = now();
    if (what) scene.acts[what] = (scene.acts[what] || 0) + (n || 1);
  }
  var sceneAdd = (k, v) => {
    if (scene) {
      scene[k] = (Number(scene[k]) || 0) + v;
      scene.last = now();
    }
  };
  var ACT_NAME = {
    "took cock": "cock",
    "took strap": "strap-on",
    "took toy": "toy",
    "took tentacle": "tentacle",
    "gave cock": "you fucked",
    "gave strap": "you pegged",
    "gave toy": "you toyed",
    "gave tentacle": "your tentacle"
  };
  var actName = (k) => {
    const m = /^(took|gave) (\w+) (\w+)$/.exec(k);
    if (m) return (ACT_NAME[m[1] + " " + m[2]] || m[2]) + (m[1] === "took" ? " in your " : " their ") + holeWord(m[3]);
    const g2 = /^(got|gave) (\w+)$/.exec(k), A = g2 && ACTIONS.find((x) => x.id === g2[2]);
    return A ? (g2[1] === "gave" ? "you gave " : "") + A.label : k;
  };
  function recapText(sc) {
    const names2 = Object.values(sc.who), mins = Math.max(1, Math.round((sc.last - sc.start) / MIN));
    const parts = [];
    const acts = Object.entries(sc.acts).sort((a2, b) => b[1] - a2[1]).slice(0, 6).map(([k, v]) => actName(k) + " ×" + v);
    if (acts.length) parts.push(acts.join(", "));
    if (sc.loadsIn) parts.push("took " + sc.loadsIn + " load" + (sc.loadsIn > 1 ? "s" : "") + " inside (" + amountSay(sc.mlIn) + ")");
    if (sc.mlOn) parts.push(amountSay(sc.mlOn) + " on you");
    if (sc.loadsOut) parts.push("gave " + sc.loadsOut + " load" + (sc.loadsOut > 1 ? "s" : "") + " (" + amountSay(sc.mlOut) + ")");
    parts.push("you came " + sc.orgasms + "×" + (sc.theirs ? ", they came " + sc.theirs + "×" : ""));
    for (const h of ["butt", "vulva"]) if (sc.openMax[h] - sc.open0[h] >= 0.8) parts.push(holeWord(h) + " stretched " + sc.open0[h].toFixed(1) + " → " + sc.openMax[h].toFixed(1));
    if (sc.soreMax >= 1) parts.push("sorest " + soreMax().toFixed(0) + "/10 now");
    if (sc.care) parts.push("aftercare ✓");
    return "Scene with " + (names2.join(", ") || "someone") + " (" + mins + " min): " + parts.join(" · ") + ".";
  }
  function sceneTick() {
    if (!scene) return;
    for (const h of ["butt", "vulva"]) scene.openMax[h] = Math.max(scene.openMax[h], ST.gape[h].open);
    if (now() - scene.last > clamp(Number(S.sceneIdle) || 8, 2, 120) * MIN) sceneEnd();
  }
  function sceneEnd() {
    const sc = scene;
    scene = null;
    if (!sc) return;
    const n = Object.values(sc.acts).reduce((a2, b) => a2 + b, 0);
    if (n < 2 && !sc.loadsIn && !sc.loadsOut) return;
    const text = recapText(sc);
    ST.lastRecap = { at: now(), text: text.slice(0, 600), ml: sc.mlIn, who: Object.keys(sc.who).map(Number) };
    ST.recaps = (Array.isArray(ST.recaps) ? ST.recaps : []).concat([ST.lastRecap]).slice(-5);
    ST.stats.scenes = (Number(ST.stats.scenes) || 0) + 1;
    if (sc.mlIn > (Number(ST.stats.bestSceneMl) || 0)) ST.stats.bestSceneMl = sc.mlIn;
    statLog("Scene with " + Object.values(sc.who).join(", ") + " ended");
    const md = moodWith(Number(Object.keys(sc.who)[0]) || 0);
    ST.moodsUsed = [...new Set((Array.isArray(ST.moodsUsed) ? ST.moodsUsed : []).concat([md]))];
    if (S.recap) local("📝 " + text, "#d8c0f0");
    if (S.recapRoom) say(text, { ambient: true });
    achCheck(sc);
    save();
  }
  var H = (ms) => ms / HOUR;
  var ACH = [
    ["first_fuck", "Deflowered", "Get fucked by a real cock.", (s) => s.uses.butt + s.uses.vulva + s.uses.throat > 0],
    ["first_cream", "Creampied", "Take a load inside.", (s) => s.loadsIn >= 1],
    ["first_peg", "Strap Happy", "Peg someone.", (s) => s.pegged >= 1],
    ["first_load", "Breeder", "Cum inside someone.", (s) => s.loadsGiven >= 1],
    ["litre_scene", "Bottomless", "Take 1 L inside in one scene.", (s, st, sc) => !!sc && sc.mlIn >= 1e3],
    ["gallon", "Gallon Club", "Take 3.8 L inside in total.", (s) => s.mlTaken >= 3785],
    ["ten_partners", "Popular", "Play with 10 different people.", (s, st) => (st.met || []).length >= 10],
    ["overfill", "Too Full", "Get overfilled.", (s) => s.overfills >= 1],
    ["bred", "Knocked Up", "Get bred.", (s) => s.bred >= 1],
    ["mother", "Mommy", "Give birth.", (s) => s.births >= 1],
    ["stretched", "Roomy", "Train your ass or pussy to size 6.", (s, st) => Math.max(st.gape.butt.trained, st.gape.vulva.trained) >= 6],
    ["gaping", "Gaping", "Train your ass or pussy to size 8.5.", (s, st) => Math.max(st.gape.butt.trained, st.gape.vulva.trained) >= 8.5],
    ["fisted", "Hand in Glove", "Get fisted.", (s) => s.fisted >= 1],
    ["milked", "Dairy", "Get milked.", (s) => s.milkedTimes >= 1],
    ["dairy_queen", "Dairy Queen", "Get milked 5 L in total.", (s) => s.milked >= 5e3],
    ["squirt_face", "Splash Zone", "Squirt in someone's face.", (s) => s.squirtFaces >= 1],
    ["caged_day", "Locked Up", "Spend 24 hours caged.", (s) => H(s.ms.cage) >= 24],
    ["plugged_day", "Always Full", "Spend 24 hours plugged.", (s) => H(s.ms.plug) >= 24],
    ["ruined", "Ruined", "Have 5 ruined orgasms.", (s) => s.ruined >= 5],
    ["hundred", "Insatiable", "Cum 100 times.", (s) => s.orgasms >= 100],
    ["spanked", "Red Bottom", "Get your ass cheeks really sore from spanking.", (s, st) => st.sore && st.sore.cheeks >= 8 || s.spanked >= 50],
    ["caregiver", "Caregiver", "Give aftercare 5 times.", (s) => s.aftercareGiven >= 5],
    ["cared", "Cared For", "Get aftercare after a scene.", (s) => s.aftercareGot >= 1],
    ["stud", "Stud", "Give 25 loads.", (s) => s.loadsGiven >= 25],
    ["throat", "No Gag Reflex", "Take it down your throat 25 times.", (s) => s.uses.throat >= 25],
    ["scenes", "Regular", "Finish 10 scenes.", (s) => s.scenes >= 10],
    ["dry", "Milked Dry", "Cum with empty balls.", (s, st) => !!st.dryOnce],
    ["mood", "Mood Setter", "Play a scene in each mood.", (s, st) => MOODS.every((m) => (st.moodsUsed || []).includes(m))]
  ];
  function achCheck(sc) {
    if (!ST.ach || typeof ST.ach !== "object") ST.ach = {};
    const cur = sc || scene;
    for (const [id, title, how, test] of ACH) {
      if (ST.ach[id]) continue;
      let ok = false;
      try {
        ok = !!test(ST.stats, ST, cur);
      } catch (e) {
        ok = false;
      }
      if (!ok) continue;
      ST.ach[id] = now();
      statLog("Achievement: " + title);
      if (S.achNotes) local("🏆 Achievement unlocked: " + title + " (" + how.replace(/\.$/, "") + ")", "#ffd98a");
      save();
    }
  }
  var achCount = () => ACH.filter(([id]) => ST.ach && ST.ach[id]).length;
  function setScene(v) {
    scene = v;
  }
  var dndOn = () => S.phoneDnd === "always" || S.phoneDnd !== "off" && !!scene;

  // src/advanced/25-pet.js
  var KINDS = [["Rose", "#f2b5c4", "#c8566f", "#ffe3ea"], ["Mint", "#a8e0c0", "#4f9c7c", "#e4fff0"], ["Sky", "#a9d3f2", "#4f7fb0", "#e6f3ff"], ["Butter", "#f5e08a", "#c9a23c", "#fff8d6"], ["Lilac", "#cbb3ec", "#7d62b0", "#f0e6ff"], ["Peach", "#f6c3a0", "#c9764a", "#ffe9d9"]];
  var STAGES = ["egg", "baby", "child", "teen", "adult"];
  var STAGE_AT = { child: 6 * HOUR, teen: DAY, adult: 3 * DAY };
  var HATCH_MS = 3 * MIN;
  var INK = { k: "#2a1018", w: "#ffffff", g: "#8fd18f", t: "#7fc6f2", p: "#8a5a2b", h: "#e0527c" };
  var ui = { kind: 0, say: "", sayAt: 0, fx: "", fxUntil: 0, confirm: 0, hiAt: {} };
  var sigLast2 = "";
  var lastSaveAt = 0;
  var fresh3 = (name, kind2) => ({ v: 1, name, kind: kind2, adopted: now(), hatchAt: now() + HATCH_MS, born: 0, stage: "egg", food: 70, joy: 70, energy: 80, clean: 90, health: 90, mess: 0, digestAt: 0, sleeping: false, sick: false, badMin: 0, care: 70, forms: {}, lastTick: now(), snacks: [], alerted: {}, petAt: 0, game: null });
  var P2 = () => ST.pet || null;
  function cleanSaved(o) {
    if (!o || typeof o !== "object" || !STAGES.includes(o.stage)) return null;
    const f = fresh3(String(o.name || "Pet").slice(0, 14), clamp(Number(o.kind) | 0, 0, KINDS.length - 1)), n = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;
    return Object.assign(f, {
      adopted: n(o.adopted, f.adopted),
      hatchAt: n(o.hatchAt, f.hatchAt),
      born: n(o.born, 0),
      stage: o.stage,
      food: clamp(n(o.food, 70), 0, 100),
      joy: clamp(n(o.joy, 70), 0, 100),
      energy: clamp(n(o.energy, 80), 0, 100),
      clean: clamp(n(o.clean, 90), 0, 100),
      health: clamp(n(o.health, 90), 0, 100),
      mess: clamp(n(o.mess, 0) | 0, 0, 3),
      digestAt: n(o.digestAt, 0),
      sleeping: !!o.sleeping,
      sick: !!o.sick,
      badMin: Math.max(0, n(o.badMin, 0)),
      care: clamp(n(o.care, 70), 0, 100),
      forms: o.forms && typeof o.forms === "object" ? Object.fromEntries(Object.entries(o.forms).filter(([k, v]) => STAGES.includes(k) && ["sweet", "plain", "scruff"].includes(v))) : {},
      lastTick: n(o.lastTick, now()),
      snacks: Array.isArray(o.snacks) ? o.snacks.map(Number).filter(Number.isFinite).slice(-8) : [],
      alerted: o.alerted && typeof o.alerted === "object" ? o.alerted : {},
      petAt: n(o.petAt, 0),
      game: null
    });
  }
  var formOf = (care) => care >= 70 ? "sweet" : care >= 40 ? "plain" : "scruff";
  var looks = (p) => p.forms[p.stage] || formOf(p.care);
  var ageMs = (p) => p.stage === "egg" ? 0 : Math.max(0, now() - p.born);
  var stageFor = (age) => age >= STAGE_AT.adult ? "adult" : age >= STAGE_AT.teen ? "teen" : age >= STAGE_AT.child ? "child" : "baby";
  var needs = (p) => {
    const n = [];
    if (p.food < 25) n.push(["food", "is hungry"]);
    if (p.joy < 25) n.push(["joy", "is lonely"]);
    if (p.clean < 25 || p.mess > 0) n.push(["mess", "needs cleaning up"]);
    if (p.sick) n.push(["sick", "is sick"]);
    if (p.energy < 15 && !p.sleeping) n.push(["energy", "is tired"]);
    return n;
  };
  function step3(p, dt) {
    dt = clamp(dt, 0, 600);
    const sl = p.sleeping;
    p.food -= (sl ? 0.04 : 0.1) * dt;
    p.joy -= ((sl ? 0.02 : 0.08) + (p.sick ? 0.05 : 0)) * dt;
    p.energy += (sl ? 0.35 : -0.07) * dt;
    p.clean -= (0.02 + 0.05 * p.mess) * dt;
    if (p.digestAt && now() >= p.digestAt && p.mess < 3) {
      p.mess++;
      p.digestAt = 0;
    }
    for (const k of ["food", "joy", "energy", "clean"]) p[k] = clamp(p[k], 3, 100);
    const low = ["food", "joy", "energy", "clean"].filter((k) => p[k] < 12).length;
    if (low || p.sick) p.health -= (0.1 * low + (p.sick ? 0.08 : 0)) * dt;
    else if (Math.min(p.food, p.joy, p.clean) > 40) p.health += 0.1 * dt;
    p.health = clamp(p.health, 15, 100);
    if (!p.sick) {
      if (p.mess >= 2 || p.food < 6) p.badMin += dt;
      else p.badMin = Math.max(0, p.badMin - dt);
      if (p.badMin >= 30) {
        p.sick = true;
        p.badMin = 0;
      }
    }
    if (!sl && p.energy < 10) p.sleeping = true;
    else if (sl && p.energy >= 95) p.sleeping = false;
    const avg = (p.food + p.joy + p.energy + p.clean + p.health) / 5;
    p.care += (avg - p.care) * Math.min(1, 3e-3 * dt);
  }
  function petSync() {
    const p = P2();
    if (!p) return;
    const t = now(), dt = (t - (p.lastTick || t)) / MIN;
    p.lastTick = t;
    let changed = false;
    if (p.stage === "egg") {
      if (t >= p.hatchAt) {
        p.stage = "baby";
        p.born = p.hatchAt;
        p.forms.baby = formOf(p.care);
        changed = true;
        say3(p.name + " hatched!");
        note3(p.name + " hatched! Open the phone to meet your pet.");
      }
    } else {
      step3(p, dt);
      const want = stageFor(ageMs(p));
      if (STAGES.indexOf(want) > STAGES.indexOf(p.stage)) {
        p.stage = want;
        p.forms[want] = formOf(p.care);
        changed = true;
        say3(p.name + " grew into " + a(want) + "!");
        note3(p.name + " grew into " + a(want) + ".", true);
      }
    }
    if (S.petAlerts !== false) {
      for (const [k, text] of p.stage === "egg" ? [] : needs(p)) if (t - (p.alerted[k] || 0) > 2 * HOUR) {
        p.alerted[k] = t;
        note3(p.name + " " + text + ". Phone → Pet.");
      }
    }
    if (changed) helloSoon(true);
    if (changed || t - lastSaveAt > 5 * MIN) {
      lastSaveAt = t;
      save();
    }
  }
  var a = (x) => x === "adult" ? "an adult" : "a " + x;
  var note3 = (t, quiet) => {
    if (dndOn()) return;
    if (!quiet || S.petAlerts !== false) local("🐣 " + t);
  };
  var say3 = (t) => {
    ui.say = t;
    ui.sayAt = now();
  };
  var fx = (k, ms) => {
    ui.fx = k;
    ui.fxUntil = now() + (ms || 1200);
    setTimeout(() => {
      try {
        if (now() >= ui.fxUntil - 50) {
          ui.fx = "";
          drawPhone();
        }
      } catch (e) {
      }
    }, (ms || 1200) + 60);
  };
  function adopt2(name) {
    if (P2()) return;
    name = String(name || "").replace(/[<>&"]/g, "").trim().slice(0, 14) || "Mochi";
    ST.pet = fresh3(name, ui.kind);
    ui.say = "";
    save();
  }
  function act2(kind2, d) {
    const p = P2();
    if (!p || p.stage === "egg") return;
    const asleep = p.sleeping && ["feed", "snack", "play", "pet"].includes(kind2);
    if (asleep) {
      say3(p.name + " is sleeping. Put the lights on first.");
      return;
    }
    switch (kind2) {
      case "feed":
        if (p.food >= 95) {
          say3(p.name + " isn't hungry.");
          return;
        }
        p.food = clamp(p.food + 35, 0, 100);
        p.joy = clamp(p.joy + 3, 0, 100);
        if (!p.digestAt) p.digestAt = now() + (20 + Math.random() * 30) * MIN;
        say3("Yum!");
        fx("eat");
        break;
      case "snack": {
        const t = now();
        p.snacks = (p.snacks || []).filter((x) => t - x < HOUR);
        p.snacks.push(t);
        p.food = clamp(p.food + 10, 0, 100);
        p.joy = clamp(p.joy + 18, 0, 100);
        if (p.snacks.length > 4) {
          p.health = clamp(p.health - 4, 15, 100);
          say3("Too many snacks makes " + p.name + " feel poorly.");
        } else say3("A treat!");
        if (!p.digestAt) p.digestAt = t + (20 + Math.random() * 30) * MIN;
        fx("eat");
        break;
      }
      case "clean":
        if (!p.mess && p.clean > 80) {
          say3("All clean already.");
          return;
        }
        p.mess = 0;
        p.clean = 100;
        say3("Squeaky clean.");
        fx("happy");
        break;
      case "med":
        if (!p.sick) {
          say3(p.name + " isn't sick.");
          return;
        }
        p.sick = false;
        p.badMin = 0;
        p.health = clamp(p.health + 15, 15, 100);
        say3("Feeling better.");
        fx("happy");
        break;
      case "lights":
        p.sleeping = !p.sleeping;
        say3(p.sleeping ? "Lights out. Sweet dreams." : "Good morning!");
        break;
      case "pet": {
        const t = now();
        if (t - (p.petAt || 0) < 2e4) {
          say3(p.name + " has had enough cuddles for a moment.");
          return;
        }
        p.petAt = t;
        p.joy = clamp(p.joy + 4, 0, 100);
        say3(p.name + " purrs.");
        fx("happy");
        break;
      }
      case "play":
        if (p.sick || p.energy < 15) {
          say3(p.name + " is too " + (p.sick ? "poorly" : "tired") + " to play.");
          return;
        }
        p.game = { type: "look", r: 0, w: 0, show: null };
        say3("Which way will " + p.name + " look?");
        break;
      case "pattern":
        if (p.sick || p.energy < 15) {
          say3(p.name + " is too " + (p.sick ? "poorly" : "tired") + " to play.");
          return;
        }
        p.game = { type: "pattern", seq: Array.from({ length: 3 }, () => Math.floor(Math.random() * 4)), step: 0, watch: true };
        say3("Watch the colors, then repeat them!");
        break;
      case "pattern-start":
        if (p.game && p.game.type === "pattern") {
          p.game.watch = false;
          say3("Your turn—repeat the colors.");
        }
        break;
      case "guess": {
        const g2 = p.game;
        if (!g2) return;
        if (g2.type === "pattern") {
          if (Number(d.n) !== g2.seq[g2.step]) {
            p.game = null;
            p.joy = clamp(p.joy + 5, 0, 100);
            p.energy = clamp(p.energy - 5, 3, 100);
            say3("Almost! " + p.name + " is ready for another round.");
          } else if (++g2.step >= g2.seq.length) {
            p.game = null;
            p.joy = clamp(p.joy + 22, 0, 100);
            p.energy = clamp(p.energy - 8, 3, 100);
            say3("Perfect! " + p.name + " loved that pattern game.");
            fx("happy");
          } else say3("That's it! " + (g2.seq.length - g2.step) + " more to go.");
          break;
        }
        const ans = Math.random() < 0.5 ? "l" : "r", ok = ans === d.dir;
        g2.r++;
        if (ok) g2.w++;
        g2.show = { ans, ok };
        fx("look-" + ans, 900);
        if (g2.r >= 5) {
          const w = g2.w;
          p.joy = clamp(p.joy + 5 + w * 7, 0, 100);
          p.energy = clamp(p.energy - 10, 3, 100);
          p.food = clamp(p.food - 5, 3, 100);
          p.game = null;
          say3(w >= 3 ? "You won " + w + " of 5! " + p.name + " had a great time." : "You got " + w + " of 5. Good game!");
        } else say3(ok ? "Right!" : "Wrong way!");
        break;
      }
      case "release":
        if (!ui.confirm || now() - ui.confirm > 8e3) {
          ui.confirm = now();
          say3("Tap again within 8 seconds to say goodbye to " + p.name + " for good.");
          save();
          return;
        }
        ST.pet = null;
        ui.confirm = 0;
        ui.say = "";
        break;
    }
    save();
  }
  function petClick(d) {
    switch (d.pet) {
      case "kind":
        ui.kind = clamp(Number(d.n) | 0, 0, KINDS.length - 1);
        break;
      case "adopt": {
        const i = document.getElementById("pm-pet-name");
        adopt2(i ? i.value : "");
        break;
      }
      case "hi":
        sayHi(Number(d.mn) || 0);
        break;
      default:
        act2(d.pet, d);
    }
  }
  var petSummary = () => {
    const p = P2();
    return p && p.stage !== "egg" ? { n: p.name, k: p.kind, s: p.stage, f: looks(p) } : null;
  };
  function cleanPet(o) {
    if (!o || typeof o !== "object" || !STAGES.includes(o.s) || o.s === "egg") return null;
    return { n: String(o.n || "").replace(/[<>&"]/g, "").slice(0, 14), k: clamp(Number(o.k) | 0, 0, KINDS.length - 1), s: o.s, f: ["sweet", "plain", "scruff"].includes(o.f) ? o.f : "plain" };
  }
  function sayHi(mn) {
    const p = P2();
    if (!p || !mn) return;
    if (p.sleeping) {
      say3(p.name + " is sleeping. Put the lights on first.");
      return;
    }
    const t = now();
    if (t - (ui.hiAt[mn] || 0) < 6e4) {
      say3("Give " + nameOf(mn) + "'s pet a minute.");
      return;
    }
    ui.hiAt[mn] = t;
    send("petHi", { n: p.name }, mn);
    p.joy = clamp(p.joy + 3, 0, 100);
    say3(p.name + " waves at " + nameOf(mn) + "'s pet.");
    fx("happy");
    save();
  }
  function petMsg(m, from) {
    const p = P2();
    if (!p || p.stage === "egg" || S.petSocial === false || (S.blacklist || []).includes(from) || !rateOk(from, "petHi", 6e4)) return;
    if (p.sleeping) {
      return;
    }
    p.joy = clamp(p.joy + 6, 0, 100);
    fx("happy", 1800);
    say3(String(m.n || "A pet").replace(/[<>&"]/g, "").slice(0, 14) + " says hi to " + p.name + "!");
    note3(nameOf(from) + "'s pet says hi to " + p.name + ".", true);
    save();
    try {
      drawPhone();
    } catch (e) {
    }
  }
  var GRID = {
    egg: ["....bbbbbb....", "...bbbbbbbb...", "..bbbabbbbbb..", "..bbaabbbbbb..", ".bbbbbbbbbbbb.", ".bbbbbbbbbabb.", ".bbbbbbbbbbbb.", "..bbbbbbbbbb..", "...ssbbbbss...", "....ssssss...."],
    baby: ["....bbbbbb....", "..bbbbbbbbbb..", ".bbbbbbbbbbbb.", ".bbbbbbbbbbbb.", "bbbbbbbbbbbbbb", "bbbbbbbbbbbbbb", ".bbbbbbbbbbbb.", ".sbbbbbbbbbbs.", "..ssssssssss.."]
  };
  GRID.child = ["..bb......bb..", "..bbbbbbbbbb..", ...GRID.baby.slice(1)];
  GRID.teen = [...GRID.child, "..ss......ss.."];
  GRID.adult = [...GRID.child.slice(0, 6), "bbbbbbbbbbbbbb", "bbbbbbbbbbbbbb", ...GRID.child.slice(6), "..ss......ss.."];
  var EYE_Y = { baby: 3, child: 4, teen: 4, adult: 4 };
  function face(stage, mood) {
    const y = EYE_Y[stage], P22 = (c, ...xy) => xy.map(([x, yy]) => [x, yy, c]), pts = [];
    const eyes = () => pts.push(...P22("k", [3, y], [3, y + 1], [10, y], [10, y + 1]));
    const cheeks = () => pts.push(...P22("a", [2, y + 2], [11, y + 2]));
    switch (mood) {
      case "happy":
        pts.push(...P22("k", [2, y + 1], [3, y], [4, y + 1], [9, y + 1], [10, y], [11, y + 1], [5, y + 2], [6, y + 3], [7, y + 3], [8, y + 2]));
        cheeks();
        break;
      case "sad":
        eyes();
        pts.push(...P22("k", [5, y + 3], [6, y + 2], [7, y + 2], [8, y + 3]), ...P22("t", [3, y + 2], [3, y + 3]));
        break;
      case "sleep":
        pts.push(...P22("k", [2, y + 1], [3, y + 1], [4, y + 1], [9, y + 1], [10, y + 1], [11, y + 1], [6, y + 3], [7, y + 3]));
        cheeks();
        break;
      case "sick":
        pts.push(...P22("k", [3, y], [4, y + 1], [4, y], [3, y + 1], [10, y], [9, y + 1], [9, y], [10, y + 1], [5, y + 3], [6, y + 2], [7, y + 3], [8, y + 2]), ...P22("g", [2, y + 2], [11, y + 2]));
        break;
      case "eat":
        eyes();
        pts.push(...P22("k", [6, y + 2], [7, y + 2], [6, y + 3], [7, y + 3]));
        cheeks();
        break;
      default:
        eyes();
        pts.push(...P22("k", [6, y + 2], [7, y + 2]));
        cheeks();
    }
    return pts;
  }
  function accessory(p, rows) {
    const f = looks(p), at = (x, y, c) => {
      if (rows[y] && x >= 0 && x < 14) rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1);
    };
    if (p.stage === "baby" || p.stage === "egg") return;
    if (f === "sweet") {
      at(6, 0, "a");
      at(7, 0, "a");
      at(5, 1, "a");
      at(8, 1, "a");
    }
    if (f === "scruff") {
      at(5, 0, "s");
      at(7, 0, "s");
      at(9, 0, "s");
    }
    if (p.stage === "adult" && f === "sweet") {
      at(2, 2, "a");
      at(11, 2, "a");
    }
  }
  function moodOf(p) {
    if (p.sick) return "sick";
    if (p.sleeping) return "sleep";
    if (ui.fx === "eat" && now() < ui.fxUntil) return "eat";
    if (ui.fx === "happy" && now() < ui.fxUntil) return "happy";
    if (needs(p).length) return "sad";
    return p.joy > 70 ? "happy" : "normal";
  }
  function spriteSvg(p) {
    const kd = KINDS[p.kind] || KINDS[0], col = { b: kd[1], s: kd[2], a: kd[3], ...INK };
    const rows = (GRID[p.stage] || GRID.baby).slice(), cells = [];
    accessory(p, rows);
    rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) if (r[x] !== ".") cells.push([x, y, r[x]]);
    });
    let faceOn = p.stage !== "egg" ? face(p.stage, moodOf(p)) : [];
    if (p.stage === "egg" && p.hatchAt - now() < 6e4) faceOn = [[5, 2, "k"], [6, 3, "k"], [5, 4, "k"], [6, 5, "k"], [7, 6, "k"]];
    const px = new Map(cells.map(([x, y, c]) => [x + "," + y, c]));
    for (const [x, y, c] of faceOn) px.set(x + "," + y, c);
    const OX = 7, H2 = rows.length, rect = (x, y, c) => `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${col[c] || kd[1]}"/>`;
    let g2 = "";
    for (const [k, c] of px) {
      const [x, y] = k.split(",").map(Number);
      g2 += rect(x + OX, y + (14 - H2), c);
    }
    let mess = "";
    const MS2 = ["p..p.", ".ppp.", "pppp.", "ppppp"];
    for (let m = 0; m < (p.mess || 0); m++) {
      const bx = m === 0 ? 0 : m === 1 ? 22 : 23.5, by = m === 2 ? 5 : 9;
      MS2.forEach((r, y) => {
        for (let x = 0; x < r.length; x++) if (r[x] === "p") mess += `<rect class="pt-mess" x="${bx + x}" y="${by + y}" width="1.02" height="1.02" fill="${INK.p}"/>`;
      });
    }
    const dx = ui.fx === "look-l" && now() < ui.fxUntil ? -2 : ui.fx === "look-r" && now() < ui.fxUntil ? 2 : 0;
    return `<svg class="pt-svg" viewBox="0 0 28 15" shape-rendering="crispEdges" role="img" aria-label="${esc(p.name)} the ${p.stage}, ${moodOf(p)}"><g class="pt-spr${p.sleeping ? " zz" : ""}" style="transform:translateX(${dx}px)">${g2}</g>${mess}</svg>`;
  }
  var pips = (v, label3) => {
    const n = Math.ceil(clamp(v, 0, 100) / 20);
    return `<div class="pt-m" role="img" aria-label="${label3} ${Math.round(v)} percent"><span>${label3}</span><i class="${v < 25 ? "lo" : ""}">${[0, 1, 2, 3, 4].map((i) => `<u class="${i < n ? "on" : ""}"></u>`).join("")}</i></div>`;
  };
  function ensureStyle4() {
    if (!document.getElementById("pm-pet-style")) {
      const s = document.createElement("style");
      s.id = "pm-pet-style";
      s.textContent = CSS7;
      document.head.appendChild(s);
    }
    if (S.pageFonts !== false && !document.getElementById("pm-pixfont")) {
      const l = document.createElement("link");
      l.id = "pm-pixfont";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap";
      document.head.appendChild(l);
    }
  }
  var CSS7 = `#pm-phone .pt{display:flex;flex-direction:column;gap:10px}
#pm-phone .pt-shell{padding:16px 16px 14px;border-radius:30px 30px 38px 38px;background:linear-gradient(160deg,#f6d3dc,#d98fa6 55%,#a24c66);box-shadow:inset 0 2px 0 #ffffff80,inset 0 -6px 12px #5a1a2e66,0 8px 18px #0009}
#pm-phone .pt-lcd{position:relative;border-radius:16px;background:#150910;border:3px solid #6b2a40;box-shadow:inset 0 0 18px #000c;overflow:hidden;aspect-ratio:28/17;display:grid;place-items:center}
#pm-phone .pt-lcd:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,#0000 0 2px,#00000030 2px 3px);pointer-events:none}
#pm-phone .pt-svg{width:100%;display:block}
#pm-phone .pt-spr{transition:transform .25s steps(3);animation:pt-bob 1s steps(2,end) infinite}
#pm-phone .pt-spr.zz{animation:none}
@keyframes pt-bob{0%,100%{translate:0 0}50%{translate:0 -.5px}}
#pm-phone .pt-z{position:absolute;right:16%;top:12%;font:700 15px 'Silkscreen',ui-monospace,monospace;color:#cfc3ff;letter-spacing:2px}
#pm-phone .pt-say{min-height:2.7em;font:400 12px/1.35 'Silkscreen',ui-monospace,monospace;color:#f7e9ec;text-align:center;padding:2px 6px}
#pm-phone .pt-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font:700 12px 'Silkscreen',ui-monospace,monospace;color:#fff;padding:0 4px 6px}
#pm-phone .pt-top small{font:400 11px 'Silkscreen',ui-monospace,monospace;color:#ffe3ea}
#pm-phone .pt-needs{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}
#pm-phone .pt-m{display:flex;align-items:center;justify-content:space-between;gap:6px;font:400 11px 'Silkscreen',ui-monospace,monospace;color:var(--muted)}
#pm-phone .pt-m i{display:flex;gap:2px;font-style:normal}
#pm-phone .pt-m u{width:9px;height:11px;background:#3a2330;border-radius:2px}
#pm-phone .pt-m u.on{background:var(--pink)}#pm-phone .pt-m i.lo u.on{background:#ff8a8a}
#pm-phone .pt-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#pm-phone .pt-btns button,#pm-phone .pt-go{margin:0!important;border-radius:12px!important;padding:8px 4px!important;font:400 12px 'Silkscreen',ui-monospace,monospace!important;text-align:center}
#pm-phone .pt-btns button.pt-on{border-color:var(--pink)!important;color:#fff!important}
#pm-phone .pt-sw{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#pm-phone .pt-sw button{width:34px;height:34px;border-radius:50%!important;padding:0!important;margin:0!important;border:3px solid #ffffff30!important}
#pm-phone .pt-sw button.sel{border-color:#fff!important}
#pm-phone .pt-inp{all:unset;box-sizing:border-box;width:100%;padding:9px 12px;border-radius:12px;background:#2e1520;border:1px solid var(--line);color:#fff;font:600 14px 'Hanken Grotesk',system-ui,sans-serif;text-align:center}
#pm-phone .pt-inp:focus{border-color:var(--pink)}
#pm-phone .pt-near{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--ink);padding:3px 0}
@media (prefers-reduced-motion:reduce){#pm-phone .pt-spr{animation:none;transition:none}}`;
  function petBody() {
    ensureStyle4();
    const p = P2();
    if (!p) return `<div class="pt"><div class="pt-top"><span>Adopt an egg</span></div><div class="pt-shell"><div class="pt-lcd">${spriteSvg(Object.assign(fresh3("", ui.kind), { stage: "egg", hatchAt: now() + HOUR }))}</div></div>
    <div class="pt-sw">${KINDS.map((k, i) => `<button data-pet="kind" data-n="${i}" class="${i === ui.kind ? "sel" : ""}" style="background:${k[1]}" aria-label="${k[0]} egg" aria-pressed="${i === ui.kind}"></button>`).join("")}</div>
    <input id="pm-pet-name" class="pt-inp" maxlength="14" placeholder="Name your pet" autocomplete="off" aria-label="Pet name"><button class="pt-go" data-pet="adopt">Adopt</button>
    <small>It hatches a few minutes after you adopt it, and keeps living while the game is closed. It can't die: if you forget it, it gets sad and sick, and care brings it back.</small></div>`;
    const g2 = p.game, egg = p.stage === "egg", age = ageMs(p), d = Math.floor(age / DAY) + 1;
    const near = [...peers.entries()].filter(([mn, q]) => q && q.pet && charOf(mn));
    const say22 = ui.say && now() - ui.sayAt < 6e5 ? ui.say : egg ? "A wobbling egg. It will hatch soon." : p.sleeping ? "Zzz…" : needs(p).length ? p.name + " " + needs(p)[0][1] + "." : "All is well.";
    const btn2 = (k, label3, extra) => `<button data-pet="${k}" ${extra || ""}>${label3}</button>`;
    const controls = egg ? "" : g2 ? g2.type === "pattern" ? g2.watch ? `<div class="pt-say">${g2.seq.map((i) => ["Rose", "Gold", "Mint", "Sky"][i]).join(" · ")}</div>${btn2("pattern-start", "Start repeating")}` : `<div class="pt-btns" style="grid-template-columns:1fr 1fr">${["#e96787", "#e8c86a", "#78c99f", "#83b9e8"].map((c, i) => btn2("guess", `<span aria-hidden="true">●</span> ${["Rose", "Gold", "Mint", "Sky"][i]}`, `data-n="${i}" style="border-color:${c};color:${c}"`)).join("")}</div><small style="text-align:center">Repeat ${g2.step + 1} of ${g2.seq.length}.</small>` : `<div class="pt-btns" style="grid-template-columns:1fr 1fr">${btn2("guess", "◀ Left", 'data-dir="l"')}${btn2("guess", "Right ▶", 'data-dir="r"')}</div><small style="text-align:center">Round ${g2.r + 1} of 5, ${g2.w} right so far.${g2.show ? " Last: " + (g2.show.ok ? "right" : "wrong") + "." : ""}</small>` : `<div class="pt-btns">${btn2("feed", "Meal")}${btn2("snack", "Treat")}${btn2("play", "Look game")}${btn2("pattern", "Pattern game")}${btn2("clean", "Clean")}${btn2("lights", p.sleeping ? "Lights on" : "Lights off", p.sleeping ? 'class="pt-on"' : "")}${p.sick ? btn2("med", "Medicine", 'class="pt-on"') : btn2("pet", "Cuddle")}</div>`;
    return `<div class="pt"><div class="pt-top"><span>${esc(p.name)}</span><small>${egg ? "Egg" : esc(p.stage[0].toUpperCase() + p.stage.slice(1)) + ", day " + d + ", " + looks(p)}</small></div>
    <div class="pt-shell"><div class="pt-lcd">${spriteSvg(p)}${p.sleeping ? '<span class="pt-z">z z</span>' : ""}</div></div>
    <div class="pt-say" aria-live="polite">${esc(say22)}</div>
    ${egg ? "" : `<div class="pt-needs">${pips(p.food, "Food")}${pips(p.joy, "Joy")}${pips(p.energy, "Energy")}${pips(p.clean, "Clean")}</div>`}
    ${controls}
    ${near.length && !egg ? `<div class="rc-s"><h4>Pets nearby</h4>${near.map(([mn, q]) => `<div class="pt-near"><span>${esc(q.pet.n || "A pet")} <small style="display:inline">${esc(nameOf(mn))}'s ${esc(q.pet.s)}</small></span><button data-pet="hi" data-mn="${mn}">Say hi</button></div>`).join("")}</div>` : ""}
    <div class="rc-s"><button class="red" data-pet="release">${ui.confirm && now() - ui.confirm < 8e3 ? "Really say goodbye?" : "Say goodbye"}</button></div></div>`;
  }
  var petBadge = () => {
    const p = P2();
    return p && p.stage !== "egg" && S.petBadge !== false && needs(p).length ? 1 : 0;
  };
  var petSig = () => {
    const p = P2();
    return p ? [p.stage, p.sleeping, p.sick, p.mess, Math.ceil(p.food / 20), Math.ceil(p.joy / 20), Math.ceil(p.energy / 20), Math.ceil(p.clean / 20), p.game ? p.game.r : -1, JSON.stringify([...peers].map(([mn, q]) => [mn, q.pet])), ui.say].join("|") : "none";
  };
  function petTick() {
    try {
      petSync();
    } catch (e) {
      warn("pet:", e);
    }
    const s = petSig();
    const ch = s !== sigLast2;
    sigLast2 = s;
    return ch;
  }
  var petTitle = () => P2() ? P2().name : "Pet";

  // src/core/01-settings.js
  var DEFAULTS = {
    on: true,
    // consent
    consentMode: "friends",
    // everyone | friends | whitelist | owner
    whitelist: [],
    blacklist: [],
    allowInside: true,
    allowOn: true,
    allowBreed: false,
    allowToys: true,
    allowMilking: true,
    allowInflate: true,
    maxLoadMl: 5e3,
    shareStats: false,
    // body
    anatomy: "auto",
    breasts: "auto",
    // auto | pussy | cock | both ;  auto | yes | no
    // narration
    updCheck: true,
    updTold: "",
    updSeen: "",
    // 0.15: update notices (see 27-update.js)
    pageFonts: true,
    // load Bricolage Grotesque + Hanken Grotesk from Google Fonts for the settings window
    narrate: "room",
    // room | local | off
    ambient: true,
    ambientEvery: 8,
    fuckLines: true,
    fuckEvery: 40,
    plugLines: true,
    autoEvery: 3,
    narrateNoPM: false,
    // 0.34.31: off = "only my side" — never narrate a partner who lacks Playmates. on = the old fallback speaks for them so the moment isn't silent.
    allowWash: true,
    washInk: false,
    washMesses: true,
    washBnb: true,
    gapeOn: true,
    gapeTrain: "normal",
    gapeRecover: "normal",
    gapeOpenSpeed: 6,
    gapeCloseSpeed: 1.5,
    gapeHurt: true,
    cockSize: 4,
    gapeFeed: true,
    // giving
    finish: "inside",
    // inside | outside | random
    loadMl: 120,
    partnerLoadMl: 0,
    pentUp: true,
    // partnerLoadMl: 0.34 — inferred load size for a partner WITHOUT Playmates; 0 = use my own loadMl (09-room.js onOtherClimax)
    squirt: true,
    squirtMl: 60,
    // belly
    growBelly: true,
    bellyCap: 2e3,
    drainHalfLife: 40,
    digestHalfLife: 180,
    stretchOn: true,
    stretchRate: "normal",
    stretchRecover: "slow",
    stretchShow: true,
    // breasts
    growChest: true,
    lactation: "pregnancy",
    milkRate: 80,
    milkCap: 800,
    maxMilkCups: 4,
    maxStretchCups: 3,
    // breeding
    fertile: true,
    contraception: false,
    conceiveChance: 25,
    pregDays: 3,
    litterMax: 1,
    // BnB bridge
    companionFeed: true,
    bridgeStack: "max",
    bnbBreedLines: "auto",
    // 0.34.27: auto = when BnB's Dispensary books a load it narrates it and Playmates stays quiet; always = narrate both (old behaviour)
    // 0.7: moods, the action table, soreness, balls, finishing
    // 0.34.32: moodSeq is the arrival-order stamp of my last mood pick (one shared counter per client — see moodStamp in 16-moods-actions.js).
    // moodAt stays as the wall-clock stamp it always was: partners on 0.34.31 and older still read it, and moodWith falls back to it for unstamped peers.
    mood: "dirty",
    moodAt: 0,
    moodSeq: 0,
    // remote control (0.11): who may work my crafted toys, and how
    remoteWho: "friends",
    remoteActs: ["buzz", "thrust", "inflate", "deflate", "squirt", "pump", "leak"],
    remoteAllow: [],
    remoteDeny: [],
    remoteToyOff: [],
    remoteCrafter: true,
    remoteMax: 10,
    remoteLockFrom: "owner",
    actLines: true,
    actExtended: true,
    actEvery: 20,
    reactionStyle: "adaptive",
    soreOn: true,
    soreRecover: "normal",
    ballsOn: true,
    ballsRefill: 6,
    finishAsk: true,
    sealMin: 20,
    // 0.8: scenes and achievements
    sceneIdle: 8,
    recap: true,
    recapRoom: false,
    achNotes: true,
    // 0.10 desire lines
    desireLines: true,
    desireEvery: 6,
    desireTouch: true,
    heatSurges: true,
    // 0.12 phone: the round button on the game screen (position saved as fractions of the window)
    phoneBtn: true,
    phoneBtnPos: null,
    newsSeen: "",
    // 0.20: the newest version you have looked at in the What's new app
    gameToys: true,
    // 0.22: the Game toys section of the Remote app (the game's own vibrators)
    phoneLock: true,
    phoneWall: true,
    phoneDnd: "scene",
    // 0.20 phone: lock screen, mood wallpaper, do not disturb (off | scene | always)
    // 0.16 items: the cock milker (asset BnbMilker), where it's painted on the body and how big
    itemsOn: true,
    lockItemsOn: true,
    itemX: 250,
    itemY: 470,
    itemSize: 100,
    itemOnTop: true,
    itemPanel: true,
    irlOn: false,
    irlLov: false,
    irlXt: false,
    irlLovIp: "",
    irlXtId: "",
    irlCap: 50,
    irlSec: 10,
    irlSync: true,
    irlRemote: false,
    irlMirror: false,
    // 0.21: real toys (33-irl.js)
    locksOwned: {},
    // 0.29 the Locks app: padlocks you bought, { id: count } (39-locks.js)
    kpresets: [],
    plpresets: [],
    // 0.34: saved lock-up presets (Key app, fill sel()) and padlock presets (lock screen, fill the draft). Local only — never sent to the room.
    appsInit: false,
    appsOn: [],
    // 0.26 the Store: which apps are installed (38-store.js)
    ckOn: false,
    ckEvery: 60,
    ckGrace: 5,
    // 0.25 safety check-in (35-safety.js)
    tetStake: "off",
    tetGoal: 1e3,
    // 0.19 Tetris: play for a stake (off | mood | toy) and the score to beat
    keyDesire: true,
    keyBegEvery: 15,
    keyBadge: true,
    keyHolder: 0,
    keyHolderName: "",
    keyLastBeg: 0,
    keyHold: true,
    // 0.17 Key app
    petAlerts: true,
    petBadge: true,
    petSocial: true,
    // 0.14 pet: chat reminders, red dot, saying hi to other pets
    // 0.13 messages: the friends messenger on the phone
    msgOn: true,
    msgDnd: false,
    msgSound: true,
    msgTune: "chime",
    msgVolume: 40,
    msgVibrate: true,
    msgToast: true,
    msgReceipts: true,
    msgOnline: true
  };
  var freshStats = () => ({
    loadsIn: 0,
    loadsOn: 0,
    loadsGiven: 0,
    mlTaken: 0,
    squirts: 0,
    bred: 0,
    births: 0,
    overfills: 0,
    milked: 0,
    milkedTimes: 0,
    milkedCum: 0,
    milkedCumTimes: 0,
    orgasms: 0,
    ruined: 0,
    mlGiven: 0,
    mlOn: 0,
    swallowed: 0,
    fucked: 0,
    pegged: 0,
    toyed: 0,
    squirtFaces: 0,
    washes: 0,
    washedBy: 0,
    fisted: 0,
    fingered: 0,
    licked: 0,
    spanked: 0,
    bellyRubs: 0,
    aftercareGot: 0,
    aftercareGiven: 0,
    scenes: 0,
    bestSceneMl: 0,
    uses: { butt: 0, vulva: 0, throat: 0 },
    biggest: { butt: 0, vulva: 0, throat: 0 },
    byArea: {},
    ms: { cage: 0, belt: 0, plug: 0 },
    since: Date.now()
  });
  var freshRemote = () => ({ lock: null, pending: null, holds: {}, grants: {}, asks: {}, pauseUntil: 0 });
  var freshState = () => ({
    v: 3,
    belly: { vulva: { ml: 0, by: {}, kind: {} }, butt: { ml: 0, by: {}, kind: {} }, stomach: { ml: 0, by: {}, kind: {} }, air: {} },
    stretch: 0,
    // extra belly capacity in mL, earned by overfilling
    gape: { butt: { open: 1, trained: 1, at: 0, wide: false }, vulva: { open: 1, trained: 1, at: 0, wide: false } },
    breast: { milk: 0, stretchCups: 0, lactUntil: 0 },
    preg: null,
    // { sire, sireName, at, due, n }
    stats: freshStats(),
    partners: {},
    // mn → { name, n, last, what }
    log: [],
    // last 25 events: [time, text]
    pet: null,
    // 0.14: the phone pet (see 25-pet.js)
    plcodes: {},
    // 0.33: the codes I set on locks I placed, "wearer:group" -> code (only on my side; the wearer only ever gets a salted hash)
    plocks: {},
    // 0.32: settings of the Playmates padlocks on me / placed by me (41-lock-items.js)
    plseal: {},
    // 0.34: tamper seal of my padlock settings, "wearer:group" -> { snap }; lets plockTick notice wiped settings while a lock is still worn (41-lock-items.js)
    klock: null,
    kholds: {},
    kreqs: {},
    // 0.18: the key lock (see 31-chastity.js)
    kseal: null,
    // 0.34: tamper seal of the key lock { id, core }; klockTick restores the core if saved data is edited to weaken the lock (31-chastity.js)
    news: [],
    // 0.20: the last few changelog entries the update checker saw [{ v, head, items }] (see 32-news.js)
    key: null,
    // 0.17: the Key app timer { start, end, begs, lastBeg, notified } (see 30-key.js)
    tetris: { best: 0, lines: 0, games: 0 },
    // 0.15: Tetris on the phone (see 26-tetris.js)
    arcade: { tttWins: 0, tttDraws: 0, snakeBest: 0, memoryBest: 0, codeBest: 0, promptRolls: 0, games: 0, dailyCode: "" },
    // 0.34.24 phone arcade records
    remote: freshRemote(),
    // 0.11: lock, grants, asks (see 22-remote.js)
    lastClimax: 0,
    lastTick: 0,
    sore: { butt: 0, vulva: 0, throat: 0, cheeks: 0 },
    careUntil: 0,
    // 0.7
    balls: 1,
    seal: {},
    // 0.7: balls level 0-1; virtual plugs { hole: { until, by } }
    ach: {},
    met: [],
    lastRecap: null,
    recaps: [],
    moodsUsed: [],
    dryOnce: false
    // 0.8
  });
  function keyClean(k) {
    if (!k || typeof k !== "object") return null;
    const start2 = Number(k.start), end = Number(k.end);
    if (!Number.isFinite(start2) || !Number.isFinite(end) || end <= start2) return null;
    return { start: start2, end: Math.min(end, start2 + 30 * 864e5), begs: clamp(Math.round(Number(k.begs) || 0), 0, 9999), lastBeg: Number(k.lastBeg) || 0, notified: !!k.notified, lock: !!k.lock, open: !!k.open };
  }
  var kClip = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  var kRules = (r) => r && typeof r === "object" ? { toys: !!r.toys, set: !!r.set } : { toys: true, set: false };
  var kChoice = (c) => c && typeof c === "object" && /^Item[A-Za-z]{1,30}$/.test(String(c.group)) && /^[A-Za-z0-9_]{1,60}$/.test(String(c.asset)) ? { group: String(c.group), asset: String(c.asset) } : null;
  var kAnat = (a2) => a2 && typeof a2 === "object" ? { c: !!a2.c, p: !!a2.p } : null;
  var keyBlocks = (what) => {
    const L = ST.klock;
    return !!(L && L.rules && !L.rules[what]);
  };
  var KEY_SETTINGS = /^(key|remote|irl|gameToys)/;
  var keySettingLocked = (k) => KEY_SETTINGS.test(String(k)) && keyBlocks("set");
  var TIER_IDS = ["role", "cipher", "chrono", "sole", "vault"];
  var TIER_LEGACY = { trial: "role", mystery: "chrono", code: "cipher", longhaul: "vault" };
  var kTier = (id) => {
    const t = TIER_LEGACY[String(id || "")] || String(id || "");
    return TIER_IDS.includes(t) ? t : "";
  };
  var kPen = (v) => [10, 30, 60].includes(Number(v)) ? Number(v) : 0;
  var kLog = (l, n) => (Array.isArray(l) ? l : []).filter((e) => e && Number.isFinite(Number(e.t))).slice(-n).map((e) => ({ t: Number(e.t), s: kClip(e.s, 80) }));
  var kDeps = (d) => (Array.isArray(d) ? d : []).slice(0, 3).filter((x) => x && Number.isInteger(Number(x.mn)) && Number(x.mn) > 0).map((x) => ({ mn: Number(x.mn), name: kClip(x.name, 40) }));
  var kCmds = (c) => {
    const out = {};
    if (c && typeof c === "object" && !Array.isArray(c)) {
      for (const [mn, op] of Object.entries(c).slice(0, 4)) if (Number.isInteger(Number(mn)) && Number(mn) > 0 && Number.isSafeInteger(Number(op)) && Number(op) > 0) out[mn] = Number(op);
    }
    return out;
  };
  var kCode = (c) => c && typeof c === "object" && /^[a-z0-9]{1,16}$/.test(String(c.salt)) && /^[a-z0-9]{1,16}$/.test(String(c.h)) ? { salt: String(c.salt), h: String(c.h) } : null;
  function klockClean(k) {
    if (!k || typeof k !== "object") return null;
    const holder = Number(k.holder), start2 = Number(k.start), end = Number(k.end) || 0;
    if (!Number.isInteger(holder) || holder <= 0 || !Number.isFinite(start2) || !["belt", "cage"].includes(k.gear)) return null;
    return {
      id: Number(k.id) || 0,
      gear: k.gear,
      group: String(k.group || "").slice(0, 40),
      asset: String(k.asset || "").slice(0, 60),
      holder,
      holderName: String(k.holderName || "").slice(0, 40),
      start: start2,
      end: end > 0 ? Math.min(end, Date.now() + 40 * 864e5) : 0,
      cmds: kCmds(k.cmds),
      rules: kRules(k.rules),
      choice: kChoice(k.choice),
      lockId: kTier(k.lockId),
      deps: kDeps(k.deps),
      pen: kPen(k.pen),
      penAdded: Math.min(Math.max(0, Number(k.penAdded) || 0), 864e5),
      hideOk: !!k.hideOk,
      hide: !!k.hide && !!k.hideOk,
      pin: kCode(k.pin),
      pinBad: Math.min(3, Math.max(0, Number(k.pinBad) || 0)),
      pinLock: Number(k.pinLock) || 0,
      log: kLog(k.log, 30),
      out: !!k.out,
      tamper: Math.max(0, Number(k.tamper) || 0)
    };
  }
  function ksealClean(k) {
    if (!k || typeof k !== "object" || Array.isArray(k)) return null;
    const id = Number(k.id);
    if (!Number.isFinite(id) || id <= 0) return null;
    const c = k.core;
    if (!c || typeof c !== "object" || Array.isArray(c)) return null;
    const holder = Number(c.holder);
    if (!Number.isInteger(holder) || holder <= 0 || !["belt", "cage"].includes(c.gear) || !Number.isFinite(Number(c.start))) return null;
    const end = Number(c.end) || 0;
    return { id, core: { id: Number(c.id) || id, holder, holderName: String(c.holderName || "").slice(0, 40), gear: c.gear, group: String(c.group || "").slice(0, 40), asset: String(c.asset || "").slice(0, 60), choice: kChoice(c.choice), start: Number(c.start), end: end > 0 ? Math.min(end, Date.now() + 40 * 864e5) : 0, pen: kPen(c.pen), hideOk: !!c.hideOk, pin: kCode(c.pin), lockId: kTier(c.lockId), rules: kRules(c.rules), deps: kDeps(c.deps) } };
  }
  function plsealClean(p) {
    const out = {};
    if (!p || typeof p !== "object" || Array.isArray(p)) return out;
    for (const [k, v] of Object.entries(p).slice(0, 40)) {
      if (!/^\d+:Item[A-Za-z]{2,40}$/.test(String(k)) || !v || typeof v !== "object" || Array.isArray(v)) continue;
      out[k] = v;
    }
    return out;
  }
  function kpresetsClean(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const x of list.slice(0, 8)) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const name = kClip(x.name, 40);
      if (!name) continue;
      out.push({ name, gear: x.gear === "cage" ? "cage" : "belt", ms: Math.min(Math.max(0, Number(x.ms) || 0), 40 * 864e5), pen: kPen(x.pen), hideOk: !!x.hideOk, pin: !!x.pin, tier: kTier(x.tier) });
    }
    return out;
  }
  var PL_ROLEKEYS = ["", "anyone", "friend", "whitelist", "family", "lover", "owner"];
  var PL_PENS = [0, 5, 15, 30, 60];
  var PL_HRS = [0, 1, 2, 4, 8, 12, 24, 48, 168];
  function plpresetsClean(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const x of list.slice(0, 8)) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const name = kClip(x.name, 40);
      if (!name) continue;
      const nums = (Array.isArray(x.nums) ? x.nums : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1e9).filter((n, i, a2) => a2.indexOf(n) === i).slice(0, 10);
      out.push({
        name,
        note: String(x.note || "").slice(0, 140),
        roleMin: PL_ROLEKEYS.includes(x.roleMin) ? x.roleMin : "",
        nums,
        ctype: x.ctype === "pw" ? "pw" : "pin",
        pen: PL_PENS.includes(Number(x.pen)) ? Number(x.pen) : 0,
        hrs: PL_HRS.includes(Number(x.hrs)) ? Number(x.hrs) : 0,
        hide: !!x.hide,
        guard: !!x.guard,
        tamperPenalty: PL_PENS.includes(Number(x.tamperPenalty)) ? Number(x.tamperPenalty) : 0,
        tamperAlert: x.tamperAlert !== false
      });
    }
    return out;
  }
  function kholdsClean(h) {
    const out = {};
    if (!h || typeof h !== "object" || Array.isArray(h)) return out;
    for (const [mn, v] of Object.entries(h).slice(0, 30)) {
      if (!v || typeof v !== "object" || !Number(mn)) continue;
      out[mn] = {
        id: Number(v.id) || 0,
        name: String(v.name || "").slice(0, 40),
        gear: v.gear === "cage" ? "cage" : "belt",
        start: Number(v.start) || Date.now(),
        end: Number(v.end) || 0,
        seen: Number(v.seen) || 0,
        opSeq: Math.max(0, Math.floor(Number(v.opSeq) || 0)),
        pend: v.pend && ["kOpen", "kAdd", "kSub"].includes(v.pend.t) ? { t: v.pend.t, ms: Number(v.pend.ms) || 0, op: Math.max(0, Math.floor(Number(v.pend.op) || 0)) } : null,
        pendAt: Number(v.pendAt) || 0,
        ok: v.ok !== false,
        role: v.role === "dep" ? "dep" : "holder",
        pen: kPen(v.pen),
        hideOk: !!v.hideOk,
        hide: !!v.hide,
        pin: /^\d{6}$/.test(String(v.pin)) ? String(v.pin) : "",
        pinSalt: /^[a-z0-9]{1,16}$/.test(String(v.pinSalt)) ? String(v.pinSalt) : "",
        pinHash: /^[a-z0-9]{1,16}$/.test(String(v.pinHash)) ? String(v.pinHash) : "",
        pinOn: !!v.pinOn,
        log: kLog(v.log, 20),
        deps: kDeps(v.deps),
        tier: kTier(v.tier),
        anat: kAnat(v.anat),
        asset: /^[A-Za-z0-9_]{1,60}$/.test(String(v.asset)) ? String(v.asset) : "",
        rules: v.rules ? kRules(v.rules) : null,
        silentNoted: !!v.silentNoted
      };
    }
    return out;
  }
  function kreqsClean(r) {
    const out = {};
    if (!r || typeof r !== "object" || Array.isArray(r)) return out;
    for (const [mn, v] of Object.entries(r).slice(0, 5)) {
      if (v && typeof v === "object" && Number(mn) && Date.now() - Number(v.at) < 15 * 6e4) out[mn] = { id: Number(v.id) || 0, name: String(v.name || "").slice(0, 40), gear: v.gear === "cage" ? "cage" : "belt", ms: Number(v.ms) || 0, pen: kPen(v.pen), hideOk: !!v.hideOk, pin: !!v.pin, role: v.role === "dep" ? "dep" : "holder", at: Number(v.at) };
    }
    return out;
  }
  var S = Object.assign({}, DEFAULTS);
  var ST = freshState();
  function loadStore() {
    let raw = null;
    try {
      const enc = W.Player && W.Player.ExtensionSettings && W.Player.ExtensionSettings[KEY];
      if (enc && W.LZString) raw = JSON.parse(W.LZString.decompressFromBase64(enc) || "null");
    } catch (e) {
      raw = null;
    }
    if (!raw) {
      try {
        raw = JSON.parse(localStorage.getItem(KEY + ":" + W.Player.MemberNumber) || "null");
      } catch (e) {
        raw = null;
      }
    }
    if (raw && typeof raw === "object") {
      S = Object.assign({}, DEFAULTS, raw.s || {});
      if (!S.appsInit) {
        S.appsOn = ["messages", "remote", "key", "pet", "tetris", "lovense", "xtoys", "news"];
        S.appsInit = true;
      }
      {
        const o = {};
        if (S.locksOwned && typeof S.locksOwned === "object") for (const k of Object.keys(S.locksOwned).slice(0, 20)) {
          const t = kTier(k), n = Math.floor(Number(S.locksOwned[k]));
          if (t && n > 0) o[t] = Math.min(99, (o[t] || 0) + n);
        }
        S.locksOwned = o;
      }
      S.appsOn = (Array.isArray(S.appsOn) ? S.appsOn : []).filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 20));
      S.kpresets = kpresetsClean(S.kpresets);
      S.plpresets = plpresetsClean(S.plpresets);
      const f = freshState();
      ST = Object.assign(f, raw.st || {});
      ST.belly = Object.assign(f.belly, ST.belly || {});
      for (const h of ["vulva", "butt", "stomach"]) ST.belly[h] = Object.assign({ ml: 0, by: {}, kind: {} }, ST.belly[h] || {});
      if (!ST.belly.air || typeof ST.belly.air !== "object") ST.belly.air = {};
      ST.breast = Object.assign(f.breast, ST.breast || {});
      ST.gape = { butt: Object.assign({}, f.gape.butt, (ST.gape || {}).butt), vulva: Object.assign({}, f.gape.vulva, (ST.gape || {}).vulva) };
      const os = ST.stats || {};
      ST.stats = Object.assign(freshStats(), os);
      for (const k of ["uses", "biggest", "ms"]) ST.stats[k] = Object.assign(freshStats()[k], os[k] && typeof os[k] === "object" ? os[k] : {});
      if (!ST.stats.byArea || typeof ST.stats.byArea !== "object") ST.stats.byArea = {};
      for (const [k, v] of Object.entries(freshStats())) if (typeof v === "number" && !Number.isFinite(Number(ST.stats[k]))) ST.stats[k] = v;
      if (!ST.partners || typeof ST.partners !== "object" || Array.isArray(ST.partners)) ST.partners = {};
      if (!Array.isArray(ST.log)) ST.log = [];
      ST.pet = ST.pet && typeof ST.pet === "object" ? cleanSaved(ST.pet) : null;
      ST.tetris = tetrisClean(ST.tetris);
      ST.key = keyClean(ST.key);
      ST.news = (Array.isArray(ST.news) ? ST.news : []).filter((n) => n && typeof n.v === "string").slice(0, 5).map((n) => ({ v: n.v.slice(0, 12), head: String(n.head || "").slice(0, 220), items: (Array.isArray(n.items) ? n.items : []).slice(0, 8).map((x) => String(x).slice(0, 180)) }));
      ST.klock = klockClean(ST.klock);
      ST.kholds = kholdsClean(ST.kholds);
      ST.kreqs = kreqsClean(ST.kreqs);
      ST.kseal = ksealClean(ST.kseal);
      ST.plseal = plsealClean(ST.plseal);
      ST.remote = Object.assign(freshRemote(), ST.remote && typeof ST.remote === "object" ? ST.remote : {});
      for (const k of ["holds", "grants", "asks"]) if (!ST.remote[k] || typeof ST.remote[k] !== "object" || Array.isArray(ST.remote[k])) ST.remote[k] = {};
      ST.sore = Object.assign(f.sore, ST.sore && typeof ST.sore === "object" ? ST.sore : {});
      for (const k of Object.keys(ST.sore)) if (!Number.isFinite(Number(ST.sore[k]))) ST.sore[k] = 0;
      if (!Number.isFinite(Number(ST.balls))) ST.balls = 1;
      for (const k of ["seal", "ach"]) if (!ST[k] || typeof ST[k] !== "object" || Array.isArray(ST[k])) ST[k] = {};
      for (const k of ["met", "recaps", "moodsUsed"]) if (!Array.isArray(ST[k])) ST[k] = [];
      for (const [mn, p] of Object.entries(ST.partners)) {
        ST.partners[mn] = Object.assign({ name: "", n: 0, last: 0, what: "", first: 0, holes: {}, acts: {}, mlIn: 0, mlOut: 0 }, p);
        if (!ST.met.includes(Number(mn))) ST.met.push(Number(mn));
      }
      ST.v = 3;
    } else {
      S.appsOn = ["messages"];
      S.appsInit = true;
    }
  }
  var saveT = null;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const blob = JSON.stringify({ s: S, st: ST });
      try {
        localStorage.setItem(KEY + ":" + W.Player.MemberNumber, blob);
      } catch (e) {
      }
      try {
        if (W.Player && W.Player.ExtensionSettings && W.LZString && typeof W.ServerPlayerExtensionSettingsSync === "function") {
          let enc = W.LZString.compressToBase64(blob);
          if (enc.length > 1e5) {
            try {
              const t = JSON.parse(blob);
              t.st.log = [];
              t.st.recaps = [];
              const ks = Object.keys(t.st.partners || {}).sort((x, y) => t.st.partners[y].last - t.st.partners[x].last);
              for (const k of ks.slice(15)) delete t.st.partners[k];
              enc = W.LZString.compressToBase64(JSON.stringify(t));
              warn("saved data was large (" + enc.length + " chars after trimming history)");
            } catch (e) {
            }
          }
          W.Player.ExtensionSettings[KEY] = enc;
          W.ServerPlayerExtensionSettingsSync(KEY);
        }
      } catch (e) {
        warn("save:", e);
      }
    }, 1500);
  }

  // src/core/99-start.js
  tetrisHooks({
    board: () => [...peers.entries()].filter(([mn, p]) => p.tet && charOf(mn)).map(([mn, p]) => ({ name: nameOf(mn), best: p.tet.b })),
    onBest: () => helloSoon(),
    consequence(kind2) {
      if (kind2 === "mood") {
        const opts = MOODS.filter((m2) => m2 !== moodWith(0)), m = opts[Math.floor(Math.random() * opts.length)];
        setMood(m, true);
        return "Your mood is now " + MOOD_NAME[m] + ".";
      }
      if (kind2 === "toy") {
        const toys = myToys().filter((t2) => toyActs(t2).includes("buzz"));
        if (!toys.length) return "You have no toy that can buzz, so nothing happened.";
        const t = toys[Math.floor(Math.random() * toys.length)];
        toyAct(t, "buzz", 0);
        return "Your " + t.label + " buzzes.";
      }
      return "";
    }
  });
  var lastRoom = "";
  var t0 = 0;
  var boot = null;
  if (DUPLICATE) console.warn("[Playmates] already running, skipping second copy");
  else boot0();
  function boot0() {
    W.BnBPlaymates = Object.freeze({
      version: VERSION,
      status: () => statusText(),
      stage: () => ourBellyStage(),
      cups: () => ourCups(),
      openPage: () => openPage(),
      safeword: () => safeword(),
      mood: (m) => m ? setMood(m) : moodWith(0),
      recap: () => scene ? recapText(scene) : ST.lastRecap && ST.lastRecap.text,
      wash: () => washBody("wash", me()),
      rinse: () => washBody("rinse", me())
    });
    bridgeInstall();
    t0 = now();
    boot = setInterval(() => {
      const p = W.Player;
      if (!sdk && W.bcModSdk && typeof W.bcModSdk.registerMod === "function") {
        try {
          setSdk(W.bcModSdk.registerMod({ name: MOD, fullName: "BnB Playmates", version: VERSION, repository: "https://github.com/Ziro2/bnb-playmates" }));
        } catch (e) {
          warn("mod SDK:", e);
          setSdk(null);
        }
      }
      if (!p || typeof p.MemberNumber !== "number" || !p.ExtensionSettings) return;
      if (!sdk && now() - t0 < 15e3) return;
      clearInterval(boot);
      try {
        start();
      } catch (e) {
        warn("didn't start:", e);
      }
    }, 1e3);
  }
  function start() {
    loadStore();
    installHooks();
    commands();
    registerPage();
    try {
      itemsInit();
    } catch (e) {
      warn("items:", e);
    }
    try {
      lockItemsInit();
    } catch (e) {
      warn("lock items:", e);
    }
    try {
      phoneSync();
      msgSync();
    } catch (e) {
      warn("phone:", e);
    }
    try {
      updateStart();
    } catch (e) {
      warn("updates:", e);
    }
    finishClicks();
    setLastStage(fillStage());
    setLastPregStage(pregStage());
    if (W.__MAH_LOADED__) warn(`BC Master Addon is also running: turn off its "Feed the Farmhand Companion" so the two bridges don't fight.`);
    setInterval(() => {
      try {
        tick();
        safetyTick();
        phoneSync();
        msgSync();
        itemsSync();
        lockItemsSync();
        const rn = inRoom() && W.ChatRoomData ? String(W.ChatRoomData.Name || "") : "";
        if (rn && rn !== lastRoom) {
          lastRoom = rn;
          peers.clear();
          setTimeout(() => hello(true), 2e3);
        }
        if (!rn) {
          lastRoom = "";
          peers.clear();
        }
        if (rn && now() - lastHello > 5 * MIN) hello(false);
        for (const [mn, p] of peers) if (now() - p.at > 15 * MIN || !charOf(mn)) peers.delete(mn);
        if (box && tab2 !== "consent" && tab2 !== "giving") refreshPage();
      } catch (e) {
        oops("tick", e);
      }
    }, 5e3);
    log("v" + VERSION + " loaded. /pm for commands, Preferences → Extensions → BnB Playmates for settings.");
  }
})();
