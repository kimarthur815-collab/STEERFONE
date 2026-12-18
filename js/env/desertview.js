// 사막 협곡 소품 (v0.116, v0.117 다시 정리): 바위 아치·미튼 뷰트·바위 기둥 무리(모양은 tools/desert-rock.py) + 트리포(Tripo AI)로 만든 뷰트·후두(돌기둥)·돌덩이·사와로 선인장
// 자리·크기는 js/desert.js desertProps / PROP_SIZE. 바위는 절벽과 같은 지층·깨진 무늬(env/desertrock.js), 후두·선인장은 트리포 그림 그대로
// 마른 덤불·풀은 env/desertplants.js
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { PROP_SIZE } from '../desert.js';
import { makeRockMaterial } from './desertrock.js';
import { NearSet } from './props.js';

const URL = (k) => `assets/desert/${k}.glb?v=117`; // (모델을 바꾸면 숫자도 올림 — 예전 파일이 캐시에 남지 않게)
const SINK = { arch: 0.01, mitten: 0.012, spires: 0.02, butte: 0.06, hoodoo: 0.04, rocks: 0.22, saguaro: 0.02, gas: 0.005 }; // 비탈에서 뜨지 않게 키의 이만큼 묻음
const ROCKY = { arch: 1, mitten: 1, spires: 1, butte: 1, rocks: 2 }; // 바위 무늬로 그림 (2 = 자리마다 다른 층의 돌)
// 압축된 정수 좌표 → 실수 (정수 그대로 행렬을 곱하면 ±1 밖이 잘림)
export function floatGeometry(src) {
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) {
    const a = src.attributes[name], n = a.itemSize, f = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) { f[i * n] = a.getX(i); if (n > 1) f[i * n + 1] = a.getY(i); if (n > 2) f[i * n + 2] = a.getZ(i); if (n > 3) f[i * n + 3] = a.getW(i); }
    g.setAttribute(name, new THREE.BufferAttribute(f, n));
  }
  if (src.index) g.setIndex(src.index.clone());
  return g;
}
const NEAR = 320; // 코스에서 이보다 먼 바위산은 간단한 모양 (m)
const MANY = { rocks: [26, 300], hoodoo: [60, 900], saguaro: [42, 620], gas: [85, 1100] }; // 많은 것: 화면 안 것만 그림 — [가까운 모양 끝, 안 그리는 거리] (m). gas 주유소는 하나지만 같은 방식

// list: desertProps 결과 [{ kind, x, y, s, r }], heightAt(x, y): 땅 높이, lamp(m): 가로등 빛 덧붙이기, track: 코스 (먼 것은 간단한 모양)
// tex: desertTextures().uni, noise: 하늘의 잡음 그림, fine: 중간·높음
export function buildDesertProps(list, heightAt, lamp, { shadows = true, track = null, tex, noise, fine = true } = {}) {
  const group = new THREE.Group();
  group.name = 'desert-props';
  const byKind = {};
  for (const p of list) (byKind[p.kind] || (byKind[p.kind] = [])).push(p);
  // 발밑 가장 낮은 땅 (반지름 rr 둘레 6점 + 가운데)
  const baseZ = (x, y, rr) => {
    let z = heightAt(x, y);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; z = Math.min(z, heightAt(x + Math.cos(a) * rr, y + Math.sin(a) * rr)); }
    return z;
  };
  const roadFar = (p) => { // 코스까지 거리 (대략)
    let m = Infinity;
    if (track) for (let i = 0; i < track.count; i += 12) m = Math.min(m, Math.hypot(track.x[i] - p.x, track.y[i] - p.y));
    return m;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  // 모델 키를 1로 본 행렬들 (k: 모델 한 단위 → m)
  const mats = (kind, ps, unitH, halfW) => ps.map((p) => {
    const S = PROP_SIZE[kind], h = S.h * p.s, k = S.metric ? p.s : h / unitH;
    const z = kind === 'arch' ? heightAt(p.x, p.y) + 0.25 : baseZ(p.x, p.y, Math.min(14, halfW * k * 0.7));
    pos.set(p.x, z - SINK[kind] * h, -p.y);
    q.setFromAxisAngle(up, p.r);
    sc.set(k, k, k);
    return m4.compose(pos, q, sc).clone();
  });
  const inst = (geo, mat, ms, cast) => {
    if (!ms.length) return;
    const m = new THREE.InstancedMesh(geo, mat, ms.length);
    ms.forEach((x, k) => m.setMatrixAt(k, x));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = shadows && cast; m.receiveShadow = true;
    m.renderOrder = 3;
    group.add(m);
  };
  const rockMat = { 1: lamp(makeRockMaterial(tex, noise, { fine })), 2: lamp(makeRockMaterial(tex, noise, { fine: false, loose: true })) };

  const sets = [];
  // 많은 것 (돌덩이·돌기둥·선인장): 카메라 화면 안 것만, 가까이는 자세한 모양·멀리는 간단한 모양
  const scatter = (kind, ps, hi, lo, mt, unitH, halfW) => {
    const S = PROP_SIZE[kind], k = S.h / unitH, [d0, d1] = MANY[kind], n = ps.length;
    const data = { n, x: ps.map((p) => p.x), y: ps.map((p) => p.y), z: ps.map((p) => baseZ(p.x, p.y, Math.min(14, halfW * k * p.s * 0.7)) - SINK[kind] * S.h * p.s), yaw: ps.map((p) => p.r), s: ps.map((p) => p.s), v: new Uint8Array(n) };
    const tint = (i) => { const t = 0.9 + 0.2 * ((i * 0.618) % 1); return [t, t, t]; };
    for (const g of [hi, lo]) g.scale(k, k, k);
    const at = { tint, nearMax: n }, b = [[halfW * k, S.h]];
    const a = new NearSet(data, [[{ geo: hi, mat: mt, depth: null }]], b, { ...at, near: d0 }), c = new NearSet(data, [[{ geo: lo, mat: mt, depth: null }]], b, { ...at, near: d1, from: d0 + 2 });
    for (const t of [a, c]) { for (const l of t.meshes) for (const m of l) { m.castShadow = shadows; m.renderOrder = 3; } sets.push(t); group.add(t.group); }
  };
  group.userData.update = (cam, frustum) => { for (const t of sets) t.update(cam, frustum); };

  // 불러오는 대로 붙임 (첫 화면을 막지 않게)
  const ready = [];
  for (const kind of ['arch', 'mitten', 'spires', 'butte', 'rocks', 'hoodoo', 'saguaro', 'gas']) {
    const ps = byKind[kind];
    if (!ps) continue;
    ready.push(loadGLB(URL(kind)).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const metric = PROP_SIZE[kind].metric, box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
      const far = ps.map((p) => ROCKY[kind] === 1 && roadFar(p) > NEAR), lod = {};
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const g = floatGeometry(o.geometry).applyMatrix4(o.matrixWorld);
        if (!metric) g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2); // 바닥 가운데 = 원점
        const lo = o.name === 'lo' || (o.parent && o.parent.name === 'lo'), use = ps.filter((p, k) => far[k] === lo);
        let mt = rockMat[ROCKY[kind]] || lod.mt; // (가까운 모양·먼 모양이 재질을 같이 씀)
        if (!mt) { mt = o.material; if (mt.map) mt.map.anisotropy = 4; mt.metalness = 0; mt.roughness = 0.92; if (kind === 'hoodoo') mt.color.setRGB(1.12, 1.16, 1.05); lamp(mt); }
        lod.mt = mt;
        if (MANY[kind]) { lod[lo ? 'lo' : 'hi'] = g; return; }
        inst(g, mt, mats(kind, use, size.y, Math.max(size.x, size.z) / 2), !lo);
      });
      if (lod.hi) scatter(kind, ps, lod.hi, lod.lo || lod.hi.clone(), lod.mt, size.y, Math.max(size.x, size.z) / 2);
    }).catch((e) => console.warn('desert prop', kind, e)));
  }
  group.userData.ready = Promise.all(ready);
  return group;
}
