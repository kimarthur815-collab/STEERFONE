// 오토바이 이펙트 (v0.161 사용자 요청 "바이크 좀 밋밋한데 이펙트 추가해줘" — 사용자 결정: 윌리할 때 배기 불꽃 · 코너에서 무릎 긁히는 불똥 · 뒷불 빛 꼬리 · 빠를 때 바람 줄)
//   wreck.js가 매 프레임 오토바이마다 부름 (W = Wreck: 입자·불길·빛 띠 묶음). 자리는 모델 좌표(앞 −z · 오른쪽 +x)로 정하고 눕기·윌리를 그대로 따라감. 값은 임시값
import * as THREE from 'three';

export const BFX = {
  lamp: [0, 0.848, 1.03], // 뒷불
  jet: { dir: [0.06, 0.16, 1], outer: { len: 1.3, w: 0.1, c0: [7.5, 2.6, 0.45], c1: [4.4, 0.7, 0.12] }, core: { len: 0.55, w: 0.045, c0: [9, 6.4, 2.6], c1: [7, 2.8, 0.7] }, on: 0.06, off: 0.14, burst: 1.7, burstT: 0.35, flick: 0.2 },
  flame: { rate: 90, life: [0.08, 0.2], size: [0.08, 0.34], out: [3, 7], col: [5, 2.0, 0.5] },
  pop: { rpm: 5600, kmh: 45, n: 6 }, // 올려 변속하거나 가속을 떼면 배기구에서 펑 (스포츠카와 같은 때)
  knee: { lean: [0.46, 0.76], v: [12, 24], rate: 230, life: [0.18, 0.5] }, // 눕는 각(rad)·빠르기(m/s)가 이 사이에서 많아짐 · 1초에 개수
  trail: { kmh: [80, 220], t: [0.1, 0.3], seg: 7, w: 0.085, end: 0.1, k: [0.35, 0.95], own: 3.0, ownK: 0.42 }, // 지나온 길을 따라 휘는 빛 띠: 길이 초 · 마디 · 반 너비 m · 끝 너비 배 · 밝기 · 내 화면에서 가장 긴 m
  wind: { kmh: [115, 230], n: 22, r: [0.5, 1.5], z: [-2.6, 3.6], len: [1.5, 3.2], k: 1 }, // 몸 둘레를 스쳐 뒤로 흐르는 줄
};
const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _l = new V();

export function bikeFx(W, look, v, pos, vel, dt, own) {
  own = own || W.t - (look.eyeT ?? -9) < 0.25; // (2P 화면·관전: 바로 뒤에서 보는 오토바이도 내 것처럼)
  const E = look.bfx || (look.bfx = { jet: 0, burst: 0, acc: 0, wh: false, gear: 1, rpm: 0, gas: 0, pops: 0, popT: 0, kn: 0, hist: [], wind: [] });
  const car = look.car, T = car.tilt, sp = Math.hypot(v.u || 0, v.v || 0), kmh = sp * 3.6, dead = !!(v.dmg && v.dmg.dead), live = !(v.gone || v.out || v.down || dead), near = !W._far(pos, 150);
  if (!live || !near) { E.hist.length = 0; E.wind.length = 0; E.jet = E.burst = E.pops = 0; E.wh = false; E.gear = v.gear || 1; E.rpm = v.rpm || 0; E.gas = v.inGas || 0; return; }
  T.updateWorldMatrix(true, false);
  const at = (p, out) => out.set(p[0], p[1], p[2]).applyMatrix4(T.matrixWorld), tip = car.kit.exTip, fl = W.fx.main.flame;

  // 1) 배기 불꽃: 윌리하는 동안 불길 + 불티, 켤 때 펑. 변속·가속을 뗄 때도 타닥
  const J = BFX.jet, wh = !!v.whl, g = v.gear || 1, rpm = v.rpm || 0, gas = v.inGas || 0;
  const dir = _d.set(...J.dir).transformDirection(T.matrixWorld);
  const puff = (P, n, k) => { at(tip, _a); for (let i = 0; i < n; i++) { const o = rand(P.out[0], P.out[1]) * k, b = 0.75 + 0.25 * k; fl.emit(_a.x, _a.y, _a.z, vel.x * 0.92 + dir.x * o + rand(-0.4, 0.4), dir.y * o + rand(-0.1, 0.5), vel.z * 0.92 + dir.z * o + rand(-0.4, 0.4), rand(P.life[0], P.life[1]), P.size[0], P.size[1] * (0.7 + 0.5 * k), P.col[0] * b, P.col[1] * b, P.col[2] * b, 1, 0); } };
  const pop = (k) => { puff(BFX.flame, Math.round(BFX.pop.n * (0.6 + 0.4 * k)), 0.8 + 0.3 * k); W.sounds.push({ k: 'exhaust-pop', x: v.x, y: v.y, gain: 0.35 + 0.4 * k, rate: 1.15 + Math.random() * 0.3 }); };
  if (wh && !E.wh) { E.burst = 1; pop(1); }
  if (g > E.gear && g >= 2 && E.rpm > BFX.pop.rpm && kmh > BFX.pop.kmh * 0.6) pop(0.8);
  if (E.gas > 0.8 && gas < 0.2 && E.rpm > BFX.pop.rpm && kmh > BFX.pop.kmh) { E.pops = 2 + Math.floor(Math.random() * 2); E.popT = 0.04; }
  if (E.pops > 0 && (E.popT -= dt) <= 0) { pop(0.3 + Math.random() * 0.4); E.pops--; E.popT = 0.08 + Math.random() * 0.13; }
  E.wh = wh; E.gear = g; E.rpm = rpm; E.gas = gas;
  E.jet = Math.max(0, Math.min(1, E.jet + (wh ? dt / J.on : -dt / J.off))); E.burst = Math.max(0, E.burst - dt / J.burstT);
  if (wh) { E.acc += BFX.flame.rate * dt; const n = Math.floor(E.acc); E.acc -= n; puff(BFX.flame, n, 1); }
  if (E.jet > 0.01) {
    const k = E.jet * E.jet * (3 - 2 * E.jet), grow = (0.35 + 0.65 * k) * (1 + (J.burst - 1) * E.burst * E.burst);
    at(tip, _a).addScaledVector(dir, -0.03);
    for (const [core, P] of [[0, J.outer], [1, J.core]]) W.jets.add(_a, _b.copy(_a).addScaledVector(dir, P.len * grow * (1 + (Math.random() * 2 - 1) * J.flick)), P.w * (0.8 + 0.2 * k), k, 0.37, core, P.c0, P.c1);
  }

  // 2) 무릎 불똥: 많이 누운 채 빠르게 돌면 안쪽 무릎이 길에 긁힘
  const K = BFX.knee, ln = car.lean, kk = ease(...K.lean, Math.abs(ln)) * ease(...K.v, sp) * (v.air || v.offmap || v.off || car.up < 1 ? 0 : 1);
  if (kk > 0.02 && car.rider) {
    E.kn += K.rate * kk * dt; const r = car.rider, side = ln > 0 ? 'shinl' : 'shinr'; r.updateWorldMatrix(true, false); _a.copy(r.b[side].position).applyMatrix4(r.matrixWorld); _a.y = pos.y + 0.03;
    const out = _l.set(ln > 0 ? -1 : 1, 0, 0).transformDirection(car.matrixWorld);
    while (E.kn >= 1) {
      E.kn -= 1; const hot = Math.random(), j = Math.random() * dt, o = rand(-0.9, 2.4), q = rand(0.2, 0.85);
      W.fx.main.spark.emit(_a.x - vel.x * j, _a.y, _a.z - vel.z * j, vel.x * q + out.x * o, rand(0.2, 1) ** 2 * 2.6, vel.z * q + out.z * o, rand(K.life[0], K.life[1]), rand(0.02, 0.042), 0.01, 5.5 + 3 * hot, 1.9 + 1.7 * hot, 0.35 + 0.4 * hot, 1, 1, pos.y + 0.01);
    }
  } else E.kn = 0;

  // 3) 뒷불 빛 꼬리: 지나온 자리를 따라 휘어지는 빨간 띠 (빠를수록 길고 밝게)
  const R = BFX.trail, H = E.hist; at(BFX.lamp, _a);
  if (H.length && Math.hypot(H[0].x - _a.x, H[0].y - _a.y, H[0].z - _a.z) > 10) H.length = 0;
  if (dt > 0 || !H.length) { const old = H.length > 3 && W.t - H[H.length - 2].t > R.t[1] + 0.06 ? H.pop() : {}; old.x = _a.x; old.y = _a.y; old.z = _a.z; old.t = W.t; H.unshift(old); }
  const s = ease(...R.kmh, kmh);
  if (s > 0.02 && H.length > 2) {
    const span = Math.min(R.t[0] + (R.t[1] - R.t[0]) * s, own ? R.own / Math.max(sp, 1) : 9, W.t - H[H.length - 1].t), k = (R.k[0] + (R.k[1] - R.k[0]) * s) * (own ? R.ownK : 1);
    const pick = (tau, o) => { const t = W.t - tau; let i = 1; while (i < H.length - 1 && H[i].t > t) i++; const p = H[i - 1], q = H[i], f = p.t > q.t ? Math.min(1, Math.max(0, (p.t - t) / (p.t - q.t))) : 0; return o.set(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f); };
    _l.set(R.w, 0, 0).applyQuaternion(T.getWorldQuaternion(_q)); pick(0, _a);
    for (let i = 0; i < R.seg && span > 0.02; i++) {
      const f0 = i / R.seg, f1 = (i + 1) / R.seg, w0 = 1 - (1 - R.end) * f0, w1 = 1 - (1 - R.end) * f1; pick(span * f1, _b);
      W.trails.add(_a, _b, _c.copy(_l).multiplyScalar(w0), k * Math.pow(1 - f0, 2), w1 / w0, k * Math.pow(1 - f1, 2), 1); _a.copy(_b);
    }
  }

  // 4) 바람 줄: 몸 둘레를 스쳐 뒤로 흐르는 가는 빛 줄
  const Q = BFX.wind, wk = ease(...Q.kmh, kmh), L = E.wind, rel = 15 + sp * 0.28;
  if (wk > 0.02) {
    while (L.length < Math.round(Q.n * (0.4 + 0.6 * wk))) L.push({ z: rand(Q.z[0], Q.z[1]), a: rand(-0.5, Math.PI + 0.5), r: rand(Q.r[0], Q.r[1]), len: rand(Q.len[0], Q.len[1]), k: rand(0.45, 1) });
    for (const w of L) {
      w.z += rel * dt; if (w.z > Q.z[1]) { w.z = Q.z[0] - rand(0, 0.8); w.a = rand(-0.5, Math.PI + 0.5); w.r = rand(Q.r[0], Q.r[1]); w.len = rand(Q.len[0], Q.len[1]); w.k = rand(0.45, 1); }
      const u = (w.z - Q.z[0]) / (Q.z[1] - Q.z[0]), f = u <= 0 ? 0 : Math.sin(Math.PI * u); if (f < 0.03) continue;
      const put = (z, o) => { const b = 1 + 0.28 * Math.exp(-((z - 0.2) ** 2) / 0.9), x = Math.cos(w.a) * w.r * b, y = 1.0 + Math.sin(w.a) * 0.72 * w.r * b, c = Math.cos(ln * 0.7), q = Math.sin(ln * 0.7); return o.set(x * c - y * q, x * q + y * c, z).applyMatrix4(car.matrixWorld); }; // (몸에 부딪히면 벌어졌다 모임 · 눕는 만큼 같이 기욺)
      put(w.z, _a); put(w.z - w.len, _b); W.winds.add(_a, _b, _c.set(0, 0.004, 0), Q.k * wk * w.k * f, 0.5, 0, 1.3);
    }
  } else L.length = 0;
}
const _q = new THREE.Quaternion();
