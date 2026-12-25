// 부서짐 그림 (v0.034): 차마다 덜렁·떨어진 부품(뼈)·찌그러짐·유리 금, 떨어져 나간 조각(굴러가다 섬, 지나가는 차에 차임),
// 연기(내구도가 낮을수록 짙게, 완전히 부서지면 검게)·불꽃(긁히거나 박을 때)·잔해 부스러기
import { bikeFx } from '../bike/fx.js';
import { LightTrail } from '../bike/trail.js';
import { bitFx, bitScrap } from '../bit/fx.js';
import * as THREE from 'three';
import { PART, PARTS } from '../carmodel/partlist.js';
import { DENT_N, CRACK_N } from '../carmodel/materials.js';
import { RULES, OK, LOOSE, OFF, FX } from '../damage.js';
import { Skids } from './skids.js';
import { SandSpray, SAND, PAL } from './sand.js';
import { edgeKind } from '../circuit.js';
import { DESERT, washDist } from '../desert.js';
import { landDist } from './coast.js';

const PI = Math.PI;
const rand = (a, b) => a + Math.random() * (b - a);
// 바퀴 효과 세기 (v0.043): brakeMark = 급브레이크 자국 짙기 (사이드 = 1), …Sp = 이 속도(m/s)면 (거의) 가장 많이,
// 나머지 = 바퀴 하나가 1초에 내는 알갱이·먼지 수 (가장 많을 때). 모래·흙·물 = 맵 밖, gravel = 갓길(흙길)
// v0.048 달릴 때 이펙트 (사용자 결정: 배기 불꽃·브레이크 달아오름·후미등 빛 꼬리·드리프트 연기 진하게, 세기 '중간') — 임시값
// (v0.055 사용자 요청 "결승선 폭죽·꽃가루, 우승 차 둘레 카메라, 점수 발표 반짝임" — 세기 '중간') 축하: 꽃가루·폭죽
//   꽃가루: 첫 차 win개·다음 차마다 fin개 — 반은 결승 문 들보(높이 band m)에서 사방으로 out m/s, 반은 기둥 꼭대기에서 길 쪽 위로 쏨(cannon: 안쪽·위 m/s),
//     수명·크기(m, 화면에서 보이게 실제 색종이보다 큼), 중력 배율·공기 저항·하늘거림, 스스로 빛남(glow)
//   폭죽: 초속 up m로 쏘아 fuse초 뒤 터짐 (꼬리 불티 1초에 trail개), 터지면 n개가 speed m/s로 · 빛 cols (금·빨강·파랑·초록·하양·보라)
//   line: 결승선 — 첫 차 win발·다음 차마다 fin발, gap초 간격, 결승선 너머 ahead m · 옆 side m에서 (결승선을 지나는 차 앞 하늘에서 터지게)
//   ring: 우승 발표 — 우승 차 둘레 r m, 카메라가 보는 쪽 ±spread/2 rad에서
const PARTY = {
  conf: { win: 260, fin: 70, band: [5.75, 6.45], out: [1.2, 4.2], cannon: { in: [2.5, 6], up: [5, 9] }, life: [4.5, 6.5], size: [0.2, 0.28], grav: 0.3, drag: 2.2, sway: 1.8, glow: 0.45,
    cols: [[0.95, 0.18, 0.24], [1, 0.78, 0.12], [0.18, 0.55, 1], [0.2, 0.85, 0.4], [1, 1, 1], [0.85, 0.3, 0.95]] },
  shell: { up: [17, 20], fuse: [1.2, 1.45], trail: 70 }, // (약 16m 높이에서 터짐 — 3인칭 카메라 위쪽 끝 안)
  burst: { n: 80, speed: [8, 12.5], life: [1.0, 1.6], size: 0.16, grav: 0.3 },
  cols: [[5, 3.1, 1.1], [5, 0.9, 0.55], [1.2, 2.3, 6], [1.3, 5, 1.7], [4.4, 4.4, 4.6], [3.6, 1.2, 5.2]],
  line: { win: 6, fin: 1, gap: 0.45, ahead: [50, 90], side: [8, 22] },
  ring: { r: [55, 85], spread: 1.3 },
};

const RUN = {
  exhaust: [0.17, 0.38, 2.29], exDir: [0, 0.06, 1], // 배기구 끝 (차 모양 좌표, 오른쪽 — 왼쪽은 x 반대) · 나가는 쪽: v0.052 뒤 가운데 두 개, 뒤로 (예전엔 뒷바퀴 앞 옆구리)
  popRpm: 5600, popKmh: 45, // 이보다 높게 돌다 올려 변속하거나 가속을 떼면 펑 (뗄 땐 2~4번 타닥)
  pop: { n: 9, life: [0.08, 0.18], size: [0.16, 0.6], out: [3, 6], col: [5.2, 4.3, 3.4] }, // 펑 한 번: 불꽃 덩어리 수·수명·크기(처음 → 끝)·뿜는 빠르기·밝기
  boost: { rate: 95, life: [0.07, 0.16], size: [0.14, 0.42], out: [6, 10], col: [2.4, 3.0, 5.2] }, // 부스트: 1초에 덩어리 수 (파르스름한 불꽃)
  heatUp: 1.3, heatK: 45, cool: [0.1, 250], glow: [1.0, 0.24, 0.035], glowK: 2.6, // 디스크: (페달 × (속도/45)²) × 1.3 /초로 달고 (0.1 + 속도/250)/초로 식음 → 빛 = 열² × 2.6 (주황빛)
  // 후미등 꼬리: 시속 110 → 220km에 길이 0.05 → 0.11초 간 거리, 빛, 3인칭 내 차는 길이 35% (카메라 쪽으로 뻗어서)
  // (v0.050 사용자 요청 "진짜 후미등에서 잔상, 가로로 길어질수록 가로 빛이 가운데만 남게" → "왼쪽·오른쪽 후미등 따로 그 등 가운데로 모이게,
  //   점 말고 가로로 이어지게"): 후미등 하나(차 모양 좌표: 안쪽 끝 x[0]·z[0] ~ 바깥 끝 x[1]·z[1], 높이 y)마다 가로로 이어진 빛 띠 하나 —
  //   머리는 등 너비 그대로, 꼬리 끝은 그 등 가운데로 모여 너비 end배 (길수록 더 모임: 가장 짧을 때 end[0] → 가장 길 때 end[1]), 밝기 k,
  //   띠의 가장 얇은 반 두께 h (등 높이 약 7.6cm의 반 — 옆에서 봐도 안 사라지게)
  trail: { kmh: [110, 220], t: [0.05, 0.11], col: [3.2, 0.14, 0.07], own: 0.35, lamp: { x: [0.08, 0.84], z: [2.235, 2.11], y: 0.83, end: [0.55, 0.12], k: 0.5 }, h: 0.038 },
  driftSmoke: 1.6, driftLife: 1.5, driftSize: 1.3, driftAlpha: 1.35, // 드리프트 연기: 많이·오래·크게·진하게
  // (v0.072 사용자 요청 "드리프트 이펙트 멋있게" — 사용자 결정: 타이어 연기 더 크고 풍성하게 + 뒷바퀴 불티) 드리프트 각이 ang[0] → ang[1]°일 때 k = 0 → 1:
  //   연기는 그만큼 더 많이(rate)·오래(life)·크게(size, 처음 크기 size0)·진하게(alpha), 더 넓은 자리에서 나옴(spread m),
  //   불티는 도로 위 뒷바퀴에서 1초에 sparks × k개 (초속 sparkSp m 넘을 때), 수명 sLife초 — 해를 마주 보면 연기가 노을빛에 환하게 비침 (PF 앞쪽 산란)
  drift: { ang: [8, 40], rate: 0.6, life: 0.25, size: 0.4, size0: 0.3, alpha: 0.12, spread: 0.3, cap: 24, sparks: 120, sparkSp: 8, sLife: [0.3, 0.6], sOut: [2, 5.5], sUp: [1, 3.6] },
  // (v0.050 사용자 요청 "배기구에서 부스터 불꽃"): 부스트 중 양쪽 배기구에서 뿜는 불길 — 바깥 불길(outer)·안쪽 심(core)마다 길이(m)·반 두께(m)·
  //   빛(배기구 쪽 → 끝 쪽). 배기구가 나가는 쪽으로 (v0.052 뒤로 곧게),
  //   켤 때 on초에 걸쳐 켜지며 burst배로 길게 뿜었다가 burstT초에 걸쳐 줄고, 끌 때 off초에 걸쳐 꺼짐, 길이는 프레임마다 ±flick 떨림
  jet: { outer: { len: 1.05, w: 0.12, c0: [1.7, 2.5, 7.0], c1: [3.6, 0.8, 3.4] }, core: { len: 0.45, w: 0.055, c0: [4.8, 5.8, 9.0], c1: [2.1, 2.8, 7.5] },
    on: 0.06, off: 0.12, burst: 1.45, burstT: 0.3, flick: 0.16 },
};
// v0.049 완전히 부서짐 = 폭발·불길 (사용자 결정, 세기 '중간') — 임시값: 불덩이 수·수명·크기(처음 → 끝)·튀는 빠르기, 검은 연기 덩어리, 불꽃 줄기,
//   그 뒤 엔진룸(차 모양 좌표)에서 불길 (1초에 rate개 × 세기, burn초에 걸쳐 약해짐 — 그 뒤는 검은 연기만), 날아가는 부품 위로·옆으로 빠르기
const BOOM = { fire: { n: 46, life: [0.45, 0.95], size: [0.7, 2.9], out: [3, 9], col: [3.4, 2.1, 1.0], a: 0.6 }, smoke: { n: 24, life: [2.5, 4.8], size: [1.4, 5.2] }, sparks: 46,
  flame: { at: [0, 0.75, -1.35], rate: 26, life: [0.45, 0.9], size: [0.4, 1.15], burn: 45, col: [3.0, 1.55, 0.6], a: 0.5 }, part: { up: [6, 10], side: 5 } };
// (v0.081 클래식 로봇에게 밟힘 — 사용자 결정 '납작해지고 내구도 크게 깎임') 납작한 시간(= DMG.flat)·가장 납작할 때 높이 배율·옆으로 퍼짐, 부스러기 수
const SCRAP = ['hood', 'trunk', 'door_l', 'door_r', 'fender_l', 'fender_r', 'wing', 'splitter', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']; // (v0.176 뺏어 간 탈것이 부서질 때 날아가는 큰 부품)
export const STOMP = { dur: 3, low: 0.32, wide: 1.07, chips: 30 };
// 납작한 정도 (모양 배율 [위아래, 옆]): 0.12초에 쿵 눌리고 → 그대로 → 끝 0.45초에 통 튀어 오르며 펴짐 (살짝 넘쳤다 돌아옴)
export function flatScale(look, out) {
  const t = look && look.flatT > 0 ? look.flatT : 0;
  if (t <= 0) return out.set(1, 1);
  const e = STOMP.dur - t, L = STOMP.low;
  let k;
  if (e < 0.12) k = 1 - (1 - L) * (e / 0.12);
  else if (t > 0.45) k = L;
  else { const u = 1 - t / 0.45, c1 = 1.70158, b = 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2; k = L + (1 - L) * b; }
  return out.set(k, 1 + (STOMP.wide - 1) * Math.min(1, (1 - k) / (1 - L)));
}
// (v0.081 클래식 로봇 발 디딤 먼지 — 임시값) 덩어리 수·퍼지는 빠르기(m/s)·위로·차 속도를 따라가는 몫·수명·크기(처음 → 끝)·짙기·색, 부스러기 수
const STEP = { n: 9, out: [1.2, 3.2], up: [0.2, 0.9], keep: 0.25, life: [0.7, 1.3], size: [0.5, 1.6, 2.6], a: 0.22, road: [0.74, 0.71, 0.66], sand: [0.86, 0.76, 0.56], red: [0.74, 0.5, 0.31], chips: 5 }; // (red: v0.118 사막 붉은 모래)
const HOOF = { ...STEP, n: 2, out: [0.4, 1.4], up: [0.2, 0.7], keep: 0.12, life: [0.35, 0.7], size: [0.15, 0.4, 0.8], a: 0.1, chips: 1 }; // (v0.095 말발굽)
const WHEELS = [[1.2, -0.8], [1.2, 0.8], [-1.4, -0.8], [-1.4, 0.8]]; // 바퀴 자리 (앞, 왼쪽): 앞오른쪽 · 앞왼쪽 · 뒤오른쪽 · 뒤왼쪽 (tumble.js와 같은 차례)
const WHEELS_S = [[0.35, -0.28], [0.35, 0.28], [-0.3, -0.28], [-0.3, 0.28]]; // (v0.131 RC카: look.small — 바퀴 자리·먼지·연기가 작음)
const TIRE = { brakeMark: 0.55, sandSp: 14, sand: 110, sandDust: 16, dirtSp: 16, dirt: 60, dirtDust: 13, waterSp: 8, water: 130, gravelSp: 18, gravel: 40, gravelDust: 11 };

// ---------- 차 한 대의 부서진 모습 (같은 차의 여러 등급 모양에 똑같이) ----------
// 덜렁: 경첩(기준점)을 축으로 base만큼 벌어지고, 빠를수록 lift만큼 더(바람), 흔들림 amp (f Hz 정도)
const SWING = {
  hood: { ax: 'x', base: 0.07, lift: 0.2, amp: 0.05, f: 9 }, // 경첩이 앞유리 쪽: 앞이 들림
  trunk: { ax: 'x', base: -0.1, lift: -0.12, amp: 0.05, f: 8 },
  door_r: { ax: 'y', base: 0.16, lift: -0.1, amp: 0.06, f: 6 }, // 앞 경첩: 빠르면 바람이 도로 닫음
  door_l: { ax: 'y', base: -0.16, lift: 0.1, amp: 0.06, f: 6 },
  bumperF: { ax: 'z', base: 0.07, amp: 0.025, f: 11, drop: 0.035, side: true },
  bumperR: { ax: 'z', base: 0.07, amp: 0.025, f: 10, drop: 0.035, side: true },
  wing: { ax: 'z', base: 0.12, amp: 0.05, f: 13, side: true },
  splitter: { ax: 'x', base: -0.035, amp: 0.02, f: 15, drop: 0.035 },
  diffuser: { ax: 'x', base: 0.05, amp: 0.02, f: 14, drop: 0.03 },
  skirt_r: { ax: 'z', base: 0.03, amp: 0.015, f: 12, drop: 0.04 },
  skirt_l: { ax: 'z', base: -0.03, amp: 0.015, f: 12, drop: 0.04 },
};
const LOOK_PARTS = [...new Set([...RULES.map((r) => r.id), ...RULES.flatMap((r) => r.with)])];

export class DamageLook {
  // models: 같은 차의 등급별 모양 (CarModel) — 칠·유리 재질은 같이 씀
  constructor(models) {
    this.models = models;
    this.paint = models[0].paint;
    this.glass = models[0].glass;
    this.ver = -1;
    this.state = new Uint8Array(PARTS.length);
    this.phase = Math.random() * 10;
    this.color = [0.5, 0.5, 0.5]; // 차 바탕색 (부스러기 색, scene이 도색을 바꿀 때 넣음)
    this.side = 1;
  }

  reset() {
    this.state.fill(0);
    for (const m of this.models) for (const id of LOOK_PARTS) { const b = m.bones[PARTS[id].name]; b.scale.setScalar(1); b.position.copy(m.rest[PARTS[id].name]); if (SWING[PARTS[id].name]) b.rotation.set(0, 0, 0); }
    if (this.paint.userData.uDentN) this.paint.userData.uDentN.value = 0;
    if (this.glass.userData.uCrackN) this.glass.userData.uCrackN.value = 0;
    this.ver = -1;
    this.fire = 0; this.boomT = -1e9; // (v0.049 폭발·불길)
    this.flatT = 0; // (v0.081 밟혀 납작)
  }

  // 손상 값이 바뀌었으면: 떨어진 부품 숨김, 찌그러짐·금 값
  sync(dmg) {
    if (dmg.ver === this.ver) return;
    this.ver = dmg.ver;
    for (const id of LOOK_PARTS) {
      const st = dmg.parts[id];
      if (st === this.state[id]) continue;
      this.state[id] = st;
      const name = PARTS[id].name;
      for (const m of this.models) {
        const b = m.bones[name];
        b.scale.setScalar(st === OFF ? 1e-4 : 1);
        if (st !== LOOSE && SWING[name]) { b.rotation.set(0, 0, 0); b.position.copy(m.rest[name]); }
      }
    }
    // 덜렁이는 범퍼·윙이 처지는 쪽: 많이 찌그러진 쪽
    let sx = 0;
    for (const d of dmg.dents) sx += d.x * d.d;
    this.side = sx < 0 ? -1 : 1;
    const U = this.paint.userData;
    if (U.uDentN) {
      const n = Math.min(DENT_N, dmg.dents.length);
      for (let i = 0; i < n; i++) {
        const d = dmg.dents[i];
        U.uDentP.value[i].set(d.x, d.y, d.z, d.r);
        U.uDentD.value[i].set(d.dx, d.dy, d.dz, d.d);
      }
      U.uDentN.value = n;
    }
    const G = this.glass.userData;
    if (G.uCrackN) {
      const n = Math.min(CRACK_N, dmg.cracks.length);
      for (let i = 0; i < n; i++) { const c = dmg.cracks[i]; G.uCrack.value[i].set(c.x, c.z, c.s, c.seed); }
      G.uCrackN.value = n;
    }
  }

  // 덜렁이는 부품: 빠를수록 더 벌어지고 흔들림
  animate(dt, kmh, t) {
    const fast = Math.min(1, (kmh / 200) ** 2), shake = Math.min(1, 0.25 + kmh / 40);
    for (const id of LOOK_PARTS) {
      if (this.state[id] !== LOOSE) continue;
      const name = PARTS[id].name, sw = SWING[name];
      if (!sw) continue;
      const sg = sw.side ? this.side : 1;
      const a = sg * (sw.base + (sw.lift || 0) * fast) + sw.amp * shake * Math.sin(t * sw.f + this.phase + id) * (0.6 + 0.4 * Math.sin(t * 2.3 + id));
      for (const m of this.models) {
        const b = m.bones[name];
        b.rotation[sw.ax] = a;
        if (sw.drop) b.position.y = m.rest[name].y - sw.drop * (0.7 + 0.3 * Math.sin(t * sw.f * 0.7 + id));
      }
    }
  }
}

// ---------- 떨어진 조각: 부품 그물을 잘라 와서 따로 날림 ----------
// 조각 그물은 차 좌표 그대로 (도색이 그대로 붙어 있게) → 그리는 행렬 = 자리 c · 방향 q · (−기준점)
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const ATTRS = ['position', 'normal', 'uv', 'aCut', 'aEdge', 'color'];

function cutPart(geo, id) {
  const si = geo.attributes.skinIndex, idx = geo.index.array;
  const map = new Map(), tri = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (si.getX(a) !== id || si.getX(b) !== id || si.getX(c) !== id) continue;
    for (const v of [a, b, c]) { if (!map.has(v)) map.set(v, map.size); tri.push(map.get(v)); }
  }
  if (!tri.length) return null;
  const g = new THREE.BufferGeometry();
  for (const name of ATTRS) {
    const src = geo.attributes[name];
    if (!src) continue;
    const n = src.itemSize, out = new src.array.constructor(map.size * n);
    for (const [v, k] of map) for (let j = 0; j < n; j++) out[k * n + j] = src.array[v * n + j];
    g.setAttribute(name, new THREE.BufferAttribute(out, n));
  }
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(map.size).fill(id), 1));
  g.setIndex(tri);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

class Debris {
  constructor(max = 14) {
    this.max = max;
    this.list = [];
    this.cache = new Map(); // kit → Map(부품 → [{ mat, geo }])
  }

  parts(kit, id) {
    let k = this.cache.get(kit);
    if (!k) this.cache.set(kit, (k = new Map()));
    if (!k.has(id)) {
      let list = [];
      for (const [mat, geo] of Object.entries(kit.geos)) { const g = cutPart(geo, id); if (g) list.push({ mat, geo: g }); }
      // 아주 작은 재질 묶음(전체 삼각형의 8% 밑: 볼트·장식 띠 등)은 뺌 → 조각 하나 그리는 횟수를 줄임
      const tri = (e) => e.geo.index.count / 3, all = list.reduce((a, e) => a + tri(e), 0);
      list = list.filter((e) => tri(e) >= all * 0.08);
      k.set(id, list);
    }
    return k.get(id);
  }

  // model: 떨어지는 차 모양 (CarModel, 지금 자세), kit: 그물을 잘라 올 등급, vel: 차 속도 (화면 좌표)
  spawn(model, kit, id, vel, scene) {
    const parts = this.parts(kit, id);
    if (!parts.length) return null;
    const name = PARTS[id].name, bone = model.bones[name], pv = model.rest[name] ? PARTS[id].pivot : [0, 0, 0];
    model.updateMatrixWorld(true);
    const meshes = parts.map(({ mat, geo }) => ({ geo, mat: mat === 'paint' ? model.paint : mat === 'glass' ? model.glass : mat === 'helmet' ? model.helmet : model.kit.materials.get(mat) }));
    return this.add(meshes, new THREE.Vector3(...pv), bone.matrixWorld, model.getWorldPosition(new THREE.Vector3()), name.startsWith('wheel'), vel, scene);
  }

  // 조각 하나 (v0.080 클래식도 씀): meshes = [{ geo (모양 좌표, boundingBox 있음), mat }], pivot = 그 모양 좌표의 기준점, boneWorld = 지금 기준점 자리·방향, from = 차 자리
  add(meshes, pivot, boneWorld, from, wheel, vel, scene) {
    boneWorld.decompose(_p, _q, _s);
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    const box = new THREE.Box3();
    for (const { mat, geo } of meshes) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true; // (그림자는 안 드리움: 조각이 작아 티가 안 나고 그리는 횟수만 늘어서)
      group.add(mesh);
      box.union(geo.boundingBox);
    }
    pivot = pivot.clone();
    const center = box.getCenter(new THREE.Vector3()).sub(pivot), ext = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const thin = ext.x <= ext.y && ext.x <= ext.z ? 0 : ext.y <= ext.z ? 1 : 2; // 가장 얇은 축: 이 축이 위를 보게 눕힘
    const out = _v.copy(_p).sub(from); out.y = 0;
    if (out.lengthSq() < 1e-4) out.set(rand(-1, 1), 0, rand(-1, 1));
    out.normalize();
    const d = {
      group, pivot, center, ext, thin, wheel, rest: false, age: 0, scene: null,
      c: _p.clone(), q: _q.clone(),
      v: vel.clone().multiplyScalar(wheel ? 0.92 : rand(0.55, 0.85)).addScaledVector(out, rand(1.5, 3.5)).add(new THREE.Vector3(0, rand(1.5, 4), 0)),
      w: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 11)),
    };
    if (wheel) { d.w.crossVectors(_up, vel).divideScalar(0.33); d.axle = new THREE.Vector3(1, 0, 0); } // 굴러감 (바퀴 축 = 조각의 x)
    this._pose(d);
    this.list.push(d);
    scene.add(d.group); d.scene = scene;
    while (this.list.length > this.max) this.remove(this.list[0]);
    return d;
  }

  _pose(d) {
    _m.compose(d.c, d.q, _s.set(1, 1, 1));
    d.group.matrix.copy(_m).multiply(new THREE.Matrix4().makeTranslation(-d.pivot.x, -d.pivot.y, -d.pivot.z));
    d.group.matrixWorldNeedsUpdate = true;
  }

  remove(d) {
    if (d.scene) d.scene.remove(d.group);
    this.list.splice(this.list.indexOf(d), 1);
  }

  clear() { while (this.list.length) this.remove(this.list[0]); }

  // ground(x, z, y) = 그 자리 바닥 높이 (화면 좌표), wall(d) = 가드레일 안으로 되돌림, cars: [{ p: 위치, v: 속도 }] 지나가며 참
  update(dt, ground, wall, cars) {
    for (const d of this.list) {
      d.age += dt;
      if (d.rest) {
        for (const c of cars) {
          if (c.v.lengthSq() < 9) continue;
          const dx = d.c.x - c.p.x, dz = d.c.z - c.p.z;
          if (dx * dx + dz * dz > 3.2 || Math.abs(d.c.y - c.p.y) > 1.5) continue;
          d.rest = false;
          d.v.copy(c.v).multiplyScalar(rand(0.5, 0.8)).add(_v.set(dx, 0, dz).normalize().multiplyScalar(2)).setY(rand(1, 2.5));
          d.w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(8);
          break;
        }
        if (d.rest) continue;
      }
      d.v.y -= 9.81 * dt;
      d.v.multiplyScalar(Math.exp(-dt * 0.15)); // 공기 저항
      d.c.addScaledVector(d.v, dt);
      const wl = d.w.length();
      if (wl > 1e-5) d.q.premultiply(_q.setFromAxisAngle(_v.copy(d.w).divideScalar(wl), wl * dt)).normalize();
      // 바닥: 기울어진 상자의 가장 낮은 점
      const g = ground(d.c.x, d.c.z, d.c.y);
      _m.makeRotationFromQuaternion(d.q);
      const e = _m.elements; // 열 = 조각의 x·y·z 축 (세계)
      const cy = d.c.y + e[1] * d.center.x + e[5] * d.center.y + e[9] * d.center.z;
      // 바퀴는 둥글게: 축이 누운 만큼 반지름, 선 만큼 폭의 반
      const ey = d.wheel ? Math.abs(e[1]) * d.ext.x + Math.sqrt(Math.max(0, 1 - e[1] * e[1])) * 0.33
        : Math.abs(e[1]) * d.ext.x + Math.abs(e[5]) * d.ext.y + Math.abs(e[9]) * d.ext.z;
      const low = cy - ey;
      if (low < g) {
        d.c.y += g - low;
        if (d.v.y < -1.5) d.v.y *= -0.32; else d.v.y = 0;
        const f = Math.exp(-dt * (d.wheel ? 0.8 : 3.5));
        d.v.x *= f; d.v.z *= f;
        if (!d.wheel) {
          d.w.multiplyScalar(Math.exp(-dt * 4));
          // 납작하게 눕기: 가장 얇은 축을 위·아래로
          const ax = _v.set(e[d.thin * 4], e[d.thin * 4 + 1], e[d.thin * 4 + 2]);
          const tgt = _v2.set(0, ax.y >= 0 ? 1 : -1, 0);
          const axis = ax.clone().cross(tgt), s = axis.length();
          if (s > 1e-4) d.q.premultiply(_q.setFromAxisAngle(axis.divideScalar(s), Math.asin(Math.min(1, s)) * Math.min(1, dt * 5))).normalize();
        } else d.w.multiplyScalar(Math.exp(-dt * 0.6));
        const flat = d.wheel || Math.abs(e[d.thin * 4 + 1]) > 0.9;
        if (flat && d.v.lengthSq() < 0.06 && d.w.lengthSq() < 0.15) { d.rest = true; d.v.set(0, 0, 0); d.w.set(0, 0, 0); }
      }
      wall(d);
      this._pose(d);
    }
  }

  // 멀리(150m 넘게) 있는 조각은 안 그림
  cull(me, r = 150) { for (const d of this.list) d.group.visible = d.c.distanceToSquared(me) < r * r; }
}

// ---------- 입자: 연기·불꽃·부스러기 (화면을 보는 네모를 한꺼번에 그림) ----------
const PV = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iVel;
attribute vec4 iCol;
attribute vec4 iData; // 지난 비율, 크기, 돌림, 씨앗
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vData;
varying vec3 vNv;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 q = position.xy;
  float size = iData.y;
#if defined(SPARK) || defined(DROP)
  vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz;
  vec2 dir = vv.xy;
  float L = length(dir);
  dir = L > 1e-4 ? dir / L : vec2(1.0, 0.0);
#ifdef DROP
  float len = max(size * 1.6, L * 0.018); // 물방울: 조금만 늘어짐
#else
  float len = max(size * 4.0, L * 0.05); // 움직이는 만큼 늘어진 줄 (카메라 기준 속도)
#endif
  mv.xy += dir * (q.x * len) + vec2(-dir.y, dir.x) * (q.y * size);
#else
#ifdef PIX
  float c = 1.0, s = 0.0;
#else
  float c = cos(iData.z), s = sin(iData.z);
#endif
#ifdef CONF
  q.y *= 0.55 * max(0.12, abs(cos(iData.z * 1.7 + iData.w * 6.28))); // 꽃가루: 직사각형 종이가 뒤집히듯 납작해졌다 넓어졌다
#endif
  mv.xy += mat2(c, s, -s, c) * q * size;
#endif
  gl_Position = projectionMatrix * mv;
  vUv = q + 0.5;
  vCol = iCol;
  vData = iData;
}`;
const PF = /* glsl */ `
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vData;
uniform vec3 uSun, uAmb, uSunV;
#define RECIPROCAL_PI 0.3183098861837907
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
#ifdef PIX
  vec2 p = (floor(vUv * PIX) + 0.5) / PIX * 2.0 - 1.0; // (네모 세상) 큰 점으로 찍은 연기·불꽃
#else
  vec2 p = vUv * 2.0 - 1.0;
#endif
  float r = length(p);
#ifdef SPARK
  float a = (1.0 - abs(p.y)) * (1.0 - smoothstep(0.4, 1.0, abs(p.x)));
  gl_FragColor = vec4(vCol.rgb * a * vCol.a, 1.0);
#elif defined(DROP)
  // 물방울 (v0.040 바다에서 물보라): 움직이는 쪽으로 조금 늘어난 둥근 반투명 알갱이, 해를 받아 살짝 반짝
  // (v0.043 물보라를 늘리며 가까이 오면 네모로 보여서 둥글게)
  float a = (1.0 - smoothstep(0.25, 1.0, r)) * vCol.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol.rgb * (uAmb + uSun * 1.1) * RECIPROCAL_PI + 0.03 + 0.06 * (1.0 - r), a);
#elif defined(FLAME)
  // 불꽃 (v0.048 배기 불꽃·부스트): 둥글고 일렁이는 덩어리 — 처음 하양·노랑 → 주황 → 빨강으로 식으며 사라짐 (더해서 그림 → 번짐)
  float sd = vData.w * 17.0, life = vData.x;
  float nz = vn(p * 2.6 + sd + life * 4.0) * 0.6 + vn(p * 5.3 - sd) * 0.4;
  float a = smoothstep(1.0, 0.1, r + (nz - 0.5) * 0.8);
  vec3 hot = mix(vec3(1.0, 0.93, 0.72), vec3(1.0, 0.5, 0.12), smoothstep(0.0, 0.4, life));
  hot = mix(hot, vec3(0.75, 0.12, 0.03), smoothstep(0.4, 1.0, life));
#ifdef PIX
  a = floor(a * 2.6 + 0.35) / 2.6;
#endif
  a *= (1.0 - life) * (1.0 - life) * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(hot * vCol.rgb * a, 1.0);
#elif defined(CONF)
  // 꽃가루 (v0.055): 색종이 — 뒤집혀 해를 받을 때 번쩍, 그늘·저녁에도 보이게 조금 스스로 빛남
  float fl = abs(cos(vData.z * 1.7 + vData.w * 6.28));
  gl_FragColor = vec4(vCol.rgb * ((uAmb + uSun * (0.35 + 0.65 * fl)) * RECIPROCAL_PI + 0.45 + 0.7 * pow(fl, 12.0)), 1.0);
#elif defined(CHIP)
  // 부스러기: 각진 작은 조각 (씨앗마다 모양 다르게)
  float k = h21(vec2(vData.w * 13.0, 1.7));
  float shape = max(abs(p.x * (0.8 + 0.4 * k) + p.y * 0.3), abs(p.y * (1.1 - 0.3 * k) - p.x * 0.2));
  if (shape > 0.8) discard;
  vec3 n = normalize(vec3(p * 0.6, 1.0));
  float l = 0.45 + 0.55 * max(dot(n, uSunV), 0.0);
  gl_FragColor = vec4(vCol.rgb * (uAmb + uSun * l) * RECIPROCAL_PI, 1.0);
#else
  // 연기: 둥근 덩어리 + 가장자리 잘게 (빛 받는 쪽이 밝게)
  float sd = vData.w * 17.0;
  float nz = vn(p * 2.2 + sd) * 0.6 + vn(p * 4.7 - sd) * 0.4;
  float a = smoothstep(1.0, 0.25, r + (nz - 0.5) * 0.55);
  float life = vData.x;
#ifdef PIX
  a = step(0.42, a) * 0.85;
#endif
  a *= smoothstep(0.0, 0.08, life) * (1.0 - life) * vCol.a;
  if (a < 0.003) discard;
  vec3 n = normalize(vec3(p, sqrt(max(0.0, 1.0 - r * r)) + 0.2));
  float l = 0.35 + 0.65 * max(dot(n, uSunV), 0.0);
  // (v0.072 '노을빛에 물듦') 해를 마주 보면 연기가 햇빛에 환하게 비침 (앞쪽 산란 — 얇은 가장자리일수록)
  float fs = pow(max(-uSunV.z, 0.0), 5.0) * (1.25 - a);
  gl_FragColor = vec4(vCol.rgb * (uAmb + uSun * (l * 0.8 + fs * 1.4)) * RECIPROCAL_PI, a); // 확산면처럼 (빛 ÷ π)
#endif
}`;

class Particles {
  // mode: 'smoke' | 'spark' | 'chip'
  constructor(max, mode, uni, pix = 0) { // pix: 점으로 찍은 모양 (한 줄에 점 몇 개, 네모 세상)
    this.max = max; this.mode = mode; this.n = 0;
    this.P = new Float32Array(max * 3); this.V = new Float32Array(max * 3);
    this.A = new Float32Array(max * 4); // 나이, 수명, 크기0, 크기1
    this.C = new Float32Array(max * 4); this.R = new Float32Array(max * 3); // 돌림, 돌림 속도, 씨앗
    this.G = new Float32Array(max * 2); // 중력 배율, 바닥 높이
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iVel = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iData = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.iPos); geo.setAttribute('iVel', this.iVel); geo.setAttribute('iCol', this.iCol); geo.setAttribute('iData', this.iData);
    geo.instanceCount = 0;
    const defines = mode === 'spark' ? { SPARK: '' } : mode === 'chip' ? { CHIP: '' } : mode === 'drop' ? { DROP: '' } : mode === 'flame' ? { FLAME: '' } : mode === 'conf' ? { CONF: '' } : {}; if (pix && (mode === 'smoke' || mode === 'flame')) defines.PIX = pix.toFixed(1);
    const mat = new THREE.ShaderMaterial({
      vertexShader: PV, fragmentShader: PF, uniforms: uni, defines,
      transparent: mode !== 'chip' && mode !== 'conf', depthWrite: mode !== 'smoke' && mode !== 'drop' && mode !== 'flame', // 불꽃도 깊이를 씀 (뒤 하늘 깊이로 안개가 끼어 파래 보이지 않게)
      blending: mode === 'spark' || mode === 'flame' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = mode === 'smoke' ? 2 : 3;
    this.mesh.visible = false;
  }

  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 1, floor = -1e9) {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3, i4 = i * 4, { P, V, A, C, R, G } = this; // (새 배열 없이 — 모래·물은 1초에 수백 개)
    P[i3] = x; P[i3 + 1] = y; P[i3 + 2] = z; V[i3] = vx; V[i3 + 1] = vy; V[i3 + 2] = vz;
    A[i4] = -1; A[i4 + 1] = life; A[i4 + 2] = s0; A[i4 + 3] = s1; C[i4] = r; C[i4 + 1] = g; C[i4 + 2] = b; C[i4 + 3] = a; // (나이 −1 = 이번 프레임에 나옴)
    R[i3] = Math.random() * 6.28; R[i3 + 1] = rand(-2, 2); R[i3 + 2] = Math.random();
    G[i * 2] = grav; G[i * 2 + 1] = floor;
  }

  clear() { this.n = 0; this.mesh.visible = false; }

  update(dt) {
    const { P, V, A, C, R, G } = this;
    const conf = this.mode === 'conf', sway = PARTY.conf.sway;
    const drag = this.mode === 'smoke' ? Math.exp(-dt * 1.6) : this.mode === 'spark' ? Math.exp(-dt * 1.2) : this.mode === 'drop' ? Math.exp(-dt * 0.8) : this.mode === 'flame' ? Math.exp(-dt * 3.5) : conf ? Math.exp(-dt * PARTY.conf.drag) : Math.exp(-dt * 0.3);
    for (let i = 0; i < this.n; i++) {
      const a4 = i * 4;
      // (v0.050) 이번 프레임에 나온 건 나온 자리에 그대로 그림 — 예전엔 곧바로 한 프레임만큼 움직여서, 차 빠르기를 거의 그대로 받는 배기 불꽃이
      //   배기구보다 앞(시속 144km·초당 60프레임이면 약 0.7m, 느린 화면일수록 더)에 떠 보였음
      if (A[a4] < 0) { A[a4] = 0; continue; }
      A[a4] += dt;
      if (A[a4] >= A[a4 + 1]) { // 끝: 마지막 것을 이 자리로
        const j = --this.n;
        if (i !== j) {
          P.copyWithin(i * 3, j * 3, j * 3 + 3); V.copyWithin(i * 3, j * 3, j * 3 + 3);
          A.copyWithin(a4, j * 4, j * 4 + 4); C.copyWithin(a4, j * 4, j * 4 + 4);
          R.copyWithin(i * 3, j * 3, j * 3 + 3); G.copyWithin(i * 2, j * 2, j * 2 + 2);
        }
        i--;
        continue;
      }
      const p3 = i * 3;
      V[p3 + 1] -= 9.81 * G[i * 2] * dt;
      V[p3] *= drag; V[p3 + 1] *= drag; V[p3 + 2] *= drag;
      if (this.mode === 'smoke') V[p3 + 1] += 0.35 * dt; // 데워진 연기는 떠오름
      else if (this.mode === 'flame') V[p3 + 1] += 2.2 * dt; // 불꽃은 빨리 떠오름
      else if (conf) { const ph = A[a4] * 4.2 + R[p3 + 2] * 40; V[p3] += Math.sin(ph) * sway * dt; V[p3 + 2] += Math.cos(ph * 0.83) * sway * dt; } // 꽃가루: 하늘거리며 떨어짐
      P[p3] += V[p3] * dt; P[p3 + 1] += V[p3 + 1] * dt; P[p3 + 2] += V[p3 + 2] * dt;
      if (P[p3 + 1] < G[i * 2 + 1]) { P[p3 + 1] = G[i * 2 + 1]; V[p3 + 1] *= -0.25; V[p3] *= 0.5; V[p3 + 2] *= 0.5; R[p3 + 1] *= 0.5; }
      R[p3] += R[p3 + 1] * dt * (conf ? 3.5 : 1);
    }
    const n = this.n;
    this.mesh.visible = n > 0;
    if (!n) return;
    const ip = this.iPos.array, iv = this.iVel.array, ic = this.iCol.array, id = this.iData.array;
    ip.set(P.subarray(0, n * 3)); iv.set(V.subarray(0, n * 3));
    for (let i = 0; i < n; i++) {
      const a4 = i * 4, t = A[a4] / A[a4 + 1];
      id[a4] = t; id[a4 + 1] = A[a4 + 2] + (A[a4 + 3] - A[a4 + 2]) * Math.sqrt(t); id[a4 + 2] = R[i * 3]; id[a4 + 3] = R[i * 3 + 2];
      ic[a4] = C[a4]; ic[a4 + 1] = C[a4 + 1]; ic[a4 + 2] = C[a4 + 2];
      ic[a4 + 3] = this.mode === 'spark' ? C[a4 + 3] * (1 - t) * (1 - t) : this.mode === 'chip' || conf ? 1 : this.mode === 'drop' ? C[a4 + 3] * (1 - t * t) : C[a4 + 3]; // (flame·smoke는 셰이더에서)
    }
    for (const at of [this.iPos, this.iVel, this.iCol, this.iData]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    this.mesh.geometry.instanceCount = n;
  }
}

// ---------- 후미등 빛 꼬리 (v0.048): 차마다 후미등 두 개에서 지나온 쪽으로 빛 띠 (카메라를 보는 납작한 띠, 더해서 그림) ----------
// (v0.050) 후미등 하나의 빛 띠: 머리 = 등 가로 (iA ± iL), 꼬리 끝 = iB ± iL × 끝 너비 — 화면에서 등 가로가 꼬리 방향과 거의 나란하면(옆에서 봄) 적어도 uH 두께
const TV = /* glsl */ `
attribute vec3 iA; // 등 가운데 (머리)
attribute vec3 iB; // 꼬리 끝 가운데
attribute vec3 iL; // 등 가운데 → 바깥 끝
attribute vec4 iK; // 머리 밝기, 꼬리 끝 너비 (머리의 몇 배), 꼬리 밝기, 줄어드는 모양 (v0.161 오토바이: 여러 마디를 이어 휘는 꼬리)
uniform float uH;
varying vec2 vUv;
varying vec4 vK;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0), b = modelViewMatrix * vec4(iB, 1.0);
  // 꼬리가 카메라 뒤로 넘어가면 (3인칭 내 차) 카메라 바로 앞에서 자름
  if (b.z > -0.9) b = mix(a, b, clamp((a.z + 0.9) / max(a.z - b.z, 1e-4), 0.0, 1.0));
  if (a.z > -0.9) b = a;
  vec2 d = b.xy - a.xy;
  float L = length(d);
  d = L > 1e-4 ? d / L : vec2(0.0, 1.0);
  vec2 n = vec2(-d.y, d.x), w = (modelViewMatrix * vec4(iL, 0.0)).xy;
  float p = dot(w, n);
  w += n * (p >= 0.0 ? 1.0 : -1.0) * max(0.0, uH - abs(p));
  float t = position.x; // 0 머리 ~ 1 꼬리
  vec4 mv = mix(a, b, t);
  mv.xy += w * mix(1.0, iK.y, t) * position.y;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy;
  vK = iK;
}`;
const TF = /* glsl */ `
uniform vec3 uCol;
varying vec2 vUv;
varying vec4 vK;
void main() {
  float along = clamp(1.0 - vUv.x, 0.0, 1.0), across = 1.0 - smoothstep(0.45, 1.0, abs(vUv.y)); // 가로로 고르게 이어지고 가장자리만 부드럽게
  float a = mix(vK.z, vK.x, pow(along, vK.w)) * across;
  gl_FragColor = vec4(uCol * a, 1.0);
}`;
const _warmV = new THREE.Vector3();
class Trails {
  constructor(scene, { max = 96, h = RUN.trail.h, col = RUN.trail.col } = {}) {
    this.max = max; this.n = 0;
    const geo = new THREE.InstancedBufferGeometry();
    // 길이로 8칸 (사다리꼴을 두 삼각형으로만 그리면 가로 밝기가 대각선으로 꺾여 보임)
    const R = 8, P = [], I = [];
    for (let r = 0; r <= R; r++) P.push(r / R, -1, 0, r / R, 1, 0);
    for (let r = 0; r < R; r++) { const k = r * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    geo.setIndex(I);
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iB = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iL = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iK = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iA', this.iA); geo.setAttribute('iB', this.iB); geo.setAttribute('iL', this.iL); geo.setAttribute('iK', this.iK);
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      vertexShader: TV, fragmentShader: TF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uH: { value: h }, uCol: { value: new THREE.Vector3(...col) } },
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  add(a, b, l, k, end, k1 = 0, p = 2) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.iA.array.set([a.x, a.y, a.z], i * 3); this.iB.array.set([b.x, b.y, b.z], i * 3); this.iL.array.set([l.x, l.y, l.z], i * 3);
    this.iK.array.set([k, end, k1, p], i * 4);
  }
  flush() {
    const n = this.n;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) for (const at of [this.iA, this.iB, this.iL, this.iK]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    this.n = 0;
  }
}

// (v0.050) 부스트 불길: 배기구(iA) → 불길 끝(iB) 카메라를 보는 띠 — 배기구에서 조금 부풀었다가 끝으로 가늘어지고, 빛 띠가 바깥으로 흐르며 떨림
const JV = /* glsl */ `
attribute vec3 iA;
attribute vec3 iB;
attribute vec4 iW; // 반 두께(음수면 뿌리가 좁은 불길 — 오토바이 필살기), 밝기, 씨앗, 심(1)·바깥(0)
attribute vec3 iC0;
attribute vec3 iC1;
varying vec2 vUv;
varying vec4 vW;
varying vec3 vC0;
varying vec3 vC1;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0), b = modelViewMatrix * vec4(iB, 1.0);
  vec2 d = b.xy - a.xy;
  float L = length(d);
  d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  float t = position.x, hw = abs(iW.x);
  float prof = mix(0.55, 1.0, sin(min(t / 0.3, 1.0) * 1.5708)) * pow(1.0 - t, 0.55);
  if (iW.x < 0.0) prof = mix(0.12, 1.0, sin(min(t / 0.38, 1.0) * 1.5708)) * pow(1.0 - t, 0.62);
  vec4 mv = mix(a, b, t);
  mv.xy += vec2(-d.y, d.x) * hw * prof * position.y;
  // 불길이 카메라 쪽을 똑바로 보면(띠가 짧아짐) 조금 앞으로 당겨 차 몸에 덜 묻히게
  mv.xyz += normalize(-a.xyz) * hw * 0.6 * (1.0 - clamp(L / max(length(b.xyz - a.xyz), 1e-4), 0.0, 1.0));
  gl_Position = projectionMatrix * mv;
  vUv = position.xy; vW = iW; vC0 = iC0; vC1 = iC1;
}`;
const JF = /* glsl */ `
uniform float uT;
varying vec2 vUv;
varying vec4 vW;
varying vec3 vC0;
varying vec3 vC1;
void main() {
  // (v0.069 그래픽 높음에서 부스트 때 화면이 검게 되던 것) MSAA는 띠 가장자리 픽셀을 띠 밖 값으로 칠할 수 있어서
  // 1 - t·across가 음수 → pow가 NaN → 빛 번짐이 화면 전체로 퍼뜨렸음: 0~1로 묶음
  float t = clamp(vUv.x, 0.0, 1.0), across = clamp(1.0 - abs(vUv.y), 0.0, 1.0);
#ifdef PIX
  t = (floor(t * 9.0) + 0.5) / 9.0; across = (floor(across * 3.0) + 0.6) / 3.0;
#endif
  float band = 0.72 + 0.28 * sin(t * 26.0 - uT * 58.0 + vW.z * 6.283) * sin(t * 11.0 - uT * 31.0 + vW.z * 3.1);
  float a = pow(across, mix(1.6, 2.4, vW.w)) * pow(1.0 - t, 1.25) * band * vW.y;
  gl_FragColor = vec4(mix(vC0, vC1, smoothstep(0.0, 0.85, t)) * a, 1.0);
}`;
class Jets {
  constructor(scene, max = 64, pix = false) { // pix: 점으로 찍은 불길 (네모 세상)
    this.max = max; this.n = 0;
    const geo = new THREE.InstancedBufferGeometry();
    const R = 8, P = [], I = [];
    for (let r = 0; r <= R; r++) P.push(r / R, -1, 0, r / R, 1, 0);
    for (let r = 0; r < R; r++) { const k = r * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    geo.setIndex(I);
    const at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    this.att = { iA: at(3), iB: at(3), iW: at(4), iC0: at(3), iC1: at(3) };
    for (const [k, a] of Object.entries(this.att)) geo.setAttribute(k, a);
    geo.instanceCount = 0;
    this.uT = { value: 0 };
    const mat = new THREE.ShaderMaterial({ vertexShader: JV, fragmentShader: JF, defines: pix ? { PIX: '' } : {}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: this.uT } });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  add(a, b, w, k, seed, core, c0, c1) {
    if (this.n >= this.max) return;
    const i = this.n++, A = this.att;
    A.iA.array.set([a.x, a.y, a.z], i * 3); A.iB.array.set([b.x, b.y, b.z], i * 3);
    A.iW.array.set([w, k, seed, core], i * 4); A.iC0.array.set(c0, i * 3); A.iC1.array.set(c1, i * 3);
  }
  flush(t) {
    const n = this.n;
    this.uT.value = t;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) for (const a of Object.values(this.att)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
}

// ---------- 모두 묶음 (scene.js가 씀) ----------
export class Wreck {
  // main: 장면, kit: 조각 그물을 잘라 올 차 등급, track: 바닥·가드레일
  // sand: { k 양, wind 바람, film(i) 길 i번째 칸에 깔린 모래 0~1 } (v0.118 js/env/sand.js)
  constructor({ main, kit, track, sand = {} }) {
    this.main = main; this.kit = kit; this.track = track;
    this.uni = { uSun: { value: new THREE.Vector3(1, 1, 1) }, uAmb: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, uSunV: { value: new THREE.Vector3(0, 1, 0) } };
    const mk = (max, mode, sc) => { const p = new Particles(max, mode, this.uni, track.block ? 7 : 0); sc.add(p.mesh); return p; };
    this.fx = {
      main: { smoke: mk(1900, 'smoke', main), spark: mk(700, 'spark', main), chip: mk(260, 'chip', main), dirt: mk(1800, 'chip', main), drop: mk(2200, 'drop', main), flame: mk(600, 'flame', main), conf: mk(900, 'conf', main), fw: mk(1400, 'spark', main) }, // (v0.055 꽃가루·폭죽) // (v0.040 dirt 모래·흙 알갱이, drop 물방울 — v0.043 더 많이 · v0.048 flame 배기 불꽃, 연기 1300 → 1900)
    };
    this.sand = new SandSpray({ scene: main, uni: this.uni, k: sand.k, wind: sand.wind }); this.film = sand.film || null;
    this.debris = new Debris();
    this.trails = new Trails(main); // (v0.048) 후미등 빛 꼬리
    this.winds = new Trails(main, { max: 96, h: 0.011, col: [1.7, 1.85, 2.1] }); // (v0.161) 오토바이 바람 줄 (js/bike/fx.js)
    this.eye = new THREE.Vector3(); this.roadGlow = 1; this.bikeTrail = new LightTrail(main); // (v0.162) 오토바이 뒷불 빛 꼬리 (js/bike/trail.js)
    this.jets = new Jets(main, 64, !!track.block); // (v0.050) 부스트 불길
    this.shells = []; this.fuses = []; // (v0.055) 날아가는 폭죽 · 쏠 차례 (남은 초)
    this.finishLine = null; // 결승 문 { g: 그룹, span: [왼쪽, 오른쪽] } (scene.js가 넣음)
    this.skids = new Skids(main); // 바퀴 자국 (처음부터 만들어 셰이더를 미리 컴파일)
    this.cars = []; // 이번 프레임 차들 (부스러기 차기·연기)
    this.view = new THREE.Vector3(); // (v0.044) 화면이 따라가는 차 자리 — 멀면 효과를 안 냄 (예전엔 3인칭에서 '내 차' 자리가 안 바뀌어 출발선에서 멀면 모래·연기가 안 나왔음)
    this._q = {};
    this.t = 0;
    this.sounds = []; // (v0.038) 이번 프레임에 난 소리: { k 파일, x·y 게임 좌표, gain, rate } — main.js가 듣는 자리에서 거리만큼 줄여 틂
  }

  // 처음 부서질 때 멈칫하지 않게: 조각(뼈 없는 그물, 그림자 포함)·입자 셰이더를 불러온 뒤 미리 만들어 둠
  // (실제 그리는 길(후처리 그림판)로 몇 프레임 그려야 같은 셰이더가 만들어짐 → 크기 0인 삼각형을 잠깐 넣어 둠)
  warm(paint, frames = 4) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3));
    for (const n of ['aCut', 'aEdge', 'aPart']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3), 1));
    const mats = Object.keys(this.kit.geos).filter((k) => k !== 'paint' && k !== 'glass' && k !== 'helmet').map((k) => this.kit.materials.get(k));
    mats.push(paint);
    const grp = new THREE.Group();
    for (const m of mats) { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; grp.add(mesh); }
    this.main.add(grp);
    const parts = Object.values(this.fx.main);
    for (const p of parts) if (!p.n) { p.mesh.visible = true; p.mesh.geometry.instanceCount = 1; }
    this.sand.warm = this.sand.mesh.visible = true;
    this._warm = { frames, done: () => {
      this.main.remove(grp);
      for (const p of parts) { p.mesh.visible = p.n > 0; p.mesh.geometry.instanceCount = p.n; }
      this.sand.warm = false;
      g.dispose();
    } };
  }

  // ---------- 축하 (v0.055) ----------
  // kind 'line': 결승선에서 꽃가루 + 폭죽 (o.win = 첫 차) · 'ring': 우승 차(o.v 보기) 둘레에서 폭죽 한 발
  party(kind, o = {}) {
    const P = PARTY, rnd = (a) => a[0] + Math.random() * (a[1] - a[0]);
    if (kind === 'ring' && o.v) {
      const at = this._carPt(o.v, 0, 0, 0, new THREE.Vector3()), r = rnd(P.ring.r);
      const a = (o.dir ? Math.atan2(o.dir.z, o.dir.x) : 0) + (Math.random() - 0.5) * (o.dir ? o.spread ?? P.ring.spread : Math.PI * 2); // 카메라가 보는 쪽 ±spread/2
      this._shell(at.x + Math.cos(a) * r, at.y - 1, at.z + Math.sin(a) * r);
      return;
    }
    const F = this.finishLine;
    if (kind !== 'line' || !F) return;
    F.g.updateMatrixWorld(true);
    const m = F.g.matrixWorld, [L, R] = F.span, gy = F.g.position.y, w = new THREE.Vector3(), cf = this.fx.main.conf;
    const ax = new THREE.Vector3().setFromMatrixColumn(m, 0); // 문 자기 x (진행 방향 오른쪽) → 세상
    for (let k = o.win ? P.conf.win : P.conf.fin; k > 0; k--) {
      const col = P.conf.cols[(Math.random() * P.conf.cols.length) | 0];
      let vx, vy, vz;
      if (k % 2) { // 들보에서 흩날림
        w.set(-L + Math.random() * (L + R), rnd(P.conf.band), (Math.random() - 0.5) * 1.2).applyMatrix4(m);
        const a = Math.random() * Math.PI * 2, sp = rnd(P.conf.out);
        vx = Math.cos(a) * sp; vy = rnd([-0.5, 2.2]); vz = Math.sin(a) * sp;
      } else { // 기둥 꼭대기 대포: 길 가운데 쪽 위로
        const sd = k % 4 ? 1 : -1, sp = rnd(P.conf.cannon.in) * -sd;
        w.set(sd > 0 ? R : -L, 6.6, (Math.random() - 0.5) * 0.6).applyMatrix4(m);
        vx = ax.x * sp + (Math.random() - 0.5) * 2; vy = rnd(P.conf.cannon.up); vz = ax.z * sp + (Math.random() - 0.5) * 2;
      }
      cf.emit(w.x, w.y, w.z, vx, vy, vz, rnd(P.conf.life), P.conf.size[0], P.conf.size[1], col[0], col[1], col[2], 1, P.conf.grav, gy + 0.02);
    }
    const n = o.win ? P.line.win : P.line.fin;
    for (let k = 0; k < n; k++) {
      const side = o.win ? (k % 2 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1; // 첫 차는 양쪽 번갈아
      w.set(side * rnd(P.line.side), 0.3, -rnd(P.line.ahead)).applyMatrix4(m); // (문 자기 −z = 결승선 너머)
      this.fuses.push({ t: k * P.line.gap, x: w.x, y: gy + 0.3, z: w.z });
    }
  }
  _shell(x, y, z) {
    const S = PARTY.shell, rnd = (a) => a[0] + Math.random() * (a[1] - a[0]);
    this.shells.push({ x, y, z, vx: (Math.random() - 0.5) * 3, vy: rnd(S.up), vz: (Math.random() - 0.5) * 3, fuse: rnd(S.fuse), acc: 0, col: PARTY.cols[(Math.random() * PARTY.cols.length) | 0] });
  }
  _partyTick(dt) {
    for (let i = this.fuses.length - 1; i >= 0; i--) { const f = this.fuses[i]; if ((f.t -= dt) <= 0) { this._shell(f.x, f.y, f.z); this.fuses.splice(i, 1); } }
    if (!this.shells.length) return;
    const fw = this.fx.main.fw, B = PARTY.burst, rnd = (a) => a[0] + Math.random() * (a[1] - a[0]);
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.vy -= 9.81 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.acc += PARTY.shell.trail * dt;
      for (; s.acc >= 1; s.acc--) fw.emit(s.x, s.y, s.z, s.vx * 0.1 + (Math.random() - 0.5), s.vy * 0.1, s.vz * 0.1 + (Math.random() - 0.5), rnd([0.3, 0.55]), 0.09, 0.09, 2.2, 1.5, 0.6, 1, 0.4);
      if ((s.fuse -= dt) > 0) continue;
      for (let k = 0; k < B.n; k++) { // 터짐: 공 모양으로 고르게
        const u = Math.random() * 2 - 1, ph = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = rnd(B.speed), j = 0.85 + Math.random() * 0.3;
        fw.emit(s.x, s.y, s.z, r * Math.cos(ph) * sp + s.vx, u * sp + s.vy * 0.3, r * Math.sin(ph) * sp + s.vz, rnd(B.life), B.size, B.size, s.col[0] * j, s.col[1] * j, s.col[2] * j, 1, B.grav);
      }
      for (let k = 0; k < 3; k++) this.fx.main.flame.emit(s.x, s.y, s.z, 0, 0, 0, 0.2, 2.5, 4.5, 1.6, 1.5, 1.4, 0.9, 0); // 번쩍
      this.shells.splice(i, 1);
    }
  }

  clear() {
    this.debris.clear();
    this.shells.length = 0; this.fuses.length = 0;
    for (const set of Object.values(this.fx)) for (const p of Object.values(set)) p.clear();
    FX.sparks.length = 0;
    if (this.skids) this.skids.clear();
    this.sand.clear(); if (this.bits) this.bits.clear(); this._quiet = true; // (새 판: 부서졌던 8비트도 바로 멀쩡하게)
  }

  // 타이어 연기·바퀴 자국 (v0.039 사이드브레이크·드리프트): 뒷바퀴가 미끄러지는 만큼 (사이드로 잠기면 차 속도 그대로, 드리프트면 옆으로 가는 빠르기),
  // (v0.043 사용자 요청 "급 브레이크해도 사이드 브레이크처럼 자국남게") 세게 밟으면 네 바퀴 모두 곧은 자국
  // (v.brk — 연기 없이 자국만). 자국은 도로 위 바퀴만: 갓길(흙길)에 걸친 바퀴는 자국 대신 자갈·먼지 (_shoulder)
  _tires(look, v, pos, vel, dt) {
    if (v.offmap || v.sky > 0.15) { for (const k of look._skidKeys || []) this.skids.cut(k); return; } // 맵 밖은 _offFx (모래·흙·물)
    if (this.icy && this.icy(v.hint) > 0.5) { for (const k of look._skidKeys || []) this.skids.cut(k); return; } // (필살기 '빙판': 얼음 위에서는 타이어 연기·검은 자국이 아니라 얼음 가루 — _sandFx)
    const sp = Math.hypot(v.u || 0, v.v || 0), lat = Math.abs(v.v || 0);
    const rear = v.out || v.gone || sp < 3 ? 0 : v.hb ? Math.min(1, sp / 18) * Math.min(1, lat / (0.3 * sp)) : Math.max(0, Math.min(1, (lat - 2.5) / 6)); // (v0.209 누르고만 있고 안 꺾으면 안 미끄러지니 연기도 없음)
    const bk = v.out || v.gone || sp < 3 ? 0 : (v.brk || 0) * TIRE.brakeMark;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const wheel = (lx, ly) => [v.x + lx * ch - ly * sh, v.y + lx * sh + ly * ch]; // 차 기준 앞 lx·왼쪽 ly → 게임 좌표
    const keys = look._skidKeys || (look._skidKeys = ['rl', 'rr', 'fl', 'fr'].map((k) => ({ k })));
    if (look.noFx) { for (const k of keys) this.skids.cut(k); this._shoulder(look, v, pos, vel, dt, ch, sh, sp, 0); return; } // (v0.081 클래식 로봇은 뛰니까 바퀴 자국·타이어 연기 없음 — 갓길 흙은 튐)
    const mR = Math.max(rear, bk), mF = bk;
    const sm = look.small ? 0.35 : 1, rx = look.small ? -0.3 : -1.4, ry = look.small ? 0.28 : 0.8; // (RC카: 작은 연기, 바퀴 자국은 안 남김)
    const W = [[rx, ry, mR], [rx, -ry, mR], [1.2, 0.8, mF], [1.2, -0.8, mF]], paved = look._rPaved || (look._rPaved = [false, false]);
    for (let i = 0; i < 4; i++) {
      const [lx, ly, s] = W[i], key = keys[i];
      const dw = this._wheelD(v, lx, ly, ch, sh), onRoad = dw === null ? !v.off : this._paved(v, dw);
      if (i < 2) paved[i] = onRoad; // (v0.072 불티는 도로 위 뒷바퀴만)
      if (s <= 0.05 || !onRoad || look.small) { this.skids.cut(key); continue; }
      const [wx, wy] = wheel(lx, ly);
      this.skids.add(key, wx, v.z, -wy, Math.min(1, 0.35 + s), sp * dt * 2 + 0.5);
    }
    this._shoulder(look, v, pos, vel, dt, ch, sh, sp, mR);
    // 연기: 미끄러지는 뒷바퀴에서, 빠를수록·많이 미끄러질수록 촘촘하고 크게
    const amt = rear;
    if (amt <= 0.05 || this._far(pos, 160)) return;
    const thick = v.hb || v.drift ? RUN.driftSmoke : 1; // (v0.048 사용자 결정 '드리프트 연기 진하게': 사이드·드리프트 중엔 더 많이·오래·크게)
    const D = RUN.drift, beta = sp > 3 ? Math.atan2(lat, Math.abs(v.u || 0)) * 57.3 : 0;
    const k = thick > 1 ? Math.min(1, Math.max(0, (beta - D.ang[0]) / (D.ang[1] - D.ang[0]))) : 0; // (v0.072) 드리프트 각이 클수록 0 → 1
    look._tAcc = (look._tAcc || 0) + amt * Math.min(46 + D.cap * k, 10 + sp * 1.2) * thick * (1 + D.rate * k) * dt * (look.small ? 0.6 : 1);
    const fx = this.fx.main.smoke, sw = (0.15 + D.spread * k) * sm;
    while (look._tAcc >= 1) {
      look._tAcc -= 1;
      const side = Math.random() < 0.5 ? ry : -ry;
      if ((this.track.desert || this.track.winter) && !paved[side > 0 ? 0 : 1]) continue; // (v0.118 모래 위에선 타이어 연기가 아니라 모래)
      const [wx, wy] = wheel(rx, side), g = 0.8 + Math.random() * 0.1;
      fx.emit(wx + rand(-sw, sw), v.z + rand(0.08, 0.25), -wy + rand(-sw, sw),
        vel.x * rand(0.15, 0.35) + rand(-0.7, 0.7), rand(0.25, 0.9) * (1 + 0.6 * k), vel.z * rand(0.15, 0.35) + rand(-0.7, 0.7),
        rand(1.5, 2.6) * (thick > 1 ? RUN.driftLife : 1) * (1 + D.life * k), rand(0.35, 0.55) * (1 + D.size0 * k) * sm,
        rand(2.0, 3.2) * (0.6 + 0.4 * amt) * (thick > 1 ? RUN.driftSize : 1) * (1 + D.size * k) * sm, g, g, g * 1.03, (0.16 + 0.2 * amt) * (thick > 1 ? RUN.driftAlpha : 1) * (1 + D.alpha * k), -0.03 * k); // (커진 연기가 땅에 덜 묻히게 조금 떠오름)
    }
    // (v0.072 뒷바퀴 불티) 도로 위에서 미끄러지는 뒷바퀴 바닥에서 작은 불꽃이 차 뒤·바깥으로 튐 (각이 클수록 많이)
    if (look.small || k <= 0 || sp < D.sparkSp || !(look._rPaved[0] || look._rPaved[1]) || this._far(pos, 90)) return;
    look._dsAcc = (look._dsAcc || 0) + D.sparks * k * Math.min(1, sp / 25) * dt; // (_sAcc는 갓길 자갈이 씀)
    const fs = this.fx.main.spark;
    while (look._dsAcc >= 1) {
      look._dsAcc -= 1;
      const w = look._rPaved[0] && (!look._rPaved[1] || Math.random() < 0.5) ? 0 : 1, [wx, wy] = wheel(-1.4 + rand(-0.15, 0.15), w === 0 ? 0.85 : -0.85), hot = Math.random();
      const out = Math.sign(v.v || 0) * rand(D.sOut[0], D.sOut[1]); // 미끄러지는 쪽(바깥)으로 튐: 차 왼쪽 방향(게임 좌표 −sin, cos → 화면 x, −y)
      fs.emit(wx, v.z + 0.04, -wy, vel.x * rand(0.2, 0.55) - sh * out + rand(-1.2, 1.2), rand(D.sUp[0], D.sUp[1]), vel.z * rand(0.2, 0.55) - ch * out + rand(-1.2, 1.2),
        rand(D.sLife[0], D.sLife[1]), rand(0.05, 0.08), 0.015, 5 + 3 * hot, 1.6 + 1.6 * hot, 0.3 + 0.35 * hot, 1, 1, v.z + 0.01);
    }
  }

  // 차 모양 좌표 (x 오른쪽, y 위, z 뒤) → 화면 좌표 (앞뒤 기울기만, 구를 땐 안 씀)
  _carPt(v, mx, my, mz, out) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), f = -mz, l = -mx, cp = Math.cos(v.pitch || 0), sp = Math.sin(v.pitch || 0);
    const fx = f * cp, up = my + f * sp;
    return out.set(v.x + fx * ch - l * sh, v.z + up, -(v.y + fx * sh + l * ch));
  }

  // 배기 불꽃 (v0.048): 높게 돌다 올려 변속하면 펑, 가속을 떼면 타닥타닥 (2~4번), 부스트 중엔 파르스름한 불꽃이 계속 — 양쪽 배기구
  _exhaust(look, v, pos, vel, dt) {
    const L = look.ex || (look.ex = { gas: 0, gear: 1, rpm: 0, pops: 0, popT: 0, acc: 0 });
    const sp = Math.hypot(v.u || 0, v.v || 0), kmh = sp * 3.6, gas = v.inGas || 0, g = v.gear || 1, rpm = v.rpm || 0;
    if (!(v.gone || v.out || this._far(pos, 130))) {
      if (g > L.gear && g >= 2 && L.rpm > RUN.popRpm && kmh > RUN.popKmh * 0.6) this._pop(look, v, vel, 1);
      if (L.gas > 0.8 && gas < 0.2 && L.rpm > RUN.popRpm && kmh > RUN.popKmh) { L.pops = 2 + Math.floor(Math.random() * 3); L.popT = 0.04; }
      if (L.pops > 0 && (L.popT -= dt) <= 0) { this._pop(look, v, vel, 0.55 + Math.random() * 0.45); L.pops--; L.popT = 0.07 + Math.random() * 0.13; }
      if (v.boost) { L.acc += RUN.boost.rate * dt; while (L.acc >= 1) { L.acc -= 1; this._flame(v, vel, RUN.boost, 1, look.exPt || Math.random() < 0.5 ? 1 : -1, look.exPt); } }
      else L.acc = 0;
    } else L.pops = 0;
    // (v0.050) 부스트 불길: 켤 때 확 길게 뿜었다 줄고, 끌 때 짧게 사그라듦
    const J = RUN.jet;
    if (v.boost && !L.bWas) L.burst = 1;
    L.bWas = !!v.boost;
    L.jet = Math.max(0, Math.min(1, (L.jet || 0) + (v.boost ? dt / J.on : -dt / J.off)));
    L.burst = Math.max(0, (L.burst || 0) - dt / J.burstT);
    if (L.jet > 0.01 && !(v.gone || v.out || this._far(pos, 160))) this._jet(L, v, look.exPt);
    L.gas = gas; L.gear = g; L.rpm = rpm;
  }
  // 부스트 불길 하나씩 (양쪽 배기구 × 바깥 불길·심): 배기구 끝(조금 안쪽)에서 나가는 쪽으로
  _jet(L, v, ex = null) { // ex: 배기구 하나 (v0.080 클래식 — 없으면 스포츠카 양쪽)
    const J = RUN.jet, e = ex || RUN.exhaust, d = RUN.exDir, dl = Math.hypot(d[0], d[1], d[2]);
    const a = this._ja || (this._ja = new THREE.Vector3()), b = this._jb || (this._jb = new THREE.Vector3());
    const k = L.jet * L.jet * (3 - 2 * L.jet), grow = (0.35 + 0.65 * k) * (1 + (J.burst - 1) * L.burst * L.burst);
    for (const side of ex ? [1] : [1, -1]) {
      const dx = (d[0] * side) / dl, dy = d[1] / dl, dz = d[2] / dl;
      this._carPt(v, e[0] * side - dx * 0.03, e[1] - dy * 0.03, e[2] - dz * 0.03, a);
      for (const [core, P] of [[0, J.outer], [1, J.core]]) {
        const len = P.len * grow * (1 + (Math.random() * 2 - 1) * J.flick);
        this._carPt(v, e[0] * side + dx * len, e[1] + dy * len, e[2] + dz * len, b);
        this.jets.add(a, b, P.w * (0.8 + 0.2 * k), k * (core ? 1 : 0.9), side > 0 ? 0.13 : 0.61, core, P.c0, P.c1);
      }
    }
  }
  _pop(look, v, vel, k) {
    this.flashes = (this.flashes || 0) + 1;
    this.sounds.push({ k: 'exhaust-pop', x: v.x, y: v.y, gain: 0.45 + 0.55 * k, rate: 0.85 + Math.random() * 0.3 }); // (v0.086)
    for (const side of look.exPt ? [1] : [1, -1]) for (let i = 0; i < Math.round(RUN.pop.n * (0.6 + 0.4 * k)); i++) this._flame(v, vel, RUN.pop, k, side, look.exPt);
  }
  // 불꽃 덩어리 하나: 배기구에서 나가는 쪽으로 (차 속도는 거의 그대로 따라감 → 빠르면 뒤로 끌림)
  _flame(v, vel, P, k, side, ex = null) {
    const e = ex || RUN.exhaust, d = RUN.exDir, at = this._carPt(v, e[0] * side, e[1], e[2], this._fp || (this._fp = new THREE.Vector3()));
    const tip = this._carPt(v, (e[0] + d[0]) * side, e[1] + d[1], e[2] + d[2], this._ft || (this._ft = new THREE.Vector3())).sub(at); // 나가는 쪽 (화면 좌표, 길이 ≈ 1)
    const out = rand(P.out[0], P.out[1]) * (0.7 + 0.3 * k);
    const c = P.col, b = 0.75 + 0.25 * k;
    this.fx.main.flame.emit(at.x + tip.x * 0.06, at.y + rand(-0.02, 0.03), at.z + tip.z * 0.06,
      vel.x * 0.92 + tip.x * out + rand(-0.5, 0.5), rand(-0.2, 0.6), vel.z * 0.92 + tip.z * out + rand(-0.5, 0.5),
      rand(P.life[0], P.life[1]) * (0.8 + 0.4 * k), P.size[0] * (0.8 + 0.4 * k), P.size[1] * (0.7 + 0.5 * k), c[0] * b, c[1] * b, c[2] * b, 1, 0);
  }

  // (v0.081) 밟힘: 납작해지는 그림(flatScale)을 켜고, 쿵 + 유리 깨짐 소리, 차 색 부스러기·검은 조각이 사방으로
  _stomped(look, v, pos, vel) {
    look.flatT = STOMP.dur;
    this.sounds.push({ k: 'stomp', x: v.x, y: v.y, gain: 1, rate: 0.92 + Math.random() * 0.12 }, { k: 'glass-break', x: v.x, y: v.y, gain: 0.45, rate: 0.85 + Math.random() * 0.1 }); // (v0.086 우지끈)
    if (this._far(pos, 200)) return;
    const fx = this.fx.main.chip, col = look.color;
    for (let i = 0; i < STOMP.chips; i++) {
      const a = Math.random() * PI * 2, sp = rand(2, 6), c = i % 3 ? col : [0.03, 0.03, 0.035], sz = rand(0.03, 0.09);
      fx.emit(pos.x + rand(-0.8, 0.8), pos.y + rand(0.3, 0.9), pos.z + rand(-0.8, 0.8), vel.x * 0.5 + Math.cos(a) * sp, rand(2, 5), vel.z * 0.5 + Math.sin(a) * sp, rand(1, 2), sz, sz, c[0], c[1], c[2], 1, 1, v.z + 0.01);
    }
    for (let i = 0; i < 12; i++) { const a = Math.random() * PI * 2, sp = rand(1, 3); this.fx.main.smoke.emit(pos.x + Math.cos(a), pos.y + 0.3, pos.z + Math.sin(a), vel.x * 0.4 + Math.cos(a) * sp, rand(0.3, 1), vel.z * 0.4 + Math.sin(a) * sp, rand(0.8, 1.4), 0.6, rand(1.8, 2.8), 0.7, 0.68, 0.64, 0.25, -0.02); }
  }

  // (v0.081) 로봇 발 디딤: 발밑에서 먼지가 낮게 퍼지고 작은 부스러기가 튐 (길은 회색, 맵 밖은 모랫빛 — 4.6m 로봇이라 무겁게)
  _steps(look, v, vel) {
    const hs = !!look.horse, S = hs ? HOOF : STEP, fx = this.fx.main.smoke, chip = this.fx.main.chip, soft = v.offmap && !this.track.city, c = this.track.dust && soft ? this.track.dust(v.x, v.y) : this.track.winter ? [0.84, 0.89, 0.97] : soft ? (this.track.desert ? S.red : S.sand) : S.road; // (v0.095 말발굽: 작고 가볍게)
    const spd = Math.hypot(v.u || 0, v.v || 0);
    for (const p of look.steps) {
      if (look.runner) { if (spd > 2) this.sounds.push({ k: 'horse-step-soft', x: p.x, y: -p.z, gain: Math.min(0.75, 0.3 + spd / 50), rate: 1.35 + Math.random() * 0.25 }); } // (v0.133 운동화)
      else if (hs) this.sounds.push({ k: soft ? 'horse-step-soft' : Math.random() < 0.5 ? 'horse-step' : 'horse-step-b', x: p.x, y: -p.z, gain: Math.min(1, 0.4 + spd / 25), rate: 0.9 + Math.random() * 0.2 });
      else this.sounds.push({ k: 'robot-step', x: p.x, y: -p.z, gain: 1, rate: 0.9 + Math.random() * 0.15 }); // (v0.086 쿵)
      if (hs && spd < 4) continue;
      if ((look.runner || look.sled) && !soft) continue; // (도로에선 먼지 없음)
      if (this._far(p, 160)) continue;
      const g = this.ground(p.x, p.z, p.y);
      for (let i = 0; i < S.n; i++) {
        const a = Math.random() * PI * 2, sp = rand(S.out[0], S.out[1]), j = 0.9 + Math.random() * 0.15;
        fx.emit(p.x + Math.cos(a) * 0.35, g + 0.08, p.z + Math.sin(a) * 0.35, vel.x * S.keep + Math.cos(a) * sp, rand(S.up[0], S.up[1]), vel.z * S.keep + Math.sin(a) * sp,
          rand(S.life[0], S.life[1]), S.size[0], rand(S.size[1], S.size[2]), c[0] * j, c[1] * j, c[2] * j, S.a, -0.02);
      }
      for (let i = 0; i < S.chips; i++) {
        const a = Math.random() * PI * 2, sp = rand(1.5, 4), d = c[0] * 0.5, sz = rand(0.02, 0.05);
        chip.emit(p.x, g + 0.05, p.z, vel.x * S.keep + Math.cos(a) * sp, rand(1.5, 3.5), vel.z * S.keep + Math.sin(a) * sp, rand(0.6, 1.1), sz, sz, d, d, d * 0.95, 1, 1, g + 0.01);
      }
    }
    look.steps.length = 0;
  }

  // 완전히 부서짐 = 폭발 (v0.049): 불덩이·검은 연기·불꽃 줄기가 사방으로, 날아가는 부품은 위·옆으로 세게 → 그 뒤 불길 (_burn)
  _boom(look, v, pos, vel, mul = 1) {
    look.boomT = this.t; look.fire = 1;
    this.booms = (this.booms || 0) + 1;
    this.sounds.push({ k: 'explosion', x: v.x, y: v.y, gain: look.small ? 0.6 : 1, rate: 0.92 + Math.random() * 0.12 }); // (v0.086)
    const B = BOOM, fx = this.fx.main, cx = pos.x, cy = pos.y + (look.small ? 0.2 : 0.7), cz = pos.z, sm = (look.small ? 0.45 : 1) * mul; // (RC카: 작은 폭발)
    for (let i = 0; i < B.fire.n * sm; i++) {
      const a = Math.random() * Math.PI * 2, up = Math.random(), sp = rand(B.fire.out[0], B.fire.out[1]);
      fx.flame.emit(cx + rand(-0.8, 0.8), cy + rand(-0.2, 0.6), cz + rand(-0.8, 0.8),
        vel.x * 0.6 + Math.cos(a) * sp * (1 - up * 0.6), sp * (0.3 + up), vel.z * 0.6 + Math.sin(a) * sp * (1 - up * 0.6),
        rand(B.fire.life[0], B.fire.life[1]), B.fire.size[0] * rand(0.7, 1.2) * sm, B.fire.size[1] * rand(0.75, 1.25) * sm, B.fire.col[0], B.fire.col[1], B.fire.col[2], B.fire.a, 0);
    }
    for (let i = 0; i < B.smoke.n * sm; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(1, 4.5), g = rand(0.05, 0.12);
      fx.smoke.emit(cx + rand(-1, 1), cy + rand(0, 1.2), cz + rand(-1, 1), vel.x * 0.4 + Math.cos(a) * sp, rand(1.5, 4.5), vel.z * 0.4 + Math.sin(a) * sp,
        rand(B.smoke.life[0], B.smoke.life[1]), B.smoke.size[0] * rand(0.8, 1.2) * sm, B.smoke.size[1] * rand(0.8, 1.2) * sm, g, g, g, 0.55, -0.02);
    }
    for (let i = 0; i < B.sparks * sm; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(6, 16), hot = Math.random();
      fx.spark.emit(cx, cy, cz, vel.x * 0.5 + Math.cos(a) * sp, rand(3, 11), vel.z * 0.5 + Math.sin(a) * sp,
        rand(0.5, 1.2), rand(0.05, 0.08), 0.015, 5 + 3 * hot, 1.6 + 1.6 * hot, 0.3 + 0.35 * hot, 1, 1, pos.y - 0.05);
    }
  }
  // (v0.176 자리 뺏기) 뺏어 간 탈것이 시간이 다 돼 산산이 부서짐: 폭발 + 큰 부품이 사방으로. 몸통은 사라지고 조각과 연기만 남음 (그림만 — 손상 셈은 안 건드림)
  scrap(look, model, v) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vel = new THREE.Vector3((v.u || 0) * ch - (v.v || 0) * sh, 0, -((v.u || 0) * sh + (v.v || 0) * ch)), pos = this._w(v.x, v.y, v.z, new THREE.Vector3());
    if (this._far(pos, 260) || this.t - (look.boomT ?? -1e9) < 1) return; // (방금 완전히 부서진 탈것이면 그 폭발로 충분)
    if (look.bit) { bitScrap(this, look, v, pos, vel); return; }
    this._boom(look, v, pos, vel.clone().multiplyScalar(1.5), look.small ? 1 : 0.5); // (불덩이는 작게, 달리던 쪽으로 같이 나아감 — 뒤따르는 화면이 불 속을 지나며 하얘지지 않게)
    const n = this.sounds.length; let k = Math.random() < 0.5 ? 1 : -1;
    for (const p of SCRAP) { // (왼쪽 부품은 왼쪽으로, 오른쪽 부품은 오른쪽으로, 나머지는 번갈아 옆으로 — 바로 뒤에서 따라오는 화면을 가리지 않게)
      if (look.state[PART[p]] === OFF) continue; const sd = /_(l|fl|rl)$/.test(p) ? 1 : /_(r|fr|rr)$/.test(p) ? -1 : (k = -k), o = sd * rand(6, 11);
      this._detach(look, model, PART[p], new THREE.Vector3(vel.x - sh * o, rand(2, 6), vel.z - ch * o), v);
    }
    this.sounds.length = Math.min(this.sounds.length, n + 2); look.fire = 0;
  }
  // 폭발에 날아가는 부품 빠르기: 차 빠르기 + 위로·옆으로
  _blast(vel) {
    const P = BOOM.part, a = Math.random() * Math.PI * 2;
    return new THREE.Vector3(vel.x + Math.cos(a) * P.side * rand(0.5, 1), rand(P.up[0], P.up[1]), vel.z + Math.sin(a) * P.side * rand(0.5, 1));
  }
  // 불길 (v0.049): 부서진 차 엔진룸에서 불이 넘실 (burn초에 걸쳐 약해짐, 새 차·새 판이면 꺼짐)
  _burn(look, v, pos, vel, dt) {
    const F = BOOM.flame;
    look.fire = Math.max(0, look.fire - dt / F.burn);
    if (v.gone || this._far(pos, 180)) return;
    look.fAcc = (look.fAcc || 0) + F.rate * (0.35 + 0.65 * look.fire) * dt;
    const sm = look.small ? 0.3 : 1, at = this._carPt(v, F.at[0] * sm, F.at[1] * sm, F.at[2] * sm, this._bp || (this._bp = new THREE.Vector3())); // (RC카: 작은 불)
    const k = (0.5 + 0.5 * look.fire) * (look.small ? 0.45 : 1), w = 0.55 * sm;
    while (look.fAcc >= 1) {
      look.fAcc -= 1;
      this.fx.main.flame.emit(at.x + rand(-w, w), at.y + rand(-0.1, 0.25) * sm, at.z + rand(-w, w),
        vel.x * 0.9 + rand(-0.6, 0.6), rand(1.2, 3.2), vel.z * 0.9 + rand(-0.6, 0.6),
        rand(F.life[0], F.life[1]), F.size[0] * k, F.size[1] * k * rand(0.8, 1.2), F.col[0], F.col[1], F.col[2], F.a, 0);
    }
  }

  // 브레이크 디스크 달아오름 (v0.048): 세게·빨리 밟을수록 달고 달리면서 식음 → 디스크가 주황빛 (차마다 따로인 디스크 재질)
  _brakeGlow(look, v, dt) {
    const sp = Math.hypot(v.u || 0, v.v || 0), pedal = (v.gear || 1) >= 1 && !v.out ? v.inBrk || 0 : 0;
    const h0 = look.heat || 0;
    const h = Math.max(0, Math.min(1.2, h0 + (pedal * (sp / RUN.heatK) ** 2 * RUN.heatUp - h0 * (RUN.cool[0] + sp / RUN.cool[1])) * dt));
    look.heat = h;
    const disc = look.models && look.models[0] && look.models[0].own && look.models[0].own.disc;
    if (!disc) return;
    const glow = Math.min(1, h) ** 2 * RUN.glowK;
    if (Math.abs(glow - (look.glowShown || 0)) < 0.01) return;
    look.glowShown = glow;
    disc.emissive.setRGB(RUN.glow[0] * glow, RUN.glow[1] * glow, RUN.glow[2] * glow);
  }

  // 후미등 빛 꼬리 (v0.048): 시속 110km부터, 빠를수록 길고 밝게 — 후미등에서 지나온 쪽(속도 반대)으로
  _trail(v, pos, vel, own = false, lamp = null) { // lamp: 후미등 자리 (v0.080 클래식 — 없으면 스포츠카)
    if (v.gone || v.out || this._far(pos, 220)) return;
    const T = RUN.trail, Lm = lamp || T.lamp, kmh = Math.hypot(v.u || 0, v.v || 0) * 3.6;
    const s = Math.min(1, Math.max(0, (kmh - T.kmh[0]) / (T.kmh[1] - T.kmh[0])));
    if (s <= 0) return;
    const back = (T.t[0] + (T.t[1] - T.t[0]) * s) * (own ? T.own : 1), k = (0.35 + 0.65 * s) * Lm.k, end = Lm.end[0] + (Lm.end[1] - Lm.end[0]) * s;
    const ta = this._ta || (this._ta = new THREE.Vector3()), tb = this._tb || (this._tb = new THREE.Vector3()), tl = this._tl || (this._tl = new THREE.Vector3());
    const xm = (Lm.x[0] + Lm.x[1]) / 2, zm = (Lm.z[0] + Lm.z[1]) / 2;
    for (const side of [1, -1]) { // 오른쪽·왼쪽 후미등 따로
      this._carPt(v, xm * side, Lm.y, zm, ta);
      this._carPt(v, Lm.x[1] * side, Lm.y, Lm.z[1], tl).sub(ta); // 등 가운데 → 바깥 끝
      tb.copy(ta).addScaledVector(vel, -back);
      this.trails.add(ta, tb, tl, k, end);
    }
  }

  // 바퀴 자리가 도로 가운데 선에서 얼마나 떨어졌나 (m, 왼쪽 +). 차 가운데 거리(v.d)·가까운 칸(v.hint)을 모르면 null
  _wheelD(v, lx, ly, ch, sh) {
    const tr = this.track, h = v.hint ?? -1;
    if (h < 0 || v.d === undefined || !tr.tx || h >= tr.tx.length) return null;
    const ox = lx * ch - ly * sh, oy = lx * sh + ly * ch;
    return v.d - ox * tr.ty[h] + oy * tr.tx[h];
  }

  // 자국이 남는 바닥 (바퀴 자리 옆 거리 dw): 해안은 도로 위, 서킷은 도로·아스팔트 탈출로 (연석 위·풀은 안 남음)
  _paved(v, dw) {
    const tr = this.track, R = tr.roadHalf, ad = Math.abs(dw);
    if (ad <= R + 0.1) return true;
    if (!tr.edge) return false;
    const side = dw >= 0 ? 0 : 1, i = v.hint;
    return ad > R + tr.edge.kerb[side][i] + 0.2 && edgeKind(tr.edge, R, i, dw) === 0;
  }

  // 갓길(흙길) 바퀴 (v0.043 사용자 요청 "흙길 … 사이드 브레이크 안밟아도 … 모래 나오게"): 도로 끝~가드레일 1.5m에 걸친 바퀴마다
  // 뒤로 자갈 + 먼지 (빠를수록, 미끄러지거나 세게 밟으면 더). 바퀴 하나만 걸쳐도 그 바퀴에서만
  _shoulder(look, v, pos, vel, dt, ch, sh, sp, slide) {
    if (this.track.desert || this.track.winter || this.track.city || this.track.block || v.out || v.gone || v.sky > 0.15 || sp < 2 || this._far(pos, 140)) return; // (v0.118 사막은 _sandFx · 도시는 갓길도 포장)
    const tr = this.track, R = tr.roadHalf + 0.05, Wo = tr.wallHalf + 0.35;
    const D = this.fx.main.dirt, S = this.fx.main.smoke;
    const acc = look._sAcc || (look._sAcc = new Float32Array(8));
    const bx = -ch, by = -sh; // 차 뒤쪽 (게임 좌표)
    for (let i = 0; i < 4; i++) {
      const [lx, ly] = (look.small ? WHEELS_S : WHEELS)[i], rear = i >= 2;
      const dw = this._wheelD(v, lx, ly, ch, sh), on = dw === null ? v.off : tr.edge ? edgeKind(tr.edge, tr.roadHalf, v.hint, dw) === 1 : Math.abs(dw) > R && Math.abs(dw) < Wo;
      if (!on) continue;
      const grass = !!tr.edge; // (v0.044 서킷: 연석 밖 풀 — 흙·풀 조각, 흙먼지)
      const amt = Math.min(1.6, Math.min(1.1, sp / TIRE.gravelSp) * (rear ? 1 : 0.5) + slide * (rear ? 0.9 : 0.4));
      if (amt < 0.04) continue;
      acc[i] += amt * TIRE.gravel * dt * (look.small ? 0.4 : 1);
      acc[i + 4] += amt * TIRE.gravelDust * dt * (look.small ? 0.3 : 1);
      const wx = v.x + lx * ch - ly * sh, wy = v.y + lx * sh + ly * ch, ox = -sh * (ly > 0 ? 1 : -1), oy = ch * (ly > 0 ? 1 : -1);
      while (acc[i] >= 1) { // 자갈: 바퀴 뒤로 튀어 떨어짐
        acc[i] -= 1;
        const kick = rand(1.5, 4.5) * Math.min(1, amt), up = rand(1, 3.2) * Math.min(1.2, amt), g = rand(0.75, 1.2);
        const cr = grass ? (Math.random() < 0.45 ? [0.1, 0.17, 0.05] : [0.24, 0.18, 0.11]) : [0.3, 0.29, 0.26];
        D.emit(wx + rand(-0.15, 0.15), v.z + 0.08, -wy + rand(-0.15, 0.15),
          vel.x * rand(0.1, 0.4) + bx * kick + ox * rand(-0.4, 1.4), up, vel.z * rand(0.1, 0.4) - (by * kick + oy * rand(-0.4, 1.4)),
          rand(0.5, 1.0), rand(0.03, grass ? 0.08 : 0.065), 0, cr[0] * g, cr[1] * g, cr[2] * g, 1, 1, v.z + 0.03);
      }
      while (acc[i + 4] >= 1) { // 먼지: 회색빛 흙먼지
        acc[i + 4] -= 1;
        const g = rand(0.92, 1.05);
        S.emit(wx + bx * 0.5 + rand(-0.2, 0.2), v.z + 0.3, -(wy + by * 0.5) + rand(-0.2, 0.2), vel.x * 0.3 + bx * 1.2 + ox * 0.6, rand(0.3, 0.8), vel.z * 0.3 - (by * 1.2 + oy * 0.6),
          rand(1.0, 2.0), rand(0.5, 0.8), rand(1.8, 3.2) * (0.7 + 0.3 * Math.min(1, amt)), (grass ? 0.55 : 0.62) * g, (grass ? 0.48 : 0.6) * g, (grass ? 0.36 : 0.55) * g, (grass ? 0.07 : 0.12) + 0.1 * Math.min(1, amt), 0, -1e9);
      }
    }
  }

  // 맵 밖 바퀴마다 닿은 땅 (물리가 준 것, 온라인 남의 차·리플레이는 바퀴 자리 땅을 직접 봄)
  _wheelsAt(look, v, ch, sh) {
    if (v.wc) return v.wc;
    const gr = this.track.ground;
    if (!gr) return null;
    const q = gr.near(v.x, v.y, v.z, v.hint ?? -1, look._gq || (look._gq = {})), g = look._gg || (look._gg = {});
    const wc = look._wc || (look._wc = [0, 1, 2, 3].map(() => ({})));
    for (let i = 0; i < 4; i++) {
      const [lx, ly] = (look.small ? WHEELS_S : WHEELS)[i], x = v.x + lx * ch - ly * sh, y = v.y + lx * sh + ly * ch, w = wc[i];
      gr.at(x, y, q, g, v.z);
      w.x = x; w.y = y; w.h = g.h; w.kind = g.kind; w.on = Math.abs(v.z - g.h) < 0.5; w.sub = g.h < 0 ? Math.max(0, -Math.max(v.z, g.h)) : 0; w.slip = 0;
    }
    return wc;
  }

  // 모래 위 바퀴 (v0.118 사용자 요청 "모래 달리면 타이어 뒤쪽에 모래 튀게 … 현실적으로 최대한"): 모래 줄기·알갱이·먼지 (js/env/sand.js)
  //   사막: 갓길·맵 밖 땅 전부 + 길 위라도 모래가 밀려온 가장자리·모래바람 구간은 조금 / 해안: 모래사장. 모래를 벗어나도 바퀴에 묻은 게 1~2초 떨어짐
  _sandFx(look, v, pos, vel, dt) {
    const tr = this.track, st = look._sand || (look._sand = { acc: new Float32Array(16), load: [0, 0, 0, 0], pal: [PAL.side, PAL.side, PAL.side, PAL.side], h: v.heading, W: {} });
    const dh = v.heading - st.h, yaw = dt > 0 ? Math.max(-4, Math.min(4, (dh - Math.round(dh / (2 * PI)) * 2 * PI) / dt)) : 0;
    st.h = v.heading;
    const icy = this.icy && !v.offmap ? this.icy(v.hint) : 0;
    if ((tr.edge && !icy) || (tr.block && !icy) || dt <= 0 || v.gone || v.air || v.sky > 0.15 || (v.out && !v.offmap) || (!icy && !tr.desert && !tr.winter && !v.offmap && !(st.load[2] + st.load[3] > 0.02))) return; // (서킷은 모래가 없음)
    const d = this.split ? 0 : pos.distanceTo(this.view);
    if (d > SAND.far[1]) return;
    const u = v.u || 0, vl = v.v || 0, sp = Math.hypot(u, vl), gas = v.inGas || 0, brk = v.offmap ? ((v.inBrk || 0) > 0.6 && (v.gear || 1) >= 1 && u > 3 ? 0.6 : 0) : (v.brk || 0) * 0.8;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), cd = Math.cos(v.delta || 0), sd = Math.sin(v.delta || 0), W = st.W;
    const wc = v.offmap ? this._wheelsAt(look, v, ch, sh) : null, R = tr.roadHalf, hoof = look.noFx || look.small; // (로봇·말은 바퀴가 아니라서 조금만)
    if (v.offmap && !wc) return;
    W.ch = ch; W.sh = sh; W.u = u; W.vx = vel.x; W.vy = -vel.z; W.d = d; W.back = (v.gear || 1) < 1 && u < 1;
    for (let i = 0; i < 4; i++) {
      const [lx, ly] = (look.small ? WHEELS_S : WHEELS)[i], rear = i >= 2, w = wc && wc[i];
      let amt = 0, pal = st.pal[i], film = 0;
      if (w) { W.x = w.x; W.y = w.y; W.h = w.h; } else { W.x = v.x + lx * ch - ly * sh; W.y = v.y + lx * sh + ly * ch; W.h = v.z + 0.03; }
      if (w && !w.on) continue;
      const dw = w ? null : this._wheelD(v, lx, ly, ch, sh), ad = dw === null ? (w ? 0 : v.off ? R + 1 : 0) : Math.abs(dw);
      if (w && w.kind !== 0) {
        if (tr.winter) { const ic = w.kind === 5; pal = ic ? PAL.ice : PAL.snow; amt = ic ? 0.22 : 1; }
        else if (tr.desert) { pal = washDist(w.x, w.y) < DESERT.wash.half + 1 ? PAL.wash : w.kind === 2 ? PAL.floor : PAL.top; amt = pal === PAL.top ? 0.85 : 1; }
        else if (w.kind === 2) { const wet = landDist(w.x, w.y) < 5.5; pal = wet ? PAL.wet : PAL.beach; amt = wet ? 0.75 : 1; }
      } else if (icy > 0.3) { film = look.sled ? 0.05 : 0.12 + 0.75 * Math.min(1, Math.abs(vl) / 5); pal = PAL.ice; // (필살기 '빙판': 썰매는 안 미끄러지니 살짝만)
      } else if (tr.winter) { // (v0.143) 갓길 눈 · 길 위 얇은 눈 · 얼음 부스러기
        const ic = tr.ice && v.hint >= 0 ? tr.ice[v.hint] : 0;
        if (ic > 0.5) { film = 0.06 + 0.5 * Math.min(1, Math.abs(vl) / 6); pal = PAL.ice; } else if (ad > R + 0.05) { pal = PAL.snow; amt = 0.95; } else { film = 0.05 + 0.3 * Math.max(0, (ad - R + 1.2) / 1.2); pal = PAL.snow; }
      } else if (tr.desert) {
        if (ad > R + 0.05) { pal = PAL.side; amt = 0.95; } // 갓길
        else { film = Math.max(0.3 * Math.max(0, (ad - R + 0.9) / 0.9), this.film && !v.offmap ? this.film(v.hint ?? 0) * 0.2 : 0); pal = film > 0 ? PAL.side : pal; }
      }
      const L = st.load, sand = amt > 0.1; // 바퀴에 묻은 모래
      L[i] = sand ? Math.min(1, L[i] + dt / SAND.shed[0]) : Math.max(0, L[i] - L[i] * dt * SAND.shed[1] * Math.min(2.2, sp / 10));
      if (!sand) amt = Math.max(film, L[i] > 0.04 ? L[i] * SAND.shed[2] : 0);
      if (amt < 0.02) continue;
      st.pal[i] = pal;
      W.rear = rear; W.pal = pal; W.dust = sand ? 1 : 1.5; W.amt = amt * (hoof ? 0.4 : 1);
      W.v = Math.max(-16, Math.min(16, rear ? vl - 1.4 * yaw : (vl + 1.2 * yaw) * cd - u * sd));
      W.spin = !rear || hoof ? 0 : (w ? (w.slip || 0) * 8 : 0) + (gas > 0.3 && sp < 9 ? gas * (1 - sp / 9) * 7 : 0) + (v.hb ? gas * 4 : 0) + (v.boost && sp < 30 ? 3 : 0);
      W.lock = hoof ? 0 : rear && v.hb ? 0.5 : brk;
      this.sand.wheel(st, i, W, dt);
    }
  }

  // 맵 밖 바퀴 (v0.040 사용자 요청 "모래밭에서는 모래가 좀 바퀴 뒤에 튀면서 달려지고 바다도 비슷하게 물 좀 튀고"):
  // 모래·흙 = 바퀴 뒤로 알갱이 + 먼지 (빠를수록·헛돌수록 많이), 물 = 바퀴마다 물보라 + 물안개, 물에 빠르게 들어가면 한 번 크게 철썩
  // (v0.043 사용자 요청 "사이드 브레이크 안밟아도 물이나 모래 나오게": 보통으로 달려도 잘 보이게 — 시속 50km면 거의 가장 많이,
  //  알갱이를 크고 많게, 먼지 구름을 짙게. 물은 바퀴만 잠겨도 옆·뒤로 크게)
  _offFx(look, v, pos, vel, dt) {
    if (!v.offmap || v.gone || this._far(pos, 140)) { look._wet = false; return; }
    const sp = Math.hypot(v.u || 0, v.v || 0), ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const wc = this._wheelsAt(look, v, ch, sh);
    if (!wc) return;
    const D = this.fx.main.dirt, W = this.fx.main.drop, S = this.fx.main.smoke, gas = v.inGas || 0;
    const acc = look._oAcc || (look._oAcc = new Float32Array(8));
    let wet = false;
    for (let i = 0; i < 4; i++) {
      const w = wc[i], rear = i >= 2, side = i % 2 ? 1 : -1; // (바퀴 0 앞오른쪽 · 1 앞왼쪽 · 2 뒤오른쪽 · 3 뒤왼쪽)
      const ox = -sh * side, oy = ch * side; // 그 바퀴 바깥쪽 (게임 좌표)
      if (w.kind === 3 && (w.sub > 0.03 || w.h < 0)) { // 물
        wet = true;
        const depth = Math.min(0.6, Math.max(w.sub, 0.05)), amt = Math.min(1.6, sp / TIRE.waterSp) * Math.min(1, depth / 0.2 + 0.45);
        if (amt < 0.04) continue;
        acc[i] += amt * TIRE.water * dt;
        while (acc[i] >= 1) {
          acc[i] -= 1;
          const out = rand(1.5, 5) * amt * (look.small ? 0.6 : 1), up = rand(2.2, 6) * Math.min(1.3, amt), back = rand(0, 2.5) * Math.min(1, amt);
          W.emit(w.x + ox * 0.3 + rand(-0.2, 0.2), 0.05, -(w.y + oy * 0.3) + rand(-0.2, 0.2),
            vel.x * rand(0.2, 0.55) + ox * out - ch * back, up, vel.z * rand(0.2, 0.55) - oy * out + sh * back,
            rand(0.55, 1.1), rand(0.03, 0.055), rand(0.04, 0.075), 0.86, 0.91, 0.95, 0.6, 1, -1e9);
          if (Math.random() < 0.12) S.emit(w.x + ox * 0.4, 0.15, -(w.y + oy * 0.4), vel.x * 0.25 + ox * 1.4, rand(0.6, 1.5), vel.z * 0.25 - oy * 1.4,
            rand(0.7, 1.3), rand(0.4, 0.6), rand(1.5, 2.6), 0.9, 0.93, 0.96, 0.15 * Math.min(1, amt), 0, -1e9);
        }
        continue;
      }
      if (!w.on || w.kind === 0 || this.track.desert || this.track.winter || (w.kind === 2 && !this.track.block)) continue; // (v0.118 사막 땅·해변 모래는 _sandFx, 네모 세상은 네모 알갱이로)
      // 모래(2)·풀흙(1)·젖은 모래(3, 물 밖): 미는 만큼 + 빠를수록 (뒷바퀴가 많이, 앞바퀴도 조금)
      const sand = w.kind !== 1, wetSand = w.kind === 3, gravel = w.kind === 4, snow = w.kind === 6, sq = this.track.block ? 2.1 : 1; // (v0.044 서킷 자갈밭: 회색빛 자갈 + 밝은 먼지)
      const spin = rear ? Math.max(w.slip || 0, gas > 0.3 && sp < 12 ? gas * 0.6 : 0) : 0;
      const amt = Math.min(1.6, Math.min(1.2, sp / (sand ? TIRE.sandSp : TIRE.dirtSp)) * (rear ? 1 : 0.45) + spin * 1.4) * (sand ? 1 : 0.8);
      if (amt < 0.04) continue;
      acc[i] += amt * (sand ? TIRE.sand : TIRE.dirt) * dt;
      acc[i + 4] += amt * (wetSand ? 4 : sand ? TIRE.sandDust : TIRE.dirtDust) * dt;
      const bx = -ch, by = -sh, BC = this.track.dust && w.kind !== 1 ? this.track.dust(w.x, w.y) : null; // 뒤쪽 (BC: 네모 세상의 땅 색)
      while (acc[i] >= 1) {
        acc[i] -= 1;
        const kick = rand(2, 6) * Math.min(1, amt) + spin * 3, up = rand(1.5, 4) * Math.min(1.2, amt + spin);
        const g = rand(0.85, 1.1) * (wetSand ? 0.62 : 1), r = snow ? 0.8 * g : gravel ? 0.46 * g : sand ? 0.62 * g : 0.33 * g, gg = snow ? 0.86 * g : gravel ? 0.43 * g : sand ? 0.52 * g : (Math.random() < 0.3 ? 0.36 : 0.26) * g, b = snow ? 0.96 * g : gravel ? 0.37 * g : sand ? 0.38 * g : 0.15 * g;
        D.emit(w.x + rand(-0.15, 0.15), w.h + 0.08, -w.y + rand(-0.15, 0.15),
          vel.x * rand(0.1, 0.4) + (bx * kick + ox * rand(-0.5, 1.6)), up, vel.z * rand(0.1, 0.4) - (by * kick + oy * rand(-0.5, 1.6)),
          rand(0.5, 1.1), rand(0.035, sand ? 0.075 : 0.1) * sq, 0, BC ? BC[0] * g * 1.5 : r, BC ? BC[1] * g * 1.5 : gg, BC ? BC[2] * g * 1.5 : b, 1, 1, w.h + 0.02);
      }
      while (acc[i + 4] >= 1) { // 먼지 구름
        acc[i + 4] -= 1;
        const g = rand(0.9, 1.05), k = Math.min(1, amt);
        S.emit(w.x + bx * 0.5 + rand(-0.2, 0.2), w.h + 0.3, -(w.y + by * 0.5) + rand(-0.2, 0.2), vel.x * 0.3 + bx * 1.5 + ox * 0.5, rand(0.3, 1.0), vel.z * 0.3 - (by * 1.5 + oy * 0.5),
          rand(1.2, 2.4), rand(0.5, 0.8), rand(2.0, 3.6) * (0.7 + 0.3 * k), (snow ? 0.86 : gravel ? 0.74 : sand ? 0.78 : 0.55) * g, (snow ? 0.9 : gravel ? 0.71 : sand ? 0.68 : 0.47) * g, (snow ? 0.98 : gravel ? 0.64 : sand ? 0.52 : 0.33) * g, (sand ? 0.11 : 0.09) + 0.1 * k, 0, -1e9);
      }
    }
    // 물에 빠르게 들어감: 앞쪽으로 크게 철썩 (한 번)
    if (wet && !look._wet && sp > 6) {
      const n = Math.min(160, 30 + sp * 5), fx = v.x + ch * 2.2, fy = v.y + sh * 2.2;
      this.sounds.push({ k: 'splash', x: v.x, y: v.y, gain: Math.min(1.2, 0.5 + sp / 30), rate: 0.9 + Math.random() * 0.15 }); // (v0.086 철썩)
      for (let k = 0; k < n; k++) {
        const a = rand(-1.4, 1.4) + Math.atan2(sh, ch), out = rand(1, 3) + sp * 0.18;
        W.emit(fx + rand(-0.8, 0.8), 0.1, -(fy + rand(-0.8, 0.8)), Math.cos(a) * out, rand(2.5, 4) + sp * 0.2, -Math.sin(a) * out,
          rand(0.8, 1.5), rand(0.04, 0.07), rand(0.06, 0.1), 0.88, 0.92, 0.96, 0.65, 1, -1e9);
      }
      for (let k = 0; k < 14; k++) S.emit(fx + rand(-1, 1), 0.3, -(fy + rand(-1, 1)), rand(-1.5, 1.5) + ch * sp * 0.2, rand(1, 2.5), rand(-1.5, 1.5) - sh * sp * 0.2,
        rand(1, 1.8), rand(0.6, 1), rand(2.5, 4), 0.92, 0.95, 0.98, 0.28, 0, -1e9);
    }
    look._wet = wet;
  }

  // 게임 좌표 (x 동, y 북, z 높이) → 화면 좌표
  _w(x, y, z, out) { return out.set(x, z, -y); }

  // 바닥 높이 (화면 좌표): 도로 위(가드레일 안)는 도로, 밖은 땅 (바다는 조금 잠김)
  ground(x, z, y) {
    const tr = this.track, q = tr.closest(x, -z, this._hint ?? -1, y, this._q);
    this._hint = q.i;
    if (Math.abs(q.d) <= tr.wallHalf + 0.3 && y > q.z - 1.5) return q.z;
    const g = tr.groundAt ? tr.groundAt(x, -z) : q.z;
    return g < 0 ? Math.max(g, -1.3) : g;
  }

  _far(p, r) { return !this.split && p.distanceToSquared(this.view) > r * r; } // 보는 차에서 멀면 효과를 안 냄 (2인용은 둘 다 봐야 해서 안 거름)

  // 차 한 대 (매 프레임): look = DamageLook, model = 조각을 떼어 낼 모양, v = 그 차 보이는 상태 (dmg, x, y, z, heading, u, v …), focus = 화면이 따라가는 내 차
  car(look, model, v, dt, focus = false) {
    const dmg = v.dmg;
    if (!dmg || !look) return;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const vel = new THREE.Vector3((v.u || 0) * ch - (v.v || 0) * sh, 0, -((v.u || 0) * sh + (v.v || 0) * ch));
    const pos = this._w(v.x, v.y, v.z, new THREE.Vector3());
    if (focus) this.view.copy(pos);
    this.cars.push({ p: pos, v: vel });
    if (look.bit) { bitFx(this, look, v, pos, vel, dt, focus); return; } // (v0.163 8비트: 연기·불꽃·조각이 전부 네모 — js/bit/fx.js)
    this._tires(look, v, pos, vel, dt);
    this._offFx(look, v, pos, vel, dt);
    this._sandFx(look, v, pos, vel, dt); // (v0.118)
    if (!look.noFx && !look.small) this._exhaust(look, v, pos, vel, dt); // (v0.048 달릴 때 이펙트) 배기 불꽃·부스트 불꽃 (v0.080 클래식 변신 중·로봇은 없음)
    if (look.fire > 0) this._burn(look, v, pos, vel, dt); // (v0.049) 부서진 차 불길
    if (look.steps && look.steps.length) this._steps(look, v, vel); // (v0.081 클래식 로봇 발 디딤 먼지)
    if (look.slide && look.slide.length) { // (v0.145 드리프트 자세: 버티는 발밑에서 먼지)
      const c = this.track.dust ? this.track.dust(v.x, v.y) : this.track.winter ? [0.84, 0.89, 0.97] : v.offmap && !this.track.city ? (this.track.desert ? STEP.red : STEP.sand) : STEP.road, z = look.horse ? 1 : 1.7;
      for (const p of look.slide) if (!this._far(p, 160)) this.fx.main.smoke.emit(p.x + rand(-0.15, 0.15), p.y + 0.08, p.z + rand(-0.15, 0.15), vel.x * 0.35 + rand(-0.8, 0.8), rand(0.3, 1.1), vel.z * 0.35 + rand(-0.8, 0.8), rand(0.5, 1), 0.3 * z, rand(0.9, 1.6) * z, c[0], c[1], c[2], 0.2, -0.02);
      look.slide.length = 0;
    }
    this._brakeGlow(look, v, dt); // 브레이크 디스크 달아오름
    if (!look.noFx && !look.small) this._trail(v, pos, vel, focus, look.trailLamp); // 후미등 빛 꼬리
    if (look.bike) bikeFx(this, look, v, pos, vel, dt, focus); // (v0.161 오토바이: 배기 불꽃·무릎 불똥·빛 꼬리·바람 줄)
    // 새로 생긴 일: 떨어진 부품 → 조각, 부딪힘 → 부스러기
    if (dmg.fx.length) {
      for (const e of dmg.fx) {
        if (e[0] === '0') { look.reset(); continue; }
        if (look.horse) { if (e[0] === 'S') this.sounds.push({ k: 'stomp', x: v.x, y: v.y, gain: 0.8, rate: 1 }); continue; } // (v0.095 말: 폭발·불·조각 없이 쓰러지기만 — 소리는 main.js)
        if (e[0] === 'x') this._boom(look, v, pos, vel); // (v0.049 폭발 → 불길)
        if (e[0] === 'p' && e[2] === OFF && look.state[e[1]] !== OFF) this._detach(look, model, e[1], this.t - (look.boomT ?? -1e9) < 0.3 ? this._blast(vel) : vel, v);
        if (e[0] === 'h' && e[3] >= 2) this._chips(look, v, e[1], e[2], e[3], vel);
        if (e[0] === 'C') this.sounds.push({ k: 'glass-crack', x: v.x, y: v.y, gain: 1, rate: 0.9 + Math.random() * 0.2 });
        if (e[0] === 'S') this._stomped(look, v, pos, vel); // (v0.081 클래식 로봇에게 밟힘)
        if (e[0] === 'x') this.sounds.push({ k: 'engine-die', x: v.x, y: v.y, gain: 1, rate: 0.95 + Math.random() * 0.1 });
      }
      dmg.fx.length = 0;
    }
    look.sync(dmg);
    look.animate(dt, Math.hypot(v.u || 0, v.v || 0) * 3.6, this.t);
    if (look.flatT > 0) look.flatT = Math.max(0, look.flatT - dt); // (v0.081 납작 → flatScale)
    // 연기: 보닛 앞쪽에서 (빠를수록 촘촘히) — (v0.051) 부정 출발 엔진 고장 중엔 적어도 중간 연기
    const lvl = look.horse ? 0 : Math.max(dmg.smoke, v.pen ? 2 : 0);
    if (lvl > 0 && !v.gone && !this._far(pos, 250)) {
      const sp = vel.length();
      const rate = [0, 7, 14, 24][lvl] + Math.min(40, sp * 0.9);
      look._acc = (look._acc || 0) + rate * dt;
      const fx = this.fx.main.smoke;
      const ks = look.small ? 0.4 : 1, src = _v.set(0, look.small ? 0.2 : 0.8, look.small ? 0 : -1.3).applyAxisAngle(_up, v.heading - PI / 2);
      const pitchY = look.small ? 0 : Math.sin(v.pitch || 0) * 1.3;
      const grey = [0, 0.62, 0.38, 0.08][lvl], alpha = [0, 0.22, 0.36, 0.55][lvl], big = (lvl === 3 ? 1.5 : 1) * ks;
      while (look._acc >= 1) {
        look._acc -= 1;
        const j = Math.random();
        fx.emit(pos.x + src.x - vel.x * dt * j, pos.y + src.y + pitchY, pos.z + src.z - vel.z * dt * j, // (지난 프레임에 지나온 길에 고루 — v0.051 앞이 아니라 뒤로)
          vel.x * 0.12 + rand(-0.4, 0.4), rand(0.5, 1.2), vel.z * 0.12 + rand(-0.4, 0.4),
          rand(1.6, 2.6) * (lvl === 3 ? 1.4 : 1), 0.3 * big, rand(1.6, 2.4) * big, grey, grey, grey * 1.02, alpha, 0);
      }
    }
  }

  // 부품이 떨어짐: 조각 + 부스러기 (유리·등은 유리 조각)
  _detach(look, model, id, vel, v) {
    const name = PARTS[id].name, glass = /^win_|^qwin_/.test(name);
    // 소리 (v0.038): 유리 → 깨짐, 등 → 작은 깨짐 + 가벼운 것, 문·보닛·트렁크·바퀴 → 무거운 것, 나머지 → 가벼운 것
    const r = () => 0.9 + Math.random() * 0.2;
    if (glass) this.sounds.push({ k: 'glass-break', x: v.x, y: v.y, gain: 1, rate: r() });
    else if (/^head_|^tail_/.test(name)) { this.sounds.push({ k: 'glass-break', x: v.x, y: v.y, gain: 0.45, rate: 1.25 * r() }); this.sounds.push({ k: 'part-light', x: v.x, y: v.y, gain: 0.6, rate: 1.15 * r() }); }
    else if (/^door|^hood|^trunk|^wheel|^fender/.test(name)) this.sounds.push({ k: 'part-metal', x: v.x, y: v.y, gain: 1, rate: (/^wheel/.test(name) ? 0.75 : 1) * r() });
    else this.sounds.push({ k: 'part-light', x: v.x, y: v.y, gain: /^mirror/.test(name) ? 0.6 : 1, rate: (/^mirror/.test(name) ? 1.2 : 1) * r() });
    let at;
    if (look.partAt) at = look.partAt(id); // (v0.080 클래식)
    else { model.updateMatrixWorld(true); at = new THREE.Vector3().setFromMatrixPosition(model.bones[name].matrixWorld); }
    if (!glass) { if (look.detach) look.detach(this.debris, id, vel, this.main); else this.debris.spawn(model, this.kit, id, vel, this.main); } // (v0.080 클래식은 제 조각)
    const fx = this.fx.main.chip;
    const lamp = /^head_|^tail_/.test(name), red = /^tail_/.test(name);
    const n = glass ? 26 : lamp ? 16 : 10;
    const col = look.color;
    for (let i = 0; i < n; i++) {
      const g = glass || (lamp && i % 2 === 0);
      const c = g ? (red ? [0.6, 0.05, 0.04] : [0.75, 0.8, 0.85]) : i % 3 === 0 ? [0.03, 0.03, 0.035] : col;
      const sz = (g ? rand(0.015, 0.04) : rand(0.03, 0.08)) * (look.small ? 0.4 : 1);
      fx.emit(at.x + rand(-0.3, 0.3), at.y + rand(-0.1, 0.2), at.z + rand(-0.3, 0.3),
        vel.x * rand(0.5, 0.9) + rand(-3, 3), rand(1, 4), vel.z * rand(0.5, 0.9) + rand(-3, 3),
        rand(1.2, 2.2), sz, sz, c[0], c[1], c[2], 1, 1, v.z + 0.01);
    }
  }

  // 부딪힌 자리 부스러기 (lx, ly: 차 기준 닿은 곳)
  _chips(look, v, lx, ly, amt, vel) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const p = this._w(v.x + lx * ch - ly * sh, v.y + lx * sh + ly * ch, v.z + (look.small ? 0.15 : 0.45), new THREE.Vector3());
    const fx = this.fx.main.chip, sm = look.small ? 0.4 : 1; // (RC카: 작은 부스러기)
    const col = look.color;
    const n = Math.min(18, Math.round(3 + amt * 0.6));
    for (let i = 0; i < n; i++) {
      const c = i % 3 === 0 ? [0.03, 0.03, 0.035] : col;
      const sz = rand(0.02, 0.06) * sm;
      fx.emit(p.x, p.y + rand(-0.15, 0.2) * sm, p.z, vel.x * rand(0.4, 0.9) + rand(-3, 3), rand(1, 3.5), vel.z * rand(0.4, 0.9) + rand(-3, 3),
        rand(0.9, 1.8), sz, sz, c[0], c[1], c[2], 1, 1, v.z + 0.01);
    }
  }

  // 매 프레임 끝: 불꽃 꺼내 오기, 조각·입자 움직이기
  update(dt) {
    this.t += dt;
    if (this.skids) this.skids.update();
    if (this._warm && --this._warm.frames <= 0) { this._warm.done(); this._warm = null; }
    // 불꽃 (v0.037: 크게·많이·위로)
    for (const s of FX.sparks) {
      const p = this._w(s.x, s.y, s.z, new THREE.Vector3());
      const fx = this.fx.main.spark;
      const z = s.sz || 1, n = Math.round((4 + s.k * 12) * z);
      for (let i = 0; i < n; i++) {
        const hot = Math.random(), out = rand(1.5, 4.5) * z; // 뜨거울수록 노랗게, 벽에서 튀어 나오는 빠르기
        fx.emit(p.x, p.y, p.z,
          s.vx * rand(0.5, 0.85) + (s.sx || 0) * out + rand(-2, 2), rand(1, 4.5), -s.vy * rand(0.5, 0.85) - (s.sy || 0) * out + rand(-2, 2),
          rand(0.3, 0.75) * (0.4 + 0.6 * z), rand(0.045, 0.075) * z, 0.015 * z, 5 + 3 * hot, 1.6 + 1.6 * hot, 0.3 + 0.35 * hot, 1, 1, p.y - 0.3);
      }
    }
    FX.sparks.length = 0;
    const tr = this.track, R = tr.rails;
    this.debris.update(dt, (x, z, y) => this.ground(x, z, y), (d) => {
      if (tr.city && tr.obstacles && d.v.x * d.v.x + d.v.z * d.v.z > 0.2) for (const b of tr.obstacles.near(d.c.x, -d.c.z, 0.2, this._ob || (this._ob = []))) { // (도시 v0.197) 건물 벽에 튕김 — 예전엔 떨어진 부품이 벽 속으로 사라졌음
        const ex = d.c.x - b.x, ez = d.c.z + b.y, l = Math.hypot(ex, ez) || 1e-6, vn = (d.v.x * ex + d.v.z * ez) / l; if (d.c.y < b.z || d.c.y > b.z + b.h || vn >= 0) continue;
        const f = (b.r + 0.2) / l; d.c.x = b.x + ex * f; d.c.z = ez * f - b.y; d.v.x -= (1.4 * vn * ex) / l; d.v.z -= (1.4 * vn * ez) / l;
      }
      // 가드레일 안쪽에서 굴러가다 가드레일에 막힘 (뚫린 자리는 그냥 나감)
      const q = tr.closest(d.c.x, -d.c.z, this._hint ?? -1, d.c.y, this._q);
      const lim = tr.wallHalf - 0.25;
      if (Math.abs(q.d) < lim || d.c.y > q.z + 1.0 || (R && R.broken[q.d >= 0 ? 0 : 1][R.panelAt(q.s)])) return;
      if (Math.abs(q.d) > tr.wallHalf + 1) return; // 이미 밖
      const sg = Math.sign(q.d), nx = q.nx * sg, nz = -q.ny * sg; // 바깥쪽 (화면 좌표)
      const over = Math.abs(q.d) - lim;
      d.c.x -= nx * over; d.c.z -= nz * over;
      const vn = d.v.x * nx + d.v.z * nz;
      if (vn > 0) { d.v.x -= nx * vn * 1.3; d.v.z -= nz * vn * 1.3; }
    }, this.cars);
    this.debris.cull(this.view, this.split ? 1e5 : 150);
    this._partyTick(dt);
    if (!this._warm) for (const set of Object.values(this.fx)) for (const p of Object.values(set)) p.update(dt);
    this.sand.update(dt); if (this.bits) this.bits.update(dt); // (v0.163 8비트의 흩어진 네모)
    if (this._warm) { const z = _warmV, c = [0, 0, 0]; this.trails.add(z, z, z, 0, 1); this.winds.add(z, z, z, 0, 1); this.jets.add(z, z, 0, 0, 0, 0, c, c); } // (v0.161 빛 꼬리·불길 셰이더도 미리 — 안 보이는 크기 0)
    this.trails.flush(); this.winds.flush(); this.bikeTrail.flush(!!this._warm);
    this.jets.flush(this.t);
    this.cars.length = 0; this._quiet = false;
  }

  // 빛 (매 프레임): 햇빛 (색 × 세기), 하늘빛, 해 방향 (화면 좌표) → 카메라 기준. E: 땅이 받는 조도 (v0.118 모래)
  setLight(sun, amb, dir, camera, E) {
    this.eye.setFromMatrixPosition(camera.matrixWorld); // (v0.169 오토바이 회전 고리가 보는 쪽으로 벌어지게)
    this.uni.uSun.value.copy(sun);
    this.uni.uAmb.value.copy(amb);
    this.uni.uSunV.value.copy(dir).transformDirection(camera.matrixWorldInverse);
    this.sand.light(sun, dir, E);
  }
}
