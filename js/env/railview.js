// 가드레일 모습 (v0.027, 사용자 결정: 철제 W자 판 + 기둥): 아연도금 W자 판(높이 31cm·깊이 8.3cm, 가운데 높이 60cm)이
// 판마다 따로 이어지고, 2m마다 둥근 강관 기둥(지름 14cm) + 판과 기둥 사이 받침. 찌그러지면 판이 바깥으로 휘고 기둥이 눕고,
// 뚫리면 판이 휘어진 채 날아가 땅에 떨어져 이번 판 동안 남음. rails(상태)가 없으면(미리보기) 멀쩡한 모습만
// v0.029 최적화 (모습은 그대로): 판은 코스 약 192m, 기둥은 약 96m 덩어리(양쪽 같이)로 나눠서 화면(·거울·그림자) 밖 덩어리는 안 그림,
//   기둥·받침·뚜껑을 한 그물로 합침 (그리기 1번), 땅속·뚜껑 밑처럼 안 보이는 면은 뺌, 아주 멀어 0.5픽셀도 안 되는 기둥은 안 그림,
//   찌그러질 땐 그 둘레 덩어리만 다시 계산
import * as THREE from 'three';
import { run } from '../steps.js';

export const RAIL_LOOK = {
  hMid: 0.6, hBeam: 0.31, depth: 0.083, // W자 판 (m)
  block: 0.15, postR: 0.07, postTop: 0.78, postBury: 0.35, // 받침 깊이·기둥 (m)
  prof: 13, rows: 5, // 판 단면 점 수, 판 한 장 길이 방향 줄 수
  beamChunk: 48, postChunk: 24, // 덩어리 하나 = 양쪽 판 48장씩(약 192m) / 기둥은 판 24장 몫씩(약 96m)
};
const L = RAIL_LOOK;

// 단면 (t 0~1, 아래→위): 길 쪽으로 튀어나온 정도 (봉우리 둘)
const bump = (t) => L.depth * (0.5 - 0.5 * Math.cos(4 * Math.PI * t));

function steelTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d'), w = 256, h = 64;
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#b3b8bd'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { // 아연 무늬 (얼룩덜룩)
    const v = 160 + r() * 40 | 0;
    g.fillStyle = `rgba(${v},${v + 3},${v + 7},0.35)`;
    g.fillRect(r() * w, r() * h, 3 + r() * 9, 2 + r() * 5);
  }
  const gr = g.createLinearGradient(0, h * 0.55, 0, h); // 아래쪽 흙먼지
  gr.addColorStop(0, 'rgba(90,80,62,0)'); gr.addColorStop(1, 'rgba(90,80,62,0.45)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const bolt = (x, y) => {
    g.fillStyle = '#5d6166'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
    g.fillStyle = '#d4d7da'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(120,70,30,0.25)'; g.fillRect(x - 1, y + 3, 2, 7 + r() * 8); // 녹 자국
  };
  for (const x of [7, 17, w - 17, w - 7]) for (const v of [0.25, 0.75]) bolt(x, h * (1 - v)); // 이음 볼트 (봉우리)
  bolt(w / 2, h / 2); bolt(6, h / 2); // 기둥 볼트 (골)
  g.fillStyle = 'rgba(40,40,40,0.35)'; g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h); // 판 이음 겹침
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 기둥 하나 (기둥 쪽 x = 바깥, y = 위): 관(옆면만 — 아래 끝은 땅속) + 뚜껑(옆·윗면 — 밑면은 안 보임) + 받침. 한 그물로
function postGeometry() {
  const pipe = new THREE.CylinderGeometry(L.postR, L.postR, L.postTop + L.postBury, 10, 1, true);
  pipe.translate(0, (L.postTop - L.postBury) / 2, 0);
  const capR = L.postR * 1.08;
  const capSide = new THREE.CylinderGeometry(capR, capR, 0.03, 10, 1, true);
  capSide.translate(0, L.postTop + 0.015, 0);
  const capTop = new THREE.CircleGeometry(capR, 10);
  capTop.rotateX(-Math.PI / 2);
  capTop.translate(0, L.postTop + 0.03, 0);
  const block = new THREE.BoxGeometry(L.block, 0.3, 0.1);
  block.translate(-L.postR - L.block / 2, L.hMid, 0);
  const parts = [pipe, capSide, capTop, block].map((g) => g.toNonIndexed());
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = parts[0].attributes[name].itemSize;
    const arr = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let o = 0;
    for (const g of parts) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const g of [pipe, capSide, capTop, block, ...parts]) g.dispose();
  return out;
}

export class RailView {
  // mat(옵션) → 재질 (게임·미리보기가 줌), rails: 상태 (없으면 멀쩡한 채로), later: 덩어리들은 부르는 쪽이 steps로 하나씩 (화면이 안 멈추게)
  constructor(track, mat, rails = null, later = false) {
    this.track = track;
    this.rails = rails;
    this.W = track.wallHalf;
    this.n = rails ? rails.n : Math.max(4, Math.round(track.length / 4));
    this.len = track.length / this.n;
    this.group = new THREE.Group();
    this.mat = mat({ map: steelTex(), metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    this.mPost = mat({ color: 0xa9aeb3, metalness: 0.5, roughness: 0.5 });
    this.debris = [];
    this._frames();
    this._uvs();
    this.postGeo = postGeometry();
    this._m4 = new THREE.Matrix4();
    this._X = new THREE.Vector3(); this._Y = new THREE.Vector3(); this._Z = new THREE.Vector3();
    this.beams = []; this.posts = []; this.steps = this._chunks(); if (!later) run(this.steps);
  }
  *_chunks() {
    for (let c = 0; c < Math.ceil(this.n / L.beamChunk); c++) { this.beams.push(this._beamChunk(c)); yield; }
    for (let c = 0; c < Math.ceil(this.n / L.postChunk); c++) { this.posts.push(this._postChunk(c)); yield; }
  }

  // 코스 위치 s의 중심·접선 (표본 사이 보간)
  _at(s) {
    const tr = this.track, N = tr.count, f = (((s / tr.seg) % N) + N) % N, i = Math.floor(f) % N, i2 = (i + 1) % N, k = f - Math.floor(f);
    let tx = tr.tx[i] + (tr.tx[i2] - tr.tx[i]) * k, ty = tr.ty[i] + (tr.ty[i2] - tr.ty[i]) * k;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    return { x: tr.x[i] + (tr.x[i2] - tr.x[i]) * k, y: tr.y[i] + (tr.y[i2] - tr.y[i]) * k, z: tr.z[i] + (tr.z[i2] - tr.z[i]) * k, tx, ty };
  }

  _frames() {
    const R = L.rows, rows = this.n * R;
    this.rowS = new Float32Array(rows);
    this.rowF = new Float32Array(rows * 5); // x, y, z(높이), nx, ny (왼쪽)
    for (let k = 0; k < this.n; k++) {
      for (let j = 0; j < R; j++) {
        const r = k * R + j, s = (k + j / (R - 1)) * this.len, f = this._at(s);
        this.rowS[r] = s;
        this.rowF.set([f.x, f.y, f.z, -f.ty, f.tx], r * 5);
      }
    }
  }

  // 판 한 장의 uv·삼각형 (덩어리마다 같은 모양 반복)
  _uvs() {
    const R = L.rows, P = L.prof;
    this.panelUv = new Float32Array(R * P * 2);
    this.panelIdx = [];
    for (let j = 0; j < R; j++) {
      for (let q = 0; q < P; q++) {
        const v = j * P + q;
        this.panelUv[v * 2] = j / (R - 1); this.panelUv[v * 2 + 1] = q / (P - 1);
        if (j < R - 1 && q < P - 1) this.panelIdx.push(v, v + P, v + 1, v + 1, v + P, v + P + 1);
      }
    }
  }

  _beamOf(k) { return this.beams[Math.floor(k / L.beamChunk)]; }
  _postOf(k) { return this.posts[Math.floor(k / L.postChunk)]; }

  // 판 덩어리 하나: 양쪽 판 그물 (판 k0 ~ k1−1). 점은 [왼쪽 판들, 오른쪽 판들] 순서
  _beamChunk(c) {
    const k0 = c * L.beamChunk, k1 = Math.min(this.n, k0 + L.beamChunk), np = k1 - k0, PV = L.rows * L.prof, nq = 2 * np;
    const pos = new Float32Array(nq * PV * 3), uv = new Float32Array(nq * PV * 2), idx = new Uint16Array(nq * this.panelIdx.length);
    for (let j = 0; j < nq; j++) {
      uv.set(this.panelUv, j * PV * 2);
      for (let q = 0; q < this.panelIdx.length; q++) idx[j * this.panelIdx.length + q] = this.panelIdx[q] + j * PV;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const ch = { k0, k1, np, g };
    for (const side of [0, 1]) for (let k = k0; k < k1; k++) this._panel(ch, side, k);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.boundingSphere.radius += 1.2; // 찌그러져도(최대 60cm) 경계 안
    ch.mesh = new THREE.Mesh(g, this.mat);
    this.group.add(ch.mesh);
    return ch;
  }

  // 기둥 덩어리 하나: 양쪽 기둥 (판 k0 ~ k1−1 몫, 판마다 2개)
  _postChunk(c) {
    const k0 = c * L.postChunk, k1 = Math.min(this.n, k0 + L.postChunk), np = k1 - k0;
    const ch = { k0, k1, np };
    ch.mesh = new THREE.InstancedMesh(this.postGeo, this.mPost, 2 * np * 2);
    for (const side of [0, 1]) for (let k = k0; k < k1; k++) this._postAt(ch, side, k);
    ch.mesh.instanceMatrix.needsUpdate = true;
    ch.mesh.computeBoundingSphere();
    ch.mesh.boundingSphere.radius += 1.2; // 기둥이 누워도 경계 안
    this.group.add(ch.mesh);
    return ch;
  }

  _off(side, s) { return this.rails ? this.rails.offsetAt(side, s) : 0; }

  // 판 k의 점 위치 (찌그러짐 반영) → out[at..]. 뚫린 판은 한 점(땅 밑)으로 모아 안 보이게. intact: 뚫렸어도 멀쩡한 모양으로
  _panel(ch, side, k, out = ch.g.attributes.position.array, at = (side * ch.np + k - ch.k0) * L.rows * L.prof, intact = false) {
    const R = L.rows, P = L.prof, sg = side === 0 ? 1 : -1, F = this.rowF;
    const gone = !intact && this.rails && this.rails.broken[side][k];
    for (let j = 0; j < R; j++) {
      const r = k * R + j, o = r * 5, off = gone ? 0 : this._off(side, this.rowS[r]);
      for (let q = 0; q < P; q++) {
        const v = (at + j * P + q) * 3, t = q / (P - 1);
        if (gone) { out[v] = F[k * R * 5]; out[v + 1] = F[k * R * 5 + 2] - 2; out[v + 2] = -F[k * R * 5 + 1]; continue; }
        const d = sg * (this.W + L.depth - bump(t) + off);
        out[v] = F[o] + F[o + 3] * d;
        out[v + 1] = F[o + 2] + L.hMid - L.hBeam / 2 + L.hBeam * t - off * 0.15; // 밀리면 살짝 처짐
        out[v + 2] = -(F[o + 1] + F[o + 4] * d);
      }
    }
  }

  // 기둥 둘: 판 k의 이음 기둥·가운데 기둥. 밀린 만큼 바깥으로 누움, 뚫린 판 가운데 기둥은 거의 쓰러짐
  _postAt(ch, side, k) {
    const sg = side === 0 ? 1 : -1, R = this.rails;
    const X = this._X, Y = this._Y, Z = this._Z;
    for (const h of [0, 1]) {
      const s = (k + h * 0.5) * this.len, f = this._at(s);
      const off = this._off(side, s);
      const tilt = h === 1 && R && R.broken[side][k] ? 1.35 : Math.atan2(off, L.hMid);
      if (R && R.isGone(side, k) && (h === 1 || R.isGone(side, R.wrap(k - 1)))) { this._m4.makeScale(0, 0, 0); ch.mesh.setMatrixAt((side * ch.np + k - ch.k0) * 2 + h, this._m4); continue; } // (v0.074) 끊긴 자리: 기둥 없음 (양 끝 도로 위 기둥만)
      const c = Math.cos(tilt), sn = Math.sin(tilt);
      const ox = -f.ty * sg, oz = -f.tx * sg; // 바깥 (화면 좌표: z = −y)
      X.set(ox * c, -sn, oz * c);
      Y.set(ox * sn, c, oz * sn);
      Z.crossVectors(X, Y);
      const d = sg * (this.W + L.depth + L.block + L.postR);
      this._m4.makeBasis(X, Y, Z).setPosition(f.x - f.ty * d, f.z, -(f.y + f.tx * d));
      ch.mesh.setMatrixAt((side * ch.np + k - ch.k0) * 2 + h, this._m4);
    }
  }

  // 판 k 둘레(k−2 ~ k+2)만 다시: 그 판들이 든 덩어리의 점·기둥·법선
  _refresh(side, k) {
    const bt = new Set(), pt = new Set();
    for (let j = k - 2; j <= k + 2; j++) {
      const jj = this.rails.wrap(j), b = this._beamOf(jj), p = this._postOf(jj);
      this._panel(b, side, jj); this._postAt(p, side, jj);
      bt.add(b); pt.add(p);
    }
    for (const b of bt) { b.g.attributes.position.needsUpdate = true; b.g.computeVertexNormals(); }
    for (const p of pt) p.mesh.instanceMatrix.needsUpdate = true;
  }

  // rails.events 하나 반영
  apply(e) {
    if (!this.rails) return;
    if (e.t === 'reset') {
      for (const b of this.beams) {
        for (const side of [0, 1]) for (let k = b.k0; k < b.k1; k++) this._panel(b, side, k);
        b.g.attributes.position.needsUpdate = true;
        b.g.computeVertexNormals();
      }
      for (const p of this.posts) {
        for (const side of [0, 1]) for (let k = p.k0; k < p.k1; k++) this._postAt(p, side, k);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const d of this.debris) { this.group.remove(d.m); d.m.geometry.dispose(); }
      this.debris.length = 0;
      return;
    }
    if (e.t === 'break') this._fly(e);
    this._refresh(e.side, e.k);
  }

  // 아주 먼 기둥 덩어리는 안 그림 (maxDist m 밖: 기둥 지름이 0.5픽셀도 안 되는 거리 — scene이 화면 크기로 정함)
  cull(camPos, maxDist) {
    for (const p of this.posts) {
      const bs = p.mesh.boundingSphere;
      p.mesh.visible = camPos.distanceTo(bs.center) - bs.radius < maxDist;
    }
  }

  // 뚫린 판: 휘어진 판 조각이 차 속도로 날아감
  _fly(e) {
    const ch = this._beamOf(e.k), R = L.rows, P = L.prof, k = e.k, PV = R * P;
    const tmp = new Float32Array(PV * 3);
    this._panel(ch, e.side, k, tmp, 0, true); // 부서지기 직전(멀쩡하다 치고) 모양
    const c = new THREE.Vector3();
    for (let i = 0; i < tmp.length; i += 3) c.x += tmp[i], c.y += tmp[i + 1], c.z += tmp[i + 2];
    c.multiplyScalar(3 / tmp.length);
    const sg = e.side === 0 ? 1 : -1, o = k * R * 5 + Math.floor(R / 2) * 5;
    const ox = this.rowF[o + 3] * sg, oz = -this.rowF[o + 4] * sg; // 바깥 (화면)
    for (let j = 0; j < R; j++) {
      const bend = Math.sin((Math.PI * j) / (R - 1)) * 0.55; // 가운데가 바깥으로 꺾인 V자
      for (let q = 0; q < P; q++) {
        const v = (j * P + q) * 3;
        tmp[v] += ox * bend - c.x; tmp[v + 1] -= c.y; tmp[v + 2] += oz * bend - c.z;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(tmp, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.panelUv.slice(), 2));
    g.setIndex(this.panelIdx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat);
    m.castShadow = true; m.receiveShadow = true;
    m.position.copy(c);
    this.group.add(m);
    const sp = 0.4, vx = e.vx || 0, vy = e.vy || 0; // 차 속도의 40%로 날아감 (임시값)
    const rnd = (a) => (Math.sin(k * 12.9898 + a * 78.233) * 43758.5453) % 1;
    this.debris.push({
      m, rest: false,
      v: new THREE.Vector3(vx * sp + ox * 2, 2.5 + Math.abs(rnd(1)) * 2, -vy * sp + oz * 2),
      w: new THREE.Vector3(rnd(2) * 6, rnd(3) * 8, rnd(4) * 6),
    });
  }

  // 날아가는 조각: 떨어지고 튕기고 멈춤. groundAt(x, y) = 땅 높이 (게임 좌표)
  update(dt, groundAt) {
    for (const d of this.debris) {
      if (d.rest) continue;
      const p = d.m.position;
      d.v.y -= 9.81 * dt;
      p.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      let g = groundAt ? groundAt(p.x, -p.z) : -Infinity;
      if (g < 0) g = Math.max(g, -0.6); // 바다면 살짝 잠김
      if (p.y < g + 0.12) {
        p.y = g + 0.12;
        if (d.v.y < -2) d.v.y *= -0.3; else d.v.y = 0;
        const f = Math.exp(-dt * 4);
        d.v.x *= f; d.v.z *= f; d.w.multiplyScalar(f);
        // 눕기: 납작하게 바닥에 깔리도록
        d.m.rotation.x += (Math.round(d.m.rotation.x / Math.PI) * Math.PI - d.m.rotation.x) * Math.min(1, dt * 4);
        d.m.rotation.z += (Math.round(d.m.rotation.z / Math.PI) * Math.PI - d.m.rotation.z) * Math.min(1, dt * 4);
        if (d.v.lengthSq() < 0.05 && d.w.lengthSq() < 0.05) d.rest = true;
      }
    }
  }
}
