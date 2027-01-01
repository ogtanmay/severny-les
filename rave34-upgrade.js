/* ═══════════════════════════════════════════════════════════════════════════
   Routes of Kashmir · Upgrade Controller
   Non-destructive modular layer over the existing WebGL 2 rally simulation.
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
  "use strict";

  const STORE_KEY = "rave34.prefs.v2";
  const RECORDS_API = "https://minus34-records.minus34-rally.workers.dev";

  const CARS = {
    e34: {
      id: "e34",
      label: "E34",
      fullName: "BMW E34 525i",
      caption: "BMW E34 · RWD · Halogen",
      beamTint: "rgba(255, 203, 138, 0.09)",
      voice: "Inline-6",
      baseHz: 68,
    },
    e92: {
      id: "e92",
      label: "E92",
      fullName: "BMW E92 M3",
      caption: "BMW E92 · RWD · Xenon",
      beamTint: "rgba(210, 232, 255, 0.11)",
      voice: "S65 V8",
      baseHz: 84,
    },
    e30: {
      id: "e30",
      label: "E30",
      fullName: "BMW E30 325i",
      caption: "BMW E30 · RWD · Yellow Fog",
      beamTint: "rgba(255, 214, 92, 0.10)",
      voice: "M20 I6",
      baseHz: 74,
    },
  };

  Object.assign(CARS, {
    gypsy: { id: "gypsy", label: "Gypsy", fullName: "Valley 4x4", caption: "Valley 4x4 · Extra grip", beamTint: "rgba(255, 224, 170, 0.10)", voice: "Hill runner", baseHz: 60 },
    taxi: { id: "taxi", label: "Taxi", fullName: "Srinagar Taxi", caption: "Srinagar Taxi · Yellow paint", beamTint: "rgba(255, 236, 190, 0.09)", voice: "City cab", baseHz: 72 },
  });

  const STAGES = [
    { id: "ss1", short: "SS1", name: "Pine Entry", dist: 1500, targetDrift: 1200, seed: "R34-PINE-01" },
    { id: "ss2", short: "SS2", name: "Frozen Bridge", dist: 2000, targetDrift: 1800, seed: "R34-BRDG-02" },
    { id: "ss3", short: "SS3", name: "Amber Hairpins", dist: 2500, targetDrift: 2600, seed: "R34-AMBR-03" },
    { id: "ss4", short: "SS4", name: "Dark Straight", dist: 2500, targetDrift: 2200, seed: "R34-DARK-04" },
    { id: "ss5", short: "SS5", name: "Blizzard Ridge", dist: 3000, targetDrift: 3200, seed: "R34-BLIZ-05" },
    { id: "ss6", short: "SS6", name: "Kashmir Final", dist: 3500, targetDrift: 4000, seed: "R34-FINL-06" },
  ];

  const GRADES = [
    { id: "std", label: "60 FPS" },
    { id: "hdr", label: "HDR" },
    { id: "film", label: "Film" },
    { id: "cold", label: "Cold" },
  ];

  const defaultPrefs = {
    car: "e34",
    grade: "std",
    mode: "rally", // rally | sprint | prologue | stages
    stageId: "ss1",
    subwoofer: 60,
    e92Voice: true,
    stereoTab: "soundcloud",
    stereoUrl: "",
    bestDrift: {},
    completedStages: [],
    eye112: false,
    showFps: true,
  };

  let prefs = { ...defaultPrefs };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    if (raw && typeof raw === "object") {
      prefs = { ...defaultPrefs, ...raw, bestDrift: { ...(raw.bestDrift || {}) } };
    }
  } catch {}

  const savePrefs = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch {}
  };

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "html") node.innerHTML = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of children) {
      if (c != null) node.append(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  };

  const burningWheelSVG = (cls = "r34-wheel-svg") => `
    <svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="r34FlameGrad" x1="12" y1="42" x2="38" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ff511a"/>
          <stop offset="52%" stop-color="#ff8c2e"/>
          <stop offset="100%" stop-color="#ffd59a"/>
        </linearGradient>
      </defs>
      <path class="r34-wheel-flame" d="M26 5c4 5 11 8 11 17 0 2-.4 4-1.2 5.7C38.6 24.4 40 20.8 40 16c4 4.4 5.5 9.8 4.2 15.2C42.2 39.2 34.4 44 25.5 44 15.8 44 8 36.2 8 26.5c0-6.7 3.8-12.5 9.4-15.4-1 3.2-.6 6.2 1 8.5-.4-6.4 2.4-11.2 7.6-14.6Z" fill="url(#r34FlameGrad)" opacity="0.92"/>
      <circle cx="24" cy="27" r="11.5" stroke="#0d1016" stroke-width="5.2"/>
      <circle cx="24" cy="27" r="11.5" stroke="#f6f4ef" stroke-width="1.4" opacity="0.9"/>
      <circle cx="24" cy="27" r="3.4" fill="#ffb574"/>
      <path d="M24 16.5v7M24 30.5v7M13.5 27h7M27.5 27h7M16.8 19.8l5 5M26.2 29.2l5 5M31.2 19.8l-5 5M21.8 29.2l-5 5" stroke="#f6f4ef" stroke-width="1.3" stroke-linecap="round" opacity="0.88"/>
    </svg>`;

  /* ── 1. Instant-Open Film Backdrop (Item 2: Fast Loading) ───────────────── */
  const bootFilm = el("div", { id: "r34-boot-film", "aria-hidden": "true" }, [
    el("img", { class: "r34-film-img", src: "./drive-v87.jpg", alt: "" }),
    el("div", { class: "r34-film-scrim" }),
    el("div", { id: "r34-boot-content" }, [
      el("div", { html: burningWheelSVG("r34-wheel-svg lg") }),
      el("div", { id: "r34-boot-title", text: "Routes of Kashmir" }),
      el("div", { id: "r34-boot-sub", text: "Night forest winter rally · Preparing snow stage" }),
      el("div", { id: "r34-boot-bar" }, [el("i")]),
    ]),
  ]);
  document.body.append(bootFilm);

  const hideBootFilm = () => {
    if (!bootFilm.classList.contains("r34-hidden")) {
      bootFilm.classList.add("r34-hidden");
      setTimeout(() => bootFilm.remove(), 800);
    }
  };

  const watchLoad = () => {
    const loadEl = document.getElementById("load");
    if (!loadEl || loadEl.hidden) {
      hideBootFilm();
      return;
    }
    const mo = new MutationObserver(() => {
      if (loadEl.hidden || getComputedStyle(loadEl).display === "none") {
        mo.disconnect();
        hideBootFilm();
      }
    });
    mo.observe(loadEl, { attributes: true, attributeFilter: ["hidden", "style", "class"] });
    // Safety release so the film never permanently blocks the menu
    setTimeout(hideBootFilm, 9500);
  };
  watchLoad();

  /* ── 2. Optics Layer (HDR grade, model headlights, signal glow) ─────────── */
  const optics = el("div", { id: "r34-optics", "aria-hidden": "true" }, [
    el("div", { id: "r34-beam-glow" }),
    el("div", { id: "r34-streaks" }),
    el("div", { id: "r34-sig-left" }),
    el("div", { id: "r34-sig-right" }),
  ]);
  document.body.append(optics);

  const applyGrade = (gradeId) => {
    prefs.grade = GRADES.some((g) => g.id === gradeId) ? gradeId : "hdr";
    document.documentElement.dataset.r34Grade = prefs.grade;
    document.querySelectorAll("[data-r34-grade-btn]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.r34GradeBtn === prefs.grade));
    });
    savePrefs();
  };

  const applyCar = (carId) => {
    const car = CARS[carId] || CARS.e34;
    prefs.car = car.id;
    document.documentElement.dataset.car = car.id;
    document.documentElement.style.setProperty("--r34-beam-tint", car.beamTint);
    const caption = document.getElementById("mapCaption");
    if (caption) caption.textContent = car.caption;
    document.querySelectorAll("[data-r34-car-btn]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.r34CarBtn === car.id));
    });
    const stereoCar = document.getElementById("r34-stereo-car");
    if (stereoCar) stereoCar.textContent = `${car.fullName} · ${car.voice}`;
    window.KASHMIR_EXP?.setCarId(car.id);
    savePrefs();
  };

  applyGrade(prefs.grade);

  /* ── 3. WebGL Context Recovery (iPhone & Android stability) ─────────────── */
  const attachWebGLGuards = () => {
    const canvas = document.querySelector("#stage canvas");
    if (!canvas || canvas.dataset.r34Guarded) return;
    canvas.dataset.r34Guarded = "1";
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      toast("Graphics context paused — restoring scene…");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      toast("Graphics restored");
    });
  };
  const stageEl = document.getElementById("stage");
  if (stageEl) {
    attachWebGLGuards();
    new MutationObserver(attachWebGLGuards).observe(stageEl, { childList: true });
  }

  /* ── 4. Shared Toast Helper ─────────────────────────────────────────────── */
  let toastTimer = 0;
  const toast = (msg) => {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.hidden = true;
    }, 2600);
  };

  /* ── 5. Brand Bar + Burning Wheel Logo + Real Player Counter ────────────── */
  const playersNum = el("span", { id: "r34-players-num", text: "—" });
  const playersLabel = el("span", { id: "r34-players-lbl", text: "drivers on record" });
  const brandBar = el("div", { id: "r34-brand-bar" }, [
    el("div", { class: "r34-wheel-logo", html: burningWheelSVG() }),
    el("div", { id: "r34-brand-text" }, [
      el("span", { id: "r34-brand-name", text: "Routes of Kashmir" }),
      el("span", { "aria-hidden": "true", style: "color:rgba(255,255,255,.28)", text: "·" }),
      el("span", { id: "r34-players-wrap" }, [playersNum, playersLabel]),
    ]),
  ]);
  document.body.append(brandBar);

  const loadPlayerCount = async () => {
    let bestCount = null;
    try {
      const res = await fetch(`${RECORDS_API}/v1/stats`, { mode: "cors" });
      if (res.ok) {
        const data = await res.json();
        const n = Number(data?.players ?? data?.drivers ?? data?.count ?? data?.total);
        if (Number.isFinite(n) && n > 0) bestCount = n;
      }
    } catch {}
    if (bestCount == null) {
      // Fall back cleanly to local saved runs / records without fabricating fake online counts
      let localRuns = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || "";
          if (k.startsWith("minus34.ranks") || k.startsWith("sever.")) localRuns++;
        }
      } catch {}
      const completed = prefs.completedStages.length;
      playersNum.textContent = String(Math.max(1, completed || (localRuns > 0 ? 1 : 1)));
      playersLabel.textContent = completed > 0 ? `stage${completed === 1 ? "" : "s"} cleared` : "local session";
    } else {
      playersNum.textContent = bestCount.toLocaleString();
      playersLabel.textContent = "drivers on record";
    }
  };
  loadPlayerCount();

  /* ── 6. Audio Engine: Turn Signal Relay + E92 V8 Voice + Trunk Subwoofer ── */
  let audioCtx = null;
  let e92Nodes = null;
  let subGain = null;
  let subOsc = null;
  let subPhase = 0;
  let engineMuted = false;

  const ensureAudioCtx = () => {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  };

  const playRelayClick = (high) => {
    if (engineMuted || document.hidden) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(high ? 920 : 690, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 210 : 165, now + 0.028);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  };

  const updateE92Voice = (kmh, gasDown, isDriving) => {
    if (document.hidden || !isDriving || engineMuted || !prefs.e92Voice || prefs.car !== "e92") {
      if (e92Nodes) {
        e92Nodes.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
      }
      return;
    }
    const ctx = audioCtx;
    if (!ctx || ctx.state !== "running") return;
    if (!e92Nodes) {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      o1.type = "sawtooth";
      o2.type = "triangle";
      filter.type = "lowpass";
      filter.frequency.value = 340;
      filter.Q.value = 2.4;
      gain.gain.value = 0;
      o1.connect(filter);
      o2.connect(filter);
      filter.connect(gain).connect(ctx.destination);
      o1.start();
      o2.start();
      e92Nodes = { o1, o2, filter, gain };
    }
    const gearSpeed = (kmh % 42) / 42;
    const rpmNorm = Math.min(1, 0.18 + gearSpeed * 0.65 + (gasDown ? 0.25 : 0));
    const baseHz = CARS.e92.baseHz + rpmNorm * 145;
    e92Nodes.o1.frequency.setTargetAtTime(baseHz, ctx.currentTime, 0.06);
    e92Nodes.o2.frequency.setTargetAtTime(baseHz * 2.008, ctx.currentTime, 0.06);
    e92Nodes.filter.frequency.setTargetAtTime(240 + rpmNorm * 680, ctx.currentTime, 0.08);
    e92Nodes.gain.gain.setTargetAtTime(gasDown ? 0.036 : 0.011, ctx.currentTime, 0.08);
  };

  const triggerSubPulse = (strength) => {
    const level = Math.max(0, Math.min(1, prefs.subwoofer / 100));
    if (level <= 0.02 || engineMuted || document.hidden) return;
    const ctx = audioCtx;
    if (!ctx || ctx.state !== "running") return;
    if (!subOsc) {
      subOsc = ctx.createOscillator();
      subGain = ctx.createGain();
      subOsc.type = "sine";
      subOsc.frequency.value = 52;
      subGain.gain.value = 0;
      subOsc.connect(subGain).connect(ctx.destination);
      subOsc.start();
    }
    const target = strength * level * 0.045;
    subOsc.frequency.setTargetAtTime(46 + strength * 16, ctx.currentTime, 0.05);
    subGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && audioCtx) {
      e92Nodes?.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
      subGain?.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
    }
  });

  // Sync mute state with native #motor button
  const motorBtn = document.getElementById("motor");
  if (motorBtn) {
    new MutationObserver(() => {
      engineMuted = motorBtn.getAttribute("aria-pressed") === "false";
    }).observe(motorBtn, { attributes: true, attributeFilter: ["aria-pressed"] });
  }

  /* ── 7. Orange Turn Signals & Hazards (Item 7) ──────────────────────────── */
  let blinkerMode = "off"; // off | left | right | hazard
  let blinkerLit = false;
  let blinkerTimer = 0;

  const setBlinker = (mode) => {
    blinkerMode = blinkerMode === mode ? "off" : mode;
    window.dispatchEvent(new CustomEvent("r34-dash-tap"));
    clearInterval(blinkerTimer);
    if (blinkerMode === "off") {
      blinkerLit = false;
      delete document.documentElement.dataset.r34Blinker;
      return;
    }
    blinkerLit = true;
    document.documentElement.dataset.r34Blinker = blinkerMode;
    playRelayClick(true);
    blinkerTimer = setInterval(() => {
      if (document.hidden) return;
      blinkerLit = !blinkerLit;
      if (blinkerLit) {
        document.documentElement.dataset.r34Blinker = blinkerMode;
        playRelayClick(true);
      } else {
        delete document.documentElement.dataset.r34Blinker;
        playRelayClick(false);
      }
    }, 420);
  };

  /* ── 8. Garage, Prologue, 6-Stage Rally & HDR Strip in #intro ───────────── */
  const stagesRow = el("div", { id: "r34-stages-row", hidden: prefs.mode !== "stages" });

  const renderStages = () => {
    stagesRow.innerHTML = "";
    for (const st of STAGES) {
      const done = prefs.completedStages.includes(st.id);
      const chip = el("button", {
        type: "button",
        class: "r34-stage-chip" + (done ? " r34-done" : ""),
        "aria-pressed": String(prefs.stageId === st.id),
        title: `${st.name} · ${st.dist} m · Drift target ${st.targetDrift}`,
        text: `${st.short} ${st.name}${done ? " ✓" : ""}`,
        onclick: () => {
          prefs.stageId = st.id;
          prefs.mode = "stages";
          savePrefs();
          renderStages();
          const sprintBtn = document.getElementById("chooseSprint");
          if (sprintBtn) sprintBtn.click();
          toast(`${st.short} · ${st.name} (${st.dist} m)`);
        },
      });
      stagesRow.append(chip);
    }
  };
  renderStages();

  const introSection = document.getElementById("intro");
  if (introSection) {
    const modeAnchor = document.getElementById("chooseMode");
    const h1 = introSection.querySelector("h1");
    if (h1 && !h1.querySelector(".r34-wheel-svg")) {
      h1.insertAdjacentHTML("afterbegin", burningWheelSVG("r34-wheel-svg lg"));
    }

    const carGroup = el("div", { class: "r34-seg-group", role: "group", "aria-label": "Car model" },
      Object.values(CARS).map((car) =>
        el("button", {
          type: "button",
          class: "r34-seg-btn",
          "data-r34-car-btn": car.id,
          "aria-pressed": String(prefs.car === car.id),
          title: `${car.fullName} · ${car.voice}`,
          text: car.label,
          onclick: () => {
            applyCar(car.id);
            toast(`${car.fullName} · ${car.voice}`);
          },
        })
      )
    );

    const HANDS = { gloves: "Gloves", bare: "Bare hands", wool: "Pheran" };
    const showHands = (id, button) => {
      prefs.hands = HANDS[id] ? id : "gloves";
      document.documentElement.dataset.hands = prefs.hands;
      button.textContent = `Hands: ${HANDS[prefs.hands]}`;
      savePrefs();
    };
    const handsButton = el("button", {
      type: "button",
      class: "r34-seg-btn",
      onclick: () => {
        const ids = Object.keys(HANDS);
        showHands(ids[(ids.indexOf(prefs.hands) + 1) % ids.length], handsButton);
      },
    });
    showHands(prefs.hands, handsButton);
    carGroup.append(handsButton);
    let road = window.KASHMIR_EXP ? window.KASHMIR_EXP.roadMode : "merged";
    const roadLabels = { merged: "Road: Merged", gulmarg: "Road: Gulmarg", winter: "Road: Winter" };
    carGroup.append(el("button", {
      type: "button",
      class: "r34-seg-btn",
      title: "Switch between Merged (Gulmarg → Winter), Gulmarg, and Winter routes",
      text: roadLabels[road] || "Road: Merged",
      onclick: () => {
        if (window.KASHMIR_EXP?.cycleRoadMode) {
          window.KASHMIR_EXP.cycleRoadMode();
          return;
        }
        try {
          localStorage.setItem("kashmir.road", road === "gulmarg" ? "winter" : "gulmarg");
          location.reload();
        } catch {
          toast("Can't switch roads: browser storage is blocked");
        }
      },
    }));

    const stageModeGroup = el("div", { class: "r34-seg-group", role: "group", "aria-label": "Rally mode" }, [
      el("button", {
        type: "button",
        class: "r34-seg-btn",
        id: "r34-btn-prologue",
        "aria-pressed": String(prefs.mode === "prologue"),
        text: "Prologue",
        title: "Beginner warm-up stage · 800 m",
        onclick: () => {
          prefs.mode = "prologue";
          stagesRow.hidden = true;
          savePrefs();
          updateModeBtns();
          document.getElementById("chooseSprint")?.click();
          toast("Prologue · Beginner warm-up (800 m)");
        },
      }),
      el("button", {
        type: "button",
        class: "r34-seg-btn",
        id: "r34-btn-6stage",
        "aria-pressed": String(prefs.mode === "stages"),
        text: "6-Stage",
        title: "Six-stage rally series",
        onclick: () => {
          prefs.mode = "stages";
          stagesRow.hidden = false;
          savePrefs();
          updateModeBtns();
          document.getElementById("chooseSprint")?.click();
          const st = STAGES.find((s) => s.id === prefs.stageId) || STAGES[0];
          toast(`${st.short} · ${st.name}`);
        },
      }),
    ]);

    const updateModeBtns = () => {
      document.getElementById("r34-btn-prologue")?.setAttribute("aria-pressed", String(prefs.mode === "prologue"));
      document.getElementById("r34-btn-6stage")?.setAttribute("aria-pressed", String(prefs.mode === "stages"));
    };

    document.getElementById("chooseRally")?.addEventListener("click", () => {
      prefs.mode = "rally";
      stagesRow.hidden = true;
      updateModeBtns();
      savePrefs();
    });
    document.getElementById("chooseSprint")?.addEventListener("click", (e) => {
      if (e.isTrusted) {
        prefs.mode = "sprint";
        stagesRow.hidden = true;
        updateModeBtns();
        savePrefs();
      }
    });

    const menuStrip = el("div", { id: "r34-menu-strip" }, [
      carGroup,
      stageModeGroup,
    ]);

    if (modeAnchor && modeAnchor.parentNode) {
      modeAnchor.parentNode.insertBefore(menuStrip, modeAnchor);
      modeAnchor.parentNode.insertBefore(stagesRow, modeAnchor.nextSibling);
    }
    applyCar(prefs.car);
  }

  /* ── 10. Driver Eyes 112 cm Calibration (Item 9) ────────────────────────── */
  const seatPanel = document.getElementById("seatPanel");
  const seatY = document.getElementById("seatY");
  const applyEye112 = () => {
    if (seatY) {
      seatY.value = "2";
      seatY.dispatchEvent(new Event("input", { bubbles: true }));
      seatY.dispatchEvent(new Event("change", { bubbles: true }));
    }
    prefs.eye112 = true;
    savePrefs();
    toast("Driver eyes set to 112 cm");
  };
  if (seatPanel) {
    const resetSeat = document.getElementById("resetSeat");
    const eyeBtn = el("button", {
      id: "r34-eye-112",
      type: "button",
      text: "Eyes 112 cm",
      title: "Set driver camera height to 112 cm",
      onclick: applyEye112,
    });
    if (resetSeat && resetSeat.parentNode) {
      resetSeat.parentNode.insertBefore(eyeBtn, resetSeat);
    }
  }
  // Light Android shortcut in pause menu
  const pauseOptions = document.querySelector("#pause .options");
  if (pauseOptions) {
    pauseOptions.append(
      el("button", {
        type: "button",
        text: "Stereo",
        onclick: () => openStereo(true),
      }),
      el("button", {
        type: "button",
        text: "HDR: " + prefs.grade.toUpperCase(),
        id: "r34-pause-hdr",
        onclick: (e) => {
          const idx = GRADES.findIndex((g) => g.id === prefs.grade);
          const next = GRADES[(idx + 1) % GRADES.length];
          applyGrade(next.id);
          e.currentTarget.textContent = "HDR: " + next.label.toUpperCase();
        },
      }),
      el("button", {
        type: "button",
        id: "r34-pause-fps",
        "aria-pressed": String(!!prefs.showFps),
        text: prefs.showFps ? "Show FPS · On" : "Show FPS · Off",
        onclick: () => setShowFps(!prefs.showFps),
      })
    );
  }

  /* ── FPS Counter Overlay & Synced Setting ───────────────────────────────── */
  const fpsEl = el("div", {
    id: "r34-fps",
    hidden: !prefs.showFps,
    "aria-live": "off",
    text: "— FPS",
  });
  document.body.append(fpsEl);

  const setShowFps = (enabled) => {
    prefs.showFps = !!enabled;
    fpsEl.hidden = !prefs.showFps;
    const pauseFps = document.getElementById("r34-pause-fps");
    if (pauseFps) {
      pauseFps.setAttribute("aria-pressed", String(prefs.showFps));
      pauseFps.textContent = prefs.showFps ? "Show FPS · On" : "Show FPS · Off";
    }
    savePrefs();
  };

  /* ── 11. Car Stereo Modal (Trunk Subwoofer + E92 V8 + SoundCloud / Audius) */
  const subOutput = el("output", { text: `${prefs.subwoofer}%` });
  const subSlider = el("input", {
    type: "range",
    min: "0",
    max: "100",
    value: String(prefs.subwoofer),
    oninput: (e) => {
      prefs.subwoofer = Number(e.target.value);
      subOutput.textContent = `${prefs.subwoofer}%`;
      savePrefs();
    },
  });

  const e92Toggle = el("button", {
    type: "button",
    class: "r34-seg-btn r34-action-btn",
    "aria-pressed": String(prefs.e92Voice),
    text: prefs.e92Voice ? "E92 Voice: On" : "E92 Voice: Off",
    onclick: () => {
      prefs.e92Voice = !prefs.e92Voice;
      e92Toggle.setAttribute("aria-pressed", String(prefs.e92Voice));
      e92Toggle.textContent = prefs.e92Voice ? "E92 Voice: On" : "E92 Voice: Off";
      savePrefs();
    },
  });

  const urlInput = el("input", {
    class: "r34-text-input",
    type: "url",
    placeholder: "Paste SoundCloud or Audius track URL…",
    value: prefs.stereoUrl || "",
  });

  const embedSlot = el("div", { class: "r34-embed-slot" });

  const renderEmbed = (rawUrl, platform) => {
    embedSlot.innerHTML = "";
    const url = (rawUrl || "").trim();
    if (!url) {
      embedSlot.textContent =
        platform === "audius"
          ? "Paste an Audius track link above to play directly in the car stereo, or open Audius search below."
          : "Paste a SoundCloud track or playlist URL above to load it inside the car stereo.";
      return;
    }
    try {
      const u = new URL(url);
      if (platform === "soundcloud" && u.hostname.includes("soundcloud.com")) {
        const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.toString())}&color=%23ffb574&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`;
        embedSlot.append(el("iframe", { src, allow: "autoplay", title: "SoundCloud car stereo player" }));
        return;
      }
      if (platform === "audius" && u.hostname.includes("audius.co")) {
        const path = u.pathname.replace(/^\/+/, "");
        const src = `https://audius.co/embed/track/${encodeURIComponent(path)}?flavor=card`;
        embedSlot.append(el("iframe", { src, allow: "autoplay", title: "Audius car stereo player" }));
        return;
      }
      embedSlot.textContent = `Enter a valid ${platform === "audius" ? "audius.co" : "soundcloud.com"} link.`;
    } catch {
      embedSlot.textContent = "Please paste a valid https:// track URL.";
    }
  };

  const tabSC = el("button", {
    type: "button",
    class: "r34-seg-btn",
    "aria-pressed": String(prefs.stereoTab === "soundcloud"),
    text: "SoundCloud",
    onclick: () => setStereoTab("soundcloud"),
  });
  const tabAU = el("button", {
    type: "button",
    class: "r34-seg-btn",
    "aria-pressed": String(prefs.stereoTab === "audius"),
    text: "Audius",
    onclick: () => setStereoTab("audius"),
  });

  const setStereoTab = (tab) => {
    prefs.stereoTab = tab;
    tabSC.setAttribute("aria-pressed", String(tab === "soundcloud"));
    tabAU.setAttribute("aria-pressed", String(tab === "audius"));
    renderEmbed(urlInput.value, tab);
    savePrefs();
  };

  const stereoModal = el("div", {
    class: "r34-modal-backdrop",
    id: "r34-stereo-modal",
    hidden: true,
    onclick: (e) => {
      if (e.target === stereoModal) openStereo(false);
    },
  }, [
    el("div", { class: "r34-modal-card", role: "dialog", "aria-modal": "true", "aria-label": "Car Stereo" }, [
      el("div", { class: "r34-modal-head" }, [
        el("div", {}, [
          el("h3", { text: "Car Stereo" }),
          el("div", { class: "r34-modal-meta", id: "r34-stereo-car", text: `${(CARS[prefs.car] || CARS.e34).fullName} · ${(CARS[prefs.car] || CARS.e34).voice}` }),
        ]),
        el("button", { class: "r34-close-btn", type: "button", "aria-label": "Close stereo", text: "✕", onclick: () => openStereo(false) }),
      ]),
      el("div", { class: "r34-sub-deck" }, [
        el("div", { class: "r34-sub-cone", "aria-hidden": "true" }),
        el("div", { class: "r34-sub-body" }, [
          el("div", { class: "r34-field-row" }, [
            el("label", { text: "Trunk Subwoofer" }),
            subSlider,
            subOutput,
          ]),
          el("div", { class: "r34-field-row" }, [
            e92Toggle,
            el("button", {
              type: "button",
              class: "r34-seg-btn r34-action-btn",
              text: "Pioneer Mixer",
              onclick: () => {
                openStereo(false);
                document.getElementById("openAudio")?.click();
              },
            }),
          ]),
        ]),
      ]),
      el("div", { class: "r34-field-row" }, [
        el("div", { class: "r34-seg-group" }, [tabSC, tabAU]),
      ]),
      el("div", { class: "r34-input-row" }, [
        urlInput,
        el("button", {
          type: "button",
          class: "r34-seg-btn r34-action-btn",
          text: "Load",
          onclick: () => {
            prefs.stereoUrl = urlInput.value.trim();
            savePrefs();
            renderEmbed(prefs.stereoUrl, prefs.stereoTab);
          },
        }),
      ]),
      embedSlot,
      el("div", { class: "r34-link-list" }, [
        el("a", { href: "https://soundcloud.com/search/sounds?q=night%20drive%20phonk", target: "_blank", rel: "noopener noreferrer", text: "Browse SoundCloud night drive" }),
        el("a", { href: "https://audius.co/explore", target: "_blank", rel: "noopener noreferrer", text: "Browse Audius explore" }),
      ]),
    ]),
  ]);
  document.body.append(stereoModal);
  renderEmbed(prefs.stereoUrl, prefs.stereoTab);

  const openStereo = (show) => {
    stereoModal.hidden = !show;
  };

  /* ── 12. In-Drive HUD Extras: Rally Drift Scoring + Driver Cue ──────────── */
  const driftScoreEl = el("div", { id: "r34-drift-score", text: "0" });
  const driftSubEl = el("div", { id: "r34-drift-sub" }, [
    el("span", { id: "r34-drift-chain", text: "×1" }),
    document.createTextNode(" · "),
    el("span", { id: "r34-drift-pts", text: "Best 0" }),
  ]);
  const driftLabelEl = el("div", { id: "r34-drift-label", text: "Drift" });
  const driftBox = el("div", { id: "r34-drift-box" }, [driftLabelEl, driftScoreEl, driftSubEl]);
  const driverCueEl = el("span", { id: "r34-driver-cue", text: "Focused" });

  const hudExtra = el("div", { id: "r34-hud-extra" }, [
    driftBox,
    el("div", { id: "r34-dash-indicators" }, [driverCueEl]),
  ]);
  document.body.append(hudExtra);

  /* ── 14. Input & Telemetry Loop (Drift scoring, Speed optics, Audio) ────── */
  const keys = new Set();
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    keys.add(e.code);
    if (!e.repeat) {
      if (e.code === "KeyZ") setBlinker("left");
      else if (e.code === "KeyX") setBlinker("right");
      else if (e.code === "KeyB") setBlinker("hazard");
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());

  let totalDrift = 0;
  let activeDrift = 0;
  let driftMult = 1;
  let driftHold = 0;
  let lastTick = performance.now();

  let fpsFrames = 0;
  let fpsLastSample = performance.now();

  const kmhEl = document.getElementById("kmh");
  const streaksEl = document.getElementById("r34-streaks");
  const chainEl = document.getElementById("r34-drift-chain");
  const bestEl = document.getElementById("r34-drift-pts");
  const finishEl = document.getElementById("finish");
  const subConeEl = stereoModal.querySelector(".r34-sub-cone");

  let lastStreakOpacity = -1;
  let lastShownScore = -1;
  let lastDriftMult = -1;
  let lastBestScore = -1;
  let lastDriverCue = "";
  let lastDriftLabel = "";

  const isHandheld = document.documentElement.classList.contains("handheld");
  const touchButtons = new Map();
  const touchDown = (code) => {
    let node = touchButtons.get(code);
    if (!node || !node.isConnected) {
      node = document.querySelector(`#touch button[data-key="${code}"]`) || null;
      touchButtons.set(code, node);
    }
    return !!node && node.classList.contains("down");
  };
  let tickTimer = null;
  let tickRaf = null;
  const scheduleTick = (delayMs) => {
    if (tickTimer !== null || tickRaf !== null) return;
    if (delayMs > 0) {
      tickTimer = setTimeout(() => {
        tickTimer = null;
        if (!document.hidden && tickRaf === null) tickRaf = requestAnimationFrame(tick);
      }, delayMs);
    } else {
      tickRaf = requestAnimationFrame(tick);
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && tickTimer === null && tickRaf === null) {
      lastTick = performance.now();
      tickRaf = requestAnimationFrame(tick);
    }
  });

  const tick = (now) => {
    tickRaf = null;
    if (document.hidden) return;
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;

    if (prefs.showFps) {
      fpsFrames++;
      const elapsed = now - fpsLastSample;
      if (elapsed >= 500) {
        const fps = Math.round((fpsFrames * 1000) / elapsed);
        fpsEl.textContent = `${fps} FPS`;
        fpsFrames = 0;
        fpsLastSample = now;
      }
    } else if (fpsFrames !== 0) {
      fpsFrames = 0;
      fpsLastSample = now;
    }

    const isDriving = document.body.classList.contains("drive");
    const isCrash = document.body.classList.contains("impact");
    const kmh = kmhEl ? Number.parseFloat(kmhEl.textContent || "0") || 0 : 0;

    const gas = keys.has("KeyW") || keys.has("ArrowUp") || touchDown("KeyW");
    const brake = keys.has("KeyS") || keys.has("ArrowDown") || touchDown("KeyS");
    const steerL = keys.has("KeyA") || keys.has("ArrowLeft") || touchDown("KeyA");
    const steerR = keys.has("KeyD") || keys.has("ArrowRight") || touchDown("KeyD");
    const handbrake = keys.has("Space") || touchDown("Space");

    // Update speed edge glow directly on element (no root style recalc)
    const speedNorm = isDriving ? Math.min(1, kmh / 135) : 0;
    if (streaksEl && Math.abs(speedNorm - lastStreakOpacity) > 0.04) {
      lastStreakOpacity = speedNorm;
      streaksEl.style.opacity = speedNorm.toFixed(2);
    }

    // Subwoofer pulse (animate cone ONLY when stereo modal is open)
    subPhase += dt * (gas ? 9.5 : 4.2);
    const pulse = isDriving && gas ? Math.pow(Math.max(0, Math.sin(subPhase)), 3) * (prefs.subwoofer / 100) : 0;
    if (!stereoModal.hidden && subConeEl) {
      subConeEl.style.transform = `scale(${(1 + pulse * 0.14).toFixed(3)})`;
    }

    // Web Audio dynamic layers (E92 V8 voice & subtle trunk sub)
    updateE92Voice(kmh, gas, isDriving && !isCrash);
    if (isDriving && !isCrash && gas) triggerSubPulse(pulse);

    // Rally Drift Scoring Engine
    let nextCue = lastDriverCue;
    let nextLabel = lastDriftLabel;
    if (isDriving && !isCrash) {
      const sliding = (steerL || steerR) && kmh > 26 && (handbrake || (gas && kmh > 46));
      if (sliding) {
        const gainRate = (handbrake ? 190 : 120) * (0.65 + speedNorm * 0.9);
        activeDrift += gainRate * dt;
        driftHold = 1.25;
        driftMult = Math.min(5, 1 + Math.floor(activeDrift / 380));
        driftBox.classList.add("active");
        nextLabel = handbrake ? "Handbrake Slide" : "Drift Angle";
      } else if (driftHold > 0) {
        driftHold -= dt;
        if (driftHold <= 0 && activeDrift > 0) {
          totalDrift += Math.round(activeDrift * driftMult);
          const stageKey = prefs.mode === "stages" ? prefs.stageId : prefs.mode;
          if (totalDrift > (prefs.bestDrift[stageKey] || 0)) {
            prefs.bestDrift[stageKey] = totalDrift;
            savePrefs();
          }
          activeDrift = 0;
          driftMult = 1;
          driftBox.classList.remove("active");
          nextLabel = "Drift";
        }
      }

      if (handbrake) nextCue = "Handbrake";
      else if (sliding) nextCue = "Countersteer";
      else if (brake && kmh > 30) nextCue = "Hard Brake";
      else if (kmh > 110) nextCue = "Flat Out";
      else nextCue = (CARS[prefs.car] || CARS.e34).label;
    } else if (isCrash) {
      activeDrift = 0;
      driftMult = 1;
      driftBox.classList.remove("active");
      nextCue = "Impact";
    } else if (!isDriving && totalDrift > 0) {
      totalDrift = 0;
      activeDrift = 0;
      driftMult = 1;
    }

    if (nextCue !== lastDriverCue) {
      lastDriverCue = nextCue;
      driverCueEl.textContent = nextCue;
    }
    if (nextLabel !== lastDriftLabel) {
      lastDriftLabel = nextLabel;
      driftLabelEl.textContent = nextLabel;
    }

    const stageKey = prefs.mode === "stages" ? prefs.stageId : prefs.mode;
    const shownScore = totalDrift + Math.round(activeDrift * driftMult);
    if (shownScore !== lastShownScore) {
      lastShownScore = shownScore;
      driftScoreEl.textContent = shownScore.toLocaleString();
    }
    if (chainEl && driftMult !== lastDriftMult) {
      lastDriftMult = driftMult;
      chainEl.textContent = `×${driftMult}`;
    }
    const bestVal = prefs.bestDrift[stageKey] || 0;
    if (bestEl && bestVal !== lastBestScore) {
      lastBestScore = bestVal;
      bestEl.textContent = `Best ${bestVal.toLocaleString()}`;
    }

    // Track 6-stage completion when finish screen opens
    if (finishEl && !finishEl.hidden && prefs.mode === "stages" && !prefs.completedStages.includes(prefs.stageId)) {
      prefs.completedStages.push(prefs.stageId);
      savePrefs();
      renderStages();
      const idx = STAGES.findIndex((s) => s.id === prefs.stageId);
      if (idx >= 0 && idx < STAGES.length - 1) {
        toast(`${STAGES[idx].short} complete — next: ${STAGES[idx + 1].short} ${STAGES[idx + 1].name}`);
      } else {
        toast("All 6 rally stages complete!");
      }
    }

    scheduleTick(isDriving && !isCrash ? (isHandheld ? 50 : 0) : 200);
  };
  tickRaf = requestAnimationFrame(tick);
})();
