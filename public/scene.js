// The 3D: one two-sided plate (blue / red), thrown like a coin, and the barbell that tips.
import * as T from './vendor/three.js';
import { play } from './sound.js';

const RED = '#D01530', BLUE = '#1660C9', STEEL = '#AEB6BD', FONT = '"Gym Display", Impact, sans-serif';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const V = (x, y, z) => new T.Vector3(x, y, z), AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);

export async function makeScene(canvas) {
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 2), slow = 0; gl.setPixelRatio(ratio); gl.toneMapping = T.NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 60), look = V(0, 0, 0);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose();
  const sun = new T.DirectionalLight('#fff4e8', 1.9); sun.position.set(-3.2, 8, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 24 }); scene.add(sun, sun.target);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .42 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  await Promise.race([document.fonts.load('900 80px "Gym Display"'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

  // ---------- a plate ----------
  const R = 1.5, H = .2;
  const profile = [[.2, .2], [.33, .2], [.36, .17], [.52, .165], [.56, .1], [1.0, .1], [1.05, .165], [1.42, .165], [1.47, .14], [1.5, .1], [1.5, .035]].map(([x, y]) => new T.Vector2(x, y));
  const face = new T.LatheGeometry(profile.reverse(), 96); // outside in, so the faces point up
  { const p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getX(i) / (2 * R), .5 - p.getZ(i) / (2 * R)); }
  const band = new T.CylinderGeometry(1.485, 1.485, .072, 96, 1, true), hub = new T.LatheGeometry([[.19, 0], [.19, .215], [.3, .215], [.32, .2], [.34, .165]].reverse().map(([x, y]) => new T.Vector2(x, y)), 64);
  const rubber = new T.MeshStandardMaterial({ color: '#17191C', roughness: .9 }), steel = new T.MeshStandardMaterial({ color: '#D5DADF', roughness: .28, metalness: 1 });

  function arc(g, text, r, mid, size, flip) {
    g.font = `900 ${size}px ${FONT}`; const gap = size * .06, w = [...text].map(c => g.measureText(c).width + gap), all = w.reduce((a, b) => a + b, 0); let a = mid + (flip ? 1 : -1) * all / 2 / r;
    [...text].forEach((c, i) => { const d = w[i] / 2 / r; a += flip ? -d : d; g.save(); g.translate(512 + Math.cos(a) * r, 512 + Math.sin(a) * r); g.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2)); g.fillText(c, 0, 0); g.restore(); a += flip ? -d : d; });
  }
  function skin(color, word, { ink = '#fff', big, engraved } = {}) {
    const draw = (bg, fg, bump) => {
      const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!bump) { g.globalAlpha = .05; for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); } g.globalAlpha = 1; }
      g.fillStyle = fg; arc(g, engraved || 'GYM LAB', 421, -Math.PI / 2, 104); arc(g, word, 421, Math.PI / 2, 104, true);
      const n = big ?? word.match(/\d+/)?.[0];
      if (n) { g.font = `900 ${n.length > 1 ? 170 : 215}px ${FONT}`; g.fillText(n, 246, 520); g.fillText(n, 778, 520); }
      const t = new T.CanvasTexture(c); t.anisotropy = 8; if (!bump) t.colorSpace = T.SRGBColorSpace; return t;
    };
    return new T.MeshStandardMaterial({ map: draw(color, ink), bumpMap: draw('#808080', engraved ? '#101010' : '#fff', true), bumpScale: engraved ? 3 : 2.2, roughness: engraved ? .42 : .46, metalness: engraved ? .8 : 0 });
  }
  function plate(matBlue, matRed) { // blue up at rest; turn it over around x for red
    const p = new T.Group(), a = new T.Mesh(face, matBlue), b = new T.Mesh(face, matRed), c = new T.Mesh(band, rubber), h1 = new T.Mesh(hub, steel), h2 = new T.Mesh(hub, steel);
    b.rotation.x = h2.rotation.x = Math.PI; p.add(a, b, c, h1, h2); p.traverse(m => { m.castShadow = m.receiveShadow = true; }); return p;
  }
  let words = ['2 MIN', '3 MIN'], skins = [skin(BLUE, words[0]), skin(RED, words[1])];
  function setWords(w, big = []) { if (w + '' === words + '') return; words = w; skins.forEach(m => { m.map.dispose(); m.bumpMap.dispose(); m.dispose(); }); skins = [skin(BLUE, w[0], { big: big[0] }), skin(RED, w[1], { big: big[1] })]; stack.forEach(p => { p.children[0].material = skins[0]; p.children[1].material = skins[1]; }); }

  // ---------- running things ----------
  const jobs = new Set(); let last = 0, awake = false, shake = 0, mode = '';
  const sharp = Math.min(devicePixelRatio, 3); let crisp = false;
  const wake = () => { if (!awake && !document.hidden) { if (crisp) { crisp = false; gl.setPixelRatio(ratio); } awake = true; last = 0; requestAnimationFrame(frame); } };
  function frame(now) {
    const dt = last ? Math.min(.1, (now - last) / 1000) : .016; last = now;
    // A phone that can't keep up gets a softer picture, so the timing stays right.
    // Low Power Mode on iPhones draws 30 times a second on purpose, so only slower than that counts.
    slow = Math.max(0, slow + (dt > .045 ? 1 : -1)); if (slow > 18 && ratio > .7) { slow = 0; ratio = ratio > 1.4 ? 1.3 : ratio > 1 ? 1 : .7; gl.setPixelRatio(ratio); sun.shadow.mapSize.setScalar(ratio > 1 ? 1024 : 512); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    for (const j of [...jobs]) j(dt);
    shake = Math.max(0, shake - dt * 3.2); const s = shake * shake * .16;
    cam.position.copy(eye).add(V((Math.random() - .5) * s, (Math.random() - .5) * s, 0)); cam.lookAt(look); gl.render(scene, cam);
    if (jobs.size || shake > 0) return requestAnimationFrame(frame);
    awake = false; if (sharp > ratio) { gl.setPixelRatio(sharp); gl.render(scene, cam); crisp = true; } // standing still: one last picture at full sharpness
  }
  document.addEventListener('visibilitychange', wake);
  const run = (secs, fn) => new Promise(done => { let t = 0; const j = dt => { t += dt; const k = Math.min(1, t / secs); fn(k, t); if (k === 1) { jobs.delete(j); done(); } }; jobs.add(j); wake(); });
  const wait = s => run(s, () => {});
  const eye = V(0, 9, 6);
  let shot = { eye: V(0, 9, 6), look: V(0, 0, 0) };
  // The canvas covers the whole screen. The page says where the action should sit, and the camera follows that box.
  let box = null;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const size = gl.getSize(new T.Vector2()); if (size.x !== w || size.y !== h) gl.setSize(w, h, false);
    const b = box?.isConnected ? box.getBoundingClientRect() : { left: 0, top: 0, width: w, height: h }, bh = Math.max(120, b.height), bw = Math.max(120, b.width);
    cam.aspect = w / h; cam.fov = 2 * Math.atan(Math.tan(16 * Math.PI / 180) * Math.max(1, .98 * bh / bw) * h / bh) * 180 / Math.PI;
    cam.setViewOffset(w, h, w / 2 - (b.left + bw / 2), h / 2 - (b.top + bh / 2), w, h); wake();
  }
  new ResizeObserver(resize).observe(canvas); addEventListener('scroll', resize, { passive: true }); resize();
  let camJob; function aim(e, l, secs = .9) {
    shot = { eye: V(...e), look: V(...l) }; jobs.delete(camJob); if (still.matches || !secs) { eye.copy(shot.eye); look.copy(shot.look); return wake(); }
    const a = eye.clone(), b = look.clone(); let t = 0; camJob = dt => { t += dt / secs; const k = ease(Math.min(1, t)); eye.lerpVectors(a, shot.eye, k); look.lerpVectors(b, shot.look, k); if (t >= 1) jobs.delete(camJob); }; jobs.add(camJob); wake();
  }

  // ---------- dust ----------
  const dustPos = new Float32Array(120 * 3), dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
  const dustMat = new T.PointsMaterial({ color: '#fff', size: .05, transparent: true, opacity: 0, depthWrite: false }), dust = new T.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);
  function puff(x, z, size) {
    const v = Array.from({ length: 120 }, () => { const a = Math.random() * 7, s = .5 + Math.random() * 2; return [Math.cos(a), Math.random() * .9, Math.sin(a), s]; });
    run(.9, k => { v.forEach(([a, b, c, s], i) => { const r = R * size + s * size * (1 - (1 - k) ** 3); dustPos.set([x + a * r, b * size * Math.sin(k * 2.6) * .7, z + c * r], i * 3); }); dustGeo.attributes.position.needsUpdate = true; dustMat.opacity = .55 * (1 - k); });
  }

  // ---------- the throw ----------
  let stack = [], spinJob, hold = { y: 0 };
  // Where 1 to 12 plates land. Up to four get room for a name under each one, more go in two tight rows above a list.
  const plan = n => n < 2 ? { c: 1, z: 1, dx: 4.2, dz: 4.2, up: 0 } : n < 5 ? { c: 2, z: .64, dx: 2.05, dz: 3.07, up: .42 } : { c: Math.ceil(n / 2), z: .5, dx: 1.62, dz: 1.64, up: 0 };
  function spots(n) { const { c, z, dx, dz, up } = plan(n), rows = Math.ceil(n / c); return Array.from({ length: n }, (_, i) => { const row = Math.floor(i / c), k = Math.min(c, n - row * c); return [(i % c - (k - 1) / 2) * dx, (row - (rows - 1) / 2) * dz - up, z]; }); }
  function fit(secs = .8) { // stand far enough back to see every plate in the box
    const n = stack.length, b = box?.isConnected ? box.getBoundingClientRect() : { width: 1, height: 1 }, { c, dx, dz } = plan(n), w = c * dx + .1, h = Math.ceil(n / c) * dz + .15, k = 2 * Math.tan(16 * Math.PI / 180), tall = b.height / b.width;
    const d = Math.max(w / (k * Math.max(.98, 1 / tall)), h / (k * Math.max(1, .98 * tall))); aim([0, d * .97, d * .24], [0, 0, 0], secs);
  }
  const pose = (p, pos, tilt, yaw, side) => { p.position.copy(pos); p.quaternion.setFromAxisAngle(AY, yaw).multiply(new T.Quaternion().setFromAxisAngle(AX, tilt)).multiply(new T.Quaternion().setFromAxisAngle(AX, side ? Math.PI : 0)); };
  function clear() { jobs.delete(spinJob); stack.forEach(p => scene.remove(p)); stack = []; if (bar) { scene.remove(bar.root); bar = null; } }
  function deck(n) { // plates standing ready in the hand
    if (mode === 'deck' && stack.length === n) return; mode = 'deck'; clear(); const s = spots(n)[0][2] * (n > 1 ? 1.35 : 1), gapBack = Math.min(1, 3 / Math.max(1, n - 1)); hold = { y: 0 };
    stack = Array.from({ length: n }, () => { const p = plate(...skins); p.scale.setScalar(s); scene.add(p); return p; }); aim([0, 6.6, 7.4], [0, .55, .1]);
    let t = 0; spinJob = dt => { t += dt; stack.forEach((p, i) => { p.position.set((i - (n - 1) / 2) * .16 * gapBack, 1.15 * s + .35 + hold.y + (still.matches ? 0 : Math.sin(t * 1.6) * .04), .5 - i * .42 * s * gapBack); p.quaternion.setFromAxisAngle(AX, 1.05 - hold.y * .25).multiply(new T.Quaternion().setFromAxisAngle(AZ, still.matches ? 0 : Math.sin(t * .8) * .05)); }); };
    if (still.matches) { spinJob(0); wake(); } else { jobs.add(spinJob); wake(); }
  }
  function solo(e = [0, 2.3, 7.4], l = [0, 1.42, 0]) { // one plate standing on edge, turning so both colours show
    if (mode === 'solo') { aim(e, l); return; } mode = 'solo'; clear(); const p = plate(...skins); scene.add(p); stack = [p]; aim(e, l);
    let t = .5, fall = still.matches || solo.done ? 1 : 0; const place = () => { const b = fall < .45 ? 7 * (1 - (fall / .45) ** 2) : fall < .8 ? .42 * 4 * ((fall - .45) / .35) * (1 - (fall - .45) / .35) : 0; p.position.set(0, R + b, 0); p.quaternion.setFromAxisAngle(AY, t - .42 * Math.sin(2 * t)).multiply(new T.Quaternion().setFromAxisAngle(AX, Math.PI / 2)); };
    spinJob = dt => { const was = fall; fall = Math.min(1, fall + dt / .95); if (was < .45 && fall >= .45) { shake = .75; puff(0, .1, .7); play('thud', .9); } t += dt * (.7 + push); push *= .96; place(); }; solo.done = true; let push = 0; api.push = v => { push = clamp(push + v, -14, 14); }; place(); if (!still.matches) jobs.add(spinJob); wake();
  }
  async function toss(sides, power = 1) {
    jobs.delete(spinJob); const n = sides.length, at = spots(n); mode = 'floor'; if (stack.length !== n) { mode = ''; deck(n); jobs.delete(spinJob); mode = 'floor'; }
    fit();
    if (still.matches) { stack.forEach((p, i) => { p.scale.setScalar(at[i][2]); pose(p, V(at[i][0], H * at[i][2], at[i][1]), 0, 0, sides[i]); }); play('thud', 1); wake(); return; }
    play('whoosh', power);
    await Promise.all(stack.map(async (p, i) => {
      const [x, z, s] = at[i], from = p.position.clone(), s0 = p.scale.x, yaw = (Math.random() - .5) * .5, up = 3 + power * 1.7 + Math.random() * .5, air = .62 + power * .3 + i * Math.min(.13, .7 / n), turns = Math.PI * 2 * Math.round(1 + power * 1.6 + Math.random()), end = V(x, H * s, z);
      const spin = turns + (sides[i] ? Math.PI : 0) - 1.05;
      await run(air, k => { p.scale.setScalar(s0 + (s - s0) * k); p.position.lerpVectors(from, end, k); p.position.y = from.y * (1 - k) + H * s * k + up * 4 * k * (1 - k); p.quaternion.setFromAxisAngle(AY, yaw * k).multiply(new T.Quaternion().setFromAxisAngle(AX, 1.05 + spin * k)); });
      const hit = f => { play('thud', f * (s + .35)); shake = Math.max(shake, f * (.55 + s * .45)); try { navigator.vibrate?.(Math.round(f * 55)); } catch { /* not allowed */ } puff(x, z, s * (.6 + f * .4)); };
      hit(1); const a0 = Math.random() * 6;
      // One low bounce, then it rattles flat like a dropped coin: faster and lower until it stops.
      await run(.3, k => { const h = .5 * 4 * k * (1 - k), tilt = .34 * k; const w = V(Math.cos(a0), 0, Math.sin(a0)); p.position.y = (H + h) * s + R * s * Math.sin(tilt); p.quaternion.setFromAxisAngle(w, tilt).multiply(new T.Quaternion().setFromAxisAngle(AY, yaw)).multiply(new T.Quaternion().setFromAxisAngle(AX, sides[i] ? Math.PI : 0)); });
      hit(.45); let a = a0, beat = 0;
      await run(.85, k => { const tilt = .34 * (1 - k) ** 1.6; a += .016 * 9 / Math.sqrt(tilt + .02); const w = V(Math.cos(a), 0, Math.sin(a)); p.position.y = H * s + R * s * Math.sin(tilt); p.quaternion.setFromAxisAngle(w, tilt).multiply(new T.Quaternion().setFromAxisAngle(AY, yaw)).multiply(new T.Quaternion().setFromAxisAngle(AX, sides[i] ? Math.PI : 0)); if (Math.floor(a / 3.14) !== beat) { beat = Math.floor(a / 3.14); play('rattle', (1 - k) * .5 * s); } });
      pose(p, end, 0, yaw, sides[i]); wake();
    }));
  }

  // ---------- the barbell ----------
  let bar = null;
  function barbell() {
    mode = 'bar'; clear(); const root = new T.Group(), arm = new T.Group(); arm.position.y = 2.1;
    const cyl = (r, l, m) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, l, 32), m); c.rotation.z = Math.PI / 2; c.castShadow = true; return c; };
    arm.add(cyl(.055, 5.7, steel)); for (const d of [-1, 1]) { const sl = cyl(.105, 2.15, steel); sl.position.x = d * 1.78; const co = cyl(.2, .1, steel); co.position.x = d * .68; arm.add(sl, co); }
    const post = new T.Mesh(new T.CylinderGeometry(.09, .42, 2, 4, 1), rubber); post.position.y = 1; post.rotation.y = Math.PI / 4; const foot = new T.Mesh(new T.BoxGeometry(1.7, .12, 1.5), rubber); foot.position.y = .06; const cap = cyl(.17, .3, steel); cap.rotation.set(Math.PI / 2, 0, 0); cap.position.y = 2.1;
    [post, foot, cap].forEach(m => { m.castShadow = m.receiveShadow = true; }); root.add(arm, post, foot, cap); scene.add(root);
    bar = { root, arm, used: [0, 0] }; aim([0, 3.3, 9.6], [0, 1.72, 0]); wake();
  }
  // One plate for one exercise, on the side that did better. A thicker plate is a bigger difference. The bar leans as it fills.
  async function load(side, thick, lean, secs = .34) {
    const d = side ? 1 : -1, b = bar, x = d * (.78 + b.used[side] + thick / 2), p = plate(skins[side], skins[side]), a0 = b.arm.rotation.z; b.used[side] += thick;
    p.scale.set(.74, thick / (2 * H) * .97, .74); p.rotation.z = -d * Math.PI / 2; p.rotation.order = 'ZYX'; b.arm.add(p); p.position.x = x;
    if (still.matches) { b.arm.rotation.z = -lean; return wake(); }
    await run(secs, k => { p.position.x = x + d * 2.6 * (1 - k) ** 2; p.position.y = (1 - k) ** 2 * .1; });
    play('clank', .8); shake = Math.max(shake, .28); try { navigator.vibrate?.(18); } catch { /* not allowed */ }
    await run(secs * .8, k => { b.arm.rotation.z = a0 + (-lean - a0) * (1 - (1 - k) ** 3); });
  }
  // The verdict. A clear winner drops hard. Anything else rocks and settles.
  async function tip(angle, sure) {
    const b = bar; if (still.matches) { b.arm.rotation.z = -angle; return wake(); }
    const a0 = b.arm.rotation.z; let hit = 0; if (sure) play('drop', 1);
    await run(sure ? 1.2 : 1.6, (k, t) => { b.arm.rotation.z = sure ? -angle + (a0 + angle) * Math.exp(-6 * t) * Math.cos(11 * t) : -angle + (a0 + angle) * (1 - k) + Math.sin(t * 6) * .07 * (1 - k); if (sure && !hit && t > .15) { hit = 1; play('thud', 1.2); shake = 1; try { navigator.vibrate?.([70, 40, 30]); } catch { /* not allowed */ } } });
    b.arm.rotation.z = -angle; wake();
  }
  // Steel plates for the rulebook, drawn once each and used as pictures.
  function engrave(top, text, big, side) {
    const m = side == null ? skin('#59626B', text, { ink: '#F4F6F8', engraved: top, big }) : skin([BLUE, RED][side], text, { big }), p = plate(m, m), old = { mode, eye: eye.clone(), look: look.clone(), w: canvas.clientWidth, h: canvas.clientHeight };
    const hide = [...stack, bar?.root, dust, floor].filter(Boolean).map(o => [o, o.visible]); hide.forEach(([o]) => { o.visible = false; });
    p.rotation.x = 1.36; p.position.y = 0; scene.add(p); gl.setPixelRatio(1); gl.setSize(520, 520, false); const c2 = new T.PerspectiveCamera(24, 1, .1, 50); c2.position.set(0, .4, 7.6); c2.lookAt(0, 0, 0); gl.render(scene, c2); const url = canvas.toDataURL('image/png');
    scene.remove(p); m.map.dispose(); m.bumpMap.dispose(); m.dispose(); hide.forEach(([o, v]) => { o.visible = v; }); gl.setPixelRatio(ratio); resize(); return url;
  }
  const where = i => { cam.position.copy(shot.eye); cam.lookAt(shot.look); cam.updateMatrixWorld(); const [x, z, s] = spots(stack.length)[i], v = V(x, 0, z + R * s).project(cam); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; };
  const api = { where, at(el) { box = el; resize(); }, setWords, solo, deck, toss, fit, barbell, load, tip, engrave, wait, push() {}, lift(y) { hold.y = clamp(y, -.3, 2); wake(); }, get mode() { return mode; }, hide() { mode = ''; clear(); wake(); } };
  return api;
}
