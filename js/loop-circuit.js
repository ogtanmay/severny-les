(() => {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const stage = document.getElementById("stage");
  const isHandheld = root.classList.contains("handheld") || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");

  const STORE_LAP = "kashmir.loop.bestLap";
  const STORE_DRIFT = "kashmir.loop.bestDrift";
  const STORE_FPS = "kashmir.loop.fps";
  const STORE_CAM = "kashmir.loop.cam";

  const readNum = (k, d) => {
    try {
      const v = Number(localStorage.getItem(k));
      return Number.isFinite(v) && v > 0 ? v : d;
    } catch {
      return d;
    }
  };
  const writeStr = (k, v) => {
    try {
      localStorage.setItem(k, String(v));
    } catch {}
  };

  let fpsCap = readNum(STORE_FPS, isHandheld ? 30 : 60);
  if (fpsCap !== 30 && fpsCap !== 60) fpsCap = isHandheld ? 30 : 60;
  let camMode = "chase";
  try {
    if (localStorage.getItem(STORE_CAM) === "cockpit") camMode = "cockpit";
  } catch {}
  let bestLap = readNum(STORE_LAP, 0);
  let bestDrift = readNum(STORE_DRIFT, 0);
  let audioEnabled = true;

  /* ── UI refs ─────────────────────────────────────────────────────────────── */
  const introEl = document.getElementById("intro");
  const pauseEl = document.getElementById("pause");
  const lapNumEl = document.getElementById("lapNum");
  const lapTimeEl = document.getElementById("lapTime");
  const lapSubEl = document.getElementById("lapSub");
  const kmhEl = document.getElementById("kmh");
  const gearEl = document.getElementById("gear");
  const driftBoxEl = document.getElementById("driftBox");
  const driftLabelEl = document.getElementById("driftLabel");
  const driftScoreEl = document.getElementById("driftScore");
  const driftMultEl = document.getElementById("driftMult");
  const driftBestEl = document.getElementById("driftBest");
  const toastEl = document.getElementById("toast");
  const minimapEl = document.getElementById("minimap");

  let toastTimer = null;
  const toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  };

  const fmtTime = (sec) => {
    if (!sec || !Number.isFinite(sec)) return "—";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return `${m}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  };

  /* ── Minimal 4×4 matrix helpers ──────────────────────────────────────────── */
  const matPerspective = (out, fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy * 0.5);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  };
  const matLookAt = (out, ex, ey, ez, cx, cy, cz) => {
    let zx = ex - cx, zy = ey - cy, zz = ez - cz;
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = zz, xy = 0, xz = -zx; // cross((0,1,0), z)
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * ex + xy * ey + xz * ez);
    out[13] = -(yx * ex + yy * ey + yz * ez);
    out[14] = -(zx * ex + zy * ey + zz * ez);
    out[15] = 1;
    return out;
  };
  const matMul = (out, a, b) => {
    for (let i = 0; i < 4; i++) {
      const bi0 = b[i * 4], bi1 = b[i * 4 + 1], bi2 = b[i * 4 + 2], bi3 = b[i * 4 + 3];
      out[i * 4] = a[0] * bi0 + a[4] * bi1 + a[8] * bi2 + a[12] * bi3;
      out[i * 4 + 1] = a[1] * bi0 + a[5] * bi1 + a[9] * bi2 + a[13] * bi3;
      out[i * 4 + 2] = a[2] * bi0 + a[6] * bi1 + a[10] * bi2 + a[14] * bi3;
      out[i * 4 + 3] = a[3] * bi0 + a[7] * bi1 + a[11] * bi2 + a[15] * bi3;
    }
    return out;
  };
  const matTransform = (out, x, y, z, yaw, pitch = 0) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    out[0] = cy; out[1] = 0; out[2] = -sy; out[3] = 0;
    out[4] = sy * sp; out[5] = cp; out[6] = cy * sp; out[7] = 0;
    out[8] = sy * cp; out[9] = -sp; out[10] = cy * cp; out[11] = 0;
    out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
    return out;
  };

  /* ── Pre-made Closed Circuit Control Points (~1.5 km mountain loop) ──────── */
  const CONTROL = [
    [0, 0, 0],        // Start/finish straight
    [0, -140, 0],     // Fast entry
    [22, -255, 2],    // Turn 1 sweep right
    [115, -305, 5],   // Uphill apex
    [215, -265, 8],   // Fast right crest
    [265, -170, 9],   // S-bend entry
    [215, -90, 7],    // Inner S left
    [275, -15, 5],    // Outer S right
    [255, 110, 2],    // Hairpin approach
    [165, 175, 0],    // Tight hairpin apex
    [65, 130, 1],     // Back straight exit
    [-35, 165, 3],    // Flowing chicane left
    [-120, 110, 2],   // Final sweep entry
    [-95, 25, 0.5],   // Onto main straight
  ];
  const SAMPLES = 480;
  const ROAD_HALF = 5.6; // 11.2m wide tarmac — great for rallying & drifting!

  const catmull = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  };

  const track = [];
  const lamps = [];
  const nCtrl = CONTROL.length;
  let totalLen = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const u = (i / SAMPLES) * nCtrl;
    const idx = Math.floor(u) % nCtrl;
    const t = u - Math.floor(u);
    const p0 = CONTROL[(idx - 1 + nCtrl) % nCtrl];
    const p1 = CONTROL[idx];
    const p2 = CONTROL[(idx + 1) % nCtrl];
    const p3 = CONTROL[(idx + 2) % nCtrl];
    track.push({
      x: catmull(p0[0], p1[0], p2[0], p3[0], t),
      z: catmull(p0[1], p1[1], p2[1], p3[1], t),
      y: catmull(p0[2], p1[2], p2[2], p3[2], t),
      tx: 0, tz: -1, rx: 1, rz: 0, s: 0, curv: 0,
    });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const prev = track[(i - 1 + SAMPLES) % SAMPLES];
    const cur = track[i];
    const next = track[(i + 1) % SAMPLES];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    cur.tx = dx / len;
    cur.tz = dz / len;
    cur.rx = -cur.tz;
    cur.rz = cur.tx;
    if (i > 0) totalLen += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    cur.s = totalLen;
    // Curvature estimate for kerbs & guardrails
    const d1x = cur.x - prev.x, d1z = cur.z - prev.z;
    const d2x = next.x - cur.x, d2z = next.z - cur.z;
    const cross = d1x * d2z - d1z * d2x;
    const norm = (Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z)) || 1;
    cur.curv = cross / norm;
  }
  totalLen += Math.hypot(track[0].x - track[SAMPLES - 1].x, track[0].z - track[SAMPLES - 1].z);

  /* ── Build SVG Minimap once ──────────────────────────────────────────────── */
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of track) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const mapW = maxX - minX, mapH = maxZ - minZ;
  const mapScale = Math.min(96 / mapW, 72 / mapH);
  const toMapX = (x) => (x - minX) * mapScale + (100 - mapW * mapScale) * 0.5;
  const toMapY = (z) => (z - minZ) * mapScale + (70 - mapH * mapScale) * 0.5;
  const pathData = track.filter((_, i) => i % 2 === 0).map((p, idx) =>
    `${idx === 0 ? "M" : "L"}${toMapX(p.x).toFixed(1)},${toMapY(p.z).toFixed(1)}`
  ).join(" ") + " Z";
  minimapEl.innerHTML =
    `<path d="${pathData}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="${pathData}" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<circle cx="${toMapX(track[0].x).toFixed(1)}" cy="${toMapY(track[0].z).toFixed(1)}" r="2.6" fill="#ff9c54"/>` +
    `<circle id="mapCar" cx="${toMapX(track[0].x).toFixed(1)}" cy="${toMapY(track[0].z).toFixed(1)}" r="3.4" fill="#fff" stroke="#111" stroke-width="1"/>`;
  const mapCarEl = document.getElementById("mapCar");

  /* ── Helper: nearest track sample & signed offset ────────────────────────── */
  let lastTrackIdx = 0;
  const findNearest = (x, z, hint = lastTrackIdx) => {
    let bestI = hint, bestD2 = Infinity;
    // Fast local window first
    for (let k = -24; k <= 24; k++) {
      const i = (hint + k + SAMPLES) % SAMPLES;
      const dx = x - track[i].x, dz = z - track[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestI = i; }
    }
    if (bestD2 > 400) {
      for (let i = 0; i < SAMPLES; i++) {
        const dx = x - track[i].x, dz = z - track[i].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; bestI = i; }
      }
    }
    lastTrackIdx = bestI;
    const p = track[bestI];
    const lat = (x - p.x) * p.rx + (z - p.z) * p.rz;
    return { idx: bestI, p, lat, dist: Math.sqrt(bestD2) };
  };

  /* ── WebGL Setup (Single-pass, zero live streaming) ──────────────────────── */
  const canvas = document.createElement("canvas");
  stage.append(canvas);
  const gl = canvas.getContext("webgl2", { antialias: !isHandheld, alpha: false, powerPreference: "low-power" })
    || canvas.getContext("webgl", { antialias: !isHandheld, alpha: false, powerPreference: "low-power" });

  if (!gl) {
    stage.innerHTML = `<div style="display:grid;place-items:center;height:100%;color:#eee;font-family:sans-serif;text-align:center;padding:24px;">WebGL is not available on this device.</div>`;
    return;
  }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "Shader compile failed");
    }
    return sh;
  };
  const makeProgram = (vs, fs) => {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || "Program link failed");
    }
    return prog;
  };

  // Unified vertex-colored world shader with headlight cone, nearest lamp pools & twilight fog
  const worldProg = makeProgram(`
    attribute vec3 aPos;
    attribute vec3 aCol;
    attribute vec2 aUV;
    attribute float aKind; // 0=terrain/snow, 1=asphalt, 2=prop, 3=emissive, 4=sky/mountain
    uniform mat4 uVP;
    uniform mat4 uModel;
    varying vec3 vWorld;
    varying vec3 vCol;
    varying vec2 vUV;
    varying float vKind;
    void main() {
      vec4 w = uModel * vec4(aPos, 1.0);
      vWorld = w.xyz;
      vCol = aCol;
      vUV = aUV;
      vKind = aKind;
      gl_Position = uVP * w;
    }
  `, `
    precision mediump float;
    varying vec3 vWorld;
    varying vec3 vCol;
    varying vec2 vUV;
    varying float vKind;
    uniform vec3 uEye;
    uniform vec3 uCarPos;
    uniform vec2 uCarFwd;
    uniform vec4 uLamps[8];
    void main() {
      vec3 col = vCol;
      float dEye = length(vWorld - uEye);
      if (vKind > 2.5 && vKind < 3.5) {
        gl_FragColor = vec4(col, 1.0);
        return;
      }
      if (vKind > 3.5) {
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      // Clean snow-free dark asphalt with crisp dashed centre & white edge lines
      if (vKind > 0.5 && vKind < 1.5) {
        float edgeDist = abs(vUV.x);
        float grain = fract(sin(dot(floor(vWorld.xz * 4.5), vec2(12.9898, 78.233))) * 43758.5453);
        col *= 0.88 + grain * 0.24;
        // White solid edge lines
        float edgeLine = smoothstep(0.84, 0.88, edgeDist) * (1.0 - smoothstep(0.92, 0.96, edgeDist));
        col = mix(col, vec3(0.76, 0.77, 0.74), edgeLine * 0.88);
        // Amber dashed centre line
        float dash = step(0.45, fract(vUV.y * 0.14));
        float centre = (1.0 - smoothstep(0.018, 0.032, edgeDist)) * dash;
        col = mix(col, vec3(0.84, 0.58, 0.10), centre * 0.9);
      }

      // Ambient moonlight
      vec3 light = vec3(0.32, 0.37, 0.48);

      // Headlight dual-beam forward illumination
      vec2 toP = vWorld.xz - uCarPos.xz;
      float fwd = dot(toP, uCarFwd);
      float distC = length(toP);
      if (fwd > 0.0 && distC < 88.0) {
        float align = fwd / max(distC, 0.001);
        float beam = smoothstep(0.74, 0.985, align) * (1.0 - smoothstep(14.0, 86.0, distC));
        light += vec3(1.55, 1.38, 1.08) * beam * (vKind > 0.5 && vKind < 1.5 ? 1.25 : 0.95);
      }

      // Nearest streetlamp amber pools
      for (int i = 0; i < 8; i++) {
        vec3 dl = vWorld - uLamps[i].xyz;
        float r2 = dot(dl, dl) + 8.0;
        if (r2 < 900.0) {
          light += vec3(1.15, 0.72, 0.34) * (18.0 / r2);
        }
      }

      vec3 lit = col * light;
      float fog = clamp((dEye - 38.0) / 230.0, 0.0, 1.0);
      vec3 fogCol = vec3(0.045, 0.062, 0.095);
      lit = mix(lit, fogCol, fog * fog);
      gl_FragColor = vec4(lit, 1.0);
    }
  `);

  /* ── Static Mesh Builder (baked once at load!) ───────────────────────────── */
  const makeBuilder = () => {
    const verts = [];
    const idx = [];
    let count = 0;
    const v = (x, y, z, r, g, b, u, w, kind) => {
      verts.push(x, y, z, r, g, b, u, w, kind);
      return count++;
    };
    const quad = (a, b, c, d) => {
      idx.push(a, b, c, a, c, d);
    };
    const box = (cx, cy, cz, sx, sy, sz, r, g, b, kind = 2, yaw = 0) => {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const co = Math.cos(yaw), si = Math.sin(yaw);
      const pt = (lx, ly, lz) => [cx + lx * co + lz * si, cy + ly, cz - lx * si + lz * co];
      const faces = [
        [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], 1.0],
        [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], 0.85],
        [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz], 1.15],
        [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], 0.65],
        [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], 0.92],
        [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], 0.78],
      ];
      for (const f of faces) {
        const s = f[4];
        const i0 = v(...pt(...f[0]), r * s, g * s, b * s, 0, 0, kind);
        const i1 = v(...pt(...f[1]), r * s, g * s, b * s, 0, 0, kind);
        const i2 = v(...pt(...f[2]), r * s, g * s, b * s, 0, 0, kind);
        const i3 = v(...pt(...f[3]), r * s, g * s, b * s, 0, 0, kind);
        quad(i0, i1, i2, i3);
      }
    };
    const cone = (cx, by, cz, radius, height, segs, r, g, b, kind = 2) => {
      const tip = v(cx, by + height, cz, r * 1.1, g * 1.1, b * 1.1, 0, 0, kind);
      const base = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const sh = 0.78 + 0.25 * Math.cos(a - 0.8);
        base.push(v(cx + Math.cos(a) * radius, by, cz + Math.sin(a) * radius, r * sh, g * sh, b * sh, 0, 0, kind));
      }
      for (let i = 0; i < segs; i++) {
        idx.push(tip, base[(i + 1) % segs], base[i]);
      }
    };
    const upload = () => {
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      const use32 = count > 65535 && gl.getExtension("OES_element_index_uint");
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, use32 ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
      return { vbo, ibo, count: idx.length, type: use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
    };
    return { v, quad, box, cone, upload };
  };

  /* ── Bake the Entire Pre-Made Circuit World Once ─────────────────────────── */
  const worldMesh = (() => {
    const b = makeBuilder();

    // Deterministic seeded PRNG for pre-made pines
    let seed = 34091;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // 1. Track ribbon: clean snow-free dark asphalt + rally kerbs + wide snowy alpine shoulders
    let prevL = 0, prevR = 0, prevKL = 0, prevKR = 0, prevSL = 0, prevSR = 0;
    const roadRows = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const p = track[i % SAMPLES];
      const s = i === SAMPLES ? totalLen : p.s;
      const sharp = Math.abs(p.curv) > 0.015;
      const stripe = (i >> 1) % 2 === 0;
      const kR = sharp ? (stripe ? 0.78 : 0.86) : 0.14;
      const kG = sharp ? (stripe ? 0.14 : 0.86) : 0.15;
      const kB = sharp ? (stripe ? 0.14 : 0.88) : 0.17;

      const lX = p.x - p.rx * ROAD_HALF, lZ = p.z - p.rz * ROAD_HALF;
      const rX = p.x + p.rx * ROAD_HALF, rZ = p.z + p.rz * ROAD_HALF;
      const klX = p.x - p.rx * (ROAD_HALF + 0.85), klZ = p.z - p.rz * (ROAD_HALF + 0.85);
      const krX = p.x + p.rx * (ROAD_HALF + 0.85), krZ = p.z + p.rz * (ROAD_HALF + 0.85);
      const slX = p.x - p.rx * 20, slZ = p.z - p.rz * 20;
      const srX = p.x + p.rx * 20, srZ = p.z + p.rz * 20;

      const iL = b.v(lX, p.y, lZ, 0.11, 0.115, 0.125, -1, s, 1);
      const iR = b.v(rX, p.y, rZ, 0.11, 0.115, 0.125, 1, s, 1);
      const iKL = b.v(klX, p.y + 0.06, klZ, kR, kG, kB, 0, s, 2);
      const iKR = b.v(krX, p.y + 0.06, krZ, kR, kG, kB, 0, s, 2);
      const iSL = b.v(slX, p.y + 1.35, slZ, 0.52, 0.58, 0.68, 0, s, 0);
      const iSR = b.v(srX, p.y + 1.35, srZ, 0.52, 0.58, 0.68, 0, s, 0);

      roadRows.push({ iL, iR, iKL, iKR, iSL, iSR });
      if (i > 0) {
        // Asphalt
        b.quad(prevL, prevR, iR, iL);
        // Kerbs / tarmac lip
        b.quad(prevKL, prevL, iL, iKL);
        b.quad(prevR, prevKR, iKR, iR);
        // Roadside snow banks
        b.quad(prevSL, prevKL, iKL, iSL);
        b.quad(prevKR, prevSR, iSR, iKR);
      }
      prevL = iL; prevR = iR;
      prevKL = iKL; prevKR = iKR;
      prevSL = iSL; prevSR = iSR;

      // Guardrail posts & chevron markers on tight corners
      if (i < SAMPLES && sharp && i % 4 === 0) {
        const side = p.curv > 0 ? -1 : 1;
        const gx = p.x + p.rx * side * (ROAD_HALF + 1.55);
        const gz = p.z + p.rz * side * (ROAD_HALF + 1.55);
        const yaw = Math.atan2(p.tx, p.tz);
        b.box(gx, p.y + 0.55, gz, 0.14, 1.1, 0.14, 0.25, 0.27, 0.30, 2, yaw);
        b.box(gx, p.y + 0.72, gz, 0.12, 0.28, 3.6, 0.68, 0.70, 0.74, 2, yaw);
        if (i % 8 === 0) {
          b.box(gx, p.y + 1.25, gz, 0.08, 0.45, 0.55, 0.96, 0.62, 0.12, 3, yaw);
        }
      }

      // Overhead warm streetlamps around the loop
      if (i < SAMPLES && i % 16 === 0) {
        const side = (i / 16) % 2 === 0 ? 1 : -1;
        const px = p.x + p.rx * side * (ROAD_HALF + 2.3);
        const pz = p.z + p.rz * side * (ROAD_HALF + 2.3);
        const ax = px - p.rx * side * 1.9;
        const az = pz - p.rz * side * 1.9;
        b.box(px, p.y + 3.4, pz, 0.2, 6.8, 0.2, 0.16, 0.18, 0.22, 2);
        b.box((px + ax) * 0.5, p.y + 6.6, (pz + az) * 0.5, 2.2, 0.16, 0.16, 0.16, 0.18, 0.22, 2, Math.atan2(-p.rz, p.rx));
        b.box(ax, p.y + 6.45, az, 0.45, 0.18, 0.45, 1.0, 0.80, 0.48, 3);
        lamps.push([ax, p.y + 6.2, az]);
      }

      // Pre-made snow-dusted Himalayan pine trees strictly outside track corridor
      if (i < SAMPLES && i % 3 === 0) {
        for (const side of [-1, 1]) {
          const offset = ROAD_HALF + 7.5 + rand() * 22;
          const tx = p.x + p.rx * side * offset;
          const tz = p.z + p.rz * side * offset;
          // Ensure tree is far from EVERY other segment of the loop too
          let clear = true;
          for (let j = 0; j < SAMPLES; j += 4) {
            const q = track[j];
            const d2 = (tx - q.x) * (tx - q.x) + (tz - q.z) * (tz - q.z);
            if (d2 < (ROAD_HALF + 5.2) * (ROAD_HALF + 5.2)) { clear = false; break; }
          }
          if (!clear) continue;
          const baseH = p.y + Math.min(2.2, (offset - ROAD_HALF) * 0.06);
          const scale = 0.78 + rand() * 0.75;
          b.box(tx, baseH + 1.2 * scale, tz, 0.48 * scale, 2.4 * scale, 0.48 * scale, 0.20, 0.14, 0.10, 2);
          b.cone(tx, baseH + 2.0 * scale, tz, 2.5 * scale, 4.4 * scale, 6, 0.12, 0.22, 0.18, 2);
          b.cone(tx, baseH + 4.3 * scale, tz, 1.9 * scale, 3.8 * scale, 6, 0.16, 0.28, 0.24, 2);
          b.cone(tx, baseH + 6.4 * scale, tz, 1.1 * scale, 2.4 * scale, 5, 0.62, 0.68, 0.76, 2);
        }
      }
    }

    // 2. Start / Finish gantry across track[0]
    const s0 = track[0];
    const syaw = Math.atan2(s0.tx, s0.tz);
    const glX = s0.x - s0.rx * (ROAD_HALF + 1.1), glZ = s0.z - s0.rz * (ROAD_HALF + 1.1);
    const grX = s0.x + s0.rx * (ROAD_HALF + 1.1), grZ = s0.z + s0.rz * (ROAD_HALF + 1.1);
    b.box(glX, s0.y + 3.6, glZ, 0.45, 7.2, 0.45, 0.18, 0.20, 0.24, 2, syaw);
    b.box(grX, s0.y + 3.6, grZ, 0.45, 7.2, 0.45, 0.18, 0.20, 0.24, 2, syaw);
    b.box(s0.x, s0.y + 6.5, s0.z, (ROAD_HALF + 1.4) * 2, 1.1, 0.6, 0.10, 0.13, 0.18, 2, syaw);
    // Checkered amber-white start banner
    for (let k = -4; k <= 4; k++) {
      const bx = s0.x + s0.rx * k * 1.15;
      const bz = s0.z + s0.rz * k * 1.15;
      const lit = k % 2 === 0;
      b.box(bx, s0.y + 6.5, bz, 0.95, 0.65, 0.68, lit ? 0.96 : 0.14, lit ? 0.62 : 0.16, lit ? 0.24 : 0.20, lit ? 3 : 2, syaw);
    }

    // 3. Broad flat valley floor beneath everything so no gaps show anywhere
    const floorY = -6;
    const f0 = b.v(-650, floorY, -650, 0.44, 0.50, 0.60, 0, 0, 0);
    const f1 = b.v(750, floorY, -650, 0.44, 0.50, 0.60, 0, 0, 0);
    const f2 = b.v(750, floorY, 650, 0.44, 0.50, 0.60, 0, 0, 0);
    const f3 = b.v(-650, floorY, 650, 0.44, 0.50, 0.60, 0, 0, 0);
    b.quad(f0, f1, f2, f3);

    // 4. Distant Himalayan mountain ridge ring
    const mSegs = 40;
    const mCx = (minX + maxX) * 0.5, mCz = (minZ + maxZ) * 0.5;
    for (let i = 0; i < mSegs; i++) {
      const a0 = (i / mSegs) * Math.PI * 2;
      const a1 = ((i + 1) / mSegs) * Math.PI * 2;
      const h0 = 55 + 58 * Math.abs(Math.sin(i * 1.7 + 0.4)) + 26 * Math.cos(i * 3.1);
      const h1 = 55 + 58 * Math.abs(Math.sin((i + 1) * 1.7 + 0.4)) + 26 * Math.cos((i + 1) * 3.1);
      const r = 460;
      const x0 = mCx + Math.cos(a0) * r, z0 = mCz + Math.sin(a0) * r;
      const x1 = mCx + Math.cos(a1) * r, z1 = mCz + Math.sin(a1) * r;
      const b0 = b.v(x0, -10, z0, 0.05, 0.07, 0.11, 0, 0, 4);
      const b1 = b.v(x1, -10, z1, 0.05, 0.07, 0.11, 0, 0, 4);
      const t1 = b.v(x1, h1, z1, 0.10, 0.13, 0.20, 0, 0, 4);
      const t0 = b.v(x0, h0, z0, 0.10, 0.13, 0.20, 0, 0, 4);
      b.quad(b0, b1, t1, t0);
    }

    return b.upload();
  })();

  /* ── Bake Player Car Mesh Once (BMW E34-inspired silhouette) ─────────────── */
  const carMesh = (() => {
    const b = makeBuilder();
    // Chassis & cabin (local +Z = back, -Z = front)
    b.box(0, 0.56, 0, 1.84, 0.54, 4.46, 0.30, 0.36, 0.42, 2);
    b.box(0, 1.06, 0.22, 1.56, 0.50, 2.25, 0.26, 0.31, 0.37, 2);
    b.box(0, 1.06, 0.20, 1.60, 0.34, 1.90, 0.08, 0.11, 0.15, 2); // windows
    // Wheels
    for (const wx of [-0.90, 0.90]) {
      for (const wz of [-1.36, 1.36]) {
        b.box(wx, 0.32, wz, 0.26, 0.64, 0.64, 0.07, 0.08, 0.09, 2);
      }
    }
    // Headlights (front = -Z)
    b.box(-0.62, 0.60, -2.24, 0.36, 0.16, 0.06, 1.0, 0.94, 0.80, 3);
    b.box(0.62, 0.60, -2.24, 0.36, 0.16, 0.06, 1.0, 0.94, 0.80, 3);
    // Taillights (rear = +Z)
    b.box(-0.64, 0.64, 2.24, 0.44, 0.16, 0.06, 0.92, 0.14, 0.12, 3);
    b.box(0.64, 0.64, 2.24, 0.44, 0.16, 0.06, 0.92, 0.14, 0.12, 3);
    return b.upload();
  })();

  /* ── Cockpit hood overlay mesh (drawn only in cockpit camera) ────────────── */
  const hoodMesh = (() => {
    const b = makeBuilder();
    b.box(0, 0.82, -1.65, 1.68, 0.10, 1.45, 0.14, 0.18, 0.22, 2);
    // Dashboard & amber glow strip
    b.box(0, 0.96, -0.78, 1.62, 0.22, 0.42, 0.05, 0.06, 0.07, 2);
    b.box(-0.32, 1.02, -0.57, 0.44, 0.06, 0.04, 0.95, 0.48, 0.14, 3);
    return b.upload();
  })();

  /* ── Shader attribute & uniform locations ────────────────────────────────── */
  gl.useProgram(worldProg);
  const locPos = gl.getAttribLocation(worldProg, "aPos");
  const locCol = gl.getAttribLocation(worldProg, "aCol");
  const locUV = gl.getAttribLocation(worldProg, "aUV");
  const locKind = gl.getAttribLocation(worldProg, "aKind");
  const uVP = gl.getUniformLocation(worldProg, "uVP");
  const uModel = gl.getUniformLocation(worldProg, "uModel");
  const uEye = gl.getUniformLocation(worldProg, "uEye");
  const uCarPos = gl.getUniformLocation(worldProg, "uCarPos");
  const uCarFwd = gl.getUniformLocation(worldProg, "uCarFwd");
  const uLamps = gl.getUniformLocation(worldProg, "uLamps");

  const bindMesh = (mesh) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(locCol);
    gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(locUV);
    gl.vertexAttribPointer(locUV, 2, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(locKind);
    gl.vertexAttribPointer(locKind, 1, gl.FLOAT, false, stride, 8 * 4);
  };

  /* ── Subtle Web Audio Engine Synth ───────────────────────────────────────── */
  let audioCtx = null, engOsc = null, engGain = null;
  const ensureAudio = () => {
    if (!audioEnabled || audioCtx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      engOsc = audioCtx.createOscillator();
      engOsc.type = "sawtooth";
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 280;
      engGain = audioCtx.createGain();
      engGain.gain.value = 0;
      engOsc.connect(filter).connect(engGain).connect(audioCtx.destination);
      engOsc.start();
    } catch {}
  };
  const updateAudio = (speed, throttle, active) => {
    if (!audioCtx || !engGain || !engOsc) return;
    if (!active || !audioEnabled || document.hidden) {
      engGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
      return;
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const rpmNorm = Math.min(1, Math.abs(speed) / 42);
    engOsc.frequency.setTargetAtTime(52 + rpmNorm * 140 + (throttle > 0.1 ? 18 : 0), audioCtx.currentTime, 0.06);
    engGain.gain.setTargetAtTime(0.025 + throttle * 0.032, audioCtx.currentTime, 0.08);
  };

  /* ── Game State ──────────────────────────────────────────────────────────── */
  const keys = new Set();
  const mode = { state: "intro" }; // intro | driving | paused
  const car = {
    x: track[0].x, z: track[0].z, y: track[0].y,
    yaw: Math.atan2(-track[0].tx, -track[0].tz),
    vx: 0, vz: 0, steer: 0,
  };
  let lap = 1, lapTime = 0, lastLap = 0, passedHalf = false;
  let activeDrift = 0, totalDrift = 0, driftMult = 1, driftHold = 0;

  const resetCar = () => {
    car.x = track[0].x;
    car.z = track[0].z;
    car.y = track[0].y;
    car.yaw = Math.atan2(-track[0].tx, -track[0].tz);
    car.vx = 0;
    car.vz = 0;
    car.steer = 0;
    lastTrackIdx = 0;
    lap = 1;
    lapTime = 0;
    passedHalf = false;
    activeDrift = 0;
    totalDrift = 0;
    driftMult = 1;
    driftHold = 0;
    refreshHUD();
  };

  const refreshHUD = () => {
    lapNumEl.textContent = `LAP ${lap}`;
    lapTimeEl.textContent = fmtTime(lapTime);
    lapSubEl.textContent = `BEST ${fmtTime(bestLap)} · LAST ${fmtTime(lastLap)}`;
    const speedKmh = Math.round(Math.hypot(car.vx, car.vz) * 3.6);
    kmhEl.textContent = String(speedKmh);
    const fwdDot = -Math.sin(car.yaw) * car.vx - Math.cos(car.yaw) * car.vz;
    const gear = fwdDot < -1 ? "R" : speedKmh < 24 ? "1" : speedKmh < 54 ? "2" : speedKmh < 88 ? "3" : speedKmh < 126 ? "4" : "5";
    gearEl.textContent = gear;
    driftScoreEl.textContent = (totalDrift + Math.round(activeDrift * driftMult)).toLocaleString();
    driftMultEl.textContent = `×${driftMult}`;
    driftBestEl.textContent = bestDrift.toLocaleString();
    mapCarEl.setAttribute("cx", toMapX(car.x).toFixed(1));
    mapCarEl.setAttribute("cy", toMapY(car.z).toFixed(1));
  };

  const stepPhysics = (dt) => {
    const throttle = (keys.has("KeyW") || keys.has("ArrowUp")) ? 1 : 0;
    const brake = (keys.has("KeyS") || keys.has("ArrowDown")) ? 1 : 0;
    const left = (keys.has("KeyA") || keys.has("ArrowLeft")) ? 1 : 0;
    const right = (keys.has("KeyD") || keys.has("ArrowRight")) ? 1 : 0;
    const handbrake = keys.has("Space");

    // Local forward (-sin(yaw), -cos(yaw)) & right (cos(yaw), -sin(yaw))
    const fx = -Math.sin(car.yaw), fz = -Math.cos(car.yaw);
    const rx = Math.cos(car.yaw), rz = -Math.sin(car.yaw);

    let vFwd = car.vx * fx + car.vz * fz;
    let vLat = car.vx * rx + car.vz * rz;

    const targetSteer = left - right;
    car.steer += (targetSteer - car.steer) * Math.min(1, dt * 8.5);

    const engineAccel = 18.5;
    const maxSpeed = 45; // ~162 km/h
    if (throttle) vFwd += engineAccel * (1 - Math.max(0, vFwd) / maxSpeed) * dt;
    if (brake) vFwd += (vFwd > 1.5 ? -26 : -11) * dt;
    if (handbrake) vFwd *= Math.exp(-2.4 * dt);

    // Aerodynamic & rolling drag
    vFwd *= Math.exp(-0.28 * dt);
    vFwd = Math.max(-13, Math.min(maxSpeed, vFwd));

    const speed = Math.hypot(vFwd, vLat);
    const steerScale = Math.min(1, speed / 5) * (1 - Math.min(0.45, speed / 85));
    const dirSign = vFwd >= -0.5 ? 1 : -1;
    car.yaw += car.steer * (handbrake ? 2.55 : 1.75) * steerScale * dirSign * dt;

    // Lateral grip (lower during handbrake for smooth controllable rally drifts!)
    const latGrip = handbrake ? 1.55 : (throttle && Math.abs(car.steer) > 0.2 ? 3.2 : 4.8);
    vLat *= Math.exp(-latGrip * dt);

    const nfx = -Math.sin(car.yaw), nfz = -Math.cos(car.yaw);
    const nrx = Math.cos(car.yaw), nrz = -Math.sin(car.yaw);
    car.vx = nfx * vFwd + nrx * vLat;
    car.vz = nfz * vFwd + nrz * vLat;
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    // Track constraint + elevation follow
    const hit = findNearest(car.x, car.z);
    car.y = hit.p.y;
    const limit = ROAD_HALF + 1.0;
    if (Math.abs(hit.lat) > limit) {
      const sign = Math.sign(hit.lat);
      car.x -= hit.p.rx * (hit.lat - sign * limit);
      car.z -= hit.p.rz * (hit.lat - sign * limit);
      const outVel = car.vx * hit.p.rx * sign + car.vz * hit.p.rz * sign;
      if (outVel > 0) {
        car.vx -= hit.p.rx * sign * outVel * 1.25;
        car.vz -= hit.p.rz * sign * outVel * 1.25;
      }
      car.vx *= 0.88;
      car.vz *= 0.88;
    }

    // Lap counting (prevents cheating with half-lap gate)
    lapTime += dt;
    if (hit.idx > SAMPLES * 0.4 && hit.idx < SAMPLES * 0.7) passedHalf = true;
    if (passedHalf && hit.idx < 14 && vFwd > 2) {
      passedHalf = false;
      lastLap = lapTime;
      if (!bestLap || lapTime < bestLap) {
        bestLap = lapTime;
        writeStr(STORE_LAP, bestLap.toFixed(3));
        toast(`New best lap · ${fmtTime(bestLap)}!`);
      } else {
        toast(`Lap ${lap} · ${fmtTime(lapTime)}`);
      }
      lap += 1;
      lapTime = 0;
    }

    // Drift scoring
    const slip = Math.abs(vLat);
    if (speed > 8 && slip > 2.2) {
      const rate = (handbrake ? 170 : 120) * Math.min(2.2, slip / 6);
      activeDrift += rate * dt;
      driftHold = 1.15;
      driftMult = Math.min(5, 1 + Math.floor(activeDrift / 380));
      driftBoxEl.classList.add("active");
      driftLabelEl.textContent = handbrake ? "Handbrake Slide" : "Drift Angle";
    } else if (driftHold > 0) {
      driftHold -= dt;
      if (driftHold <= 0 && activeDrift > 0) {
        totalDrift += Math.round(activeDrift * driftMult);
        if (totalDrift > bestDrift) {
          bestDrift = totalDrift;
          writeStr(STORE_DRIFT, bestDrift);
        }
        activeDrift = 0;
        driftMult = 1;
        driftBoxEl.classList.remove("active");
        driftLabelEl.textContent = "Drift";
      }
    }

    updateAudio(speed, throttle, mode.state === "driving");
  };

  /* ── Render Frame (pre-allocated matrices & buffers) ─────────────────────── */
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const vp = new Float32Array(16);
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const carMat = new Float32Array(16);
  const lampBuf = new Float32Array(8 * 4);

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, isHandheld ? 1.0 : 1.5);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    matPerspective(proj, (camMode === "cockpit" ? 64 : 58) * Math.PI / 180, w / h, 0.35, 620);
  };
  window.addEventListener("resize", resize);
  resize();

  const render = (now) => {
    let eyeX, eyeY, eyeZ, lookX, lookY, lookZ;
    const fx = -Math.sin(car.yaw), fz = -Math.cos(car.yaw);

    if (mode.state === "intro") {
      // Gentle scenic fly-around of the pre-made start/finish straight
      const t = now * 0.00022;
      eyeX = track[0].x + Math.sin(t) * 28;
      eyeY = track[0].y + 11.5;
      eyeZ = track[0].z + Math.cos(t) * 28;
      lookX = track[0].x + track[0].tx * 18;
      lookY = track[0].y + 2.2;
      lookZ = track[0].z + track[0].tz * 18;
    } else if (camMode === "cockpit") {
      eyeX = car.x - fx * 0.15;
      eyeY = car.y + 1.24;
      eyeZ = car.z - fz * 0.15;
      lookX = car.x + fx * 28;
      lookY = car.y + 0.9;
      lookZ = car.z + fz * 28;
    } else {
      eyeX = car.x - fx * 8.4;
      eyeY = car.y + 3.2;
      eyeZ = car.z - fz * 8.4;
      lookX = car.x + fx * 12;
      lookY = car.y + 1.1;
      lookZ = car.z + fz * 12;
    }

    matLookAt(view, eyeX, eyeY, eyeZ, lookX, lookY, lookZ);
    matMul(vp, proj, view);

    // Pick 8 nearest lamps to the camera for warm streetlamp lighting pools
    const sorted = lamps
      .map((l) => ({ l, d: (l[0] - car.x) ** 2 + (l[2] - car.z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    for (let i = 0; i < 8; i++) {
      const l = sorted[i % sorted.length].l;
      lampBuf[i * 4] = l[0];
      lampBuf[i * 4 + 1] = l[1];
      lampBuf[i * 4 + 2] = l[2];
      lampBuf[i * 4 + 3] = 1;
    }

    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.042, 0.058, 0.092, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(uVP, false, vp);
    gl.uniform3f(uEye, eyeX, eyeY, eyeZ);
    gl.uniform3f(uCarPos, car.x, car.y, car.z);
    gl.uniform2f(uCarFwd, fx, fz);
    gl.uniform4fv(uLamps, lampBuf);

    // Draw pre-made static circuit world
    gl.uniformMatrix4fv(uModel, false, identity);
    bindMesh(worldMesh);
    gl.drawElements(gl.TRIANGLES, worldMesh.count, worldMesh.type, 0);

    // Draw player car (chase/intro) or hood & dash (cockpit)
    matTransform(carMat, car.x, car.y, car.z, car.yaw);
    gl.uniformMatrix4fv(uModel, false, carMat);
    const mesh = camMode === "cockpit" && mode.state !== "intro" ? hoodMesh : carMesh;
    bindMesh(mesh);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
  };

  /* ── Controls & UI Wiring ────────────────────────────────────────────────── */
  const setCam = (next) => {
    camMode = next;
    writeStr(STORE_CAM, camMode);
    const label = camMode === "cockpit" ? "View: Cockpit" : "View: Chase";
    document.getElementById("btnIntroCam").textContent = label;
    document.getElementById("btnPauseCam").textContent = label;
    resize();
  };
  const setFps = (n) => {
    fpsCap = n;
    writeStr(STORE_FPS, fpsCap);
    for (const b of document.querySelectorAll("[data-fps]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.fps) === fpsCap));
    }
  };
  const setMode = (m) => {
    mode.state = m;
    introEl.hidden = m !== "intro";
    pauseEl.hidden = m !== "paused";
    body.classList.toggle("driving", m === "driving");
    if (m === "driving") ensureAudio();
    else updateAudio(0, 0, false);
  };

  const goRoad = (road) => {
    writeStr("kashmir.road", road);
    location.href = road === "loop" ? "./loop-circuit.html" : "./minus-34.html";
  };

  document.getElementById("btnStart").onclick = () => setMode("driving");
  document.getElementById("btnResume").onclick = () => setMode("driving");
  document.getElementById("btnRestart").onclick = () => { resetCar(); setMode("driving"); };
  document.getElementById("btnPause").onclick = () => setMode(mode.state === "paused" ? "driving" : "paused");
  document.getElementById("btnCam").onclick = () => setCam(camMode === "cockpit" ? "chase" : "cockpit");
  document.getElementById("btnIntroCam").onclick = () => setCam(camMode === "cockpit" ? "chase" : "cockpit");
  document.getElementById("btnPauseCam").onclick = () => setCam(camMode === "cockpit" ? "chase" : "cockpit");
  document.getElementById("btnAudio").onclick = (e) => {
    audioEnabled = !audioEnabled;
    e.currentTarget.setAttribute("aria-pressed", String(audioEnabled));
    if (audioEnabled) ensureAudio();
    updateAudio(0, 0, audioEnabled && mode.state === "driving");
  };
  document.getElementById("btnIntroRoad").onclick = () => goRoad("winter");
  document.getElementById("btnGoWinter").onclick = () => goRoad("winter");
  document.getElementById("btnGoGulmarg").onclick = () => goRoad("gulmarg");
  for (const b of document.querySelectorAll("[data-fps]")) {
    b.onclick = () => setFps(Number(b.dataset.fps));
  }

  setCam(camMode);
  setFps(fpsCap);

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === "Escape") setMode(mode.state === "driving" ? "paused" : mode.state === "paused" ? "driving" : "intro");
    else if (e.code === "KeyC") setCam(camMode === "cockpit" ? "chase" : "cockpit");
    else if (e.code === "KeyR" && mode.state !== "intro") { resetCar(); setMode("driving"); }
    else if (e.code === "KeyM") document.getElementById("btnAudio").click();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll("#touch button[data-key]").forEach((btn) => {
    const code = btn.dataset.key;
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      btn.dataset.pid = String(e.pointerId);
      keys.add(code);
      btn.classList.add("down");
      ensureAudio();
    });
    const up = (e) => {
      if (btn.dataset.pid !== String(e.pointerId)) return;
      delete btn.dataset.pid;
      keys.delete(code);
      btn.classList.remove("down");
    };
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("lostpointercapture", up);
  });

  /* ── Battery-friendly Loop (sleeps between capped frames, stops when hidden) */
  let lastNow = performance.now();
  let hudTick = 0;
  let timer = null;
  let raf = null;

  const schedule = (delay) => {
    if (timer !== null || raf !== null) return;
    if (delay > 6) {
      timer = setTimeout(() => {
        timer = null;
        if (!document.hidden && raf === null) raf = requestAnimationFrame(frame);
      }, delay);
    } else {
      raf = requestAnimationFrame(frame);
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      updateAudio(0, 0, false);
      return;
    }
    lastNow = performance.now();
    schedule(0);
  });

  const frame = (now) => {
    raf = null;
    if (document.hidden) return;
    const frameStart = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;

    if (mode.state === "driving") {
      stepPhysics(dt);
      hudTick += dt;
      if (hudTick >= 0.065) { hudTick = 0; refreshHUD(); }
    }
    render(now);

    const targetGap = mode.state === "intro" ? 1000 / 24 : mode.state === "paused" ? 250 : 1000 / fpsCap;
    const spent = performance.now() - frameStart;
    schedule(Math.max(0, targetGap - spent - 2));
  };

  refreshHUD();
  raf = requestAnimationFrame(frame);
})();
