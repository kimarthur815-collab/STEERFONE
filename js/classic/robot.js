// 클래식 — 키 3.5m 로봇 (v0.076, 사용자 결정: 그림처럼 탄탄한 인간형 — 차 패널이 갑옷, 바퀴는 어깨·다리, 넓은 어깨, 흰색)
// 뼈(관절) + 로봇에만 있는 속 부품(쇠·관절·얼굴) + 차 패널 묶음이 붙을 뼈와 자리. 좌표: x 앞, y 위, z 오른쪽 (원점 = 차 가운데 바닥, 로봇은 ROBOT_X에 섬)
// 변신: 뼈는 '차 속에 엎드려 접힌 자세' ↔ '서 있는 자세', 패널 묶음은 차 자리 ↔ 뼈에 붙은 자리를 저마다의 시간 창에서 오감
import * as THREE from 'three';
import { rbox, slab, merge, mat } from './geo.js';

// 로봇이 서는 자리 (차 가운데에서 뒤로 m) — 뒤 차축을 축으로 차가 일어서서 그 근처에 섬
export const ROBOT_X = -0.9;
export const PIVOT = [-1.45, 0.34]; // 일어설 때 축 (뒤 차축)
export function robotMaterials(M) {
  return {
    metal: new THREE.MeshStandardMaterial({ color: 0x4a4e57, roughness: 0.36, metalness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1f2126, roughness: 0.45, metalness: 0.7 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xc8ccd3, roughness: 0.16, metalness: 1 }),
    white: M.paint,
    black: M.gloss,
    eye: new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0x38c4ff, emissiveIntensity: 0, roughness: 0.3 }),
    core: new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0x2ab8ff, emissiveIntensity: 0, roughness: 0.3 }),
  };
}

// ---------- 뼈: [이름, 부모, 로봇 자리, 로봇 돌림(도), 차 자리, 차 돌림(도), 움직이는 시간 창] ----------
// 차 자세: 엉덩이가 차 가운데 뒤쪽에 엎드려(머리는 차 앞, 얼굴은 바닥, 등은 위) — 다리는 뒤로 곧게, 발끝도 뒤로, 팔은 몸 옆으로
const BONES = [
  ['hips', null, [ROBOT_X, 1.66, 0], [0, 0, 0], [-0.48, 0.56, 0], [0, 0, -90], [0.06, 0.56]], // (엉덩이는 따로: 뒤 차축을 축으로 일어선 뒤 제자리로 — classic.js)
  ['waist', 'hips', [0, 0.2, 0], [0, 0, 3], [0, 0.2, 0], [0, 0, 0], [0.12, 0.6]],
  ['chest', 'waist', [0.02, 0.42, 0], [0, 0, -3], [0.02, 0.4, 0], [0, 0, 0], [0.14, 0.62]],
  ['neck', 'chest', [0.04, 0.5, 0], [0, 0, 0], [0.0, 0.34, 0], [0, 0, 0], [0.55, 0.82]],
  ['head', 'neck', [0.01, 0.15, 0], [0, 0, -4], [0, 0.04, 0], [0, 0, 40], [0.58, 0.86]],
  ['shoulderR', 'chest', [-0.02, 0.36, 0.96], [-15, 0, 6], [0, 0.4, 0.56], [0, 0, 0], [0.24, 0.7]],
  ['elbowR', 'shoulderR', [0, -0.64, 0.02], [0, 0, 18], [0, -0.58, 0], [0, 0, 0], [0.38, 0.8]],
  ['wristR', 'elbowR', [0, -0.6, 0], [4, 0, -6], [0, -0.52, 0], [0, 0, 0], [0.5, 0.85]],
  ['hipR', 'hips', [0, -0.02, 0.38], [-7, 0, 6], [0, -0.02, 0.3], [0, 0, 0], [0.14, 0.62]],
  ['kneeR', 'hipR', [0, -0.67, 0], [0, 0, -12], [0, -0.66, 0], [0, 0, 0], [0.2, 0.68]],
  ['ankleR', 'kneeR', [0, -0.73, 0], [7, 0, 6], [0, -0.7, 0], [0, 0, -90], [0.42, 0.78]],
];
const mirrorBone = (b) => b[0].endsWith('R') ? [b[0].slice(0, -1) + 'L', b[1].endsWith('R') ? b[1].slice(0, -1) + 'L' : b[1], [b[2][0], b[2][1], -b[2][2]], [-b[3][0], -b[3][1], b[3][2]], [b[4][0], b[4][1], -b[4][2]], [-b[5][0], -b[5][1], b[5][2]], b[6]] : null;
export const ALL_BONES = [...BONES, ...BONES.map(mirrorBone).filter(Boolean)];

// ---------- 속 부품 (로봇에만): 뼈 좌표로 ----------
function addTo(bone, geo, material, m = null, cast = true) {
  const mesh = new THREE.Mesh(geo, material);
  if (m) mesh.applyMatrix4(m);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  bone.add(mesh);
  return mesh;
}
const cylZ = (r, w, seg = 24) => new THREE.CylinderGeometry(r, r, w, seg).rotateX(Math.PI / 2); // 축 z (경첩)
const cylY = (r0, r1, h, seg = 20) => new THREE.CylinderGeometry(r0, r1, h, seg);
const piston = (a, b, r) => { // a→b 두 겹 원통 (바깥 굵은 것 + 안쪽 은색)
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const g1 = cylY(r, r, L * 0.55, 14).translate(0, L * 0.275, 0), g2 = cylY(r * 0.55, r * 0.55, L * 0.6, 12).translate(0, L * 0.7, 0);
  const m = new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1));
  return [[g1, m], [g2, m]];
};

export function buildInnerParts(B, R) {
  const { metal, dark, silver, white, eye, core } = R;
  const hands = [];
  // 엉덩이: 큰 덩어리 + 엉덩 관절 + 뒤 판
  addTo(B.hips, rbox(0.6, 0.4, 0.66, 0.07), metal, mat(-0.02, -0.04, 0));
  addTo(B.hips, rbox(0.44, 0.16, 0.5, 0.05), dark, mat(0, 0.2, 0));
  for (const z of [0.38, -0.38]) addTo(B.hips, new THREE.SphereGeometry(0.18, 24, 16), dark, mat(0, -0.03, z));
  addTo(B.hips, rbox(0.08, 0.15, 0.6, 0.025), dark, mat(0.29, 0.07, 0));
  addTo(B.hips, rbox(0.04, 0.1, 0.17, 0.015), silver, mat(0.335, 0.07, 0));
  // 허리: 마디 셋 (잘록) + 양옆 피스톤
  for (let k = 0; k < 3; k++) addTo(B.waist, rbox(0.44, 0.11, 0.56 - k * 0.03, 0.04), k % 2 ? dark : metal, mat(-0.02, 0.0 + k * 0.13, 0));
  addTo(B.waist, merge([...piston([0.06, -0.1, 0.3], [0.06, 0.42, 0.34], 0.038), ...piston([0.06, -0.1, -0.3], [0.06, 0.42, -0.34], 0.038)]), silver);
  // 가슴 속: 큰 상자 + 등 판 + 빛나는 심장(가슴판 아래 틈으로) + 목 둘레 깃
  addTo(B.chest, rbox(0.66, 0.8, 1.3, 0.09), metal, mat(-0.08, 0.22, 0));
  addTo(B.chest, rbox(0.2, 0.9, 0.6, 0.05), dark, mat(-0.42, 0.2, 0));
  addTo(B.chest, rbox(0.12, 0.22, 0.52, 0.04), dark, mat(0.26, -0.18, 0));
  addTo(B.chest, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 32).rotateZ(Math.PI / 2), core, mat(0.33, -0.18, 0));
  addTo(B.chest, rbox(0.46, 0.12, 0.7, 0.04), dark, mat(-0.02, 0.6, 0));
  addTo(B.waist, slab([[-0.27, 0], [0.27, 0], [0.22, 0.3], [-0.22, 0.3]], 0.08, 0.02), white, mat(0.26, 0.04, 0, 0, -90, 0));
  for (const z of [1, -1]) addTo(B.chest, slab([[0, 0], [0.34, 0], [0.28, 0.18], [0.02, 0.22]], 0.36, 0.02), white, mat(-0.12, 0.6, z * 0.26, 0, z > 0 ? -90 : 90, 0));
  // 목
  addTo(B.neck, cylY(0.11, 0.13, 0.18, 20), dark, mat(0, 0.0, 0));
  addTo(B.neck, cylY(0.075, 0.075, 0.2, 16), silver, mat(0, 0.12, 0));
  // 머리: 흰 투구 + 가운데 볏 + 은색 얼굴 + 파란 눈 + 볼 가리개 + 귀 안테나
  const H = new THREE.Group(); H.scale.setScalar(1.3); B.head.add(H);
  addTo(H, rbox(0.46, 0.4, 0.48, 0.11, 3), white, mat(-0.03, 0.27, 0));
  addTo(H, slab([[-0.26, 0], [0.18, 0], [0.27, 0.05], [0.13, 0.18], [-0.2, 0.14]], 0.056, 0.014), white, mat(-0.03, 0.43, 0));
  addTo(H, rbox(0.13, 0.28, 0.3, 0.045), silver, mat(0.17, 0.17, 0));
  addTo(H, rbox(0.05, 0.05, 0.18, 0.016), dark, mat(0.235, 0.08, 0));
  for (const z of [1, -1]) {
    addTo(H, rbox(0.035, 0.045, 0.14, 0.014), eye, mat(0.24, 0.245, z * 0.075, z * 10, 0, 0));
    addTo(H, slab([[0, 0], [0.2, 0.02], [0.22, 0.22], [0.04, 0.26]], 0.055, 0.014), white, mat(0.05, 0.05, z * 0.22, 0, z > 0 ? -12 : 12, 0));
    addTo(H, cylZ(0.05, 0.07, 16), dark, mat(-0.04, 0.23, z * 0.255));
    addTo(H, cylY(0.013, 0.008, 0.22, 8), silver, mat(-0.06, 0.38, z * 0.265, z * 14, 0, -18));
  }
  addTo(H, rbox(0.07, 0.22, 0.34, 0.02), dark, mat(-0.27, 0.21, 0));
  // 팔·다리 (양쪽)
  for (const [S, z] of [['R', 1], ['L', -1]]) {
    const sh = B['shoulder' + S], el = B['elbow' + S], wr = B['wrist' + S], hp = B['hip' + S], kn = B['knee' + S], an = B['ankle' + S];
    addTo(sh, new THREE.SphereGeometry(0.21, 28, 20), dark, mat(0, 0, 0));
    addTo(sh, rbox(0.4, 0.56, 0.38, 0.09), metal, mat(0, -0.34, z * 0.02));
    addTo(sh, slab([[0, 0], [0.34, 0.02], [0.38, 0.42], [0.02, 0.46]], 0.09, 0.022), white, mat(0.2, -0.6, -0.19, 0, -90, 0));
    addTo(sh, merge(piston([-0.15, -0.08, z * 0.06], [-0.13, -0.52, z * 0.08], 0.034)), silver);
    addTo(el, cylZ(0.15, 0.36, 28), dark, mat(0, 0, 0));
    addTo(el, cylZ(0.08, 0.4, 20), silver, mat(0, 0, 0));
    addTo(el, rbox(0.38, 0.5, 0.36, 0.08), metal, mat(0.01, -0.3, 0));
    addTo(el, rbox(0.07, 0.46, 0.24, 0.02), dark, mat(0.2, -0.3, 0));
    addTo(wr, new THREE.SphereGeometry(0.1, 18, 12), dark, mat(0, 0, 0));
    // 손: 손바닥 + 손가락 넷(세 마디) + 엄지
    addTo(wr, rbox(0.28, 0.26, 0.16, 0.04), metal, mat(0.01, -0.16, 0));
    const hand = new THREE.Group(); hand.position.set(0, -0.26, 0); hand.scale.setScalar(1.22); wr.add(hand); hand.userData.fingers = []; hands.push(hand);
    for (let f = 0; f < 4; f++) {
      const fx = 0.09 - f * 0.06;
      let par = hand;
      for (let k = 0; k < 3; k++) {
        const seg = new THREE.Group(); seg.position.set(k === 0 ? fx : 0, k === 0 ? 0 : -(0.085 - (k - 1) * 0.014), 0);
        par.add(seg);
        const L = 0.085 - k * 0.014;
        addTo(seg, rbox(0.05, L, 0.085, 0.016), k === 2 ? dark : metal, mat(0, -L / 2, 0));
        seg.userData.curl = [0.35, 0.95, 0.8][k];
        hand.userData.fingers.push(seg);
        par = seg;
      }
    }
    const th = new THREE.Group(); th.position.set(0.07, 0.04, -z * 0.07); hand.add(th);
    addTo(th, rbox(0.055, 0.12, 0.06, 0.018), metal, mat(0, -0.05, 0, z * 30, 0, 20));
    hand.userData.thumb = th;
    // 다리
    addTo(hp, rbox(0.44, 0.6, 0.44, 0.08), metal, mat(0.01, -0.34, 0));
    addTo(hp, slab([[0, 0], [0.34, 0.02], [0.4, 0.52], [0.04, 0.56]], 0.1, 0.024), white, mat(0.23, -0.62, -0.2, 0, -90, 0));
    addTo(hp, merge(piston([-0.15, -0.08, z * 0.22], [-0.13, -0.6, z * 0.23], 0.038)), silver);
    addTo(kn, cylZ(0.18, 0.42, 28), dark, mat(0, 0, 0));
    addTo(kn, rbox(0.42, 0.62, 0.42, 0.08), metal, mat(-0.02, -0.36, 0));
    addTo(kn, rbox(0.08, 0.5, 0.26, 0.02), dark, mat(-0.24, -0.36, 0));
    addTo(an, new THREE.SphereGeometry(0.14, 20, 14), dark, mat(0, 0, 0));
    addTo(an, rbox(0.82, 0.16, 0.44, 0.06), metal, mat(0.16, -0.14, 0));
    addTo(an, slab([[0, 0], [0.36, 0], [0.36, 0.06], [0.14, 0.15], [0, 0.15]], 0.44, 0.024), white, mat(0.22, -0.12, 0));
  }
  const meshes = [];
  for (const k of Object.keys(B)) B[k].traverse((o) => { if (o.isMesh && !meshes.includes(o)) meshes.push(o); });
  for (const m of meshes) { let n = m.parent; while (n && !B[n.name]) n = n.parent; m.userData.showAt = n && (n.name === 'head' || n.name === 'neck') ? 0.3 : 0.015; }
  return { meshes, hands, eye, core };
}

// ---------- 차 패널 묶음 → 뼈 자리 ----------
// parts: 차 부품 이름, bone, pos(뼈 좌표에서 묶음 가운데), x·z: 묶음의 차 x축·차 z축이 로봇에서 향할 방향(뼈 좌표), win: 시간 창, arc: 가는 길에 볼록하게 (뼈 좌표 벡터)
// 오른쪽(R) 것만 적고 왼쪽은 거울상 (z 뒤집기)
const ASM = [
  { name: 'chestPlate', parts: ['hoodRear'], bone: 'chest', pos: [0.36, 0.32, 0], x: [0.42, -0.91, 0], z: [0, 0, 1], win: [0.26, 0.7], arc: [0.5, 0, 0] },
  { name: 'backPlate', parts: ['hoodFront'], bone: 'chest', pos: [-0.6, -0.4, 0], x: [-0.27, 0.96, 0], z: [0, 0, 1], win: [0.2, 0.6], arc: [-0.4, 0.3, 0] },
  { name: 'crotch', parts: ['bumperF', 'grille'], bone: 'hips', pos: [0.36, -0.18, 0], x: [1, 0, 0], z: [0, 0, 1], win: [0.22, 0.66], arc: [0.6, 0.2, 0] },
  { name: 'padR', parts: ['fenderF_r', 'wheelFR', 'linerFR'], bone: 'shoulderR', pos: [-0.06, -0.16, 0.3], x: [0.99, 0.12, 0], z: [0, 0.18, 1], win: [0.24, 0.68], arc: [0, 0.4, 0.3] },
  { name: 'lampR', parts: ['cornerF_r', 'lightF_r'], bone: 'shoulderR', pos: [0.5, -0.06, 0.12], x: [0.99, 0.12, 0], z: [0, 0.18, 1], win: [0.24, 0.68], arc: [0.3, 0.3, 0.2] },
  { name: 'wingR', parts: ['doorF_r', 'winF_r', 'trimF_r', 'mirror_r', 'handleF_r', 'rockerF_r'], bone: 'chest', pos: [-0.62, 0.36, 0.6], x: [-0.3, 0.8, 0.52], z: [-0.6, -0.25, 0.76], win: [0.1, 0.62], arc: [-0.2, 0.3, 0.9] },
  { name: 'shieldR', parts: ['doorR_r', 'handleR_r', 'rockerR_r'], bone: 'elbowR', pos: [0.0, -0.28, 0.24], x: [0, -1, 0], z: [0, 0, 1], win: [0.2, 0.7], arc: [0, 0, 0.6] },
  { name: 'winRR', parts: ['winR_r', 'trimR_r', 'bpillar_r'], bone: 'elbowR', pos: [0.0, -0.28, 0.2], x: [0, -1, 0], z: [0, 0, 1], win: [0.2, 0.7], arc: [0, 0, 0.6] },
  { name: 'roofPlate', parts: ['roof'], bone: 'chest', pos: [-0.86, 0.4, 0], x: [0, 1, 0], z: [0, 0, 1], win: [0.3, 0.72], arc: [-0.6, 0.6, 0] },
  { name: 'glassPlate', parts: ['windshield', 'apillar_r', 'apillar_l'], bone: 'chest', pos: [-0.66, 0.0, 0], x: [-0.4, -0.92, 0], z: [0, 0, -1], win: [0.24, 0.66], arc: [-0.8, 0.4, 0] },
  { name: 'rearPlate', parts: ['rearglass', 'cpillar_r', 'cpillar_l'], bone: 'chest', pos: [-0.56, 0.46, 0], x: [0.614, 0.789, 0], z: [0, 0, 1], win: [0.2, 0.62], arc: [-0.6, 0.3, 0] },
  { name: 'trunkPlate', parts: ['trunk', 'lightR'], bone: 'chest', pos: [-0.8, -0.38, 0], x: [0, 1, 0], z: [0, 0, 1], win: [0.3, 0.74], arc: [-0.5, 0.2, 0] },
  { name: 'calfR', parts: ['quarter_r', 'wheelRR', 'linerRR'], bone: 'kneeR', pos: [-0.04, -0.38, 0.27], x: [0, 1, 0], z: [0, 0, 1], win: [0.18, 0.64], arc: [0, 0, 0.3] },
  { name: 'kneecapR', parts: ['cornerR_r'], bone: 'kneeR', pos: [0.24, 0.0, 0.03], x: [-1, 0, 0], z: [0, 0, 1], win: [0.24, 0.68], arc: [0.3, 0, 0.2] },
  { name: 'shinR', parts: ['bumperR_r'], bone: 'kneeR', pos: [0.25, -0.42, 0.0], x: [-1, 0, 0], z: [0, 0, 1], win: [0.26, 0.7], arc: [0.3, 0, 0.2] },
  { name: 'heelR', parts: ['diffuser_r'], bone: 'ankleR', pos: [-0.24, -0.1, 0.0], x: [1, 0, 0], z: [0, 0, 1], win: [0.3, 0.72], arc: [0, 0, 0.2] },
];
const mirrorAsm = (a) => a.name.endsWith('R') ? {
  ...a, name: a.name.slice(0, -1) + 'L', parts: a.parts.map((p) => p.replace(/_r$/, '_l').replace(/(F|R)R$/, '$1L')), bone: a.bone.endsWith('R') ? a.bone.slice(0, -1) + 'L' : a.bone,
  pos: [a.pos[0], a.pos[1], -a.pos[2]], x: [a.x[0], a.x[1], -a.x[2]], z: [-a.z[0], -a.z[1], a.z[2]], arc: [a.arc[0], a.arc[1], -a.arc[2]],
} : null;
export const ALL_ASM = [...ASM, ...ASM.map(mirrorAsm).filter(Boolean)];
export const HIDE = ['floorF', 'floorM', 'floorR']; // 차 밑판: 변신이 시작되면 바로 치움 (차 밑이라 안 보임)

// 묶음의 차 x축·z축이 향할 방향 → 돌림 (직교화)
export function basisQuat(xTo, zTo) {
  const x = new THREE.Vector3(...xTo).normalize();
  let z = new THREE.Vector3(...zTo);
  z.sub(x.clone().multiplyScalar(z.dot(x))).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
