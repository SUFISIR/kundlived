/**
 * celestial.js — decorative hero 3D (2035 terminal, Phase B).
 *
 * Pure decoration: a gold sphere, stylised planets on orbital rings and
 * star particles. It shows NO planetary positions, coordinates or chart
 * data — every number on this site still comes from the ephemeris engine.
 *
 * Three.js (vendored, MIT, lib/three-0.188.0/) is dynamically imported
 * only when the hero stage first becomes visible, so non-hero visitors
 * and no-WebGL / reduced-motion visitors never pay for it; the static
 * mandala SVG inside #celestialStage is the fallback and stays visible
 * until the first frame renders. Animation pauses off-screen and when
 * the tab is hidden; everything is disposed on pagehide.
 */

const stage = document.getElementById("celestialStage");

function effectiveTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === "dark") return "dark";
  if (t === "paper" || t === "light") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext &&
      (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

if (stage && "IntersectionObserver" in window) {
  let started = false;
  const io = new IntersectionObserver((entries) => {
    if (!started && entries.some((e) => e.isIntersecting)) {
      started = true;
      io.disconnect();
      init().catch(() => { /* fallback mandala stays */ });
    }
  }, { rootMargin: "120px" });
  io.observe(stage);
}

async function init() {
  if (!webglAvailable()) return;
  const THREE = await import("three");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const small = Math.min(window.innerWidth, window.innerHeight) < 640;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 2.6, 9.5);
  camera.lookAt(0, 0, 0);

  const root = new THREE.Group();
  root.rotation.x = 0.42;
  scene.add(root);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9b35e, metalness: 0.85, roughness: 0.28,
    emissive: 0x6b4d12, emissiveIntensity: 0.55,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.85, 48, 32), goldMat);
  root.add(core);

  const ringMat = new THREE.LineBasicMaterial({ color: 0xd9b35e, transparent: true, opacity: 0.4 });
  const planetPalette = [0x72a9f7, 0xe45a64, 0xf0d48c, 0x9fd8c9, 0xc9a7eb, 0xf4f1e9];
  const orbits = [];
  const radii = [1.7, 2.25, 2.85, 3.45, 4.05];
  radii.forEach((r, i) => {
    const pts = [];
    for (let k = 0; k <= 96; k++) {
      const a = (k / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    const ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts), ringMat);
    root.add(ring);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.13 + i * 0.035, 24, 18),
      new THREE.MeshStandardMaterial({
        color: planetPalette[i % planetPalette.length],
        metalness: 0.35, roughness: 0.45,
      }));
    root.add(planet);
    orbits.push({ planet, r, speed: 0.55 / (i + 1.4), phase: i * 1.7 });
  });

  // Star particles (fewer on small screens).
  const count = small ? 350 : 900;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 5.5 + Math.random() * 6;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xf4f1e9, size: 0.045, transparent: true, opacity: 0.85,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const goldLight = new THREE.PointLight(0xf0d48c, 60, 0, 1.8);
  goldLight.position.set(3.5, 3, 4);
  scene.add(goldLight);
  const blueLight = new THREE.PointLight(0x72a9f7, 42, 0, 1.8);
  blueLight.position.set(-4, -2, 3);
  scene.add(blueLight);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));

  function applyTheme() {
    const dark = effectiveTheme() === "dark";
    starMat.color.set(dark ? 0xf4f1e9 : 0x365c96);
    starMat.opacity = dark ? 0.85 : 0.5;
    ringMat.color.set(dark ? 0xd9b35e : 0xb78a32);
    goldMat.color.set(dark ? 0xd9b35e : 0xc79a3f);
  }
  applyTheme();
  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement,
    { attributes: true, attributeFilter: ["data-theme"] });
  const schemeMq = window.matchMedia("(prefers-color-scheme: dark)");
  schemeMq.addEventListener?.("change", applyTheme);

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  stage.appendChild(renderer.domElement);
  stage.classList.add("is-live");

  let raf = 0, running = false, visible = true, t0 = performance.now();
  function frame(now) {
    const t = (now - t0) / 1000;
    root.rotation.y = t * 0.07;
    core.rotation.y = t * 0.12;
    for (const o of orbits) {
      const a = o.phase + t * o.speed;
      o.planet.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r);
    }
    stars.rotation.y = t * 0.008;
    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }
  function play() {
    if (running || reduced.matches || !visible || document.hidden) return;
    running = true;
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    running = false;
    cancelAnimationFrame(raf);
  }

  if (reduced.matches) {
    // One static frame, no animation loop.
    frame(performance.now());
  } else {
    play();
  }
  const visIo = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible) play(); else pause();
  });
  visIo.observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause(); else play();
  });
  reduced.addEventListener?.("change", () => {
    if (reduced.matches) { pause(); frame(performance.now()); } else play();
  });
  const ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(stage);
  else window.addEventListener("resize", resize);

  window.addEventListener("pagehide", () => {
    pause();
    visIo.disconnect();
    themeObserver.disconnect();
    schemeMq.removeEventListener?.("change", applyTheme);
    if (ro) ro.disconnect();
    scene.traverse((obj) => {
      obj.geometry?.dispose?.();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose?.());
      else m?.dispose?.();
    });
    renderer.dispose();
    renderer.domElement.remove();
    stage.classList.remove("is-live");
  }, { once: true });
}
