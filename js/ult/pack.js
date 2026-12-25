// RC카 필살기 '배터리 과충전'의 배터리와 차 몸: 전기를 밀어 넣으면 배터리가 부풀어 뚜껑(운전석 덮개)을 밀어 올리고, 폭주하는 동안 덜덜 떨다가, 터뜨리면 뚜껑이 활짝 열리며 빵빵하게 부풀었다가 차 안에서 터짐 (v0.244)
//   진짜 RC카의 리튬 폴리머 배터리처럼: 수축 비닐에 싸인 납작한 벽돌 → 과충전하면 가운데가 베개처럼 부풂. 앞쪽에 빨간·검은 전선과 노란 단자
import * as THREE from 'three';
import { VOLT, voltFuse } from './volt.js';
import { MeshBuilder } from '../carmodel/mesh.js';
import { box, tube, smoothPath } from '../carmodel/geom.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
export const CELL = { h: [0.052, 0.030, 0.128], at: [0, 0.150, 0.035], fat: 2.3, burst: 2.5, last: 0.55 }; // 반쪽 크기 m (옆·위·앞뒤) · 차 안의 자리 · 다 부풀었을 때 두께가 늘어나는 배 · 풍선처럼 커진 크기 배 · 터지기 직전에 거기까지 가는 몫
const LID = { z: -0.215, y: 0.212, open: 0.40, buzz: 0.022, pop: 1.25 }; // 뚜껑 경첩 자리 · 들리는 각 rad · 떨림 · 배터리가 나갈 때 활짝

// 부푼 정도 0~1 (켠 뒤 t초)
export const swell = (t) => (t <= 0 ? 0 : t < VOLT.charge ? sm(t / VOLT.charge) * 0.72 : 0.72 + 0.28 * clamp((t - VOLT.charge) / (VOLT.run - VOLT.charge), 0, 1));
// 뚜껑이 들린 각 (켠 뒤 t초, time: 떨림)
export function lid(t, time) {
  if (t <= 0 || t >= VOLT.dur) return 0; const p = t - VOLT.run; if (p > 0) return LID.open + (LID.pop - LID.open) * sm(p / 0.09) + (p < VOLT.fuse ? LID.buzz * 2 * Math.sin(time * 173) : 0); // (활짝 열린 채로)
  const k = swell(t), run = t > VOLT.charge ? 1 : 0.6; return LID.open * k ** 1.3 + LID.buzz * k * run * (Math.sin(time * 151) + 0.7 * Math.sin(time * 97 + 1.7));
}

let KIT = null;
function kit() {
  if (KIT) return KIT;
  // 겉 비닐 그림: 짙은 회색 바탕, 노란 띠, 흰 글자 (위·아래·옆은 바탕만)
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#1b1d21'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#e8b400'; x.fillRect(0, 26, 384, 15); x.fillRect(0, 215, 384, 15); x.fillStyle = '#eceae4'; x.font = '900 88px Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText('LiPo', 30, 102); x.font = '700 38px Arial, sans-serif'; x.fillText('7.4V  6000mAh', 32, 172); x.fillStyle = '#e8b400'; x.beginPath(); x.moveTo(318, 66); x.lineTo(360, 138); x.lineTo(276, 138); x.closePath(); x.fill(); x.fillStyle = '#1b1d21'; x.font = '900 52px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('!', 318, 114); x.fillStyle = '#9b9ea4'; x.fillRect(448, 0, 64, 256); // (오른쪽 끝: 은박)
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mb = new MeshBuilder(), K = { red: [0.5, 0.02, 0.02], blk: [0.02, 0.02, 0.022], yel: [0.75, 0.5, 0.02] }; tube(mb, 'm', 0, smoothPath([[0.016, 0, 0], [0.022, 0.012, -0.06], [0.05, 0.03, -0.09], [0.075, 0.015, -0.115]], 4), 0.0075, 7, K.red); tube(mb, 'm', 0, smoothPath([[-0.016, 0, 0], [-0.008, 0.014, -0.05], [0.03, 0.036, -0.075], [0.066, 0.002, -0.105]], 4), 0.0075, 7, K.blk); box(mb, 'm', 0, [0.088, 0.01, -0.128], [0.032, 0.02, 0.034], undefined, K.yel);
  const g = mb.build().m, wire = new THREE.BufferGeometry(); wire.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); wire.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); wire.setAttribute('color', new THREE.BufferAttribute(g.color, 3)); wire.setIndex(new THREE.BufferAttribute(g.index, 1));
  KIT = { map, wire, wm: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }) }; return KIT;
}
const NG = 12; // 면 하나의 칸 수
// 달아오르면 겉이 갈라지며 속의 불빛이 새어 나옴 (갈라진 금 = 잡음이 가운데 값을 지나는 자리)
const CQ = /* glsl */ `varying vec3 vCq; uniform float uHot; float ch(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float cn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ch(i), ch(i + vec3(1, 0, 0)), f.x), mix(ch(i + vec3(0, 1, 0)), ch(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ch(i + vec3(0, 0, 1)), ch(i + vec3(1, 0, 1)), f.x), mix(ch(i + vec3(0, 1, 1)), ch(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
function cellMaterial(map, heat) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0.05 }); m.onBeforeCompile = (s) => { s.uniforms.uHot = heat; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aQ; varying vec3 vCq;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCq = aQ * vec3( 2.6, 2.2, 5.2 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CQ).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if ( uHot > 0.002 ) { float n0 = cn( vCq ) * 0.68 + cn( vCq * 2.3 + 7.0 ) * 0.32, w = 0.012 + 0.05 * uHot, c0 = 1.0 - smoothstep( 0.0, w, abs( n0 - 0.5 ) ), c1 = 1.0 - smoothstep( 0.0, w * 4.5, abs( n0 - 0.5 ) ); diffuseColor.rgb *= 1.0 - 0.75 * c1 * min( 1.0, uHot * 2.0 ); totalEmissiveRadiance += ( vec3( 1.0, 0.50, 0.12 ) * c0 * 6.0 + vec3( 1.0, 0.16, 0.02 ) * c1 * 0.8 ) * uHot; }'); }; m.customProgramCacheKey = () => 'cell1'; return m;
}
export class Cell {
  constructor() {
    const K = kit(), n = NG + 1, q = [], uv = [], I = []; // 정육면체 여섯 면의 점 (-1~1)
    [[1, 1], [1, -1], [0, 1], [0, -1], [2, 1], [2, -1]].forEach(([ax, s], f) => { const o = q.length / 3; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = (i / NG) * 2 - 1, b = (j / NG) * 2 - 1, p = [0, 0, 0]; p[ax] = s; p[(ax + 1) % 3] = a; p[(ax + 2) % 3] = b; q.push(...p); if (f === 0) uv.push(0.375 + 0.355 * p[2], 0.5 + 0.46 * p[0]); else if (ax === 2) uv.push(0.94 + 0.03 * a, 0.5 + 0.4 * b); else uv.push(0.80 + 0.03 * a, 0.5 + 0.1 * b); } for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const k = o + j * n + i; if (s > 0) I.push(k, k + 1, k + n + 1, k, k + n + 1, k + n); else I.push(k, k + n + 1, k + 1, k, k + n, k + n + 1); } });
    this.q = new Float32Array(q); const g = (this.geo = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q.length), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aQ', new THREE.BufferAttribute(this.q, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new V(), 0.6);
    this.heat = { value: 0 }; this.mat = cellMaterial(K.map, this.heat); this.g = new THREE.Group(); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.wire = new THREE.Mesh(K.wire, K.wm); this.wire.castShadow = true; this.g.add(this.mesh, this.wire); this.g.visible = false; this.sw = -1; this.shape(0);
  }
  // k: 부푼 정도 0~1, 1~2는 튀어나와 터지기 직전까지 (둥근 풍선에 가깝게)
  shape(k) {
    if (Math.abs(k - this.sw) < 0.004) return; this.sw = k; const a = Math.min(1, k), b = Math.max(0, k - 1), H = CELL.h, P = this.geo.attributes.position, Q = this.q, S = 1 + (CELL.burst - 1) * b;
    for (let i = 0; i < Q.length; i += 3) { const x = Q[i], y = Q[i + 1], z = Q[i + 2], fx = 1 - x * x, fy = 1 - y * y, fz = 1 - z * z, pil = Math.sqrt(Math.max(0, fx * fz)); P.array[i] = x * H[0] * S * (1 + 0.16 * a * fz * (0.4 + 0.6 * fy) + 0.35 * b * Math.sqrt(fz) - 0.10 * b); P.array[i + 1] = y * H[1] * S * (1 - 0.35 * b + CELL.fat * a * pil + 1.9 * b * pil); P.array[i + 2] = z * H[2] * S * (1 + 0.06 * a * fx - 0.14 * b + 0.12 * b * Math.sqrt(fx)); }
    P.needsUpdate = true; this.geo.computeVertexNormals(); this.wire.position.set(0, 0, -H[2] * S * (1 - 0.14 * b) + 0.004); this.wire.scale.setScalar(1 + 0.5 * b);
  }
  hot(k) { this.heat.value = k; } // 달아오른 정도 0~1
}

// js/rc/rc.js drive()가 부름: t = 켠 뒤 초 (0 = 안 씀). 덮개·안테나 뼈를 들고 배터리를 보임
const _q = new THREE.Quaternion(), _v = new V(), AX = new V(1, 0, 0);
export function poseVolt(car, t, time) {
  const on = t > 0 && t < VOLT.dur; if (!on) { if (car._cell) car._cell.g.visible = false; car.mat.userData.zap.value.w = 0; return false; }
  if (!car._cell) { car._cell = new Cell(); car._cell.g.position.set(...CELL.at); car.add(car._cell.g); }
  const K = car.kit, B = car.bones, a = lid(t, time), out = t >= VOLT.run + VOLT.fuse; car._cell.g.visible = !out; if (!out) { const f = voltFuse(t), k = f > 0 ? 1 : swell(t); car._cell.shape(k + CELL.last * f); const w = 0.006 * k * (1 + 1.5 * f); car._cell.g.position.set(CELL.at[0] + w * Math.sin(time * 173), CELL.at[1] + CELL.h[1] * (0.9 * k + 1.6 * f) + w * Math.sin(time * 131), CELL.at[2]); car._cell.hot(0.45 * sm((t - VOLT.charge) / (VOLT.run - VOLT.charge)) + 0.9 * f); }
  _q.setFromAxisAngle(AX, -a); for (const n of ['trunk', 'mirror_l']) { const i = K.names.indexOf(n), b = B[i]; if (i < 0) continue; const r = K.rest[i]; _v.set(r.x, r.y - LID.y, r.z - LID.z).applyQuaternion(_q); b.position.set(_v.x, LID.y + _v.y, LID.z + _v.z); b.quaternion.premultiply(_q); }
  return true;
}
