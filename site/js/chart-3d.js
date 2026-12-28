/**
 * chart-3d.js — results dashboard 2D/3D switch (2035 terminal, Phase D).
 *
 * The 3D view is a zodiac ring whose planet markers sit at the ACTUAL
 * calculated sidereal longitudes from the engine result, read from the
 * frozen read-only snapshot app.js publishes as window.__kvChartSnapshot
 * (lagna + grahas: name/abbr/abs/sign/degree/retrograde). No coordinate
 * here is decorative or invented: marker angle = abs degrees, and the
 * marker list under the stage prints the same longitudes as the graha
 * table. The hero scene (celestial.js) remains the only decorative 3D.
 *
 * Three.js (vendored, MIT, lib/three-0.188.0/) is dynamically imported
 * only when the visitor first chooses 3D. WebGL unavailable or
 * prefers-reduced-motion keeps the 2D chart with an explanatory note.
 * Rendering is on-demand (drag / zoom / resize / theme change) — there
 * is no animation loop. Everything is disposed when switching back to
 * 2D and on pagehide. All DOM text is set via textContent (no innerHTML
 * with chart data), so the module is XSS-safe by construction.
 */

const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
  "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
// Marker colours per graha (same family as the ACG map sets in app.js).
const COLORS = {
  Sun: 0xc8921b, Moon: 0x5b6b9a, Mars: 0xb3261e, Mercury: 0x2f7d4a,
  Jupiter: 0xd2751a, Venus: 0xc2578a, Saturn: 0x5f6b80,
  Rahu: 0x7b4fd1, Ketu: 0x8a6d3b,
};
const RING_R = 3.2; // marker radius in scene units

const btn2d = document.getElementById("chartDim2d");
const btn3d = document.getElementById("chartDim3d");
const wrap = document.getElementById("chart3dWrap");
const stage = document.getElementById("chart3dStage");
const note = document.getElementById("chart3dNote");
const list = document.getElementById("chart3dList");
const holder = document.getElementById("chartHolder");

if (btn2d && btn3d && wrap && stage && holder) {
  let mode = "2d";
  let scene = null; // live Three.js handles, null when disposed
  let building = false;

  const reducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const effectiveDark = () => {
    const t = document.documentElement.dataset.theme;
    if (t === "dark") return true;
    if (t === "paper" || t === "light") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  };
  function webglAvailable() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext &&
        (c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      return false;
    }
  }
  const fmtDeg = (d) => {
    const deg = Math.floor(d);
    const min = Math.floor((d - deg) * 60);
    return `${deg}°${String(min).padStart(2, "0")}′`;
  };

  function setPressed() {
    btn2d.setAttribute("aria-pressed", mode === "2d" ? "true" : "false");
    btn3d.setAttribute("aria-pressed", mode === "3d" ? "true" : "false");
  }

  function show2d(message) {
    mode = "2d";
    setPressed();
    disposeScene();
    wrap.hidden = true;
    holder.hidden = false;
    if (message !== undefined) note.textContent = message;
  }

  async function show3d() {
    const snap = window.__kvChartSnapshot;
    if (!snap) {
      show2d("3D needs a calculated chart first — generate your kundli above.");
      return;
    }
    if (reducedMotion()) {
      show2d("3D is off while reduced motion is preferred — the 2D chart shows the same positions.");
      return;
    }
    if (!webglAvailable()) {
      show2d("WebGL is unavailable in this browser, so the chart stays in 2D — the same positions are in the table below.");
      return;
    }
    if (building) return;
    building = true;
    note.textContent = "Loading 3D…";
    try {
      const THREE = await import("three");
      // The visitor may have switched back (or a new chart may have
      // landed) while Three.js downloaded; honour the latest state.
      if (mode !== "3d-pending") return;
      buildScene(THREE, snap);
      mode = "3d";
      setPressed();
      holder.hidden = true;
      wrap.hidden = false;
      note.textContent = "";
      resize();
      render();
    } catch {
      show2d("The 3D view could not load, so the chart stays in 2D — the same positions are in the table below.");
    } finally {
      building = false;
    }
  }

  btn2d.addEventListener("click", () => show2d(""));
  btn3d.addEventListener("click", () => {
    if (mode === "3d") return;
    mode = "3d-pending";
    show3d();
  });

  // A fresh calculation while 3D is open rebuilds the ring from the new
  // snapshot; a cleared snapshot (sample fallback) returns to 2D.
  window.addEventListener("kv:chart", () => {
    if (mode !== "3d") return;
    if (!window.__kvChartSnapshot) {
      show2d("3D needs a calculated chart first — generate your kundli above.");
      return;
    }
    mode = "3d-pending";
    disposeScene();
    show3d();
  });

  /* ---------- scene construction (positions = engine longitudes) --- */

  // Longitude -> ring position. 0° Aries sits on +X; increasing sidereal
  // longitude runs counter-clockwise seen from above (+Y).
  const posAt = (abs, r, y = 0) => {
    const a = (abs * Math.PI) / 180;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  };

  function textSprite(THREE, text, { size = 44, color = "#172033", weight = 600, height = 0.42 } = {}) {
    const pad = 10;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
    c.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
    c.height = size + pad * 2;
    const g = c.getContext("2d");
    g.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = color;
    g.fillText(text, c.width / 2, c.height / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    const h = height;
    spr.scale.set(h * (c.width / c.height), h, 1);
    return spr;
  }

  function buildScene(THREE, snap) {
    disposeScene();
    const dark = effectiveDark();
    const ink = dark ? "#F4F1E9" : "#172033";
    const muted = dark ? "#B9C0D4" : "#596273";
    const gold = dark ? 0xdfbd72 : 0xb78a32;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const sceneObj = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const root = new THREE.Group();
    sceneObj.add(root);

    // Sign segments: alternating translucent wedges, 30° each, starting
    // at 0° Aries. RingGeometry theta runs counter-clockwise in XY; the
    // mesh is laid flat (rotateX -90°) so theta matches posAt().
    for (let s = 0; s < 12; s++) {
      const isLagnaSign = s === snap.lagna.sign;
      const geo = new THREE.RingGeometry(
        RING_R - 0.55, RING_R + 0.55, 24, 1,
        (s * Math.PI) / 6, Math.PI / 6);
      const mat = new THREE.MeshBasicMaterial({
        color: isLagnaSign ? gold : (dark ? 0x365c96 : 0x365c96),
        transparent: true,
        opacity: isLagnaSign ? 0.34 : (s % 2 ? 0.10 : 0.18),
        side: THREE.DoubleSide, depthWrite: false,
      });
      const wedge = new THREE.Mesh(geo, mat);
      wedge.rotation.x = -Math.PI / 2;
      root.add(wedge);

      // Spoke at each sign boundary + sign label at mid-sign.
      const [x1, , z1] = posAt(s * 30, RING_R - 0.55);
      const [x2, , z2] = posAt(s * 30, RING_R + 0.55);
      const spoke = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x1, 0.01, z1), new THREE.Vector3(x2, 0.01, z2)]),
        new THREE.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.55 }));
      root.add(spoke);
      const label = textSprite(THREE, `${GLYPHS[s]} ${SIGNS[s]}`,
        { size: 40, height: 0.36, color: isLagnaSign ? (dark ? "#DFBD72" : "#8A6414") : muted });
      const [lx, , lz] = posAt(s * 30 + 15, RING_R + 0.95, 0.02);
      label.position.set(lx, 0.02, lz);
      root.add(label);
    }

    // Inner/outer ring outlines.
    for (const r of [RING_R - 0.55, RING_R + 0.55]) {
      const pts = [];
      for (let k = 0; k <= 144; k++) {
        const [x, , z] = posAt((k / 144) * 360, r, 0.01);
        pts.push(new THREE.Vector3(x, 0.01, z));
      }
      root.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.7 })));
    }

    // Lagna: gold marker, spoke to centre, label.
    const lag = snap.lagna;
    const lagMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 24, 18),
      new THREE.MeshStandardMaterial({
        color: gold, metalness: 0.85, roughness: 0.25,
        emissive: dark ? 0x6b4d12 : 0x8a6414, emissiveIntensity: 0.7,
      }));
    lagMarker.position.set(...posAt(lag.abs, RING_R, 0.16));
    root.add(lagMarker);
    const [ax, , az] = posAt(lag.abs, RING_R - 0.55);
    root.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(ax, 0.02, az)]),
      new THREE.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.9 })));
    const lagLabel = textSprite(THREE, `As Lagna ${fmtDeg(lag.degree)}`,
      { size: 42, color: dark ? "#DFBD72" : "#8A6414", weight: 700 });
    lagLabel.position.set(...posAt(lag.abs, RING_R, 0.62));
    root.add(lagLabel);

    // Graha markers at their calculated sidereal longitudes. Markers
    // sharing a sign stack slightly in height so none hides another;
    // the angle (the longitude) is never moved.
    const perSign = new Map();
    const markers = [];
    for (const g of snap.grahas) {
      const stack = perSign.get(g.sign) || 0;
      perSign.set(g.sign, stack + 1);
      const y = 0.16 + stack * 0.34;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 24, 18),
        new THREE.MeshStandardMaterial({
          color: COLORS[g.name] ?? 0x888888, metalness: 0.35, roughness: 0.4,
        }));
      marker.position.set(...posAt(g.abs, RING_R, y));
      root.add(marker);
      const label = textSprite(THREE,
        `${g.abbr}${g.retrograde ? " (R)" : ""} ${fmtDeg(g.degree)}`,
        { size: 40, color: ink, weight: 700 });
      label.position.set(...posAt(g.abs, RING_R + 0.12, y + 0.46));
      root.add(label);
      markers.push(Object.freeze({
        name: g.name, abbr: g.abbr, abs: g.abs, sign: g.sign,
        degree: g.degree, retrograde: g.retrograde,
      }));
    }

    sceneObj.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.PointLight(0xf0d48c, 40, 0, 1.8);
    key.position.set(4, 6, 4);
    sceneObj.add(key);

    stage.replaceChildren(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    scene = {
      THREE, renderer, sceneObj, camera, root,
      rotY: 0.6, tilt: 0.85, dist: 10.8,
      markers: Object.freeze(markers),
      lagnaAbs: lag.abs,
    };
    // Test/verification hook: the exact longitudes the markers encode.
    window.__kvChart3d = Object.freeze({
      lagnaAbs: lag.abs, markers: scene.markers,
    });

    // Accessible summary + printed marker list (same numbers as table).
    const summary = [`Lagna ${SIGNS[lag.sign]} ${fmtDeg(lag.degree)}`]
      .concat(snap.grahas.map((g) =>
        `${g.name} ${SIGNS[g.sign]} ${fmtDeg(g.degree)}${g.retrograde ? " retrograde" : ""}`))
      .join(", ");
    stage.setAttribute("aria-label",
      `3D zodiac ring (${snap.ayanamsaName} sidereal longitudes): ${summary}. ` +
      "Drag to rotate, or focus here and use arrow keys; zoom and reset buttons follow.");
    list.replaceChildren();
    const addItem = (text) => {
      const li = document.createElement("li");
      li.textContent = text;
      list.appendChild(li);
    };
    addItem(`As Lagna — ${SIGNS[lag.sign]} ${fmtDeg(lag.degree)} (${lag.abs.toFixed(4)}°)`);
    for (const g of snap.grahas) {
      addItem(`${g.abbr} ${g.name}${g.retrograde ? " (R)" : ""} — ${SIGNS[g.sign]} ${fmtDeg(g.degree)} (${g.abs.toFixed(4)}°)`);
    }
    applyCamera();
  }

  function applyCamera() {
    if (!scene) return;
    scene.root.rotation.y = scene.rotY;
    scene.camera.position.set(0, Math.sin(scene.tilt) * scene.dist,
      Math.cos(scene.tilt) * scene.dist);
    scene.camera.lookAt(0, 0, 0);
  }
  function render() {
    if (!scene) return;
    applyCamera();
    scene.renderer.render(scene.sceneObj, scene.camera);
  }
  function resize() {
    if (!scene) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    scene.renderer.setSize(w, h, false);
    scene.camera.aspect = w / h;
    scene.camera.updateProjectionMatrix();
    render();
  }
  function disposeScene() {
    if (!scene) return;
    scene.sceneObj.traverse((obj) => {
      obj.geometry?.dispose?.();
      const m = obj.material;
      const mats = Array.isArray(m) ? m : (m ? [m] : []);
      for (const mat of mats) { mat.map?.dispose?.(); mat.dispose?.(); }
    });
    scene.renderer.dispose();
    scene.renderer.domElement.remove();
    scene = null;
    window.__kvChart3d = null;
  }

  /* ---------- interaction: drag, keyboard, zoom, reset -------------- */
  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (!scene) return;
    drag = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture?.(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!scene || !drag) return;
    scene.rotY += (e.clientX - drag.x) * 0.008;
    scene.tilt = Math.min(1.35, Math.max(0.25,
      scene.tilt + (e.clientY - drag.y) * 0.005));
    drag = { x: e.clientX, y: e.clientY };
    render();
  });
  const endDrag = () => { drag = null; };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  stage.addEventListener("keydown", (e) => {
    if (!scene) return;
    const step = 0.12;
    if (e.key === "ArrowLeft") scene.rotY -= step;
    else if (e.key === "ArrowRight") scene.rotY += step;
    else if (e.key === "ArrowUp") scene.tilt = Math.min(1.35, scene.tilt + 0.06);
    else if (e.key === "ArrowDown") scene.tilt = Math.max(0.25, scene.tilt - 0.06);
    else if (e.key === "+" || e.key === "=") zoom(0.85);
    else if (e.key === "-") zoom(1.18);
    else return;
    e.preventDefault();
    render();
  });

  function zoom(factor) {
    if (!scene) return;
    scene.dist = Math.min(16, Math.max(6.5, scene.dist * factor));
    render();
  }
  document.getElementById("chart3dZoomIn")
    ?.addEventListener("click", () => zoom(0.85));
  document.getElementById("chart3dZoomOut")
    ?.addEventListener("click", () => zoom(1.18));
  document.getElementById("chart3dReset")?.addEventListener("click", () => {
    if (!scene) return;
    scene.rotY = 0.6; scene.tilt = 0.85; scene.dist = 10.8;
    render();
  });

  // Theme change while 3D is open: rebuild with the new palette.
  new MutationObserver(() => {
    if (mode !== "3d" || !window.__kvChartSnapshot) return;
    mode = "3d-pending";
    disposeScene();
    show3d();
  }).observe(document.documentElement,
    { attributes: true, attributeFilter: ["data-theme"] });

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => { if (mode === "3d") resize(); }).observe(stage);
  } else {
    window.addEventListener("resize", () => { if (mode === "3d") resize(); });
  }
  window.addEventListener("pagehide", disposeScene);
  setPressed();
}
