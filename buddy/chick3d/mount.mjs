import * as THREE from './three.module.js';
import { GLTFLoader } from './addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './addons/libs/meshopt_decoder.module.js';

// Drop-in Buddy-compatible 3D chick (rigged GLB, 24 bones) for the local mirror.
// Flight: setTravel(vx,vy) -> wing flapping + hop arc; land() -> settle.
// Speech: word()/setMouth() -> two-part beak opening; lookToward() -> head yaw/pitch.
export function mountBuddy(el, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 50);
  camera.position.set(0, 0.85, 3.4);
  camera.lookAt(0, 0.85, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x55607a, 2.2));
  const key = new THREE.DirectionalLight(0xfff4dd, 2.1); key.position.set(2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9dc4ff, 1.3); rim.position.set(-2, 2, -2); scene.add(rim);

  const bones = {}, baseRot = {};
  let model = null, base = null, active = true, raf = 0, disposed = false;
  let travel = 0, travelTarget = 0, lastTravel = 0;
  let hopUntil = 0, mouthOpen = 0, mouthUntil = 0;
  let lookX = 0, lookY = 0, targetLookX = 0, targetLookY = 0, lookHold = 0;
  let mouseX = 0, mouseY = 0;
  const onPointer = e => {
    const r = el.getBoundingClientRect();
    const cx = r.width ? r.left + r.width / 2 : innerWidth / 2;
    const cy = r.height ? r.top + r.height / 2 : innerHeight / 2;
    mouseX = Math.max(-1, Math.min(1, (e.clientX - cx) / (innerWidth * 0.45)));
    mouseY = Math.max(-1, Math.min(1, (e.clientY - cy) / (innerHeight * 0.45)));
  };
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('touchmove', e => { if (e.touches[0]) onPointer(e.touches[0]); }, { passive: true });
  let bit = null, bitUntil = 0, bitBeat = null, mood = 'idle';
  let spinUntil = 0, outfit = 'none', eyesShut = false, t0 = performance.now();

  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();
  const resize = () => {
    const w = el.clientWidth || 280, h = el.clientHeight || 280;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(el); resize();

  // Two-part beak (lower jaw) parented to headfront; bone world scale 0.01 => local units x100
  // local +X = world right, local +Y = world forward, local +Z = world up
  let jaw = null, mouthPivot = null;
  function buildBeak() {
    if (!bones.headfront || mouthPivot) return;
    mouthPivot = new THREE.Group();
    mouthPivot.position.set(-0.33, 13.67, 6.36);
    bones.headfront.add(mouthPivot);
    const interior = new THREE.Mesh(new THREE.SphereGeometry(3.0, 16, 12), new THREE.MeshStandardMaterial({ color: 0x5a0d07, roughness: 1 }));
    interior.scale.set(1.0, 0.22, 0.55); interior.position.set(0, -0.35, -1.9); mouthPivot.add(interior);
    jaw = new THREE.Mesh(new THREE.SphereGeometry(3.3, 18, 12), new THREE.MeshStandardMaterial({ color: 0xef8a2b, roughness: .75 }));
    jaw.scale.set(1.05, 0.30, 0.85); jaw.position.set(0, 0.85, -2.6); mouthPivot.add(jaw);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.8, 10), new THREE.MeshStandardMaterial({ color: 0xe67b22, roughness: .75 }));
    tip.rotation.x = -Math.PI / 2; tip.position.set(0, 0.8, -4.6); mouthPivot.add(tip);
  }

  (async () => {
    try {
      const res = await fetch('/pixel-plus/buddy/chick3d/chick-opt.glb');
      if (!res.ok) throw new Error('GLB HTTP ' + res.status);
      const buf = await res.arrayBuffer();
      const gltf = await new Promise((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.parse(buf, '', resolve, reject);
      });
      model = gltf.scene;
      model.traverse(o => {
        if (o.isBone) { bones[o.name] = o; baseRot[o.name] = o.quaternion.clone(); }
        if (o.isMesh) { o.frustumCulled = false; }
      });
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      base = new THREE.Vector3(-center.x, -box.min.y, -center.z);
      model.position.copy(base);
      scene.add(model);
      buildBeak();
      api.ready = Promise.resolve();
      if (active && !disposed) loop();
    } catch (e) { console.warn('chick3d:', e); api.ready = Promise.resolve(); }
  })();

  function bone(name, rx, ry, rz) {
    const b = bones[name]; if (!b) return;
    eTmp.set(rx, ry, rz, 'YXZ'); qTmp.setFromEuler(eTmp);
    b.quaternion.copy(baseRot[name]).multiply(qTmp);
  }

  function loop(now = performance.now()) {
    if (disposed) return;
    if (active) raf = requestAnimationFrame(loop);
    const t = now / 1000;
    const speed = Math.hypot(travel, travel * 0.8);
    travelTarget = Math.min(1, speed / 16);
    travel += (travelTarget - travel) * 0.18;
    if (now - lastTravel > 120) travelTarget = 0;
    const flying = travel > 0.08;
    const flap = flying ? Math.sin(t * 34) * travel : 0;

    // follow the mouse continuously, blended with site waypoint lookToward; negative X rotation = look UP
    const explicit = lookHold > now;
    const desiredX = explicit ? targetLookX * 0.6 + mouseX * 0.4 : mouseX;
    const desiredY = explicit ? targetLookY * 0.6 - mouseY * 0.4 : -mouseY;
    lookX += (desiredX - lookX) * 0.14;
    lookY += (desiredY - lookY) * 0.14;
    bone('neck', -lookY * 0.25 + (flying ? 0.05 * travel : 0), lookX * 0.28, 0);
    bone('Head', -lookY * 0.68 + (flying ? 0.1 * travel : 0), lookX * 0.85, -lookX * 0.05);

    // beak talks on each word + idle micro-motion
    const talking = now < mouthUntil;
    const open = talking ? mouthOpen : 0.04;
    if (mouthPivot) mouthPivot.rotation.x = open * 0.5;
    if (jaw) jaw.scale.z = 0.72 + open * 0.4;
    bone('headfront', (talking ? Math.sin(t * 20) * 0.04 : 0), lookX * 0.08, 0);

    // hop / flight arc + body tilt
    const hop = now < hopUntil ? Math.sin((1 - (hopUntil - now) / 520) * Math.PI) * 0.12 : 0;
    if (model && base) {
      model.position.set(base.x, base.y + hop + (flying ? flap * 0.045 : Math.sin(t * 2.1) * 0.01), base.z);
      model.rotation.x = flying ? (-0.14 * travel + flap * 0.04) : 0;
      model.rotation.z = Math.sin(t * 1.2) * 0.02 - lookX * 0.04 + Math.max(-0.25, Math.min(0.25, -travel * 0.06));
      model.rotation.y = flying ? Math.max(-0.3, Math.min(0.3, travel * 0.2)) : 0;
    }
    bone('Spine', Math.sin(t * 1.6) * 0.025 + (flying ? flap * 0.03 : 0), 0, Math.sin(t * 1.2) * 0.025);

    // wings (both arms) flap while travelling; idle/wave otherwise
    if (flying) {
      const fR = flap, fL = Math.sin(t * 34 - 0.25) * travel;
      bone('RightShoulder', fR * 0.08, 0, -0.18 - fR * 0.18);
      bone('RightArm', 0, -0.15 - fR * 0.12, -0.85 - fR * 0.72);
      bone('RightForeArm', 0, 0, -0.25 - fR * 0.42);
      bone('RightHand', 0, 0, -0.10 - fR * 0.25);
      bone('LeftShoulder', fL * 0.08, 0, 0.18 + fL * 0.18);
      bone('LeftArm', 0, 0.15 + fL * 0.12, 0.85 + fL * 0.72);
      bone('LeftForeArm', 0, 0, 0.25 + fL * 0.42);
      bone('LeftHand', 0, 0, 0.10 + fL * 0.25);
    } else if (bit && now < bitUntil) {
      const p = 1 - (bitUntil - now) / Math.max(1, bitUntil - (bit.start || now));
      const wave = Math.sin(p * Math.PI * 4) * 0.55 * Math.sin(p * Math.PI);
      bone('RightShoulder', 0, 0, -wave * 0.25); bone('RightArm', 0, 0, -0.75 - wave * 0.45); bone('RightForeArm', 0, 0, -wave * 0.6);
      bone('LeftShoulder', 0, 0, wave * 0.25);  bone('LeftArm', 0, 0, 0.75 + wave * 0.45);  bone('LeftForeArm', 0, 0, wave * 0.6);
    } else {
      bone('RightShoulder', 0, 0, 0); bone('LeftShoulder', 0, 0, 0);
      bone('RightArm', Math.sin(t * 1.4) * 0.04, 0, -0.06);
      bone('LeftArm', Math.sin(t * 1.4 + Math.PI) * 0.04, 0, 0.06);
      bone('RightForeArm', 0, 0, -0.05); bone('LeftForeArm', 0, 0, 0.05);
      bone('RightHand', 0, 0, 0); bone('LeftHand', 0, 0, 0);
    }
    if (model) renderer.render(scene, camera);
  }

  const api = {
    ready: null,
    setActive(v) { active = !!v; if (active && !raf && model) loop(); else if (!active && raf) { cancelAnimationFrame(raf); raf = 0; } },
    setMood(v) { mood = v || 'idle'; },
    poke() { api.hop(); },
    hop() { hopUntil = performance.now() + 520; if (active && !raf && model) loop(); },
    land() { travelTarget = 0; lastTravel = performance.now() - 1000; hopUntil = performance.now() + 220; },
    shutEyes(v) { eyesShut = !!v; },
    express(e, ms = 1200) { targetLookY = e === 'surprised' ? -0.5 : 0; lookHold = performance.now() + ms; },
    inhale() { mouthUntil = performance.now() + 180; mouthOpen = 0.35; },
    word() { mouthUntil = performance.now() + 170; mouthOpen = 0.65 + Math.random() * 0.35; },
    setMouth(v) { mouthUntil = performance.now() + 160; mouthOpen = Math.max(0, Math.min(1, v || 0)); },
    setTravel(vx = 0, vy = 0) {
      const s = Math.hypot(vx || 0, vy || 0);
      travel = Math.max(travel, Math.min(1, s / 16));
      travelTarget = Math.min(1, s / 16);
      lastTravel = performance.now();
      targetLookX = Math.max(-0.5, Math.min(0.5, (vx || 0) / 60));
    },
    lookToward(x = 0, y = 0, ms = 0) {
      targetLookX = Math.max(-1, Math.min(1, x));
      targetLookY = Math.max(-1, Math.min(1, -y)); // site y>0 means down
      lookHold = ms ? performance.now() + ms : 0;
    },
    perform(name, beatAt) {
      bit = { name, start: performance.now() };
      bitBeat = beatAt || null;
      bitUntil = performance.now() + (name === 'dance' ? 900 : 1000);
      if (name === 'dance' && beatAt) bitUntil = performance.now() + 400;
    },
    stopBit() { bit = null; bitUntil = 0; },
    get dancing() { return !!(bit && bit.name === 'dance' && performance.now() < bitUntil); },
    spin(o) { outfit = o || outfit; return 800; },
    get outfit() { return outfit; },
    setShape() {}, setChrome() {}, advance() {}, dress() {},
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', onPointer); renderer.dispose(); canvas.remove(); },
  };
  return api;
}

export default { mountBuddy };
