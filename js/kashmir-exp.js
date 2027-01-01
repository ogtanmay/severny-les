/* ═══════════════════════════════════════════════════════════════════════════
   Routes of Kashmir · Unified Highway Experience
   Merged Gulmarg -> Winter climate blend, dynamic Day/Night cycle, balanced
   15-min fuel tank + 1-gallon backup jerrycan, roadside Kashmir fuel stations,
   and first-person free-walk exit/enter car controller.
   0 KB extra textures · WebGL2 mobile-safe · Pure Web Audio SFX.
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
  "use strict";

  const ROAD_KEY = "kashmir.road";
  const MERGE_MIGRATION_KEY = "kashmir.road.mergedV1";
  const FUEL_STORE_KEY = "kashmir.fuel.v1";
  const TIME_STORE_KEY = "kashmir.time.v1";

  const TANK_CAP_L = 55.0; // Balanced ~15 min highway driving tank
  const CAN_VOL_L = 3.785; // 1 US gallon emergency backup can (~6.9% tank)
  const STATION_FIRST_S = 560; // First glowing station arrives early (~25-45 s)
  const STATION_STEP_S = 1400; // Spaced every 1.4 km along the mountain highway
  const STATION_OFFSET_X = 6.6; // Right-side pullout apron centerline

  const CAR_PAINTS = {
    e34: { body: 0x5c6f7c, trim: 0x20252a, label: "E34" },
    e92: { body: 0xcbd2da, trim: 0x1b2026, label: "E92" },
    e30: { body: 0x8b9097, trim: 0x1f2226, label: "E30" },
    gypsy: { body: 0x455843, trim: 0x1e201d, label: "Gypsy" },
    taxi: { body: 0xd39c1f, trim: 0x22201b, label: "Taxi" },
  };

  const TIME_PRESETS = [
    { id: "auto", label: "Auto", tod: null },
    { id: "dawn", label: "Dawn", tod: 0.24 },
    { id: "day", label: "Day", tod: 0.48 },
    { id: "golden", label: "Golden", tod: 0.72 },
    { id: "dusk", label: "Dusk", tod: 0.83 },
    { id: "night", label: "Night", tod: 0.02 },
  ];

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // One-time migration so players experience the unified merged highway by default
  let roadMode = "merged";
  try {
    if (!localStorage.getItem(MERGE_MIGRATION_KEY)) {
      localStorage.setItem(ROAD_KEY, "merged");
      localStorage.setItem(MERGE_MIGRATION_KEY, "1");
    }
    const stored = localStorage.getItem(ROAD_KEY);
    if (stored === "gulmarg" || stored === "winter" || stored === "merged") roadMode = stored;
  } catch {}

  // Time-of-day state
  let timePresetIdx = 0; // "auto"
  let tod = 0.78; // Start at dramatic Golden -> Blue-Hour Dusk
  try {
    const savedTime = JSON.parse(localStorage.getItem(TIME_STORE_KEY) || "null");
    if (savedTime && typeof savedTime === "object") {
      if (typeof savedTime.presetIdx === "number") {
        timePresetIdx = clamp(Math.floor(savedTime.presetIdx), 0, TIME_PRESETS.length - 1);
      }
      if (typeof savedTime.tod === "number" && Number.isFinite(savedTime.tod)) {
        tod = ((savedTime.tod % 1) + 1) % 1;
      }
    }
  } catch {}

  const saveTime = () => {
    try {
      localStorage.setItem(TIME_STORE_KEY, JSON.stringify({ presetIdx: timePresetIdx, tod }));
    } catch {}
  };

  // Day/Night keyframes (calibrated linear HDR so dusk/night stay moody and day stays crisp)
  // tod: 0.00 midnight, 0.24 dawn, 0.48 mountain day, 0.72 golden hour, 0.84 dusk, 1.00 midnight
  const DN_KEYS = [
    {
      t: 0.0, label: "Night",
      sun: [0.22, 0.34, -0.91],
      amb: [0.024, 0.036, 0.066],
      sunC: [0.072, 0.094, 0.132],
      airL: [0.017, 0.027, 0.047],
      airH: [0.006, 0.011, 0.022],
      pano: 0.92, winterSky: 1.0,
      head: 1.0, glow: 1.0, carTint: 0.24,
      bg: [0.028, 0.038, 0.060],
    },
    {
      t: 0.22, label: "Dawn",
      sun: [0.42, 0.14, -0.89],
      amb: [0.058, 0.068, 0.105],
      sunC: [0.28, 0.17, 0.11],
      airL: [0.085, 0.078, 0.112],
      airH: [0.032, 0.046, 0.085],
      pano: 0.62, winterSky: 0.35,
      head: 0.72, glow: 0.65, carTint: 0.56,
      bg: [0.11, 0.12, 0.19],
    },
    {
      t: 0.48, label: "Day",
      sun: [0.26, 0.72, -0.64],
      amb: [0.165, 0.195, 0.245],
      sunC: [0.44, 0.42, 0.38],
      airL: [0.24, 0.30, 0.39],
      airH: [0.13, 0.21, 0.34],
      pano: 0.72, winterSky: 0.0,
      head: 0.22, glow: 0.12, carTint: 0.96,
      bg: [0.24, 0.33, 0.45],
    },
    {
      t: 0.72, label: "Golden",
      sun: [-0.28, 0.21, -0.94],
      amb: [0.064, 0.064, 0.088],
      sunC: [0.36, 0.21, 0.095],
      airL: [0.105, 0.078, 0.064],
      airH: [0.032, 0.042, 0.068],
      pano: 0.48, winterSky: 0.18,
      head: 0.68, glow: 0.62, carTint: 0.68,
      bg: [0.14, 0.12, 0.14],
    },
    {
      t: 0.84, label: "Dusk",
      sun: [-0.08, 0.17, -0.98],
      amb: [0.032, 0.046, 0.072],
      sunC: [0.145, 0.098, 0.055],
      airL: [0.028, 0.038, 0.058],
      airH: [0.012, 0.020, 0.036],
      pano: 0.36, winterSky: 0.55,
      head: 0.98, glow: 0.95, carTint: 0.36,
      bg: [0.065, 0.090, 0.138],
    },
    {
      t: 1.0, label: "Night",
      sun: [0.22, 0.34, -0.91],
      amb: [0.024, 0.036, 0.066],
      sunC: [0.072, 0.094, 0.132],
      airL: [0.017, 0.027, 0.047],
      airH: [0.006, 0.011, 0.022],
      pano: 0.92, winterSky: 1.0,
      head: 1.0, glow: 1.0, carTint: 0.24,
      bg: [0.028, 0.038, 0.060],
    },
  ];

  function evalDayNight(tIn) {
    const t = ((tIn % 1) + 1) % 1;
    let a = DN_KEYS[0], b = DN_KEYS[1];
    for (let i = 0; i < DN_KEYS.length - 1; i++) {
      if (t >= DN_KEYS[i].t && t <= DN_KEYS[i + 1].t) {
        a = DN_KEYS[i];
        b = DN_KEYS[i + 1];
        break;
      }
    }
    const f = smoothstep(a.t, b.t, t);
    const sx = lerp(a.sun[0], b.sun[0], f);
    const sy = lerp(a.sun[1], b.sun[1], f);
    const sz = lerp(a.sun[2], b.sun[2], f);
    const sl = Math.hypot(sx, sy, sz) || 1;
    return {
      sunDir: [sx / sl, sy / sl, sz / sl],
      ambient: lerp3(a.amb, b.amb, f),
      sunColor: lerp3(a.sunC, b.sunC, f),
      airLow: lerp3(a.airL, b.airL, f),
      airHigh: lerp3(a.airH, b.airH, f),
      panoMult: lerp(a.pano, b.pano, f),
      winterSky: lerp(a.winterSky, b.winterSky, f),
      headlightAmt: lerp(a.head, b.head, f),
      glowAmt: lerp(a.glow, b.glow, f),
      carTint: lerp(a.carTint, b.carTint, f),
      bg: lerp3(a.bg, b.bg, f),
      label: f < 0.5 ? a.label : b.label,
    };
  }

  // Seamless elevation blend from wet Gulmarg valley -> snowy Winter pass
  function getSnowMix(s) {
    if (roadMode === "gulmarg") return 0;
    if (roadMode === "winter") return 1;
    const dist = Math.max(0, s);
    if (dist <= 2600) return smoothstep(260, 780, dist);
    // On long endless rallies, alternate lush valley & snowy high pass every 3.6 km
    const cycle = ((dist - 2600) % 3600) / 3600;
    if (cycle < 0.35) return 1 - smoothstep(0.05, 0.35, cycle);
    if (cycle < 0.60) return 0;
    if (cycle < 0.85) return smoothstep(0.60, 0.85, cycle);
    return 1;
  }

  // Nearest upcoming (or current) fuel station along the highway
  function getStationS(index) {
    return STATION_FIRST_S + Math.max(0, index) * STATION_STEP_S;
  }
  function getNearestStation(s) {
    const raw = (s - STATION_FIRST_S) / STATION_STEP_S;
    const idx = Math.max(0, Math.round(raw));
    const nearS = getStationS(idx);
    let nextIdx = Math.max(0, Math.ceil(raw));
    let nextS = getStationS(nextIdx);
    if (nextS - s < -18) {
      nextIdx += 1;
      nextS = getStationS(nextIdx);
    }
    return {
      nearIndex: idx,
      nearS,
      nearDelta: nearS - s,
      nextIndex: nextIdx,
      nextS,
      nextDist: Math.max(0, nextS - s),
    };
  }

  // Fuel state & persistence
  const fuel = {
    tankL: TANK_CAP_L,
    canFull: true,
    holdingCan: false,
    lowWarned: false,
    outOfFuel: false,
    lastSave: 0,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(FUEL_STORE_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (typeof saved.tankL === "number" && Number.isFinite(saved.tankL)) {
        fuel.tankL = clamp(saved.tankL, 0, TANK_CAP_L);
      }
      if (typeof saved.canFull === "boolean") fuel.canFull = saved.canFull;
    }
  } catch {}
  fuel.outOfFuel = fuel.tankL <= 0.01;
  fuel.lowWarned = fuel.tankL < TANK_CAP_L * 0.15;

  const saveFuel = (force = false) => {
    const now = performance.now();
    if (!force && now - fuel.lastSave < 1800) return;
    fuel.lastSave = now;
    try {
      localStorage.setItem(FUEL_STORE_KEY, JSON.stringify({
        tankL: Math.round(fuel.tankL * 100) / 100,
        canFull: fuel.canFull,
      }));
    } catch {}
  };

  // Pure Web Audio SFX (zero external assets)
  let sfxCtx = null;
  let pourNoise = null;
  let lastStepAt = 0;
  let lastPourTick = 0;
  let audioMuted = false;

  const ensureSfx = () => {
    if (audioMuted || document.hidden) return null;
    if (!sfxCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      sfxCtx = new AC();
    }
    if (sfxCtx.state === "suspended") sfxCtx.resume().catch(() => {});
    return sfxCtx;
  };

  const playTone = (freqA, freqB, dur, gainVal, type = "sine") => {
    const ctx = ensureSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freqA, now);
    if (freqB !== freqA) o.frequency.exponentialRampToValueAtTime(Math.max(40, freqB), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(ctx.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  };

  const playNoiseBurst = (dur, filterHz, q, gainVal) => {
    const ctx = ensureSfx();
    if (!ctx) return;
    if (!pourNoise) {
      const len = Math.floor(ctx.sampleRate * 0.4);
      pourNoise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = pourNoise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pourNoise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = filterHz;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now, Math.random() * 0.15, dur + 0.02);
  };

  const playDoorThud = () => {
    playTone(130, 52, 0.14, 0.11, "triangle");
    playNoiseBurst(0.06, 420, 1.4, 0.05);
  };
  const playLowFuelChime = () => {
    playTone(680, 680, 0.12, 0.05, "sine");
    setTimeout(() => playTone(540, 540, 0.18, 0.05, "sine"), 150);
  };
  const playCanGrab = () => {
    playTone(260, 175, 0.09, 0.06, "triangle");
    playNoiseBurst(0.05, 920, 2.2, 0.045);
  };
  const playPumpClick = () => {
    playTone(840, 320, 0.05, 0.06, "square");
  };
  const playPourGlug = () => {
    const now = performance.now();
    if (now - lastPourTick < 155) return;
    lastPourTick = now;
    playTone(190 + Math.random() * 70, 340 + Math.random() * 60, 0.11, 0.045, "sine");
    playNoiseBurst(0.10, 620 + Math.random() * 260, 3.0, 0.028);
  };
  const playFootstep = (isSnow) => {
    const now = performance.now();
    if (now - lastStepAt < 380) return;
    lastStepAt = now;
    playNoiseBurst(isSnow ? 0.11 : 0.06, isSnow ? 1150 : 380, isSnow ? 0.9 : 1.8, isSnow ? 0.036 : 0.045);
  };

  // Player walk state
  const walk = {
    active: false,
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    pitch: -0.05,
    bob: 0,
    bobPhase: 0,
    keys: new Set(),
    padX: 0,
    padY: 0,
    dragId: null,
    dragX: 0,
    dragY: 0,
    interactHeld: false,
    action: null, // null | "grab_can" | "pour_can" | "station_refuel" | "enter_car"
    progress: 0, // 0..1
    promptText: "",
    carX: 0,
    carS: 0,
    carY: 0,
    carYaw: 0,
    carSpeedKmh: 0,
  };

  let activeCarId = "e34";
  try {
    const prefs = JSON.parse(localStorage.getItem("rave34.prefs.v2") || "{}");
    if (prefs?.car && CAR_PAINTS[prefs.car]) activeCarId = prefs.car;
  } catch {}

  // Callback hooks registered by game-bundle.js
  let engineHooks = null;

  // Build minimal zero-pill diegetic DOM HUD
  const ui = {
    mounted: false,
    bar: null,
    barText: null,
    actions: null,
    exitBtn: null,
    timeBtn: null,
    alert: null,
    promptWrap: null,
    promptBtn: null,
    promptLabel: null,
    promptFill: null,
    walkPad: null,
    toastTimer: 0,
  };

  const showToast = (msg) => {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  };

  function mountUI() {
    if (ui.mounted || !document.body) return;
    ui.mounted = true;

    const mk = (tag, attrs = {}, children = []) => {
      const el = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : String(v));
      }
      for (const c of children) if (c != null) el.append(c);
      return el;
    };

    // Unboxed corner status strip (tabular numerals, subtle dark frosted backing, zero pills)
    ui.barText = mk("span", { id: "kash-bar-text", text: "Fuel 100% · Can Full · Station 560 m · Dusk" });
    ui.bar = mk("div", { id: "kash-bar", hidden: true }, [ui.barText]);

    // Compact action buttons (Exit/Enter Car + Time cycle)
    ui.exitBtn = mk("button", {
      type: "button",
      id: "kash-exit-btn",
      title: "Step out or enter car · G",
      text: "Exit Car",
    });
    ui.timeBtn = mk("button", {
      type: "button",
      id: "kash-time-btn",
      title: "Cycle time of day · T",
      text: "Time: Auto",
    });
    ui.actions = mk("div", { id: "kash-actions", hidden: true }, [ui.exitBtn, ui.timeBtn]);

    // Low-fuel / empty-tank subtle banner
    ui.alert = mk("div", { id: "kash-fuel-alert", hidden: true, role: "status", text: "" });

    // On-foot context prompt with live fill bar
    ui.promptLabel = mk("span", { id: "kash-prompt-label", text: "" });
    ui.promptFill = mk("i", { id: "kash-prompt-fill" });
    ui.promptBtn = mk("button", {
      type: "button",
      id: "kash-prompt-btn",
    }, [ui.promptLabel, ui.promptFill]);
    ui.promptWrap = mk("div", { id: "kash-prompt", hidden: true }, [ui.promptBtn]);

    // On-foot virtual thumbpad (shown on touch/handheld while walking)
    const mkPadBtn = (label, dx, dy) => {
      const b = mk("button", { type: "button", "aria-label": label, text: label });
      const down = (e) => { e.preventDefault(); walk.padX = dx; walk.padY = dy; b.classList.add("down"); };
      const up = (e) => { e.preventDefault(); if (walk.padX === dx && walk.padY === dy) { walk.padX = 0; walk.padY = 0; } b.classList.remove("down"); };
      b.addEventListener("pointerdown", down);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("pointerleave", up);
      return b;
    };
    ui.walkPad = mk("div", { id: "kash-walk-pad", hidden: true }, [
      mk("div", { class: "kwp-row" }, [mkPadBtn("↑", 0, 1)]),
      mk("div", { class: "kwp-row" }, [mkPadBtn("←", -1, 0), mkPadBtn("↓", 0, -1), mkPadBtn("→", 1, 0)]),
    ]);

    document.body.append(ui.bar, ui.actions, ui.alert, ui.promptWrap, ui.walkPad);

    ui.exitBtn.addEventListener("click", () => toggleExitCar());
    ui.timeBtn.addEventListener("click", () => cycleTimePreset());

    // Prompt button supports both tap and hold
    const holdStart = (e) => {
      e.preventDefault();
      walk.interactHeld = true;
      handleInstantInteract();
    };
    const holdEnd = () => {
      walk.interactHeld = false;
    };
    ui.promptBtn.addEventListener("pointerdown", holdStart);
    ui.promptBtn.addEventListener("pointerup", holdEnd);
    ui.promptBtn.addEventListener("pointercancel", holdEnd);
    ui.promptBtn.addEventListener("pointerleave", holdEnd);

    // Sync mute with native #motor button
    const motorBtn = document.getElementById("motor");
    if (motorBtn) {
      audioMuted = motorBtn.getAttribute("aria-pressed") === "false";
      new MutationObserver(() => {
        audioMuted = motorBtn.getAttribute("aria-pressed") === "false";
      }).observe(motorBtn, { attributes: true, attributeFilter: ["aria-pressed"] });
    }

    // Walk keyboard + mouse look listeners
    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      walk.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === "KeyG") {
        e.preventDefault();
        toggleExitCar();
      } else if (e.code === "KeyT") {
        e.preventDefault();
        cycleTimePreset();
      } else if (e.code === "KeyE" && walk.active) {
        e.preventDefault();
        walk.interactHeld = true;
        handleInstantInteract();
      }
    });
    window.addEventListener("keyup", (e) => {
      walk.keys.delete(e.code);
      if (e.code === "KeyE") walk.interactHeld = false;
    });
    window.addEventListener("blur", () => {
      walk.keys.clear();
      walk.interactHeld = false;
      walk.padX = 0;
      walk.padY = 0;
    });

    // Smooth look drag while walking on canvas
    const stageEl = document.getElementById("stage");
    if (stageEl) {
      stageEl.addEventListener("pointerdown", (e) => {
        if (!walk.active || e.button > 0) return;
        walk.dragId = e.pointerId;
        walk.dragX = e.clientX;
        walk.dragY = e.clientY;
        try { stageEl.setPointerCapture(e.pointerId); } catch {}
      });
      stageEl.addEventListener("pointermove", (e) => {
        if (!walk.active || walk.dragId !== e.pointerId) return;
        const dx = e.clientX - walk.dragX;
        const dy = e.clientY - walk.dragY;
        walk.dragX = e.clientX;
        walk.dragY = e.clientY;
        walk.yaw -= dx * 0.0048;
        walk.pitch = clamp(walk.pitch - dy * 0.0038, -0.78, 0.72);
      });
      const stopDrag = (e) => {
        if (walk.dragId === e.pointerId) walk.dragId = null;
      };
      stageEl.addEventListener("pointerup", stopDrag);
      stageEl.addEventListener("pointercancel", stopDrag);
    }
  }

  function cycleTimePreset() {
    timePresetIdx = (timePresetIdx + 1) % TIME_PRESETS.length;
    const p = TIME_PRESETS[timePresetIdx];
    if (p.tod !== null) tod = p.tod;
    saveTime();
    showToast(`Time · ${p.label}`);
  }

  function toggleExitCar() {
    if (!engineHooks) return;
    const ctx = engineHooks.getState();
    if (!ctx || ctx.mode !== "run" || ctx.crashed || ctx.paused) return;

    if (!walk.active) {
      if (ctx.speedKmh > 12) {
        showToast("Slow down below 12 km/h to step out");
        return;
      }
      walk.active = true;
      walk.carX = ctx.x;
      walk.carS = ctx.s;
      walk.carY = ctx.roadY;
      walk.carYaw = ctx.yaw;
      // Place walker cleanly outside the driver's door (left side)
      const cos = Math.cos(walk.carYaw), sin = Math.sin(walk.carYaw);
      const doorLX = -1.52, doorLZ = -0.10;
      walk.x = walk.carX + doorLX * cos + doorLZ * sin;
      walk.z = -walk.carS - doorLX * sin + doorLZ * cos;
      walk.y = walk.carY;
      walk.yaw = walk.carYaw; // Facing ahead along highway
      walk.pitch = -0.04;
      walk.progress = 0;
      walk.interactHeld = false;
      playDoorThud();
      document.body.classList.add("kash-walking");
      engineHooks.onWalkChange?.(true);
      showToast(fuel.outOfFuel ? "Grab the 1-gal red can from the trunk" : "Stepped out · Walk around with WASD");
    } else {
      walk.active = false;
      walk.interactHeld = false;
      walk.action = null;
      walk.progress = 0;
      walk.padX = 0;
      walk.padY = 0;
      playDoorThud();
      document.body.classList.remove("kash-walking");
      engineHooks.onWalkChange?.(false);
    }
  }

  function carLocalToWorld(lx, lz) {
    const cos = Math.cos(walk.carYaw), sin = Math.sin(walk.carYaw);
    return {
      x: walk.carX + lx * cos + lz * sin,
      z: -walk.carS - lx * sin + lz * cos,
    };
  }

  function worldToCarLocal(wx, wz) {
    const dx = wx - walk.carX;
    const dz = wz - (-walk.carS);
    const cos = Math.cos(walk.carYaw), sin = Math.sin(walk.carYaw);
    return {
      x: dx * cos - dz * sin,
      z: dx * sin + dz * cos,
    };
  }

  function evaluateWalkTarget() {
    if (!walk.active) return { action: null, text: "" };
    const trunk = carLocalToWorld(0, 2.55);
    const cap = carLocalToWorld(1.18, 1.15);
    const door = carLocalToWorld(-1.42, -0.10);
    const st = getNearestStation(walk.carS);
    const roadXAtSt = engineHooks?.getRoadX ? engineHooks.getRoadX(st.nearS) : 0;
    const pumpX = roadXAtSt + STATION_OFFSET_X - 0.5;
    const pumpZ = -st.nearS;

    const dPump = Math.hypot(walk.x - pumpX, walk.z - pumpZ);
    const dCap = Math.hypot(walk.x - cap.x, walk.z - cap.z);
    const dTrunk = Math.hypot(walk.x - trunk.x, walk.z - trunk.z);
    const dDoor = Math.hypot(walk.x - door.x, walk.z - door.z);

    if (dPump < 3.6 && (fuel.tankL < TANK_CAP_L - 0.25 || !fuel.canFull)) {
      return { action: "station_refuel", text: "Hold E · Refuel Car & Backup Can" };
    }
    if (dCap < 2.25 && fuel.holdingCan && fuel.canFull && fuel.tankL < TANK_CAP_L - 0.05) {
      return { action: "pour_can", text: "Hold E · Pour 1-Gal Fuel" };
    }
    if (dTrunk < 2.35 && fuel.canFull && !fuel.holdingCan) {
      return { action: "grab_can", text: "E · Grab 1-Gal Backup Can" };
    }
    if (dDoor < 2.3) {
      return { action: "enter_car", text: "E · Enter Car" };
    }
    if (dCap < 2.25 && !fuel.holdingCan && fuel.canFull) {
      return { action: null, text: "Fuel cap · Grab 1-gal can at trunk" };
    }
    return { action: null, text: "" };
  }

  function handleInstantInteract() {
    if (!walk.active) return;
    const target = evaluateWalkTarget();
    if (target.action === "grab_can") {
      fuel.holdingCan = true;
      playCanGrab();
      showToast("Holding 1-gallon backup can · Walk to right rear fuel cap");
    } else if (target.action === "enter_car") {
      toggleExitCar();
    }
  }

  function stepWalk(dt) {
    if (!walk.active) return;
    const fKey = (walk.keys.has("KeyW") || walk.keys.has("ArrowUp") ? 1 : 0) -
                 (walk.keys.has("KeyS") || walk.keys.has("ArrowDown") ? 1 : 0);
    const sKey = (walk.keys.has("KeyD") || walk.keys.has("ArrowRight") ? 1 : 0) -
                 (walk.keys.has("KeyA") || walk.keys.has("ArrowLeft") ? 1 : 0);
    const moveF = clamp(fKey + walk.padY, -1, 1);
    const moveS = clamp(sKey + walk.padX, -1, 1);

    const speed = walk.keys.has("ShiftLeft") || walk.keys.has("ShiftRight") ? 4.8 : 3.2;
    const fwdX = -Math.sin(walk.yaw), fwdZ = -Math.cos(walk.yaw);
    const rightX = Math.cos(walk.yaw), rightZ = -Math.sin(walk.yaw);
    let vx = fwdX * moveF + rightX * moveS;
    let vz = fwdZ * moveF + rightZ * moveS;
    const len = Math.hypot(vx, vz);
    if (len > 1e-3) {
      vx = (vx / len) * speed;
      vz = (vz / len) * speed;
      walk.x += vx * dt;
      walk.z += vz * dt;
      walk.bobPhase += dt * (speed > 4 ? 10.5 : 8.0);
      walk.bob = Math.sin(walk.bobPhase) * 0.042;
      playFootstep(getSnowMix(-walk.z) > 0.45);
    } else {
      walk.bob *= Math.max(0, 1 - dt * 10);
    }

    // Soft collision outside parked car box
    const local = worldToCarLocal(walk.x, walk.z);
    const hx = 1.18, hz = 2.48;
    if (Math.abs(local.x) < hx && Math.abs(local.z) < hz) {
      const px = hx - Math.abs(local.x);
      const pz = hz - Math.abs(local.z);
      if (px < pz) local.x = (local.x < 0 ? -1 : 1) * hx;
      else local.z = (local.z < 0 ? -1 : 1) * hz;
      const pushed = carLocalToWorld(local.x, local.z);
      walk.x = pushed.x;
      walk.z = pushed.z;
    }

    // Keep walker safely on highway + fuel station pullout corridor
    const sCur = -walk.z;
    const st = getNearestStation(sCur);
    const nearPad = Math.abs(st.nearDelta) < 22;
    const centerX = engineHooks?.getRoadX ? engineHooks.getRoadX(sCur) : walk.carX;
    const minX = centerX - 6.0;
    const maxX = centerX + (nearPad ? 11.4 : 6.0);
    walk.x = clamp(walk.x, minX, maxX);
    walk.z = clamp(walk.z, -walk.carS - 34, -walk.carS + 34);
    walk.y = engineHooks?.getRoadY ? engineHooks.getRoadY(-walk.z) : walk.carY;

    // Update proximity action & continuous hold-to-pour / refuel
    const target = evaluateWalkTarget();
    walk.action = target.action;
    walk.promptText = target.text;

    if (walk.interactHeld && target.action === "pour_can") {
      walk.progress = clamp(walk.progress + dt / 2.2, 0, 1);
      playPourGlug();
      if (walk.progress >= 1) {
        fuel.tankL = clamp(fuel.tankL + CAN_VOL_L, 0, TANK_CAP_L);
        fuel.canFull = false;
        fuel.holdingCan = false;
        fuel.outOfFuel = false;
        fuel.lowWarned = fuel.tankL < TANK_CAP_L * 0.15;
        walk.progress = 0;
        walk.interactHeld = false;
        saveFuel(true);
        playPumpClick();
        showToast("Poured 1 gallon backup fuel · Head for next station");
      }
    } else if (walk.interactHeld && target.action === "station_refuel") {
      walk.progress = clamp(walk.progress + dt / 2.8, 0, 1);
      fuel.tankL = clamp(fuel.tankL + (TANK_CAP_L * 0.36) * dt, 0, TANK_CAP_L);
      playPourGlug();
      if (walk.progress >= 1 || fuel.tankL >= TANK_CAP_L - 0.05) {
        fuel.tankL = TANK_CAP_L;
        fuel.canFull = true;
        fuel.holdingCan = false;
        fuel.outOfFuel = false;
        fuel.lowWarned = false;
        walk.progress = 0;
        walk.interactHeld = false;
        saveFuel(true);
        playPumpClick();
        showToast("Tank full (100%) & 1-gal backup can refilled");
      }
    } else {
      walk.progress = Math.max(0, walk.progress - dt * 2.5);
    }
  }

  function stepFuel(dt, isDrivingRun, speedMs, throttle, grade) {
    if (!isDrivingRun || walk.active) return;
    // Balanced ~15 min tank at normal cruising speed (~0.061 L/s average)
    const burn = 0.0045 + throttle * 0.056 + Math.max(0, grade) * 0.065 + (speedMs > 2 ? 0.011 : 0);
    fuel.tankL = clamp(fuel.tankL - burn * dt, 0, TANK_CAP_L);
    const frac = fuel.tankL / TANK_CAP_L;
    if (!fuel.lowWarned && frac < 0.15 && frac > 0) {
      fuel.lowWarned = true;
      playLowFuelChime();
      showToast("Low fuel (<15%) · Stop at a station or use your 1-gal can");
    }
    if (fuel.tankL <= 0.005) {
      fuel.tankL = 0;
      if (!fuel.outOfFuel) {
        fuel.outOfFuel = true;
        playLowFuelChime();
        showToast("Out of fuel · Slow to a stop & press G to use backup can");
      }
    }
    saveFuel(false);
  }

  function resetRun() {
    if (walk.active) {
      walk.active = false;
      document.body.classList.remove("kash-walking");
    }
    walk.interactHeld = false;
    walk.progress = 0;
    walk.padX = 0;
    walk.padY = 0;
    fuel.tankL = TANK_CAP_L;
    fuel.canFull = true;
    fuel.holdingCan = false;
    fuel.lowWarned = false;
    fuel.outOfFuel = false;
    saveFuel(true);
  }

  let lastBarText = "";
  let lastPromptText = "";
  let lastAlertText = "";

  function updateUI(mode, s, speedKmh) {
    mountUI();
    const inRun = mode === "run";
    const hudHidden = document.body.classList.contains("hud-hidden");
    const showHud = inRun && !hudHidden;

    ui.bar.hidden = !showHud;
    ui.actions.hidden = !showHud;
    ui.walkPad.hidden = !(showHud && walk.active && document.documentElement.classList.contains("handheld"));

    if (!showHud) {
      ui.promptWrap.hidden = true;
      ui.alert.hidden = true;
      return;
    }

    const pct = Math.round((fuel.tankL / TANK_CAP_L) * 100);
    const st = getNearestStation(s);
    const stLabel = st.nextDist >= 1000
      ? `${(st.nextDist / 1000).toFixed(1)} km`
      : `${Math.round(st.nextDist)} m`;
    const dn = evalDayNight(tod);
    const canLabel = fuel.holdingCan ? "Holding Can" : fuel.canFull ? "1-Gal Ready" : "Can Empty";
    const zoneLabel = roadMode === "merged"
      ? (getSnowMix(s) < 0.25 ? "Gulmarg" : getSnowMix(s) > 0.75 ? "Winter Pass" : "Snowline")
      : (roadMode === "gulmarg" ? "Gulmarg" : "Winter");

    const nextBar = `${zoneLabel} · Fuel ${pct}% · ${canLabel} · Station ${stLabel} · ${dn.label}`;
    if (nextBar !== lastBarText) {
      lastBarText = nextBar;
      ui.barText.textContent = nextBar;
    }

    ui.bar.classList.toggle("is-low", pct <= 15);
    const preset = TIME_PRESETS[timePresetIdx];
    ui.timeBtn.textContent = preset.id === "auto" ? `Time: ${dn.label}` : `Time: ${preset.label}`;
    ui.exitBtn.textContent = walk.active ? "Enter Car" : "Exit Car";
    ui.exitBtn.disabled = !walk.active && speedKmh > 12;
    ui.exitBtn.classList.toggle("is-urgent", !walk.active && fuel.outOfFuel && speedKmh <= 12);

    // Context alert for low/empty tank
    let alertMsg = "";
    if (!walk.active && fuel.outOfFuel) {
      alertMsg = fuel.canFull
        ? (speedKmh <= 12 ? "Out of fuel — Press G or tap Exit Car to pour your 1-gallon backup can" : "Out of fuel — Coasting to a stop")
        : "Out of fuel — Walk to the roadside station pump to refuel";
    } else if (!walk.active && pct <= 15 && st.nextDist < 420) {
      alertMsg = `Fuel station ahead (${Math.round(st.nextDist)} m on right pullout)`;
    }
    if (alertMsg !== lastAlertText) {
      lastAlertText = alertMsg;
      ui.alert.textContent = alertMsg;
    }
    ui.alert.hidden = !alertMsg;

    // On-foot prompt
    if (walk.active && walk.promptText) {
      ui.promptWrap.hidden = false;
      if (walk.promptText !== lastPromptText) {
        lastPromptText = walk.promptText;
        ui.promptLabel.textContent = walk.promptText;
      }
      ui.promptBtn.disabled = !walk.action;
      ui.promptFill.style.transform = `scaleX(${walk.progress.toFixed(3)})`;
    } else {
      ui.promptWrap.hidden = true;
      ui.promptFill.style.transform = "scaleX(0)";
    }
  }

  function tick(dt, state) {
    // Advance dynamic day/night clock smoothly when in Auto mode
    if (TIME_PRESETS[timePresetIdx].id === "auto" && state.mode === "run" && !state.paused) {
      tod = (tod + dt / 420) % 1; // ~7-minute full scenic day/night cycle
    }
    stepFuel(dt, state.mode === "run" && !state.crashed && !state.paused, state.speedMs, state.throttle, state.grade || 0);
    stepWalk(dt);
    updateUI(state.mode, state.s, state.speedKmh);
  }

  window.KASHMIR_EXP = {
    TANK_CAP_L,
    CAN_VOL_L,
    STATION_FIRST_S,
    STATION_STEP_S,
    STATION_OFFSET_X,
    CAR_PAINTS,
    get roadMode() { return roadMode; },
    get tod() { return tod; },
    get fuel() { return fuel; },
    get walk() { return walk; },
    get activeCarId() { return activeCarId; },
    setCarId(id) { if (CAR_PAINTS[id]) activeCarId = id; },
    getCarPaint() { return CAR_PAINTS[activeCarId] || CAR_PAINTS.e34; },
    getTankFrac() { return clamp(fuel.tankL / TANK_CAP_L, 0, 1); },
    getSnowMix,
    evalDayNight: () => evalDayNight(tod),
    getStationS,
    getNearestStation,
    bindHooks(h) { engineHooks = h; },
    tick,
    resetRun,
    toggleExitCar,
    cycleTimePreset,
    cycleRoadMode() {
      const order = ["merged", "gulmarg", "winter"];
      const next = order[(order.indexOf(roadMode) + 1) % order.length];
      try {
        localStorage.setItem(ROAD_KEY, next);
        localStorage.setItem(MERGE_MIGRATION_KEY, "1");
        location.reload();
      } catch {
        showToast("Can't switch roads: browser storage is blocked");
      }
    },
  };
})();
