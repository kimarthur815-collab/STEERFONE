// 도시 맵을 게임 화면에 끼움 (js/scene.js World): 그래픽 등급 · 구간마다 찍은 둘레 비침 · 젖은 길 거울 · 유리에 비친 탈것 · 빛과 화면 색
import * as THREE from 'three';
import { CITY, cityAir } from '../city.js';
import { CityView, LOOK, cityFile } from './cityview.js';
import { MAX_LAMPS } from './lamps.js';
import { PROPS } from './cityplan.js';
import { AIR } from './cityglass.js';
import { sampler } from './citygeo.js';
import { CityProps } from './cityprops.js';
import { ZONES, zoneAt, airTo } from './cityzone.js';
import { bake, dry } from '../warm.js';
import { cutSign } from './cutsign.js';

// 전부 임시값. mirror 길 거울 화면 크기 (0이면 거울 없이 둘레 비침만) · lod 자세한 모양/중간 모양 거리 m · env 둘레 비침 크기 · pt 따라다니는 등
const TIER = {
  ultra: { mirror: 0.6, lod: [110, 340], top: 2, env: 256, pt: 2, samples: 4, rain: 4200 },
  high: { mirror: 0.5, lod: [80, 250], top: 2, env: 192, pt: 2, samples: 0, rain: 3000 },
  mid: { mirror: 0.36, lod: [48, 160], top: 2, env: 128, pt: 1, samples: 0, rain: 1800, plain: true },
  low: { mirror: 0.25, lod: [0, 85], top: 1, env: 96, pt: 0, samples: 0, rain: 900, low: true, plain: true },
  min: { mirror: 0, lod: [0, 45], top: 1, env: 64, pt: 0, samples: 0, rain: 500, low: true, plain: true },
};
const TUN = [[1.3, 0.6, 0.25], [1.3, 0.35, 0.8], [0.8, 0.4, 1.3], [0.35, 0.5, 1.3], [0.3, 0.9, 1.2], [0.4, 1.2, 0.8]]; // 터널 안에서 탈것을 비추는 빛 (토막마다)
const GHOST = 5; // 유리에 비칠 탈것과 빛만 그리는 층 (THREE.Layers)
const HALF = { runner: 0.28, rc: 0.34, horse: 0.45, sled: 0.75, bike: 0 }; // 차 밑 그늘 반쪽 너비 (오토바이는 제 그늘이 있음)

export class CityWorld {
  static SUN = { el: 62, az: 250 };
  static tier(Q) { const T = TIER[Q.name]; return { ...Q, shadow: null, samples: T.samples, fxaa: true, quick: !!T.low, slowMs: Math.min(Q.slowMs, 19), fastMs: Math.min(Q.fastMs, 17.5), sixty: 17.6 }; } // (slowMs: 1초에 52장이 안 되면 해상도를 낮춤 — 다른 맵은 폰·중간이 33장까지 참음. sixty: 컴퓨터의 낮음은 57장. v0.212 해상도를 바꿔도 안 멈추게 돼서 더 부지런히)
  static early(Q) { cityFile(TIER[Q.name].top, false); } // (맵을 만들기 시작할 때 먼저 받아 둠)
  constructor(w) { this.w = w; }
  *build() {
    const w = this.w;
    const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, T = (this.T = { ...TIER[w.Q.name] }); if (T.low && coarse) T.mirror = 0; // (폰은 실제로 재 보기 전까지 길 거울 없이)
    w.sky.dome.visible = false; w.sky.uniforms.uSunDir.value.set(-0.86, 0.3, 0.42).normalize();
    const V = { scene: w.scene, terrain: w.terrain, lamps: w.lampU, mirror: T.mirror > 0, top: T.top, low: !!T.low, plain: !!T.plain, half: !!T.plain, flat: !!T.low, lod: T.lod, bytes: coarse, later: true, life: { rain: T.rain, drones: w.Q.name !== 'min', fire: w.Q.name === 'min' ? 0 : T.low ? 60 : 110, bits: w.Q.name === 'min' ? 0.4 : T.low ? 0.6 : 1 } }; this.view = new CityView(w.track, w.renderer, { later: true }); yield* this.view._build(w.track, w.renderer, V); this.solids = this.view.data.solids; this.air = cityAir(this.view.data.air || []); this.U = this.view.U;
    // 둘레 비침: 차가 아직 없을 때 구간마다 찍어 둠 → 유리·길은 상자 그림, 탈것은 흐린 단계까지 있는 그림(PMREM)
    const pm = new THREE.PMREMGenerator(w.renderer), at = sampler(w.track), Z = (this.zones = ZONES.map((z) => ({ id: z.id, cap: [at(z.cap[0]).tx, -at(z.cap[0]).ty, z.cap[0], z.cap[1]], sun: z.sun[0], k: z.sun[1], lamp: z.lamp, cube: null, env: null })));
    const shot = (i) => { const z = ZONES[i], o = Z[i]; if (o.rt) { o.rt.dispose(); o.crt.dispose(); } if (!i) this.U.uEnv.value = null; airTo(AIR, z.cap[0]); o.cube = this.view.capture(T.env, z.cap[0], T.low ? 1 : 2, z.cap[1]); o.crt = this.view.capRT; o.rt = pm.fromCubemap(o.cube); o.env = o.rt.texture; };
    Z.forEach((o, i) => bake(() => { if (i && w.renderer.warm) { o.cube = Z[0].cube; o.env = Z[0].env; return; } shot(i); if (!i) { this.U.uEnvK.value = 1; this.now = null; this.zone(o); } })); bake(() => { if (!w.renderer.warm) pm.dispose(); }); yield; this.airS = [null, null]; // 밤공기 색이 따라가는 코스 자리 (화면마다)
    { const [a, b] = CITY.alley.path, k = CITY.alley.sign; w.scene.add((this.cut = cutSign({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: CITY.street + 6.3, a: -1.85, w: 9 }))); } // (v0.207 지름길 간판)
    this.pts = Array.from({ length: T.pt }, () => { const l = new THREE.PointLight(0xefe8ff, 90, 24, 2); w.scene.add(l); return l; });
    if (T.mirror && !T.low) { this.mir = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }); this.U.uMir.value = this.mir.texture; this.mirC = new THREE.PerspectiveCamera(); this.mirC.matrixAutoUpdate = false; this.mirC.layers.set(GHOST); this.mirC.zoom = 0.3; this.U.uMirF.value = 1; } // (zoom: 유리에 비친 탈것은 덜 자세한 모양으로)
    this.ready = this.view.ready; this.hits = 0; this.down = []; this.props = new CityProps(this.view.towers, w.track, this.view.life.brk); this.props.thud = (x, y, k) => { const light = k === 'cone' || k === 'trash'; this.sounds.push({ k: light ? 'part-light' : 'part-metal', x, y, gain: light ? 0.3 : 0.7, rate: (light ? 1 : 0.7) + Math.random() * 0.2 }); }; w.track.onSmash = (...a) => this.smash(...a); this.sounds = []; // 낼 소리 { k, x, y, gain, rate, at 이만큼 초 뒤 } (main.js가 take로 꺼내 감)
  }
  // 부서지는 거리 물건: 차가 닿으면 날아가 구름 (js/env/cityprops.js). 가벼운 건 거의 그대로, 자판기·노점은 느려지고 조금 다침 (js/env/cityplan.js PROPS)
  tick(dt, cars) {
    const P = this.view.data.props;
    for (const c of cars) { if (!c || c.gone) continue; const up = c.sky > 0.4 /* (v0.235 나는 썰매: 낮은 건 위로 지나가고 키 큰 네온 나무만 쓰러뜨림 — 안 닳음) */, ch = Math.cos(c.heading), sh = Math.sin(c.heading), hl = c.p.halfLength + 0.1, hw = c.p.halfWidth + 0.08, vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch, sp = Math.hypot(vx, vy); if (sp < 1.2) continue;
      for (const p of P) { if (p.gone > 0 || (up && p.h < 5)) continue; const dx = p.x - c.x, dy = p.y - c.y; if (dx * dx + dy * dy > 30 || (up ? c.z > p.z + p.h || c.z < p.z - 1 : Math.abs(p.z - c.z) > 1.8)) continue; const S = PROPS[p.k], f = dx * ch + dy * sh, l = -dx * sh + dy * ch; if (Math.abs(f) > hl + S.r || Math.abs(l) > hw + S.r) continue;
        p.gone = 12 + Math.random() * 6; this.props.hit(p, vx, vy, Math.max(-1, Math.min(1, l / (hw + S.r)))); const hard = !!S.hard; this.sounds.push({ k: p.k === 'vending' || p.k === 'kiosk' ? 'glass-break' : p.k === 'cone' || p.k === 'trash' ? 'part-light' : 'part-metal', x: p.x, y: p.y, gain: hard ? 1 : 0.55, rate: (hard ? 0.85 : 1.1) + Math.random() * 0.25 }); if (hard) this.sounds.push({ k: 'part-metal', x: p.x, y: p.y, gain: 0.9, rate: 0.8 });
        if (c.remote || c.big || c.robotOn) continue; const k = S.keep; c.u *= k; c.v *= k; if (c.tumble) c.tumble.v = c.tumble.v.map((x) => x * k); c.kickL = (c.kickL || 0) - (hard ? 1.6 : 0.4); if (hard && !up && sp > 8 && c.dmg) c.dmg.hit(Math.min(9, S.hard + sp * 0.12), f, l, Math.sign(f) || 1, 0); } }
    for (const p of P) if (p.gone > 0 && (p.gone -= dt) <= 0) { const b = this.props.at(p); if (cars.some((c) => c && (Math.hypot(c.x - p.x, c.y - p.y) < 70 || Math.hypot(c.x - b.x, c.y - b.y) < 70))) { p.gone = 2; continue; } p.gone = 0; this.props.back(p); }
    this.props.step(dt, cars);
    for (const d of this.down) if (d.t < 1.4) { d.t += dt; this._tilt(d); }
    for (const e of this.sounds) if (e.at > 0) e.at -= dt;
  }
  // 지금 낼 소리만 꺼냄
  take() { const S = this.sounds, now = S.filter((e) => !(e.at > 0)).slice(0, 8); if (now.length) this.sounds = S.filter((e) => e.at > 0); return now; }
  // 건물·가로등에 박음 (js/tumble.js가 부름): 창문이 깨져 쏟아지고(js/env/citybreak.js), 가로등은 쓰러짐. v 벽 쪽 초속 m · p 닿은 자리 · n 벽에서 나오는 쪽 · vel 그때 속도 (게임 좌표)
  smash(o, v, p, n, vel) {
    const w = this.w, b = o.it, t = w.time, lamp = b.k === 'lamp', pier = b.k === 'pier'; if ((o._t !== undefined && t - o._t < 0.5) || v < (lamp ? 7 : pier ? 4 : 1.5)) return; o._t = t; const snd = (k, gain, rate, at = 0) => this.sounds.push({ k, x: p[0], y: p[1], gain, rate, at });
    if (lamp) { if (o.off) return; o.off = true; o.h0 = o.h; o.h = -99; this.view.towers.loose(b.item, true); this.down.push({ o, b, t: 0, a: Math.atan2(-n[1], -n[0]) }); snd('part-metal', 1, 0.7); snd('glass-crack', 0.8, 1.1); return; }
    if (pier) { snd('part-metal', 1, 0.7); return; }
    const f = CITY.street - 0.3, vn = vel[0] * n[0] + vel[1] * n[1], h = this.view.life.brk.hit(b, new THREE.Vector3(p[0], Math.max(p[2], f + 0.6) + 0.3, -p[1]), new THREE.Vector3(n[0], 0, -n[1]).normalize(), v + 0.12 * Math.hypot(vel[0] - vn * n[0], vel[1] - vn * n[1]), f, // (빠르게 긁고 지나가도 잘 깨짐)
      [vel[0] - vn * n[0], -(vel[1] - vn * n[1])]); if (!h) return; this.hits++;
    { const E = w.wreck.fx.main.smoke, r = (a, c) => a + (c - a) * Math.random(); for (let i = 0; i < (h.gone ? 8 : h.glass ? 0 : 5); i++) E.emit(h.S.p.x + n[0] * 0.25 + r(-0.7, 0.7), h.S.p.y + r(-0.4, 1.3), h.S.p.z - n[1] * 0.25 + r(-0.7, 0.7), n[0] * r(0.5, 2.4), r(0.1, 0.8), -n[1] * r(0.5, 2.4), r(0.9, 1.9), r(0.3, 0.6), r(1.4, 2.8), 0.4, 0.41, 0.46, 0.11, -0.01); } // 먼지
    if (!h.glass) { snd('part-metal', 0.8, 0.75); return; }
    if (!h.gone) { snd('glass-crack', Math.min(1, 0.4 + v * 0.1), 1 + Math.random() * 0.2); return; }
    this.view.life.dropSigns(p[0], p[1], 5.5, this.U.uTime.value); snd('glass-break', Math.min(1.2, 0.6 + v * 0.05), 0.85 + Math.random() * 0.15); snd('glass-crack', 0.7, 1.35, 0.28); snd('glass-break', 0.3 + 0.08 * Math.min(5, h.gone), 1.3, 0.55); if (h.gone > 2) snd('glass-crack', 0.45, 1.6, 0.95); // (조금 뒤 위층 유리가 쏟아지고 조각이 구르는 소리)
  }
  _tilt(d) { const k = Math.min(1, d.t / 0.75), a = 1.46 * k * k * (k < 1 ? 1 : 1), M = d.b.item.mesh, b = d.b, m = d.m || (M.getMatrixAt(b.item.id, (d.m0 = new THREE.Matrix4())), (d.m = new THREE.Matrix4())), ax = new THREE.Vector3(Math.sin(d.a), 0, Math.cos(d.a)), P = new THREE.Vector3(b.x, b.z, -b.y); m.makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeRotationAxis(ax, -a)).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z)).multiply(d.m0); M.setMatrixAt(b.item.id, m); }
  // 새 판: 부서진 것 모두 처음대로
  reset() {
    for (const p of this.view.data.props) p.gone = 0; this.props.clear(); for (const d of this.down) { if (d.m0) d.b.item.mesh.setMatrixAt(d.b.item.id, d.m0); this.view.towers.loose(d.b.item, false); d.o.off = false; d.o.h = d.o.h0; } this.down.length = 0; this.hits = 0; this.sounds.length = 0; this.view.life.reset();
  }
  // 구역이 바뀌면 둘레 비침을 갈아 끼움. (v0.212) 그림(scene.environment)은 늘 하나로 두고 그 속만 바꿈 — 그림을 바꾸면 three.js가 탈것 재질 백 가지를 모두 다시 살펴보느라 구역마다 20ms씩 멈칫했음 (사용자 PC에서 잼. 한 바퀴에 여덟 번)
  zone(z) {
    if (this.now === z) return; this.now = z; this.U.uEnv.value = z.cube; this.U.uCap.value.set(...z.cap); const P = this.w.renderer.properties; if (!this.env) { this.env = z.env.clone(); this.env.isPMREMTexture = true; this.env.version = 0; }
    P.get(this.env).__webglTexture = P.get(z.env).__webglTexture; this.w.scene.environment = this.env;
  }
  setSize(x, y) { const k = this.T.mirror; this.U.uRes.value.set(x, y); this.U.uPxH.value = y; this.view.setSize(x, y); if (!k) return; this.view.mirror.setSize(x * k, y * k); if (this.mir) this.mir.setSize(Math.max(4, x >> 1), Math.max(4, y >> 1)); }
  // 유리에 비친 탈것: 긴 유리 건물 옆을 지날 때만. 보는 탈것 하나를 뒤집힌 자리의 카메라로 따로 그림 (좌우가 바뀐 그림 → 셰이더가 다시 뒤집어 읽음)
  // (v0.211 사용자 "도시 용 나오는 다음 구간에 렉이 너무 걸려") 게임 장면에서 층 GHOST(그 탈것과 빛)만 그림. 예전엔 따로 만든 장면에 넣어 그려서, 빛 묶음이 달라 탈것 재질 열다섯 가지를 처음 지날 때 새로 만들고 장마다 두 번씩 갈아 끼웠음
  _ghost(g, x, y, z) {
    const U = this.U, H = LOOK.hero, k = g && g.visible && z > 20 ? Math.max(0, Math.min(1, (H.y0 + 14 - y) / 14, (y - H.y1 + 6) / 14, (40 - Math.abs(x - H.x)) / 20)) : 0; U.uMirK.value = k; if (!k || !this.mir) return;
    const w = this.w, S = w.scene, r = w.renderer, C = w.camera, G = LOOK.ghost, e = C.matrixWorld.elements, c = this.mirC, i = this.view._h ?? 0, ty = w.track.ty[i], a = H.x - G.behind + G.k * x, b = z + G.up - G.k * z, d = -y - G.fwd * ty - G.k * -y; // 세상 → 유리 속: (−k·x + a, k·y + b, k·z + d)
    c.matrix.set(e[0], -e[4], -e[8], (a - e[12]) / G.k, -e[1], e[5], e[9], (e[13] - b) / G.k, -e[2], e[6], e[10], (e[14] - d) / G.k, 0, 0, 0, 1); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert(); c.projectionMatrix.copy(C.projectionMatrix); c.projectionMatrixInverse.copy(C.projectionMatrixInverse);
    if (this.gho !== g) { if (this.gho) this.gho.traverse((o) => o.layers.disable(GHOST)); this.gho = g; } g.traverse((o) => o.layers.enable(GHOST)); S.traverse((o) => { if (o.isLight) o.layers.enable(GHOST); });
    // 그동안만 빛을 탈것 옆으로 (빛의 가짓수는 그대로)
    const [l, l2] = this.pts, was = [l.position.clone(), l.intensity, l.distance, l2 ? l2.intensity : 0, w.sun.intensity, S.environmentIntensity, S.matrixWorldAutoUpdate, r.getRenderTarget(), r.getClearAlpha(), r.getClearColor(new THREE.Color())];
    l.position.set(x + 3, z + 4.5, -y + 3); l.intensity = 260; l.distance = 30; l.updateMatrixWorld(); if (l2) l2.intensity = 0; w.sun.intensity = 0; S.environmentIntensity = 3.2; S.matrixWorldAutoUpdate = false;
    r.setRenderTarget(this.mir); r.setClearColor(0, 0); r.clear(); r.render(S, c);
    l.position.copy(was[0]); l.intensity = was[1]; l.distance = was[2]; l.updateMatrixWorld(); if (l2) l2.intensity = was[3]; w.sun.intensity = was[4]; S.environmentIntensity = was[5]; S.matrixWorldAutoUpdate = was[6]; r.setRenderTarget(was[7]); r.setClearColor(was[9], was[8]);
  }
  // 한 화면 (second: 같은 프레임의 두 번째 화면 — 2인용)
  render(dt, second) {
    const w = this.w, tr = w.track, U = this.U; w.scene.updateMatrixWorld(); const cam = w.camera.getWorldPosition(w._v3 || (w._v3 = new THREE.Vector3())), A = w.car.position, at = this._at || (this._at = {}); at.x = A.x; at.y = -A.z; at.z = A.y; w.shared.uTime.value = w.time;
    const q = tr.closest(at.x, at.y, this._h ?? -1, at.z, this._q || (this._q = {})); this._h = q.i; const s = q.s, on = Math.abs(q.d) < 14, [t0, t1] = tr.tunnel;
    let zi = zoneAt(s); if (ZONES[zi].id === 'tunnel' && !(on && s > t0 - 6 && s < t1 + 6 && at.z < CITY.street)) zi = s < (t0 + t1) / 2 ? zi - 1 : zi + 1; this.zone(this.zones[zi]); const Z = this.now, tun = Z.id === 'tunnel'; // (터널 위 길거리는 앞뒤 구역 색)
    { const v = second ? 1 : 0, c = this.airS[v]; let g = s - (c ?? s), L = tr.length; g -= Math.round(g / L) * L; this.airS[v] = c === null || Math.abs(g) > 260 ? s : c + g * Math.min(1, dt * 3); airTo(AIR, this.airS[v]); }
    // 비: 레이스는 진행에 맞춰 중간에 그침, 자유 주행·메뉴는 코스 앞 절반에서만 (사용자 결정 '비 오다가 중간에 그침')
    const tod = w.tod, race = tod < 0.46, rain = race ? 1 - Math.min(1, Math.max(0, (tod - 0.2) / 0.07)) : s < tr.length * 0.42 ? 1 : 0; if (!second) this.rain = (this.rain ?? rain) + (rain - (this.rain ?? rain)) * Math.min(1, dt * 0.7); U.uRain.value = this.rain * (tun ? 0 : 1);
    // 탈것 빛: 둘레 비침 + 위에서 비스듬한 큰 빛 + 지나치는 가로등
    const sd = this._sd || (this._sd = new THREE.Vector3(0.42, 0.86, 0.3).normalize()); w.sun.position.copy(cam).addScaledVector(sd, 1000); w.sun.target.position.copy(cam); w.sun.target.updateMatrixWorld(); w.sun.color.setRGB(...Z.sun); w.sun.intensity = Z.k; w.scene.environmentIntensity = 1.5;
    const ls = 34, k0 = Math.floor((s - 14) / ls); this.pts.forEach((l, i) => { const S = 14 + (k0 + i + (this.pts.length === 1 && (s - 14) / ls - k0 > 0.5 ? 1 : 0)) * ls, j = ((Math.round(S / tr.seg) % tr.count) + tr.count) % tr.count, e = Math.round((S - 14) / ls) % 2 ? 1 : -1, d = tun ? 0 : e * (tr.wallHalf - 1.9); l.position.set(tr.x[j] - tr.ty[j] * d, tr.z[j] + (tun ? 5.2 : 7), -(tr.y[j] + tr.tx[j] * d)); l.color.setRGB(...(tun ? TUN[Math.max(0, Math.min(5, Math.floor(((s - t0) / (t1 - t0)) * 6)))] : Z.lamp > 1 ? [1.2, 0.86, 0.6] : [1, 0.94, 1.1])); });
    const W = w._wl || (w._wl = { sun: new THREE.Vector3(), amb: new THREE.Vector3(), dir: new THREE.Vector3() }); W.sun.set(...Z.sun).multiplyScalar(1.1); W.amb.set(0.26, 0.24, 0.5); W.dir.copy(sd); w.wreck.setLight(W.sun, W.amb, W.dir, w.camera, 1.1);
    // 헤드라이트와 차 밑 그늘
    const amt = (w.lampAmt = w.lampsOff ? 0 : 1); w.headlight.intensity = w.pick ? w.pick.keyI : 4 * amt; const P = w.lampU.uLampP.value, D = w.lampU.uLampD.value, L = [w.rigs && w.rigs.length > 1 && w.rigIdx !== 0 ? w.rigs[0].car : w.car, ...w.opponents];
    for (let i = 0; i < MAX_LAMPS; i++) { const g = L[i]; if (!g || (i && !g.visible)) { P[i].w = 0; D[i].w = 0; continue; } const m = i ? g : w.meOut, f = w._v1.set(0, 0.7, -2.2).applyMatrix4(g.matrixWorld), d = w._v2.set(0, 0, -1).transformDirection(g.matrixWorld); d.y = 0; d.normalize(); const hw = m ? (m.bike ? 0 : m.rc ? 0.34 * (m.big || 1) : m.horse ? HALF.horse : m.runner ? HALF.runner : m.sled ? HALF.sled : 0.98) : 0.98; if (hw && hw !== 0.98) f.addScaledVector(d, -2.2 + hw * 2.3); P[i].set(f.x, f.y, f.z, amt); D[i].set(d.x, 0, d.z, i === 0 && m && !m.visible ? 0 : hw); }
    for (const g of w.opponents) g.setLamps(amt); if (w.classicKit) w.classicKit.setLamps(amt); if (w.meOut && !w.meOut.classic) w.meOut.setLamps(amt);
    w.treeKit.uniforms.uTime.value = w.time; w.treeKit.uniforms.uViewPos.value.copy(cam);
    if (!second && !w.renderer.warm) this.view.towers.prep(() => [...dry(w.renderer, () => w.dryOnly(this.view.group)).P]); // (깨진 창 셰이더는 뒤에서 만들어 둠)
    this.cut.userData.pulse(w.time); this.view.update(second ? 0 : dt, cam); this._ghost(this.follow || w.meOut, at.x, at.y, at.z); this.view.reflect(w.camera, at); this.view.base(w.camera);
    const p = w.post, u = p.grade.uniforms; u.uRange.value.set(0, 0); p.exposure = 0.96; p.night = 0; u.uLift.value = 1; p.bloom.strength = 0.13; p.bloom.radius = 0.42; p.bloom.threshold = 1.3;
    w.scene.matrixWorldAutoUpdate = !this.view.mirror; p.render(dt); w.scene.matrixWorldAutoUpdate = true; // (물체 자리는 길 거울을 그리며 이미 맞춤)
  }
}
