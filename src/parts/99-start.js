  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  START
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  W.BnBPlaymates = Object.freeze({
    version: VERSION, status: () => statusText(), stage: () => ourBellyStage(), cups: () => ourCups(),
    openPage: () => openPage(), safeword: () => safeword(), wash: () => washBody("wash", me()), rinse: () => washBody("rinse", me()),
  });
  bridgeInstall();   // as early as possible, so a Dispensary that loads after us lands in our setter
  let lastRoom = "";
  function start() {
    loadStore();
    installHooks();
    commands();
    registerPage();
    lastStage = fillStage(); lastPregStage = pregStage();
    if (W.__MAH_LOADED__) warn("BC Master Addon is also running: turn off its \"Feed the Farmhand Companion\" so the two bridges don't fight.");
    setInterval(() => {
      try {
        tick();
        const rn = inRoom() && W.ChatRoomData ? String(W.ChatRoomData.Name || "") : "";
        if (rn && rn !== lastRoom) { lastRoom = rn; peers.clear(); setTimeout(() => hello(true), 2000); }
        if (!rn) lastRoom = "";
        if (rn && now() - lastHello > 5 * MIN) hello(false);
        for (const [mn, p] of peers) if (now() - p.at > 15 * MIN || !charOf(mn)) peers.delete(mn);
        if (box && tab !== "consent" && tab !== "giving") refreshPage();
      } catch (e) { oops("tick", e); }
    }, 5000);
    log("v" + VERSION + " loaded. /pm for commands, Preferences → Extensions → BnB Playmates for settings.");
  }
  const t0 = now();
  const boot = setInterval(() => {
    const p = W.Player;
    if (!sdk && W.bcModSdk && typeof W.bcModSdk.registerMod === "function") {
      try { sdk = W.bcModSdk.registerMod({ name: MOD, fullName: "BnB Playmates", version: VERSION, repository: "https://github.com/Ziro2/bnb-playmates" }); } catch (e) { warn("mod SDK:", e); sdk = null; }
    }
    if (!p || typeof p.MemberNumber !== "number" || !p.ExtensionSettings) return;
    if (!sdk && now() - t0 < 15000) return;   // give BnB a moment to bring the SDK
    clearInterval(boot);
    try { start(); } catch (e) { warn("didn't start:", e); }
  }, 1000);

