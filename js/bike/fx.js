// 오토바이 이펙트 (v0.161 사용자 요청 "바이크 좀 밋밋한데 이펙트 추가해줘" — 사용자 결정: 윌리할 때 배기 불꽃 · 코너에서 무릎 긁히는 불똥 · 뒷불 빛 꼬리 · 빠를 때 바람 줄)
//   wreck.js가 매 프레임 오토바이마다 부름 (W = Wreck: 입자·불길·빛 띠 묶음). 자리는 모델 좌표(앞 −z · 오른쪽 +x)로 정하고 눕기·윌리를 그대로 따라감. 값은 임시값
import * as THREE from 'three';

export const BFX = {
  lamp: [0, 0.848, 1.03], // 뒷불
  jet: { dir: [0.06, 0.16, 1], outer: { len: 1.3, w: 0.1, c0: [7.5, 2.6, 0.45], c1: [4.4, 0.7, 0.12] }, core: { len: 0.55, w: 0.045, c0: [9, 6.4, 2.6], c1: [7, 2.8, 0.7] }, on: 0.06, off: 0.14, burst: 1.7, burstT: 0.35, flick: 0.2 },
  flame: { rate: 90, life: [0.08, 0.2], size: [0.08, 0.34], out: [3, 7], col: [5, 2.0, 0.5] },
  pop: { rpm: 5600, kmh: 45, n: 6 }, // 올려 변속하거나 가속을 떼면 배기구에서 펑 (스포츠카와 같은 때)
  knee: { lean: [0.46, 0.76], v: [12, 24], rate: 230, life: [0.18, 0.5] }, // 눕는 각(rad)·빠르기(m/s)가 이 사이에서 많아짐 · 1초에 개수
  // (v0.162) 지나온 길을 따라 휘는 빛 줄: 시속 · 길이 m [느릴 때, 빠를 때] 내 것 len · 남의 것 lenO (v0.167 사용자 "오토바이 빠르게 달릴 때 불빛이 너무 길어" — 시속 210km에 25m였고 빠를수록 계속 길어졌음 → 내 것은 카메라에 닿기 전에 사라지게 3m, 남의 것은 6m까지) · 마디 수 [내 것, 남의 것, 멀 때] · 밝기 · 가닥 [옆 m, 위 m, 반 너비 m, 밝기, 하얀 심] · 길바닥에 깔리는 빛
  trail: { kmh: [70, 210], len: [1, 3], lenO: [1.5, 6], hist: 0.5, seg: [14, 10, 5], k: [0.25, 1], lines: [[0, 0, 0.125, 1, 1], [-0.085, 0.012, 0.05, 0.75, 0.5], [0.085, 0.012, 0.05, 0.75, 0.5], [-0.125, -0.03, 0.028, 0.45, 0.15], [0.125, -0.03, 0.028, 0.45, 0.15]], road: { w: 0.95, k: 0.2 } },
  // (v0.169 사용자 "오토바이 한바퀴 돌 때 불빛이 원을 안그리고 오토바이를 통과해서 이상해") 공중에서 도는 동안의 뒷불 고리: 길에 남지 않고 오토바이와 같이 날아가며 몸 둘레에 원을 그림
  //   arc 고리 길이(rad) · grow 뒤로 갈수록 바깥으로 (바퀴·머리보다 크게) · tilt 고리를 보는 쪽으로 조금 비틂 (바로 뒤·앞에서 봐도 선이 아니라 몸을 두른 원으로) · at 이만큼 돈 자리에서 다 커짐 · lag 한 바퀴에 뒤처지는 m · 켜지고 사라지는 초 · 마디 수 [내 것, 남의 것, 멀 때] · 밝기
  halo: { c: [0, 0.74, 0.02], arc: 5.6, grow: 0.34, tilt: 0.45, at: 1.0, lag: 0.3, in: 0.1, out: 0.28, seg: [26, 16, 8], k: 1.15 },
  wind: { kmh: [115, 230], n: 22, r: [0.5, 1.5], z: [-2.6, 3.6], len: [1.5, 3.2], k: 1 }, // 몸 둘레를 스쳐 뒤로 흐르는 줄
};
const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _l = new V(), PTS = Array.from({ length: 6 }, () => new Float32Array(32 * 3)), GK = new Float32Array(32);

export function bikeFx(W, look, v, pos, vel, dt, own) {
  own = own || W.t - (look.eyeT ?? -9) < 0.25; // (2P 화면·관전: 바로 뒤에서 보는 오토바이도 내 것처럼)
  const E = look.bfx || (look.bfx = { jet: 0, burst: 0, acc: 0, wh: false, gear: 1, rpm: 0, gas: 0, pops: 0, popT: 0, kn: 0, hist: [], wind: [] });
  const car = look.car, T = car.tilt, sp = Math.hypot(v.u || 0, v.v || 0), kmh = sp * 3.6, dead = !!(v.dmg && v.dmg.dead), live = !(v.gone || v.down || dead), near = !W._far(pos, 150);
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
  E.jet = Math.max(0, Math.min(1, E.jet + (wh || car.flK > 0.03 ? dt / J.on : -dt / J.off))); // (v0.169 도는 동안엔 배기 불꽃도 켜짐)
  E.burst = Math.max(0, E.burst - dt / J.burstT);
  if (wh) { E.acc += BFX.flame.rate * dt; const n = Math.floor(E.acc); E.acc -= n; puff(BFX.flame, n, 1); }
  // (v0.162 공중 회전) 한 바퀴가 시작될 때마다 배기구에서 펑. (v0.169 흩어지던 불꽃 덩어리는 뺌 — 원은 아래 뒷불 고리가 그리고, 불꽃은 배기구에 붙은 불길로)
  if ((car.flK || 0) > 0.03 && dt > 0) { if (!E.fl) { E.fl = true; pop(1); } } else E.fl = false;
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

  // 3) 뒷불 빛 꼬리 (v0.162 새로): 뒷불이 지나온 자리를 적어 두고, 그 길을 따라 가는 빛 줄 여러 가닥을 매끈한 곡선으로 + 길바닥에 깔리는 붉은 빛. 빠를수록 길고 밝게, 브레이크면 더 밝게
  const R = BFX.trail, H = E.hist; at(BFX.lamp, _a); T.getWorldQuaternion(_q); _l.set(1, 0, 0).applyQuaternion(_q); _c.set(0, 1, 0).applyQuaternion(_q);
  if (H.length && Math.hypot(H[0].x - _a.x, H[0].y - _a.y, H[0].z - _a.z) > 10) H.length = 0;
  if (dt > 0 || !H.length) {
    const o = H.length > 3 && W.t - H[H.length - 2].t > R.hist ? H.pop() : {};
    o.x = _a.x; o.y = _a.y; o.z = _a.z; o.lx = _l.x; o.ly = _l.y; o.lz = _l.z; o.ux = _c.x; o.uy = _c.y; o.uz = _c.z; o.gx = pos.x; o.gy = pos.y; o.gz = pos.z; o.g = v.air ? 0 : 1; o.t = W.t; H.unshift(o);
  }
  E.bk = (E.bk || 0) + ((v.inBrk > 0.3 ? 1 : 0) - (E.bk || 0)) * (1 - Math.exp(-dt * 14));
  // 도는 동안: 지금 뒷불 자리를 도는 축으로 거꾸로 되돌려 가며 원을 그림 (지나온 자리를 적지 않으니 프레임이 낮아도 매끈한 원)
  const O = BFX.halo, fa = car.flA || 0, spin = fa > 0 || (v.flip || 0) > 0;
  if (dt > 0) {
    if (spin) { if (!E.spin) { E.th = 0; E.fa = 0; E.tl = undefined; } const d = fa - E.fa; E.th += d < -Math.PI ? d + 2 * Math.PI : d > Math.PI ? d - 2 * Math.PI : d; E.fa = fa; }
    E.spin = spin; E.hk = Math.min(1, Math.max(0, (E.hk || 0) + (spin ? dt / O.in : -dt / O.out)));
  }
  const hk = E.hk || 0, arc = Math.min(O.arc, E.th || 0) * (spin ? 1 : hk);
  if (hk > 0.01 && arc > 0.05) {
    const N = own ? O.seg[0] : W._far(pos, 60) ? O.seg[2] : O.seg[1], lines = N > O.seg[2] ? R.lines : R.lines.slice(0, 1), mid = at(O.c, _b), rel = _d.copy(_a).sub(mid), ax = _l.set(Math.cos(car.yaw || 0), 0, -Math.sin(car.yaw || 0)).transformDirection(car.matrixWorld), fw = _e.set(0, 0, -1).transformDirection(car.matrixWorld), lag = O.lag / (2 * Math.PI) / Math.max(1, vel.length());
    { const ex = W.eye.x - mid.x, ey = W.eye.y - mid.y, ez = W.eye.z - mid.z, a = (ex * ax.x + ey * ax.y + ez * ax.z) / Math.hypot(ex, ey, ez), b = ex * fw.x + ey * fw.y + ez * fw.z, to = E.tl !== undefined && Math.abs(a) < 0.12 ? Math.sign(E.tl || 1) : a * b > 0 ? -1 : 1; // (보는 쪽에서 늘 벌어져 보이는 쪽으로)
      E.tl = E.tl === undefined ? to * O.tilt : E.tl + (to * O.tilt - E.tl) * (1 - Math.exp(-dt * 9)); }
    for (let i = 0; i <= N; i++) {
      const f = (arc * i) / N, g = Math.min(1, f / O.at), p = _c.copy(rel).applyAxisAngle(ax, -f).multiplyScalar(1 + O.grow * g * g * (3 - 2 * g)), l = 1 / p.length(), j = i * 3;
      const wide = E.tl * g * g * (3 - 2 * g) * p.dot(fw);
      lines.forEach((L, n) => { const P = PTS[n], a = L[0] + wide, b = 1 + L[1] * l; P[j] = mid.x + p.x * b + ax.x * a - vel.x * lag * f; P[j + 1] = mid.y + p.y * b + ax.y * a - vel.y * lag * f; P[j + 2] = mid.z + p.z * b + ax.z * a - vel.z * lag * f; });
    }
    lines.forEach((L, n) => W.bikeTrail.line(PTS[n], N + 1, L[2], O.k * hk * L[3] * (1 + 0.7 * E.bk), L[4], 0, null, mid, ax));
  }
  const s = ease(...R.kmh, kmh) * (1 - hk);
  if (s > 0.01 && H.length > 2) {
    const N = own ? R.seg[0] : W._far(pos, 60) ? R.seg[2] : R.seg[1], LN = own ? R.len : R.lenO, span = Math.min((LN[0] + (LN[1] - LN[0]) * s) / Math.max(8, kmh / 3.6), W.t - H[H.length - 1].t), k = (R.k[0] + (R.k[1] - R.k[0]) * s) * (1 + 0.7 * E.bk);
    if (span > 0.02) {
      const lines = N > R.seg[2] ? R.lines : R.lines.slice(0, 1), Z = lines.length + 1;
      for (let i = 0, h = 1; i <= N; i++) { // 같은 시간 간격으로 다시 찍음
        const t = W.t - (span * i) / N; while (h < H.length - 1 && H[h].t > t) h++; const p = H[h - 1], q = H[h], f = p.t > q.t ? Math.min(1, Math.max(0, (p.t - t) / (p.t - q.t))) : 0, m = (n) => p[n] + (q[n] - p[n]) * f, x = m('x'), y = m('y'), z = m('z'), j = i * 3;
        lines.forEach((L, n) => { const P = PTS[n], a = L[0], b = L[1]; P[j] = x + m('lx') * a + m('ux') * b; P[j + 1] = y + m('ly') * a + m('uy') * b; P[j + 2] = z + m('lz') * a + m('uz') * b; });
        const P = PTS[Z - 1]; P[j] = x; P[j + 1] = m('gy') + 0.03; P[j + 2] = z; GK[i] = m('g') * (y - m('gy') < 1.6 ? 1 : 0);
      }
      lines.forEach((L, n) => W.bikeTrail.line(PTS[n], N + 1, L[2], k * L[3], L[4]));
      if (Z > 2) W.bikeTrail.line(PTS[Z - 1], N + 1, R.road.w, k * R.road.k * W.roadGlow, 0, 1, GK);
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
