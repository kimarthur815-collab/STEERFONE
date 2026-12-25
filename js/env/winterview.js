// 겨울 산장 풍경 (v0.143): 트리포(Tripo AI)로 만든 산장·통나무집·예배당·오두막·눈사람·큰 트리·선물·눈 덮인 전나무·산타 썰매 + 등불·전구·눈송이
//   자리는 js/winter.js winterProps, 하늘(달·별·오로라)은 env/sky.js NIGHT, 땅은 env/winterground.js, 등불이 번진 빛은 winter.js bakeGlow → env/lamps.js setGlow
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { floatGeometry } from './desertview.js';
import { NearSet } from './props.js';
import { MODEL, WINTER } from '../winter.js';
import { FOG_GLSL, NIGHT } from './winterground.js';
import { asset } from '../assets.js';

const URL = (k) => `assets/winter/${k}.glb?v=143`, PI = Math.PI;
const BULB = [[6, 0.5, 0.25], [1.0, 4.2, 0.8], [5.5, 3.4, 0.7], [0.8, 1.6, 6], [5.2, 0.9, 3.2]]; // 전구 색 (빨강·초록·금·파랑·분홍)

// 트리포 그림 재질: 노란 창문·등은 스스로 빛남 (밝고 노란 화소), 멀면 밤안개
function winterMat(map, glow = 0) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0 }); m.map.anisotropy = 4;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vWPos = (modelMatrix * wq).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <emissivemap_fragment>', glow ? `#include <emissivemap_fragment>\n { vec3 t = diffuseColor.rgb; float w = smoothstep(0.34, 0.6, t.r) * smoothstep(0.22, 0.42, t.g) * smoothstep(0.16, 0.36, t.r - t.b); totalEmissiveRadiance += vec3(4.6, 2.5, 0.75) * w * ${glow.toFixed(2)}; }` : '#include <emissivemap_fragment>')
      .replace('#include <opaque_fragment>', `${FOG_GLSL('outgoingLight')}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `winter-${glow}`;
  return m;
}
function merge(list) { // [geometry, 색] → 하나로 (정점 색)
  const P = [], N = [], C = [], I = []; for (const [g, c] of list) { const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c); } const x = g.index; for (let i = 0; i < x.count; i++) I.push(b + x.getX(i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cone = (r, h, n, x, y, z) => new THREE.ConeGeometry(r, h, n).translate(x, y, z);

// 빛나는 점들 (전구·등불·별 불빛): 가까우면 크게, 멀어도 한두 픽셀로 남음. tw: 깜빡이는 정도
const DOT_VERT = /* glsl */ `attribute vec3 aCol; attribute vec3 aP; uniform float uH, uTime; varying vec3 vCol;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float px = aP.x * projectionMatrix[1][1] * uH * 0.5 / max(0.1, -mv.z); float s = clamp(px, 1.6, 150.0); vCol = aCol * min(1.0, (px * px) / (s * s) * 1.6 + 0.12) * (1.0 - aP.y * (0.5 + 0.5 * sin(uTime * (1.4 + aP.z * 2.6) + aP.z * 40.0))); gl_PointSize = s; gl_Position = projectionMatrix * mv; }`;
const DOT_FRAG = /* glsl */ `varying vec3 vCol; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = exp(-r * r * 60.0) + 0.16 * exp(-r * r * 7.0) * (1.0 - r); gl_FragColor = vec4(vCol * a, 1.0); }`;
const dots = (list, uni) => { const g = new THREE.BufferGeometry(), f = (k) => new THREE.Float32BufferAttribute(list.flatMap((d) => d[k]), 3); g.setAttribute('position', f(0)); g.setAttribute('aCol', f(1)); g.setAttribute('aP', f(2)); const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); p.frustumCulled = false; p.renderOrder = 1001; return p; };

// (v0.242) 전구 줄이 출렁임: 몸에 걸리는 높이 [발밑에서 m] · 빠르기에서 전해지는 몫과 많아야 m/s · 제자리로 당기는 힘 1/s² · 멎는 정도 1/s · 휘는 폭 (줄 길이의 몫) · 밀릴 때 들리는 몫
const STRING = { body: [0, 2.5], k: 0.34, most: 14, pull: 62, drag: 2.6, wide: 0.2, up: 0.3 };

export class WinterView {
  constructor(P, heightAt, lamp, { Q, renderer, time }) {
    this.P = P; this.Q = Q; this.r = renderer; this.group = new THREE.Group(); this.group.name = 'winter'; this.sets = []; this.snow = [];
    const low = (Q.base || Q.name) === 'low', min = Q.name === 'min', sh = !!Q.shadow; this.uni = { uH: { value: 720 }, uTime: time }; this._sz = new THREE.Vector2();
    const base = (x, y, r) => { let z = heightAt(x, y); for (let k = 0; k < 6; k++) z = Math.min(z, heightAt(x + r * Math.cos(k * 1.047), y + r * Math.sin(k * 1.047))); return z; };
    // 여러 개: 화면 안 것만, 가까우면 자세한 모양 (list: { x, y, z, r, k })
    const scatter = (g, mat, list, d0, d1, cast = true) => {
      const n = list.length, data = { n, x: list.map((p) => p.x), y: list.map((p) => p.y), z: list.map((p) => p.z), yaw: list.map((p) => p.r), s: list.map((p) => p.k), v: new Uint8Array(n) }, b = [[0.62, 1]], o = { tint: () => [1, 1, 1], nearMax: n }, out = [];
      const add = (geo, near, from) => { const t = new NearSet(data, [[{ geo, mat, depth: null }]], b, { ...o, near, from }); for (const l of t.meshes) for (const m of l) { m.castShadow = sh && cast; m.renderOrder = 3; } this.sets.push(t); this.group.add(t.group); out.push(t); };
      if (g.lo) { add(g.hi, d0, 0); add(g.lo, d1, d0 + 2); } else add(g.hi, d1, 0); return out;
    };
    const load = (kind, glow) => loadGLB(URL(kind)).then((gl) => { const o = {}; let map = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse((m) => { if (m.isMesh) { o[m.name === 'lo' || (m.parent && m.parent.name === 'lo') ? 'lo' : 'hi'] = floatGeometry(m.geometry).applyMatrix4(m.matrixWorld); map = m.material.map; } }); return { g: o, mat: lamp(winterMat(map, glow)) }; });
    const K = low ? 0.7 : 1, ready = [], run = (k, glow, f) => ready.push(load(k, glow).then(f).catch((e) => console.warn('winter', k, e)));
    for (const kind of ['chalet', 'cabin', 'church', 'hut']) run(kind, 1, ({ g, mat }) => scatter(g, mat, P.houses.filter((h) => h.kind === kind).map((h) => ({ x: h.x, y: h.y, z: base(h.x, h.y, h.R * 0.55) - 0.05 * (kind === 'hut' ? 1 : 3), r: h.r, k: h.k })), 75 * K, 1500));
    run('snowman', 0, ({ g, mat }) => { const L = P.snowmen.map((s) => ({ ...s, z: s.z - 0.04, k: s.h })); this.men = scatter(g, mat, L, 34 * K, 320); this.menBase = this.men.map((t) => t.mats.slice()); });
    run('gifts', 0, ({ g, mat }) => scatter(g, mat, P.gifts.map((s) => ({ ...s, z: heightAt(s.x, s.y) - 0.04, k: s.h / MODEL.gifts.h })), 40 * K, 320));
    const T = WINTER.tree, tz = heightAt(T.x, T.y) - 0.25; run('bigtree', 0.35, ({ g, mat }) => scatter(g, mat, [{ x: T.x, y: T.y, z: tz, r: 0.4, k: T.h }], low ? 60 : 130, 2500));
    // 전나무: 가까이 두 단계 + 멀리 그림판
    const F = P.firs, dF = min ? [12, 34] : low ? [20, 60] : [36, 120]; run('fir', 0, ({ g, mat }) => { const L = []; for (let i = 0; i < F.n; i++) L.push({ x: F.x[i], y: F.y[i], z: F.z[i], r: F.yaw[i], k: F.s[i] / MODEL.fir.h }); mat.side = THREE.DoubleSide; scatter(g, mat, L, ...dF); });
    this.group.add(this._far(F, dF[1], min ? 420 : low ? 700 : 1400, lamp));
    this._lamps(P, heightAt, lamp, sh); this._bulbs(P, heightAt, tz); this._flakes(min ? 500 : low ? 1300 : 3200);
    this._santa(ready, lamp); this.ready = Promise.all(ready);
  }

  _far(F, d0, d1, lamp) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('normal', q.attributes.normal);
    const a = new Float32Array(F.n * 4), b = new Float32Array(F.n * 2); for (let i = 0; i < F.n; i++) { a.set([F.x[i], F.z[i], -F.y[i], F.s[i]], i * 4); b.set([Math.floor(F.yaw[i] * 7) % 4, 0.86 + 0.28 * ((i * 0.618) % 1)], i * 2); }
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = F.n;
    const tex = new THREE.TextureLoader().load(asset('assets/winter/fir.webp')); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = lamp(Object.assign(new THREE.MeshStandardMaterial({ map: tex, roughness: 1, alphaTest: 0.42 }), {
      onBeforeCompile: (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec2 aV; varying float vTint;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aV.x) * 0.25, vMapUv.y); vTint = aV.y;')
          .replace('#include <beginnormal_vertex>', 'vec2 tc = normalize(cameraPosition.xz - aT.xz + 1e-4); vec3 objectNormal = normalize(vec3(tc.x, 0.75, tc.y));')
          .replace('#include <begin_vertex>', `float td = distance(cameraPosition.xz, aT.xz); float on = step(${d0.toFixed(1)}, td) * step(td, ${d1.toFixed(1)}); vec3 transformed = aT.xyz + (vec3(tc.y, 0.0, -tc.x) * position.x * 0.62 + vec3(0.0, position.y * 1.008, 0.0)) * aT.w * 1.04 * on;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint * 1.35;').replace('#include <opaque_fragment>', `${FOG_GLSL('outgoingLight')}\n#include <opaque_fragment>`);
      }, customProgramCacheKey: () => `winter-far-${d0}` }));
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.castShadow = false; return me;
  }

  // 등불: 마을 큰 등(높이 5m) · 길가 등 · 얼음길 작은 등 — 어두운 쇠기둥 + 눈 모자 + 불 켜진 유리
  _lamps(P, heightAt, lamp, sh) {
    const iron = [0.02, 0.022, 0.027], snow = [0.8, 0.86, 0.94], wood = [0.12, 0.065, 0.035];
    const big = merge([[new THREE.CylinderGeometry(0.06, 0.09, 5.2, 8).translate(0, 2.6, 0), iron], [box(0.34, 0.3, 0.34, 0, 0.15, 0), iron], [box(0.95, 0.06, 0.06, 0.42, 4.95, 0), iron], [box(0.05, 0.5, 0.05, 0.2, 4.75, 0), iron], [cone(0.27, 0.2, 4, 0.82, 4.8, 0), iron], [box(0.34, 0.05, 0.34, 0.82, 4.28, 0), iron], [cone(0.31, 0.16, 8, 0.82, 4.93, 0), snow], [new THREE.SphereGeometry(0.15, 8, 5).scale(1, 0.6, 1).translate(0, 5.22, 0), snow], [box(0.8, 0.05, 0.1, 0.4, 5.0, 0), snow]]);
    const small = merge([[new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6).translate(0, 0.55, 0), wood], [box(0.28, 0.05, 0.28, 0, 1.3, 0), iron], [cone(0.24, 0.18, 4, 0, 1.77, 0), iron], [cone(0.27, 0.14, 8, 0, 1.87, 0), snow]]);
    const mat = lamp(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.5, 3.6, 1.2) });
    const put = (g, gl, L) => { if (!L.length) return; const q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1); for (const [geo, m] of [[g, mat], [gl, lit]]) { const I = new THREE.InstancedMesh(geo, m, L.length); L.forEach((l, i) => I.setMatrixAt(i, M.compose(new THREE.Vector3(l.x, l.z - 0.1, -l.y), q.setFromAxisAngle(U, l.a), one))); I.computeBoundingSphere(); I.castShadow = sh && m === mat; I.receiveShadow = m === mat; I.renderOrder = 3; this.group.add(I); } };
    put(big, box(0.24, 0.4, 0.24, 0.82, 4.5, 0), P.lamps.filter((l) => l.v !== 2)); put(small, box(0.18, 0.36, 0.18, 0, 1.5, 0), P.lamps.filter((l) => l.v === 2));
  }
  // 전구: 길을 건너는 줄 · 큰 트리를 감은 줄 + 꼭대기 별 · 등불 둘레 빛무리
  _bulbs(P, heightAt, tz) {
    const L = [], H = 5.35; let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), wire = [];
    for (const l of P.lamps) { const c = Math.cos(l.a), s = Math.sin(l.a); l.v === 2 ? L.push([[l.x, l.z + 1.4, -l.y], [1.5, 0.75, 0.25], [2.6, 0.1, rnd()]]) : L.push([[l.x + 0.82 * c, l.z + 4.4, -(l.y + 0.82 * s)], [1.9, 1.0, 0.36], [4.6, 0.05, rnd()]]); }
    // (v0.242) 길을 건너는 줄은 날거나 뛰는 탈것에 스치면 출렁임 (brush): 줄마다 그 전구와 줄 토막이 몇 번째인지 적어 둠
    this.strings = P.garlands.map(([a, b], j) => {
      const A = P.lamps[a], B = P.lamps[b], D = Math.hypot(A.x - B.x, A.y - B.y), n = Math.round(D / 0.85), G = { ax: A.x, ay: A.y, bx: B.x, by: B.y, D, nx: -(B.y - A.y) / D, ny: (B.x - A.x) / D, z: (t) => A.z + (B.z - A.z) * t + H - 0.1 - D * 0.055 * 4 * t * (1 - t), dot: L.length, bulbs: [], wire: wire.length / 3, knots: [], p: 0, v: 0, c: 0.5, dx: 0, dy: 0 }; let pv = null;
      for (let i = 0; i <= n; i++) { const t = i / n, x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t, z = G.z(t); if (i && i < n) { L.push([[x, z - 0.1, -y], BULB[(i + j) % 5].map((v) => v * 1.5), [0.62, 0.25, rnd()]]); G.bulbs.push([t, x, z - 0.1, -y]); } if (pv) { wire.push(...pv, x, z, -y); G.knots.push([(i - 1) / n, ...pv], [t, x, z, -y]); } pv = [x, z, -y]; }
      return G;
    });
    const T = WINTER.tree; for (let i = 0; i < 420; i++) { const t = i / 420, h = 0.07 + 0.83 * t, r = 0.262 * (1 - (h - 0.07) / 0.9) ** 0.92 + 0.012, a = i * 0.47 + 0.5 * rnd(); L.push([[T.x + r * T.h * Math.cos(a), tz + h * T.h, -(T.y + r * T.h * Math.sin(a))], (i % 3 ? [5.5, 3.3, 1.0] : BULB[i % 5]).map((v) => v * 1.3), [0.75, 0.55, rnd()]]); }
    L.push([[T.x, tz + T.h * 0.965, -T.y], [5, 3.6, 1.4], [13, 0.12, 0.3]]);
    const pts = dots(L, this.uni); this.group.add(pts); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x05070a }))); this._strA = [pts.geometry.attributes.position, g.attributes.position];
  }
  // (v0.242) 떠 있는 탈것이 전구 줄을 스침: 줄이 가던 쪽으로 밀려 늘어났다가 출렁이며 제자리로 (list: { x, y, z, heading, u, v }). → 이번에 스친 자리들 [x, y]
  brush(dt, list) {
    const S = STRING, hit = this._hit || (this._hit = []); hit.length = 0; if (!this.strings || !(dt > 0)) return hit;
    for (const v of list) {
      if (!v || v.gone) continue; const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vx = (v.u || 0) * ch - (v.v || 0) * sh, vy = (v.u || 0) * sh + (v.v || 0) * ch;
      for (const G of this.strings) {
        const ex = v.x - G.ax, ey = v.y - G.ay; if (ex * ex + ey * ey > (G.D + 4) ** 2) continue; const f = ex * G.nx + ey * G.ny, w = vx * G.nx + vy * G.ny, b = f - w * dt * 1.02; if (Math.abs(w) < 3 || f * b > 0) continue; // (이번 장에 줄 밑을 지나감)
        const t = (ex * (G.bx - G.ax) + ey * (G.by - G.ay)) / (G.D * G.D); if (t < 0.03 || t > 0.97) continue; const h = G.z(t) - v.z; if (h < S.body[0] || h > S.body[1]) continue;
        const sg = Math.sign(w); G.c = t; G.dx = G.nx * sg; G.dy = G.ny * sg; G.v = Math.min(S.most, Math.abs(w) * S.k) * Math.min(1, 8 * Math.min(t, 1 - t)); hit.push([v.x, v.y]);
      }
    }
    let on = false; for (const G of this.strings) {
      if (!G.p && !G.v) continue; on = true; for (let r = Math.min(dt, 0.1); r > 1e-6; r -= 1 / 120) { const q = Math.min(r, 1 / 120); G.v += (-S.pull * G.p - S.drag * G.v) * q; G.p += G.v * q; } if (Math.abs(G.p) < 0.004 && Math.abs(G.v) < 0.03) G.p = G.v = 0;
      const put = (A, i0, L) => { for (let i = 0; i < L.length; i++) { const [t, x, y, z] = L[i], e = (t - G.c) / S.wide, m = G.p * Math.exp(-e * e) * Math.min(1, 7 * t) * Math.min(1, 7 * (1 - t)); A.setXYZ(i0 + i, x + G.dx * m, y + Math.abs(m) * S.up, z - G.dy * m); } };
      put(this._strA[0], G.dot, G.bulbs); put(this._strA[1], G.wire, G.knots);
    }
    if (on) for (const A of this._strA) A.needsUpdate = true; return hit;
  }
  // 눈송이: 카메라 둘레 상자 안에서 되풀이
  _flakes(n) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n); for (let i = 0; i < n; i++) { a.set([Math.random(), Math.random(), Math.random()], i * 3); b[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aR', new THREE.BufferAttribute(b, 1));
    this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false,
      vertexShader: 'attribute float aR; uniform float uH, uTime; varying float vA; const vec3 B = vec3(44.0, 24.0, 44.0); void main() { vec3 v = vec3(1.1 + 0.5 * sin(uTime * 0.21), -(1.5 + 1.2 * aR), 0.7); vec3 p = position * B + v * uTime + vec3(sin(uTime * (0.6 + aR) + aR * 40.0), 0.0, cos(uTime * (0.5 + aR) + aR * 70.0)) * 0.5; p = mod(p - cameraPosition + B * 0.5, B) - B * 0.5; vec4 mv = viewMatrix * vec4(cameraPosition + p, 1.0); float d = -mv.z; float s = (0.035 + 0.05 * aR) * projectionMatrix[1][1] * uH * 0.5 / max(0.4, d); vA = smoothstep(0.9, 3.0, d) * (1.0 - smoothstep(14.0, 22.0, length(p))) * min(1.0, s * s * 0.5 + 0.12); gl_PointSize = clamp(s, 1.4, 26.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.62, 0.74, 0.98) * 0.8, vA * (1.0 - smoothstep(0.35, 1.0, r)) * 0.8); }' }));
    this.flakes.frustumCulled = false; this.flakes.renderOrder = 1002; this.group.add(this.flakes);
  }
  // 산타 썰매: 가끔 하늘을 가로지름 (순록 넷 + 금빛 꼬리)
  _santa(ready, lamp) {
    const S = (this.santa = new THREE.Group()); S.visible = false; S.scale.setScalar(1.8); this.group.add(S); this.santaT = 14; const deer = (this.deer = []);
    const one = (k, f) => ready.push(loadGLB(URL(k)).then((gl) => { let m = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => { if (o.isMesh) m = o; }); f(floatGeometry(m.geometry).applyMatrix4(m.matrixWorld), winterMat(m.material.map, 0.5)); }).catch((e) => console.warn('winter', k, e)));
    one('sleigh', (g, mat) => { const m = new THREE.Mesh(g, mat); m.scale.setScalar(5); S.add(m); });
    one('reindeer', (g, mat) => { for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(g, mat); m.scale.setScalar(2.9); m.position.set(i % 2 ? 1.05 : -1.05, 0.4, -5 - Math.floor(i / 2) * 3.4); S.add(m); deer.push(m); } });
    const L = []; for (let i = 0; i < 90; i++) { const t = i / 90; L.push([[(Math.random() - 0.5) * (1 + 3 * t), 0.6 + (Math.random() - 0.5) * (1 + 2 * t), 3 + 46 * t], [5 * (1 - t), 3.4 * (1 - t), 1.2 * (1 - t)], [1.5, 0.9, Math.random()]]); } L.push([[0, 1.6, 0], [2.4, 1.4, 0.6], [12, 0.1, 0.5]]); S.add(dots(L, this.uni));
  }

  smash(i) { const s = this.P.snowmen[i]; if (s.gone > 0) return false; s.gone = 1e-3; this._man(i, 0); return true; }
  _man(i, k) { if (!this.men) return; this.men.forEach((t, j) => { const B = this.menBase[j], M = t.mats; for (let e = 0; e < 12; e++) M[i * 16 + e] = B[i * 16 + e] * k; t.redo(); }); }
  update(dt, cam, frustum, second = false) {
    this.uni.uH.value = this.r.viewH || this.r.getDrawingBufferSize(this._sz).y;
    for (const t of this.sets) t.update(cam, frustum);
    if (second) return;
    const S = this.santa; this.santaT -= dt;
    if (this.santaT <= 0 && !S.visible) { S.visible = true; this.st = 0; const p = this.pc, a = p && Math.hypot(cam.x - p[0], cam.z - p[1]) > 0.02 ? Math.atan2(cam.z - p[1], cam.x - p[0]) : Math.random() * 2 * PI; this.sa = a + (Math.random() < 0.5 ? 1 : -1) * (1.2 + 0.7 * Math.random()); this.sc = [cam.x + 260 * Math.cos(a), cam.z + 260 * Math.sin(a)]; } // 달리는 쪽 앞을 가로질러 감
    (this.pc = this.pc || [])[0] = cam.x; this.pc[1] = cam.z;
    if (S.visible) { this.st += dt; const t = this.st / 17, d = 620 * (t - 0.5), c = Math.cos(this.sa), s = Math.sin(this.sa), y = 78 + 34 * Math.sin(PI * t) + 3 * Math.sin(this.st * 1.3); S.position.set(this.sc[0] + c * d, y + cam.y * 0.5, this.sc[1] + s * d); S.rotation.set(0.1 * Math.cos(PI * t), Math.atan2(-c, -s), 0.06 * Math.sin(this.st * 1.1)); this.deer.forEach((m, i) => { m.position.y = 0.4 + 0.28 * Math.sin(this.st * 9 + i * 1.7); m.rotation.x = 0.16 * Math.sin(this.st * 9 + i * 1.7 + 1); }); if (t > 1) { S.visible = false; this.santaT = 35 + 30 * Math.random(); } }
  }
  // 부서진 눈사람은 시간이 지나고 차가 멀어지면 다시 섬
  respawn(dt, cars) { const L = this.P.snowmen, W = WINTER.snowman; for (let i = 0; i < L.length; i++) { const s = L[i]; if (!(s.gone > 0)) continue; if (s.gone < W.back) { s.gone += dt; continue; } if (cars.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < W.far)) continue; s.gone = 0; this._man(i, 1); } }
  resetMen() { this.P.snowmen.forEach((s, i) => { if (s.gone > 0) { s.gone = 0; this._man(i, 1); } }); }
}
export { NIGHT };
