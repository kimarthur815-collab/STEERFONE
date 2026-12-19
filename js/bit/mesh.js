// 8비트 (v0.163) 네모 쌓기 → 그물 하나: 맞닿은 면은 빼고, 꼭짓점마다 옆 네모에 가린 만큼 어둡게(AO), 네모 사이에 가는 금
//   네모가 떨어지고 붙을 때마다 다시 만드니 빨라야 함 — 자리 목록을 미리 정해 두고 버퍼도 다시 씀
import * as THREE from 'three';
import { S } from './shape.js';

const AO = [0.4, 0.62, 0.82, 1];
// 면 여섯: 바깥쪽 n · 면 안의 두 축 a·b (a × b = n → 겉이 앞면)
const FACES = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]].map(([ax, sg, u, w]) => { const n = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0]; n[ax] = sg; a[u] = 1; b[w] = 1; return { n, a, b }; });
const CORNER = [[0, 0], [1, 0], [1, 1], [0, 1]];

// list: [[i, j, k], …] 그릴 수 있는 네모 · NI·NJ·NK 칸 수 · org: 칸 (0,0,0) 가운데의 좌표
export class VoxelMesh {
  constructor(list, dim, org, maxFaces) {
    this.list = list; this.dim = dim; this.org = org; const n = (this.max = maxFaces || list.length * 4);
    const g = (this.geo = new THREE.BufferGeometry()), A = (name, size, T = Float32Array, norm = false) => { const a = new THREE.BufferAttribute(new T(n * 4 * size), size, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a.array; };
    this.p = A('position', 3); this.nr = A('normal', 3, Int8Array, true); this.c = A('color', 3); this.uv = A('uv', 2); this.gl = A('glow', 1);
    this.ix = new Uint32Array(n * 6); const ia = new THREE.BufferAttribute(this.ix, 1); ia.setUsage(THREE.DynamicDrawUsage); g.setIndex(ia); g.setDrawRange(0, 0);
  }
  // V: 칸마다 색 번호 (0 = 빔) · on(칸 번호) 지금 붙어 있나 · pal 색표 · glow 빛나는 색
  build(V, on, pal, glow) {
    const [NI, NJ, NK] = this.dim, [ox, oy, oz] = this.org, h = S / 2, { p, nr, c, uv, gl, ix } = this; let f = 0;
    const full = (i, j, k) => { if (i < 0 || j < 0 || k < 0 || i >= NI || j >= NJ || k >= NK) return 0; const q = i + NI * (j + NJ * k); return V[q] && on[q] ? 1 : 0; };
    for (const [i, j, k] of this.list) {
      const q = i + NI * (j + NJ * k); if (!V[q] || !on[q]) continue;
      const col = pal[V[q]], gw = glow[V[q]] || 0, t = 0.94 + 0.12 * (((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) >>> 0) % 97 / 97; // (네모마다 밝기가 아주 조금 다름)
      for (const F of FACES) {
        const [nx, ny, nz] = F.n, a = F.a, b = F.b; if (full(i + nx, j + ny, k + nz) || f >= this.max) continue;
        const X = i + nx, Y = j + ny, Z = k + nz, o = f * 4, ao = [0, 0, 0, 0];
        for (let m = 0; m < 4; m++) {
          const [u, w] = CORNER[m], su = u ? 1 : -1, sw = w ? 1 : -1;
          const s1 = full(X + a[0] * su, Y + a[1] * su, Z + a[2] * su), s2 = full(X + b[0] * sw, Y + b[1] * sw, Z + b[2] * sw), cr = full(X + a[0] * su + b[0] * sw, Y + a[1] * su + b[1] * sw, Z + a[2] * su + b[2] * sw);
          const l = AO[(ao[m] = s1 && s2 ? 0 : 3 - s1 - s2 - cr)] * t, v = (o + m) * 3;
          p[v] = ox + i * S + (nx + a[0] * su + b[0] * sw) * h; p[v + 1] = oy + j * S + (ny + a[1] * su + b[1] * sw) * h; p[v + 2] = oz + k * S + (nz + a[2] * su + b[2] * sw) * h;
          nr[v] = nx * 127; nr[v + 1] = ny * 127; nr[v + 2] = nz * 127; c[v] = col[0] * l; c[v + 1] = col[1] * l; c[v + 2] = col[2] * l; uv[(o + m) * 2] = u; uv[(o + m) * 2 + 1] = w; gl[o + m] = gw;
        }
        const I = f * 6, flip = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0; // (어두운 구석이 한쪽으로 쏠리지 않게 대각선을 고름)
        ix[I] = o + flip; ix[I + 1] = o + 1 + flip; ix[I + 2] = o + 2 + flip; ix[I + 3] = o + flip; ix[I + 4] = o + 2 + flip; ix[I + 5] = o + ((3 + flip) & 3); f++;
      }
    }
    const g = this.geo; for (const n of ['position', 'normal', 'color', 'uv', 'glow']) { const a = g.attributes[n]; a.clearUpdateRanges(); a.addUpdateRange(0, f * 4 * a.itemSize); a.needsUpdate = true; } g.index.clearUpdateRanges(); g.index.addUpdateRange(0, f * 6); g.index.needsUpdate = true; g.setDrawRange(0, f * 6); this.faces = f;
    if (!g.boundingSphere) { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 2.7); }
    return g;
  }
}

// 한 변 1인 네모 하나 (흩어진 네모용 — 면 안의 축이 위와 같아야 금·모서리 빛이 맞음)
export function unitCube() {
  const p = [], n = [], uv = [], ix = [];
  FACES.forEach((F, f) => { for (const [u, w] of CORNER) { const su = u - 0.5, sw = w - 0.5; for (let x = 0; x < 3; x++) { p.push(F.n[x] * 0.5 + F.a[x] * su + F.b[x] * sw); n.push(F.n[x]); } uv.push(u, w); } const o = f * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}

// 재질: 꼭짓점 색 + 네모 사이 가는 금 + 모서리가 살짝 깎인 듯한 빛 (가까이서만) + 등 빛 (uHead 앞등 · uTail 뒷등) + 화면 빛처럼 어두워도 조금 밝음 (uSelf)
//   inst: 흩어진 네모 (InstancedMesh, 네모마다 glowI)
export function bitMaterial({ inst = false, dark = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: !inst, roughness: 0.8, metalness: 0 });
  const U = (m.userData.u = { uHead: { value: 0 }, uTail: { value: 0.35 }, uSelf: { value: 0.05 }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(1, 1, 1) } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    const G = inst ? 'glowI' : 'glow';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float ${G}; varying float vGl; varying vec2 vF; varying vec3 vTa; varying vec3 vTb;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vGl = ${G}; vF = uv;\n { vec3 an = abs( normal ), ta = an.x > 0.5 ? ( normal.x > 0.0 ? vec3( 0, 1, 0 ) : vec3( 0, 0, 1 ) ) : an.y > 0.5 ? ( normal.y > 0.0 ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ) ) : ( normal.z > 0.0 ? vec3( 1, 0, 0 ) : vec3( 0, 1, 0 ) ), tb = cross( normal, ta );\n #ifdef USE_INSTANCING\n ta = mat3( instanceMatrix ) * ta; tb = mat3( instanceMatrix ) * tb;\n #endif\n vTa = normalize( normalMatrix * ta ); vTb = normalize( normalMatrix * tb ); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGl; varying vec2 vF; varying vec3 vTa; varying vec3 vTb; uniform float uHead; uniform float uTail; uniform float uSelf; uniform float uFlash; uniform vec3 uFlashC;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec2 bw = fwidth( vF ); float bfar = 1.0 - smoothstep( 0.1, 0.34, max( bw.x, bw.y ) ); vec2 be = min( vF, 1.0 - vF ); vec2 bl = smoothstep( vec2( 0.0 ), 0.045 + bw, be ); diffuseColor.rgb *= mix( 1.0, mix( 0.62, 1.0, min( bl.x, bl.y ) ), bfar );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec2 bq = vF - 0.5; vec2 bk = smoothstep( vec2( 0.36 ), vec2( 0.5 ), abs( bq ) ) * sign( bq ) * 0.75 * bfar; normal = normalize( normal + vTa * bk.x + vTb * bk.y ); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.22; reflectedLight.indirectSpecular *= 0.4;') // (도트는 번들거리지 않게 — 낮은 해를 마주 보면 윗면이 하얗게 날아갔음)
      .replace('#include <emissivemap_fragment>', inst ? '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ( uSelf + vGl );'
        : '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ( uSelf + ( vGl > 1.5 ? uTail : vGl > 0.5 ? uHead : 0.0 ) ); totalEmissiveRadiance += uFlashC * uFlash;');
  };
  m.customProgramCacheKey = () => `bit${inst ? 'i' : 'm'}3`;
  return m;
}
