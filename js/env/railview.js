// 가드레일 모습 (v0.027, 사용자 결정: 철제 W자 판 + 기둥): 아연도금 W자 판(높이 31cm·깊이 8.3cm, 가운데 높이 60cm)이
// 판마다 따로 이어지고, 2m마다 둥근 강관 기둥(지름 14cm) + 판과 기둥 사이 받침. 찌그러지면 판이 바깥으로 휘고 기둥이 눕고,
// 뚫리면 판이 휘어진 채 날아가 땅에 떨어져 이번 판 동안 남음. rails(상태)가 없으면(미리보기) 멀쩡한 모습만
import * as THREE from 'three';

export const RAIL_LOOK = {
  hMid: 0.6, hBeam: 0.31, depth: 0.083, // W자 판 (m)
  block: 0.15, postR: 0.07, postTop: 0.78, postBury: 0.35, // 받침 깊이·기둥 (m)
  prof: 13, rows: 5, // 판 단면 점 수, 판 한 장 길이 방향 줄 수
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

export class RailView {
  // mat(옵션) → 재질 (게임·미리보기가 줌), rails: 상태 (없으면 멀쩡한 채로)
  constructor(track, mat, rails = null) {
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
    this.beams = [0, 1].map((side) => this._beam(side));
    this._posts();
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

  _beam(side) {
    const R = L.rows, P = L.prof, nv = this.n * R * P;
    const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = [];
    for (let k = 0; k < this.n; k++) {
      for (let j = 0; j < R; j++) {
        for (let q = 0; q < P; q++) {
          const v = (k * R + j) * P + q;
          uv[v * 2] = j / (R - 1); uv[v * 2 + 1] = q / (P - 1);
          if (j < R - 1 && q < P - 1) {
            const a = v, b = v + P, c = v + 1, d = v + P + 1;
            idx.push(a, b, c, c, b, d);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    this.group.add(m);
    const b = { side, g, m };
    for (let k = 0; k < this.n; k++) this._panel(b, k);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return b;
  }

  _off(side, s) { return this.rails ? this.rails.offsetAt(side, s) : 0; }

  // 판 k의 점 위치 (찌그러짐 반영). 뚫린 판은 한 점으로 모아 안 보이게
  _panel(b, k, out = b.g.attributes.position.array) {
    const R = L.rows, P = L.prof, sg = b.side === 0 ? 1 : -1, F = this.rowF;
    const gone = this.rails && this.rails.broken[b.side][k];
    for (let j = 0; j < R; j++) {
      const r = k * R + j, o = r * 5, off = gone ? 0 : this._off(b.side, this.rowS[r]);
      for (let q = 0; q < P; q++) {
        const v = (r * P + q) * 3, t = q / (P - 1);
        if (gone) { out[v] = F[k * R * 5]; out[v + 1] = F[k * R * 5 + 2] - 2; out[v + 2] = -F[k * R * 5 + 1]; continue; }
        const d = sg * (this.W + L.depth - bump(t) + off);
        out[v] = F[o] + F[o + 3] * d;
        out[v + 1] = F[o + 2] + L.hMid - L.hBeam / 2 + L.hBeam * t - off * 0.15; // 밀리면 살짝 처짐
        out[v + 2] = -(F[o + 1] + F[o + 4] * d);
      }
    }
  }

  // 기둥 + 받침: 판마다 두 개 (이음 자리, 가운데). 기둥 쪽 x = 바깥, y = 위
  _posts() {
    const cnt = this.n * 2 * 2;
    const post = new THREE.CylinderGeometry(L.postR, L.postR, L.postTop + L.postBury, 10, 1, false);
    post.translate(0, (L.postTop - L.postBury) / 2, 0);
    const block = new THREE.BoxGeometry(L.block, 0.3, 0.1);
    block.translate(-L.postR - L.block / 2, L.hMid, 0);
    const cap = new THREE.CylinderGeometry(L.postR * 1.08, L.postR * 1.08, 0.03, 10);
    cap.translate(0, L.postTop + 0.015, 0);
    this.posts = [post, block, cap].map((geo) => {
      const m = new THREE.InstancedMesh(geo, this.mPost, cnt);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    });
    this._m4 = new THREE.Matrix4();
    for (let side = 0; side < 2; side++) for (let k = 0; k < this.n; k++) this._postAt(side, k);
    for (const m of this.posts) m.instanceMatrix.needsUpdate = true;
  }

  // 기둥 하나씩: 판 k의 이음 기둥(2k)·가운데 기둥(2k+1). 밀린 만큼 바깥으로 누움, 뚫린 판 가운데 기둥은 거의 쓰러짐
  _postAt(side, k) {
    const sg = side === 0 ? 1 : -1, R = this.rails;
    for (const h of [0, 1]) {
      const s = (k + h * 0.5) * this.len, f = this._at(s);
      const off = this._off(side, s);
      const tilt = h === 1 && R && R.broken[side][k] ? 1.35 : Math.atan2(off, L.hMid);
      const X = new THREE.Vector3(-f.ty * sg, 0, -f.tx * sg); // 바깥 (화면 좌표: z = −y)
      const Y = new THREE.Vector3(0, 1, 0);
      const X2 = X.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(Y, -Math.sin(tilt));
      const Y2 = Y.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(X, Math.sin(tilt));
      const Z = new THREE.Vector3().crossVectors(X2, Y2);
      const d = sg * (this.W + L.depth + L.block + L.postR);
      this._m4.makeBasis(X2, Y2, Z).setPosition(f.x - f.ty * d, f.z, -(f.y + f.tx * d));
      const id = (side * this.n + k) * 2 + h;
      for (const m of this.posts) m.setMatrixAt(id, this._m4);
    }
  }

  // 상태가 바뀐 판 둘레 다시 그림
  _refresh(side, k) {
    const b = this.beams[side];
    for (let j = k - 2; j <= k + 2; j++) { const jj = this.rails.wrap(j); this._panel(b, jj); this._postAt(side, jj); }
    b.g.attributes.position.needsUpdate = true;
    b.g.computeVertexNormals();
    for (const m of this.posts) m.instanceMatrix.needsUpdate = true;
  }

  // rails.events 하나 반영. 돌려줌: 화면이 길가 물건도 치울 수 있게 같은 이벤트
  apply(e) {
    if (!this.rails) return;
    if (e.t === 'reset') {
      for (const b of this.beams) { for (let k = 0; k < this.n; k++) this._panel(b, k); b.g.attributes.position.needsUpdate = true; b.g.computeVertexNormals(); }
      for (let side = 0; side < 2; side++) for (let k = 0; k < this.n; k++) this._postAt(side, k);
      for (const m of this.posts) m.instanceMatrix.needsUpdate = true;
      for (const d of this.debris) { this.group.remove(d.m); d.m.geometry.dispose(); }
      this.debris.length = 0;
      return;
    }
    if (e.t === 'break') this._fly(e);
    this._refresh(e.side, e.k);
  }

  // 뚫린 판: 휘어진 판 조각이 차 속도로 날아감
  _fly(e) {
    const b = this.beams[e.side], R = L.rows, P = L.prof, k = e.k;
    const tmp = new Float32Array(R * P * 3), all = new Float32Array(b.g.attributes.position.array.length);
    // 부서지기 직전(멀쩡하다 치고) 모양을 따로 계산
    const was = this.rails.broken[e.side][k];
    this.rails.broken[e.side][k] = 0;
    this._panel(b, k, all);
    this.rails.broken[e.side][k] = was;
    tmp.set(all.subarray(k * R * P * 3, (k + 1) * R * P * 3));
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
    g.setAttribute('uv', new THREE.BufferAttribute(b.g.attributes.uv.array.slice(k * R * P * 2, (k + 1) * R * P * 2), 2));
    const idx = [];
    for (let j = 0; j < R - 1; j++) for (let q = 0; q < P - 1; q++) { const a = j * P + q; idx.push(a, a + P, a + 1, a + 1, a + P, a + P + 1); }
    g.setIndex(idx);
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
