// 사막 협곡 소품 (v0.116): 트리포(Tripo AI)로 만든 뷰트·절벽 조각·후두(돌기둥)·바위 무더기·사와로 선인장 GLB를 자리마다 여러 개 그림 (InstancedMesh)
// 자리·크기는 js/desert.js desertProps / PROP_SIZE. 모델 줄이기·압축은 tools/tripo-desert.mjs (assets/desert/*.glb)
// 덤불은 작고 많아서 모델 없이 낮은 다각형 덩어리로
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { PROP_SIZE } from '../desert.js';

const URL = (k) => `assets/desert/${k}.glb`;
const SINK = { butte: 0.07, mesa: 0.05, hoodoo: 0.04, rocks: 0.18, saguaro: 0.02, shrub: 0.15 }; // 비탈에서 뜨지 않게 키의 이만큼 묻음

// list: desertProps 결과 [{ kind, x, y, s, r }], heightAt(x, y): 땅 높이, lamp(m): 가로등 빛 덧붙이기
export function buildDesertProps(list, heightAt, lamp, { shadows = true } = {}) {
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
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  // 모델 키를 1로 본 행렬들 (k: 모델 한 단위 → m)
  const mats = (kind, unitH, halfW) => (byKind[kind] || []).map((p) => {
    const h = PROP_SIZE[kind].h * p.s, k = h / unitH;
    pos.set(p.x, baseZ(p.x, p.y, halfW * k * 0.8) - SINK[kind] * h, -p.y);
    q.setFromAxisAngle(up, p.r);
    sc.set(k, k, k);
    return m4.compose(pos, q, sc).clone();
  });
  const inst = (geo, mat, list, cast) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((x, k) => m.setMatrixAt(k, x));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = shadows && cast; m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // 덤불: 납작한 낮은 다각형 덩어리 (마른 올리브·갈색)
  if (byKind.shrub) {
    const g = new THREE.IcosahedronGeometry(0.5, 0);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setY(i, y < 0 ? y * 0.3 : y * 0.85); P.setX(i, P.getX(i) * 1.25); }
    g.translate(0, 0.25, 0); g.computeVertexNormals();
    const mt = lamp(new THREE.MeshStandardMaterial({ color: 0x4a4a26, roughness: 1, flatShading: true }));
    inst(g, mt, mats('shrub', 0.6, 0.6), false);
  }

  // 트리포 모델: 불러오는 대로 붙임 (첫 화면을 막지 않게)
  const ready = [];
  for (const kind of ['butte', 'mesa', 'hoodoo', 'rocks', 'saguaro']) {
    if (!byKind[kind]) continue;
    ready.push(loadGLB(URL(kind)).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2); // 바닥 가운데 = 원점
        const mt = o.material;
        if (mt.map) mt.map.anisotropy = 4;
        mt.metalness = 0; mt.roughness = 0.92;
        inst(g, lamp(mt), mats(kind, size.y, Math.max(size.x, size.z) / 2), true);
      });
    }).catch((e) => console.warn('desert prop', kind, e)));
  }
  group.userData.ready = Promise.all(ready);
  return group;
}
