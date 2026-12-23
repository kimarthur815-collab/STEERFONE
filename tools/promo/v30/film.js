// 촬영 도우미 (페이지 안에서 돎): 출연 차 놓기 · 몰기 · 카메라 · 느린 화면 · 소리 적기
window.KBOUT = 5;
window.filmInit = async () => {
  const S = __sf, X = window.__fx, T = S.track, W = S.world, THREE = window.__three || (await import('three')); // (묶은 뒤엔 serve.sh가 꺼내 둔 것)
  const F = window.F = { S, X, T, W, THREE, t: 0, k: 0, log: [], loops: [], shot: null, rate: 1, ctl: [], snd: 1 };
  const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  Object.assign(F, { clamp, lerp, ease, PI });
  F.seed = (n) => { window.__seed = n | 0; };
  F.kf = (t, ks) => { // [[t, v], ...] 부드럽게 잇기 (v는 수나 배열)
    if (t <= ks[0][0]) return ks[0][1]; const L = ks[ks.length - 1]; if (t >= L[0]) return L[1];
    let i = 0; while (t > ks[i + 1][0]) i++; const a = ks[i], b = ks[i + 1], k = (b[2] || ease)((t - a[0]) / (b[0] - a[0]));
    return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], k)) : lerp(a[1], b[1], k);
  };
  // 매끈하게 잇기 (중간에 멈추지 않음): ks = [[t, v 또는 배열], ...]
  F.spl = (t, ks) => { const n = ks.length; if (t <= ks[0][0]) return ks[0][1]; if (t >= ks[n - 1][0]) return ks[n - 1][1]; let i = 0; while (t > ks[i + 1][0]) i++; const A = ks[i], B = ks[i + 1], h = B[0] - A[0], x = (t - A[0]) / h;
    const one = (j) => { const g = (k) => (j < 0 ? ks[k][1] : ks[k][1][j]), sl = (k) => (g(k + 1) - g(k)) / (ks[k + 1][0] - ks[k][0]), m = (k) => { if (k === 0) return sl(0); if (k === n - 1) return sl(n - 2); const a = sl(k - 1), b = sl(k), ha = ks[k][0] - ks[k - 1][0], hb = ks[k + 1][0] - ks[k][0]; return (a * hb + b * ha) / (ha + hb); }, p = g(i), q = g(i + 1), mp = m(i) * h, mq = m(i + 1) * h, x2 = x * x, x3 = x2 * x; return p * (2 * x3 - 3 * x2 + 1) + mp * (x3 - 2 * x2 + x) + q * (3 * x2 - 2 * x3) + mq * (x3 - x2); };
    return Array.isArray(A[1]) ? A[1].map((_, j) => one(j)) : one(-1); };
  F.lin = (k) => k; F.out = (k) => 1 - (1 - k) ** 2; F.in = (k) => k * k;
  // 코스 위 자리 → 화면 좌표 [x, y(위), z]
  F.ts = (s) => { const L = T.length; s = ((s % L) + L) % L; const f = s / T.seg, i = Math.floor(f) % T.count, j = (i + 1) % T.count, k = f - Math.floor(f);
    const tx = lerp(T.tx[i], T.tx[j], k), ty = lerp(T.ty[i], T.ty[j], k), n = Math.hypot(tx, ty); return { i, x: lerp(T.x[i], T.x[j], k), y: lerp(T.y[i], T.y[j], k), z: lerp(T.z[i], T.z[j], k), tx: tx / n, ty: ty / n }; };
  F.tp = (s, d = 0, h = 0) => { const q = F.ts(s); return [q.x - q.ty * d, q.z + h, -(q.y + q.tx * d)]; };
  F.ground = (p, h) => { const g = W.terrain.heightAt(p[0], -p[2]); return [p[0], Math.max(p[1], g + h), p[2]]; };
  // 차 모습 기준 자리: [오른쪽, 위, 앞] (기울기는 빼고 방향만)
  F.car = (i) => (i ? S.others[i - 1] : S.car);
  F.vis = (i) => (i ? W.opponents[i - 1] : W.meOut);
  F.yaw = (i) => F.car(i).heading;
  F.rel = (i, r, u, f, yaw = null) => { const g = F.vis(i).position, h = yaw ?? F.hd(i), c = Math.cos(h), s = Math.sin(h); return [g.x + c * f + s * r, g.y + u, g.z - (s * f - c * r)]; };
  F.hd = (i) => { const v = F._hd || (F._hd = []); return v[i] ?? F.car(i).heading; }; // (부드럽게 따라가는 방향 — F.tick이 고침)
  F.add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  F.mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  F.shake = (t, a, f = 1) => [a * (Math.sin(t * 13.1 * f) * 0.5 + Math.sin(t * 23.7 * f + 1.3) * 0.3 + Math.sin(t * 41.3 * f + 0.4) * 0.2), a * (Math.sin(t * 15.7 * f + 2.1) * 0.5 + Math.sin(t * 27.1 * f + 0.7) * 0.3 + Math.sin(t * 37.9 * f) * 0.2), a * 0.5 * Math.sin(t * 17.3 * f + 0.9)];
  // 출연: [{ kind, lv }] 첫째가 '나'
  F.cast = (list, { laps = 3 } = {}) => {
    while (S.bots.length < list.length - 1) { const c = new X.Car(), A = S.drivers[0]; S.bots.push(c); S.drivers.push(new A.constructor(c, T, A.line, A.plan, { level: 'normal', seed: S.bots.length })); }
    X.beginRace({ laps, level: 'normal', cars: list.map((o, i) => ({ id: i ? `a${i - 1}` : 'me', grid: i, lv: o.lv ?? i % 6, car: o.kind })) }, 'me');
    X.SM.cool = 1e9; X.SM.t = -1; X.JC.done.set(S.car, Infinity);
    for (const c of S.others) { X.JC.done.set(c, Infinity); c.autoReturn = false; }
    S.TEST.lights = undefined; S.TEST.hold = false; X.lightsOut(performance.now()); X.ST.me = []; X.ST.tip = false;
    S.drivers.forEach((d, k) => { d.go = true; d.watchdog = () => false; if (!d._ctl) d._ctl = d.control; d.control = (gap, o) => { const f = F.ctl[k + 1]; return f ? f(S.bots[k], F.t, d, gap, o) : F.hold; }; });
    F.ctl = []; F._hd = []; F.kinds = list.map((o) => o.kind);
    for (const k of ['a', 'd', 's', 'w', 'f', 'sp']) S.KB[k] = false; S.KB.steer = 0;
    document.querySelectorAll('.react').forEach((e) => { e.hidden = true; });
  };
  F.hold = { steer: 0, gas: 0, brake: 1, boost: false, hold: true };
  F.put = (i, s, kmh = 0, d = 0, yaw = 0) => {
    const c = F.car(i), q = F.ts(s); c.reset(q.x - q.ty * d, q.y + q.tx * d, Math.atan2(q.ty, q.tx) + yaw, q.z);
    c.hint = q.i; c.trackS = ((s % T.length) + T.length) % T.length; c.trackD = d; c.u = kmh / 3.6; c.gear = kmh > 190 ? 6 : kmh > 150 ? 5 : kmh > 110 ? 4 : kmh > 70 ? 3 : kmh > 35 ? 2 : 1; c.teleported = (c.teleported || 0) + 1; if (c.boost) c.boost.g = 1; c.safeT = 0; c.penT = 0;
    if (c.rider) c.rider = c.rider; F._hd[i] = c.heading;
  };
  // 정한 줄(왼쪽 +, m)을 정한 빠르기(km/h)로 따라 몰기. opt: look 앞을 보는 거리 배
  F.follow = (i, lane, v, extra = {}) => (c) => {
    const t = F.t, ln = typeof lane === 'function' ? lane(t, c) : lane, vt = (typeof v === 'function' ? v(t, c) : v) / 3.6, u = Math.max(0, c.u);
    const Ld = (5 + 0.32 * u) * (extra.look || 1), q = F.ts(c.trackS + Ld), tx = q.x - q.ty * ln, ty = q.y + q.tx * ln, dx = tx - c.x, dy = ty - c.y, ch = Math.cos(c.heading), sh = Math.sin(c.heading), lx = dx * ch + dy * sh, ly = -dx * sh + dy * ch, L = c.p.a + c.p.b;
    const e = vt - c.u, o = { steer: c.steerFor(Math.atan((2 * L * ly) / (lx * lx + ly * ly || 1))), gas: e > 0.6 ? 1 : e > -0.4 ? 0.45 : 0, brake: e < -1.5 ? clamp(-e / 5, 0.15, 1) : 0, boost: false };
    if (extra.on) Object.assign(o, extra.on(t, c, o) || {});
    return o;
  };
  F.ai = (i) => (c, t, d, gap, o) => d._ctl.call(d, 0, o);
  // 소리 적기: 반복 소리(목표 크기·빠르기·늦춤)와 한 번 소리를 영상 시각으로
  const sf = S.sfx, par = (f, k) => ({ value: 0, setTargetAtTime: (v, t, tc) => { if (F.rec) F.loops.push([+F.ft.toFixed(4), f, k, +v.toFixed(5), tc]); } });
  sf.ctx = { currentTime: 0, state: 'running', createStereoPanner: null, resume: async () => {}, suspend: async () => {} };
  const L = {}; for (const f of ['engine-loop', 'tire-loop', 'wind-loop', 'scrape-loop', 'offroad-loop', 'boost-loop', 'rc-loop', 'bells-loop', 'bit-loop']) L[f] = { src: { playbackRate: par(f, 'r') }, g: { gain: par(f, 'g') } };
  sf.loops = L; sf.voices = [{ loops: L, pan: null, engineLp: { frequency: par('engine-loop', 'lp') }, _thr: 0 }]; sf.on = true; sf.unlock = sf.prepare = sf.visible = () => {}; sf._voice = () => sf.voices[0]; sf._allVoices = () => sf.voices;
  sf.play = (f, gain = 1, rate = 1, pan = 0) => { if (!F.rec) return { stop() {} }; const e = { t: +F.ft.toFixed(4), f, g: gain, r: rate, p: pan || 0, sl: F.rate }; F.log.push(e); return { stop: () => { e.end = +F.ft.toFixed(4); } }; };
  // 카메라
  W.film = (w, fm, dt) => {
    const sh = F.shot; if (!sh || !sh.cam || F.play) return null;
    const c = sh.cam(F.t, F); if (!c) return null;
    const fov = c.fov || 50; if (F._fov !== fov) { F._fov = fov; W._lodFor((innerHeight * W.baseDpr) / (2 * Math.tan((fov * PI) / 360)) * (sh.lod || 1.6)); }
    F.cp = c.pos; return { pos: c.pos, look: c.look, fov, roll: c.roll || 0 };
  };
  const sf0 = W._speedFeel.bind(W); W._speedFeel = (dt, dash, calm) => { const k = F.shot && !F.play ? (typeof F.shot.feel === 'function' ? F.shot.feel(F.ft, F) : F.shot.feel || 0) : 1; if (dash && !k) { dash = { ...dash, hit: dash.hit * 0.0 }; } sf0(dt, dash, calm || !k); W._flash = (W._flash || 0) * (F.shot && F.shot.flash || 0); if (k && k !== 1) W.post.haze.uniforms.uBlur.value *= k; if (F.shot && F.shot.blurC) W.post.haze.uniforms.uBlurC.value.set(...F.shot.blurC); else W.post.haze.uniforms.uBlurC.value.set(0.5, 0.58); };
  const ps = W._placeShadow.bind(W); if (!T.city) W._placeShadow = (cp, light) => { const sh = F.shot, f = sh && sh.sun && sh.sun(F.t, F); if (!f) return ps(cp, light); const v = new THREE.Vector3(...f), fw = W.camera.getWorldDirection(new THREE.Vector3()); fw.y = 0; fw.normalize(); return ps(v.addScaledVector(fw, -W.Q.shadow.range * 0.45), light); };
  F.shadow = (R) => { if (T.city) return; const s = W.sun.shadow; W.Q.shadow = { ...W.Q.shadow, range: R }; Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R }); s.camera.updateProjectionMatrix(); s.normalBias = 0.06 * Math.max(0.35, R / 75); };
  const st = W.setTime.bind(W); W.setTime = (t, f) => st(F.shot && F.shot.tod !== undefined ? (typeof F.shot.tod === 'function' ? F.shot.tod(F.t) : F.shot.tod) : t, f);
  F.CAR = await import(new URL('js/car.js', location.href).href);
  const DAY = await import(new URL('js/env/daytime.js', location.href).href);
  F.sun = (t) => { const a = DAY.sunAngles(t); return DAY.dirFrom(a.el, a.az); }; // 해 쪽 방향
  F.near = (n) => { W.camera.near = n; W.camera.updateProjectionMatrix(); };
  // 한 장
  F.tick = (draw, rate = 1) => {
    F.rate = rate; S.TEST.rdt = rate / 30;
    const sh = F.shot; S.KB.steer = S.KB.steer || 0;
    if (F.ctl[0] && sh) { const o = F.ctl[0](S.car, F.t), K = S.KB; K.a = K.d = false; const st = clamp(o.steer || 0, -1, 1); K.steer = Math.abs(st) < 0.002 ? 0 : st + Math.sign(st) * window.KBOUT * rate / 30; K.w = (o.gas ?? 1) > 0.3; K.s = (o.brake || 0) > 0.1; K.f = !!o.boost; K.sp = !!o.drift; if (o.hold) { K.s = S.car.u > 0.4; K.w = false; if (!K.s) S.car.u = 0; } }
    if (sh && sh.tick) sh.tick(F.t, F);
    for (let i = 0; i <= S.others.length; i++) { const c = F.car(i); if (!c) continue; let d = c.heading - (F._hd[i] ?? c.heading); d -= Math.round(d / (2 * PI)) * 2 * PI; F._hd[i] = (F._hd[i] ?? c.heading) + d * (1 - Math.exp(-(rate / 30) * (sh && sh.yawK || 6))); }
    W.render = draw ? window.R : () => { W._frameNo = (W._frameNo || 0) + 1; W.time += rate / 30; };
    S.frame(window.T0 += (1000 / 30) * rate); W.render = window.R;
    F.t += rate / 30; F.ft += 1 / 30; F.k++;
  };
  F.begin = (id) => {
    const sh = window.SHOTS[id]; F.shot = null; F.play = !!sh.play; F.rec = false; F.ctl = []; F.seed(sh.seed || 7); F.t = -(sh.pre || 0); F.ft = 0; F.k = 0; F.log = []; F.loops = []; F._fov = 0;
    F.near(sh.near || 0.3); F.shadow(sh.shadow || 40);
    document.body.classList.toggle('filmhud', !!sh.hud); if (F.phone) { F.phone.g.visible = !!sh.phone; if (sh.phone) F.phone.show('/ph/p1_0.png'); } X.tod = 0;
    const wl = W.wreck.winds; if (wl) { wl.mesh.material.visible = !!sh.winds; }
    sh.setup(F); F.shot = sh; W._camYaw = undefined;
    const n = Math.round((sh.pre || 0) * 30); F.pre = []; for (let k = 0; k < n; k++) { F.tick(false, 1); if (window.simEx && k % 3 === 0) F.pre.push([+F.t.toFixed(2), window.simEx(F)]); }
    F.t = 0; F.ft = 0; F.k = 0; F.rec = true; if (sh.start) sh.start(F);
    return Math.round(sh.dur * 30);
  };
  // 찍기 전 한 장 그려 하늘빛·밝기를 이 장면에 맞춤
  F.warm = () => { W.post.meter.snap = true; const r = F.rec; F.rec = false; const t = F.t, ft = F.ft, k = F.k; F.tick(true, 1e-5); W.post.meter.snap = true; F.t = t; F.ft = ft; F.k = k; F.rec = r; };
  F.frame = (draw, q = 0.92) => {
    const sh = F.shot, r = sh.rate ? (typeof sh.rate === 'function' ? sh.rate(F.ft) : sh.rate) : 1; F.tick(draw, r);
    return draw && !sh.hud ? W.renderer.domElement.toDataURL('image/jpeg', q) : null;
  };
  return true;
};
// 폰(진짜 폰 화면 그림을 붙인 3D 폰): 카메라 앞에 들고 있는 것처럼. F.phone = { set(각°, 그림 번호), on }
window.filmPhone = async () => {
  const F = window.F, { THREE, W } = F, w = 0.62, h = w * 390 / 844 + 0.03, r = 0.044, dz = 0.028;
  const rr = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const g = new THREE.Group(), body = new THREE.Mesh(new THREE.ExtrudeGeometry(rr(w + 0.03, h, r), { depth: dz, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 5, curveSegments: 20 }), new THREE.MeshStandardMaterial({ color: 0x2a2c31, metalness: 0.9, roughness: 0.32 }));
  body.position.z = -dz - 0.0075; g.add(body);
  const face = new THREE.Mesh(new THREE.ShapeGeometry(rr(w + 0.024, h - 0.006, r - 0.003), 20), new THREE.MeshStandardMaterial({ color: 0x020203, metalness: 0, roughness: 0.22 })); face.position.z = 0.0006; g.add(face);
  const sg = new THREE.ShapeGeometry(rr(w, h - 0.03, r - 0.015), 20), uv = sg.attributes.uv, ps = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / w + 0.5, ps.getY(i) / (h - 0.03) + 0.5);
  const scr = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.16, metalness: 0, emissive: 0xffffff, emissiveIntensity: 1 })); scr.position.z = 0.0012; g.add(scr);
  const btn = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.008, 0.012), body.material); btn.position.set(0.17, h / 2 + 0.006, -dz / 2); g.add(btn);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } }); g.visible = false; W.camera.add(g);
  const tl = new THREE.TextureLoader(), cache = {};
  const tex = (u) => cache[u] || (cache[u] = new Promise((ok) => tl.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; ok(t); })));
  F.phone = { g, scr, body, async show(u) { const t = await tex(u); scr.material.emissiveMap = t; if (!scr.material._m) { scr.material._m = 1; scr.material.needsUpdate = true; } }, pose(x, y, z, roll, pitch = 0, yaw = 0) { g.position.set(x, y, z); g.rotation.order = 'YXZ'; g.rotation.set(pitch, yaw, roll); } };
};
