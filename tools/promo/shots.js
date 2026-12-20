// 장면 정하기. 시간은 초, 자리는 코스 거리 s(m)·옆 d(왼쪽 +)·높이. 길이는 편집표(dur.json)에서
window.SHOTS = {}; const F_lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
const S_ = (id, o) => { o.dur = (window.DUR[id] || 60) / 30; SHOTS[id] = o; };
const D_ = (id) => (window.DUR[id] || 60) / 30;
const GRID = [['sport', 0], ['horse', 2], ['bit', 0], ['runner', 1], ['classic', 3], ['bike', 1], ['sled', 0], ['rc', 2]].map(([kind, lv]) => ({ kind, lv }));
const gridAt = (F, list, gap = 4.5, s0 = -9) => { F.cast(list); list.forEach((_, i) => F.put(i, s0 - i * gap, 0, i % 2 ? -2.1 : 2.1)); F.ctl = list.map(() => () => F.hold); };
// ---------- 사막: 출발 자리 ----------
const A_TOD = 0.435;
S_('a1', { pre: 1.5, shadow: 45, tod: A_TOD, setup: (F) => gridAt(F, GRID), tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => { const k = t / D_('a1'); return { pos: F.tp(F.lerp(-52, -15.5, k), F.lerp(-0.35, 0.1, k), F.lerp(0.8, 1.05, k)), look: F.tp(4, F.lerp(0.4, 0.1, k), F.lerp(2.7, 2.2, k)), fov: 34 }; } });
S_('a2', { pre: 2.2, shadow: 18, tod: A_TOD, setup: (F) => { gridAt(F, GRID); F.put(0, -15.6, 0, 2.3); F.put(2, -24, 0, 2.2); }, tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => ({ pos: F.rel(1, 1.7 - t * 0.12, 1.6, 2.75 - t * 0.2), look: F.rel(1, 0, 1.72, 0.8), fov: 33 }) });
S_('a3', { pre: 2.0, shadow: 18, tod: A_TOD, setup: (F) => gridAt(F, GRID), tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => ({ pos: F.rel(3, 1.45 - t * 0.25, 1.25, 2.3), look: F.rel(3, 0.05, 1.28, 0), fov: 36 }) });
S_('a4', { pre: 2.0, shadow: 18, tod: A_TOD, setup: (F) => gridAt(F, GRID), tick: (t, F) => { F.S.TEST.lights = t < D_('a4') / 2 ? 2 : 3; },
  cam: (t, F) => ({ pos: F.rel(6, 1.35 - t * 0.1, 1.35, 3.3 - t * 0.22), look: F.rel(6, 0.1, 1.62, 1.1), fov: 34 }) });
S_('a5', { pre: 1.0, shadow: 30, tod: A_TOD, setup: (F) => gridAt(F, GRID), tick: (t, F) => { F.S.TEST.lights = t < D_('a5') / 2 ? 4 : 5; },
  cam: (t, F) => ({ pos: F.tp(-12.5 + t * 0.5, 0.2, 1.0), look: F.tp(-1, 0.1, 5.4), fov: 45 }) });
// 출발: 다 같이 카메라로 달려옴 (긴 렌즈)
S_('b1', { pre: 1.5, shadow: 60, tod: 0.38, setup: (F) => { F.cast(GRID); const P = [[10, 1.8], [8.5, -1.8], [3.5, 2.4], [4.2, -0.2], [-2, -2.6], [-1.5, 0.9], [-6.5, 2.6], [-7, -0.8]]; P.forEach(([s, d], i) => F.put(i, s, 44, d)); F.ctl = GRID.map((_, i) => (c, t) => ({ ...F.follow(i, P[i][1], 66 + 24 * Math.max(0, t + 1.5))(c), boost: i === 5 && t > -1.2 })); }, tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => { const k = t / D_('b1'), h = F.shake(t, 0.02 + 0.05 * F.in(k)); return { pos: F.add(F.tp(72, 0.35, 0.42), h), look: F.add(F.mix(F.tp(40, 0.2, 1.25), F.tp(60, 0.1, 1.1), k), h), fov: F.kf(t, [[0, 13.5], [0.9, 17, F.in], [1.9, 36, F.in]]) }; } });
// ---------- 사막: 오토바이 점프 (자르지 않은 한 컷) ----------
// 왼쪽 옆에서 윌리 → 앞으로 돌아나오며 떠오름(해가 뒤) → 오른쪽(햇빛 받는 쪽)으로 돌며 세 바퀴 → 뒤에서 내려앉아 달려 나감
const JT = 0.44, UP = 43 / 30, DN = 214.88 / 30; // 떠오름 · 내려앉음 (이 컷의 초)
const TAPS = [[0, 0.03], [0.1, 0.15], [0.22, 0.28]]; // 공중에서 누르는 때 (한 바퀴 더 두 번)
const R9M = 0.196; // 가장 느린 때의 빠르기 (떠오름~내려앉음 길이에 맞춰 정함)
const R9K = [[0, 1], [1.25, 1], [1.6, 0.5], [1.95, R9M * 1.15], [2.6, R9M], [5.9, R9M], [6.4, R9M * 1.25], [6.75, 0.45], [7.05, 0.9], [7.25, 1], [8, 1]];
const R9 = (t) => Math.max(0.1, Math.min(1, window.F.spl(t, R9K)));
const C9K = [ // [초, [도는 각°(0 앞 · +오른쪽), 거리, 카메라 높이, 보는 높이, 화각, 기울기]]
  [0, [-92, 4.3, 0.5, 0.95, 44, 0]], [0.75, [-65, 4.1, 0.75, 0.95, 45, 0]], [1.1, [-49, 4.1, 1.35, 0.95, 46, 0]], [1.43, [-32, 4.4, 1.25, 0.95, 46, -0.01]], [1.8, [-17, 5.0, 0.25, 1.02, 46, -0.03]], [2.35, [-1, 5.5, -0.62, 1.24, 45, -0.05]], [3.6, [38, 5.6, -0.6, 0.98, 43, -0.05]], [5.0, [83, 5.1, 0.15, 0.78, 42, 0]], [6.2, [119, 4.9, 0.75, 0.8, 43, 0.05]], [7.16, [146, 5.1, 0.8, 0.9, 46, 0.02]], [7.7, [160, 5.4, 0.8, 1.0, 48, 0]]];
S_('c9', { pre: 0.8, shadow: 20, tod: JT, yawK: 30, rate: (ft) => R9(ft), feel: (ft, F) => 0.5 * F.kf(ft, [[0, 1], [1.2, 1], [1.8, 0], [6.9, 0], [7.2, 0.8]]),
  setup: (F) => { F.cast([{ kind: 'bike', lv: 0 }]); F.put(0, 1771 - 112, 163, 0); F.bk = { at: -1, lag: 0, v: 0 };
    F.ctl = [(c) => { const o = F.follow(0, 0, 400)(c); o.gas = 1; o.brake = 0; o.steer *= 0.6; o.boost = true; if (c.air) { if (F.bk.at < 0) F.bk.at = F.t; const a = F.t - F.bk.at; o.boost = TAPS.some(([p, q]) => a >= p && a < q) || a > 1.6; } return o; }]; },
  cam: (t, F) => { const ft = F.ft, [az, R, h, lh, fov, roll] = F.spl(ft, C9K), a = (az * Math.PI) / 180, B = F.bk, v = F.S.car.u; if (ft > DN) B.lag += (v * Math.min(1, (ft - DN) / 0.75)) / 30; const sh = F.shake(ft, ft < UP ? 0.02 : ft > DN ? 0.085 * Math.exp(-(ft - DN) * 4) : 0);
    return { pos: F.add(F.rel(0, Math.sin(a) * R, h, Math.cos(a) * R - B.lag), sh), look: F.rel(0, 0, lh, 0), fov, roll }; } });
// 앱 안 브라우저로 열었을 때 나오는 화면(open.html)의 세로 그림: c9의 한 순간을 조금 멀리, 아래쪽엔 글자 자리를 비워서
S_('o1', { ...SHOTS.c9, cam: (t, F) => { const c = SHOTS.c9.cam(t, F), k = 1.5, h = 1.35; return { pos: c.pos.map((v, i) => c.look[i] + (v - c.look[i]) * k - (i === 1 ? h : 0)), look: c.look.map((v, i) => v - (i === 1 ? h : 0)), fov: c.fov, roll: (c.roll || 0) * 0.5 }; } }); SHOTS.o1.dur = SHOTS.c9.dur;
// 홈 화면 아이콘(img/icon-180.png · icon-512.png): 빨간 스포츠카 앞모습. 장마다 보는 각이 조금씩 다름
S_('i1', { pre: 0.8, shadow: 14, tod: 0.38, feel: 0.3, setup: (F) => { F.cast([{ kind: 'sport', lv: 0 }]); F.put(0, F.T.length - 90, 120, 0); F.ctl = [F.follow(0, 0, 120)]; }, tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => { const V = [[0, 8.4, 0.85, 0.72, 18.5], [0, 8.4, 0.5, 0.78, 18.5], [7, 8.5, 0.8, 0.74, 19.5], [-9, 8.5, 0.8, 0.74, 20], [-32, 9.2, 1.0, 0.7, 24], [0, 8.4, 1.5, 0.66, 18.5]][Math.min(5, F.k)], a = V[0] * Math.PI / 180; return { pos: F.rel(0, Math.sin(a) * V[1], V[2], Math.cos(a) * V[1]), look: F.rel(0, 0, V[3], 0), fov: V[4], roll: 0 }; } }); SHOTS.i1.dur = 6 / 30;
// ---------- 해안 ----------
const CD = 0.03; // 한낮에 가까운 밝기
// 폰 자세: 핸들처럼 돌린 각(오른쪽 +°) → 화면에선 시계 방향
const phoneAt = (F, deg, u) => { const t = F.ft, a = -deg * Math.PI / 180; F.phone.scr.material.emissiveIntensity = u || 1; F.phone.pose(0.006 * Math.sin(t * 2.3) - 0.0005 * deg, -0.3 + 0.005 * Math.sin(t * 3.1 + 1), -1.0, a, -0.22 + 0.015 * Math.sin(t * 1.9), 0.001 * deg); };
const steerDeg = (F) => { const x = F.S.KB.steer, k = 1 - 0.3 * F.clamp((F.S.car.kmh - 90) / 150, 0, 1), y = Math.min(1, Math.abs(x) / k), a = (-0.55 + Math.sqrt(0.3025 + 1.8 * y)) / 0.9; F._dg = (F._dg ?? 0) + (Math.sign(x) * (1.5 + 88.5 * a) * 0.4 - (F._dg ?? 0)) * 0.2; return F._dg; };
const pInfo = (F) => { if (F.rec) (F.info = F.info || {})[F.k] = [+(F._dg || 0).toFixed(1), Math.round(F.S.car.kmh), Math.round(F.S.car.boost.g * 100)]; };
const phScr = (id) => async (k, F) => { await F.phone.show(`/ph/${id}_${k}.png`); };
S_('p1', { before: phScr('p1'), pre: 1.2, shadow: 45, tod: CD, phone: 1, feel: 0.5, setup: (F) => { F._dg = 0; F.info = {}; F.cast([{ kind: 'sport', lv: 0 }, { kind: 'classic', lv: 3 }, { kind: 'horse', lv: 2 }]); F.put(0, 22, 126, -1.9); F.put(1, 55, 88, -1.9); F.put(2, 105, 96, 2.2); F.ctl = [F.follow(0, (t) => t < -0.05 ? -1.9 : t < 1.1 ? 2.1 : -1.6, 134, { look: 0.62 }), F.follow(1, -1.9, 88), F.follow(2, 2.4, 100)]; }, yawK: 4,
  tick: (t, F) => { phoneAt(F, steerDeg(F) * 1.2, 1.3); pInfo(F); }, cam: (t, F) => ({ pos: F.rel(0, 0, 2.15, -7.0), look: F.rel(0, 0, 0.03, 0), fov: 52 }) });
S_('e1', { pre: 1.9, shadow: 50, tod: CD, hud: 1, play: 1, setup: (F) => { F.cast([{ kind: 'bit', lv: 0 }, { kind: 'sport', lv: 1 }, { kind: 'classic', lv: 2 }, { kind: 'bike', lv: 3 }]); F.put(0, 16, 165, 1.2); F.put(1, 56, 122, 1.2); F.put(2, 94, 125, -1.8); F.put(3, 150, 140, 0); F.ctl = [(c, t) => ({ ...F.follow(0, 1.2, 190)(c), boost: t > 0.22 && t < 0.32 }), F.follow(1, 1.2, 122), F.follow(2, -1.8, 125), F.follow(3, 0, 140)]; } });
// 8비트: 앞차를 들이받아 산산이 → 다시 쌓여 달림
const E2 = (ft) => ft < 0.49 ? 1 : ft < 1.0 ? 0.26 : ft < 1.16 ? 0.26 + (ft - 1.0) * 9 : 1.75;
S_('e2', { pre: 1.0, shadow: 24, tod: CD, rate: E2, setup: (F) => { F.cast([{ kind: 'bit', lv: 0 }, { kind: 'classic', lv: 3 }]); F.put(0, 1112, 165, -1.7); F.put(1, 1150.6, 84, -1.7); F.S.car.dmg.hp = 2; F.ctl = [(c, t) => ({ ...F.follow(0, -1.7, 190)(c), gas: 1, brake: 0 }), F.follow(1, -1.7, 84)]; }, yawK: 3,
  cam: (t, F) => { const h = F.shake(F.ft, F.ft > 0.46 ? 0.06 * Math.exp(-(F.ft - 0.46) * 4) : 0.008), k = F.ease((F.ft - 0.3) / 0.6); return { pos: F.add(F.rel(0, F.lerp(-4.0, -3.5, k), 1.05, F.lerp(4.0, 3.5, k)), h), look: F.rel(0, 0.1, F.lerp(0.75, 0.95, k), F.lerp(1.0, 0.0, k)), fov: 47 }; } });
S_('h1', { pre: 1.0, shadow: 24, tod: CD, rate: 0.6, setup: (F) => { F.cast([{ kind: 'horse', lv: 2 }, { kind: 'sport', lv: 0 }]); F.put(0, 60, 126, 0); F.put(1, 76.8, 92, 0); F.ctl = [(c, t) => ({ ...F.follow(0, 0, 140)(c), boost: t > -0.1 && t < 0.06 }), F.follow(1, 0, 92)]; },
  cam: (t, F) => { const h = F.shake(t, 0.02), k = t / 0.88; return { pos: F.add(F.rel(1, F.lerp(-3.3, -2.5, k), 0.5, F.lerp(4.4, 7.5, k)), h), look: F.mix(F.rel(1, 0, 1.4, 0.3), F.rel(0, 0, 1.3, 0.5), F.lerp(0.45, 0.88, k)), fov: 52 }; } });
S_('m1', { pre: 1.2, shadow: 20, tod: CD, setup: (F) => { F.cast([{ kind: 'runner', lv: 1 }, { kind: 'sport', lv: 2 }]); F.put(0, 60, 110, -1.5); F.put(1, 63, 110, 1.0); F.ctl = [(c, t) => ({ ...F.follow(0, -1.5, 112)(c), boost: t > 0.33 && t < 0.48 }), F.follow(1, 1.0, 108)]; }, yawK: 3,
  cam: (t, F) => { const h = F.shake(t, 0.025), k = t / 1.43; return { pos: F.add(F.rel(1, F.lerp(3.6, 3.0, k), 1.05, F.lerp(3.7, 4.3, k)), h), look: F.rel(1, F.lerp(0.6, 0.3, k), F.lerp(1.15, 0.9, k), F.lerp(-0.9, -0.3, k)), fov: 52 }; } });
// 게임 화면 그대로 (속도판·순위·지도)
S_('d2', { pre: 1.6, shadow: 60, tod: 0.3, hud: 1, play: 1, setup: (F) => { F.cast([{ kind: 'sport', lv: 0 }, { kind: 'bike', lv: 1 }, { kind: 'horse', lv: 2 }, { kind: 'bit', lv: 4 }]); F.put(0, 1770, 140, 0.4); F.put(1, 1770 + 20, 140, -2.3); F.put(2, 1770 + 12, 140, 2.4); F.put(3, 1770 + 29, 140, 0.6); F.ctl = [(c, t) => ({ ...F.follow(0, 0.1, 250)(c), boost: t > -0.4 }), F.follow(1, -2.4, 150), F.follow(2, 2.6, 138), F.follow(3, 0.9, 154)]; } });
S_('d5', { pre: 1.3, shadow: 36, tod: CD, setup: (F) => { F.cast([{ kind: 'rc', lv: 2 }, { kind: 'classic', lv: 1 }, { kind: 'sport', lv: 0 }]); F.put(0, 1095, 120, 0); F.put(1, 1115, 84, 1.5); F.put(2, 1122, 84, -1.7); F.ctl = [(c, t) => ({ ...F.follow(0, 0, 160)(c), boost: t > -1.2 }), F.follow(1, 1.5, 84), F.follow(2, -1.7, 84)]; }, yawK: 3,
  cam: (t, F) => { const h = F.shake(t, 0.03 + 0.1 * Math.max(0, t - 0.5)); return { pos: F.add(F.tp(1181, -0.2, 0.4), h), look: F.add(F.rel(0, 0, 1.2, 2), h), fov: F.lerp(26, 48, F.in(t / 0.96)) }; } });
// ---------- 겨울 밤 ----------
S_('p2', { before: phScr('p2'), pre: 1.0, shadow: 45, phone: 1, feel: 0.4, setup: (F) => { F._dg = 0; F.info = {}; F.cast([{ kind: 'sport', lv: 0 }, { kind: 'classic', lv: 1 }]); F.put(0, 188, 82, -1.5); F.put(1, 1200, 0, 3); F.ctl = [F.follow(0, (t, c) => F.kf(c.trackS, [[190, -2], [222, -1.5], [250, 1.6], [275, 1.2]]), 80), () => F.hold]; }, yawK: 3.5,
  tick: (t, F) => { phoneAt(F, steerDeg(F) * 1.2, 0.43); pInfo(F); }, cam: (t, F) => ({ pos: F.rel(0, 0.4, 2.15, -7.0), look: F.rel(0, -0.5, 0.02, 0), fov: 54 }) });
S_('w1', { pre: 2.0, shadow: 45, setup: (F) => { F.CAR.SLED.h = 9; F.cast([{ kind: 'sled', lv: 0 }]); F.S.car.autoReturn = true; F.put(0, 10, 120, -1); F.ctl = [(c, t) => ({ ...F.follow(0, -1, 118)(c), boost: true })]; }, yawK: 2,
  cam: (t, F) => { const d = F.sun(0), k = t / D_('w1'), D = F.lerp(19, 16, k), g = F.rel(0, 0, 1.05, F.lerp(0.5, -0.5, k)); return { pos: g.map((v, i) => v - d[i] * D), look: [g[0], g[1] - 0.1, g[2]], fov: 25 }; } });
S_('d3', { pre: 1.5, shadow: 30, setup: (F) => { F.cast([{ kind: 'sport', lv: 0 }, { kind: 'bike', lv: 1 }]); F.put(0, 1430, 112, -0.5); F.put(1, 1200, 0, 1.5); F.ctl = [(c, t) => ({ ...F.follow(0, 0.5, 112)(c), drift: t > -0.85 && t < 0.0 }), () => F.hold]; }, yawK: 3,
  cam: (t, F) => { const h = F.shake(t, 0.02); return { pos: F.add(F.rel(0, F.lerp(2.7, 1.7, t), 0.45, F.lerp(-5.2, -5.9, t)), h), look: F.rel(0, -0.2, 1.45, 4), fov: 50 }; } });
// ---------- 사막: 변신 · 추락 · 몰려가기 ----------
S_('k1', { pre: 0.7, shadow: 24, tod: 0.36, setup: (F) => { F.cast([{ kind: 'classic', lv: 3 }, { kind: 'sport', lv: 0 }]); F.put(0, 2440, 96, 1.3); F.put(1, 2457, 60, 1.3); F.ctl = [(c, t) => ({ ...F.follow(0, 1.3, 120)(c), boost: t > -0.6 }), F.follow(1, 1.3, 60)]; }, yawK: 3,
  cam: (t, F) => { const h = F.shake(t, 0.025), k = t / 1.43; return { pos: F.add(F.rel(0, F.lerp(-3.6, -3.0, k), 0.55, F.lerp(8.5, 7.2, k)), h), look: F.rel(0, 0.2, F.lerp(1.3, 2.5, F.ease(k * 1.6)), 0), fov: 54 }; } });
S_('d4', { pre: 0.5, shadow: 30, tod: 0.38, rate: (ft) => ft < 0.22 ? 1 : 0.4, setup: (F) => { F.cast([{ kind: 'sport', lv: 0 }, { kind: 'bike', lv: 1 }]); F.put(0, 1278, 212, 3.0, -0.2); F.put(1, 1100, 0, 3); F.ctl = [() => ({ steer: 0.05, gas: 1, brake: 0 }), () => F.hold]; }, yawK: 3,
  cam: (t, F) => { const g = F.vis(0).position, h = F.shake(F.ft, F.ft > 0.3 ? 0.1 * Math.exp(-(F.ft - 0.3) * 4) : 0.01); return { pos: F.add(F.tp(1331, -15, -1.2), h), look: [g.x, g.y + 0.5, g.z], fov: 40 }; } });
S_('d7', { pre: 1.6, shadow: 75, tod: 0.465, setup: (F) => { F.cast(GRID); const P = [[0, 1.5], [-4.5, -1.7], [-8, 2.0], [-12, -0.3], [-15, -2.4], [-18, 1.4], [-24, -1.4], [-27, 2.2]]; P.forEach(([s, d], i) => F.put(i, 2778.8 + s, 128, d)); F.ctl = GRID.map((_, i) => F.follow(i, (t) => P[i][1] + 0.5 * Math.sin(t * 1.3 + i), 138 + (i % 3) * 2)); }, yawK: 2,
  cam: (t, F) => { const k = t / 0.96, s = F.S.car.trackS; return { pos: F.ground(F.tp(s - F.lerp(50, 43, k), F.lerp(2.5, 1.2, k), F.lerp(5.6, 4.2, k)), 2), look: F.tp(s + 30, 1.0, 3.6), fov: 34 }; } });
// 마지막: 다 같이 결승선으로 (능력을 한꺼번에)
const FIN = [['sport', 0], ['horse', 2], ['bit', 0], ['runner', 1], ['classic', 3], ['bike', 0], ['sled', 0], ['rc', 2]].map(([kind, lv]) => ({ kind, lv }));
S_('d8', { pre: 2.0, shadow: 45, tod: 0.4, rate: (ft) => F_lerp(0.6, 0.2, ft / 1.1), setup: (F) => { F.CAR.SLED.h = 4.4; F.cast(FIN); const L = 2778.8, P = [[-14, 0.3], [-19, -2.6], [-16, 2.9], [-9, -1.3], [-26, 1.6], [-23, 0.3], [-24, -2.2], [-36, -0.6]]; P.forEach(([s, d], i) => F.put(i, L - 53 + s, 120, d)); F.S.others[5].autoReturn = true;
    const V = [118, 124, 118, 112, 126, 136, 122, 132]; F.ctl = FIN.map((o, i) => (c, t) => { const u = F.follow(i, P[i][1], V[i])(c); if (o.kind === 'horse') u.boost = t > 0.1 && t < 0.2; if (o.kind === 'classic') u.boost = t > -1.9; if (o.kind === 'bike') u.boost = t > -1.2; if (o.kind === 'sled') u.boost = t > -1.6; if (o.kind === 'rc') u.boost = t > -1.2; if (o.kind === 'sport') u.boost = t > -0.8; return u; }); }, yawK: 3,
  cam: (t, F) => { const h = F.shake(t, 0.03); return { pos: F.add(F.tp(27, -0.2, 0.5), h), look: F.tp(0, 0, 2.4), fov: 34 }; } });
// 끝: 게임 첫 화면처럼 해 지는 출발선에 선 차 + 로고
// 마지막: 게임 처음 화면과 같은 구도(뒤에서 8~9m, 차는 왼쪽 · 노을과 출발 문은 가운데)로 천천히 다가감 (2026-12-21 사용자 "약간 카메라가 차에 너무 가까워")
S_('z1', { pre: 1.0, shadow: 30, tod: 0.452, feel: 0, setup: (F) => { F.cast([{ kind: 'sport', lv: 0 }]); F.put(0, F.T.length - 40, 0, 1.75); F.ctl = [() => F.hold]; }, tick: (t, F) => { F.S.TEST.lights = 0; },
  cam: (t, F) => { const k = t / D_('z1'), L = F.lerp, R = L(9.3, 8.1, k), a = L(153.6, 152.4, k) * Math.PI / 180; return { pos: F.rel(0, Math.sin(a) * R, L(1.27, 1.14, k), Math.cos(a) * R), look: F.rel(0, L(2.1, 1.75, k), 1.1, 6), fov: 44 }; } });
