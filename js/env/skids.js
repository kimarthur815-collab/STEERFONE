// 바퀴 자국 (v0.039 사이드브레이크·드리프트, 사용자 요청 "도로에선 바퀴자국"): 미끄러지는 바퀴가 지나간 도로 위에 검은 줄
// 차·바퀴마다 줄을 이어 그림 (0.3m마다 한 칸). 칸 수가 다 차면 가장 오래된 칸부터 덮어씀. 한 메시 · 투명 · 깊이 안 씀
// (v0.043 급브레이크 자국으로 네 바퀴가 다 그려서 칸 3000 → 6000, 바뀐 칸만 그래픽 카드로 보냄)
import * as THREE from 'three';

export const SKID = { max: 6000, step: 0.3, width: 0.26, lift: 0.05, gap: 2.5 }; // 칸 수, 칸 길이(m), 폭, 차 바닥 높이 위 (도로 판이 +0.03), 이보다 떨어지면 새 줄

export class Skids {
  constructor(scene) {
    const n = SKID.max;
    this.pos = new Float32Array(n * 4 * 3);
    this.col = new Float32Array(n * 4 * 4);
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6); // 위에서 보이는 면
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    // 도로 색을 어둡게 하기만 함 (결과 = 도로 × (1 − 짙기)): 해가 지거나 그늘이어도 자국은 늘 도로보다 어두움
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'skids';
    scene.add(this.mesh);
    this.g = g;
    this.next = 0; this.used = 0;
    this.last = new Map(); // 줄 이름 → { x, y, z, lx, lz, rx, rz } (마지막 점과 그 점의 왼·오른 끝)
    this.dirty = false;
    this.ranges = []; // 이번 프레임에 쓴 칸 [처음, 개수]
  }

  // 줄 key가 (x, y, z) (three 좌표, y = 도로 높이)를 지남. s = 짙기 0..1. 미끄러지지 않으면 cut(key)
  // gap: 이번에 움직였을 수 있는 거리 (느린 기기에서 한 프레임에 많이 가도 줄이 끊기지 않게)
  add(key, x, y, z, s, gap = SKID.gap) {
    const L = this.last.get(key);
    if (!L || Math.hypot(x - L.x, z - L.z) > Math.max(SKID.gap, gap) || Math.abs(y - L.y) > 1) { this.last.set(key, { x, y, z, l: null, s }); return; }
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
    if (d < SKID.step) return;
    const nx = -dz / d * SKID.width / 2, nz = dx / d * SKID.width / 2;
    const l0 = L.l || [L.x + nx, L.z + nz, L.x - nx, L.z - nz];
    const l1 = [x + nx, z + nz, x - nx, z - nz];
    const i = this.next, p = this.pos, c = this.col, y0 = L.y + SKID.lift, y1 = y + SKID.lift;
    p.set([l0[0], y0, l0[1], l0[2], y0, l0[3], l1[0], y1, l1[1], l1[2], y1, l1[3]], i * 12);
    const a0 = 0.55 * L.s, a1 = 0.55 * s, k = 0.035; // 거의 검은 고무색
    c.set([k, k, k, a0, k, k, k, a0, k, k, k, a1, k, k, k, a1], i * 16);
    const r = this.ranges[this.ranges.length - 1];
    if (r && r[0] + r[1] === i) r[1]++; else this.ranges.push([i, 1]);
    this.next = (i + 1) % SKID.max;
    this.used = Math.min(SKID.max, this.used + 1);
    this.last.set(key, { x, y, z, l: l1, s });
    this.dirty = true;
  }

  cut(key) { this.last.delete(key); }

  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const P = this.g.attributes.position, C = this.g.attributes.color;
    for (const [a, n] of this.ranges) { P.addUpdateRange(a * 12, n * 12); C.addUpdateRange(a * 16, n * 16); }
    this.ranges.length = 0;
    P.needsUpdate = true; C.needsUpdate = true;
    this.g.setDrawRange(0, this.used * 6);
  }

  clear() { this.next = 0; this.used = 0; this.last.clear(); this.ranges.length = 0; this.g.setDrawRange(0, 0); }
}
