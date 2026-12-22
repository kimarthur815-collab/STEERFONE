// three.js 쪽: 만든 그물 → BufferGeometry, 재질, 차 한 대 (부품마다 뼈: 나중에 부서짐·바퀴 돌림)
import * as THREE from 'three';
import { buildCarMesh } from './car.js';
import { PARTS } from './partlist.js';
import { makeCarMaterials } from './materials.js';
import { COCKPIT } from './layout.js';

export function toGeometry(g) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setAttribute('aCut', new THREE.BufferAttribute(g.cut, 1));
  geo.setAttribute('aEdge', new THREE.BufferAttribute(g.edge, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(g.color, 3));
  const n = g.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = g.part[i]; sw[i * 4] = 1; }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(g.index, 1));
  geo.computeBoundingSphere();
  return geo;
}

// 모든 차가 같이 쓰는 것: 등급별 그물 + 공용 재질·그림
export class CarKit {
  // materials: 다른 kit의 재질을 같이 씀 (없으면 새로), mesh: 미리 만든 그물 (car.js carMeshSteps — 없으면 여기서)
  constructor(renderer, { level = 'high', materials = null, mesh = null } = {}) {
    this.renderer = renderer;
    this.level = level;
    const t0 = performance.now();
    mesh = mesh || buildCarMesh({ level });
    this.buildMs = Math.round(performance.now() - t0);
    this.stats = mesh.stats;
    this.geos = {};
    for (const [mat, g] of Object.entries(mesh.groups)) this.geos[mat] = toGeometry(g);
    this.materials = materials || makeCarMaterials(renderer, { level });
    // 차 밑 그늘 판: 가운데 진하고 가장자리로 갈수록 옅게 (바퀴 자리 더 진하게)
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const blob = (x, y, rx, ry, a) => {
      g.save(); g.translate(x, y); g.scale(rx, ry);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.75})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    };
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256); // alphaMap은 초록 값을 씀: 검은 바탕에 흰 그라데이션
    blob(64, 128, 62, 124, 0.55);
    for (const [x, y] of [[20, 70], [108, 70], [20, 200], [108, 200]]) blob(x, y, 22, 34, 0.5);
    const tex = new THREE.CanvasTexture(c);
    this.aoMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, depthWrite: false, opacity: 0.85 });
    this.aoMat.alphaMap.colorSpace = THREE.NoColorSpace;
    const geo = new THREE.PlaneGeometry(2.3, 5.0);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.012, 0.05);
    this.aoGeo = geo;
  }

  // 그물만 버림 (재질은 같이 쓰는 kit이 있을 수 있어 그대로)
  disposeGeos() {
    for (const g of Object.values(this.geos)) g.dispose();
    this.aoGeo.dispose();
  }

  // 차 한 대: paint = { base: '#c8102e', ... }
  create(opts = {}) {
    return new CarModel(this, opts);
  }
}

const STEER_AXIS = new THREE.Vector3(...COCKPIT.wheelBack).normalize(); // 운전자 쪽을 보는 핸들 축

export class CarModel extends THREE.Group {
  // fp: 1인칭 내 차 (유리를 옅게 — 안에서 밖이 잘 보이게)
  // share: 같은 차의 다른 등급 모양 (v0.029 멀리 있으면 단순한 모양) — 칠·유리·헬멧 재질을 같이 씀
  constructor(kit, { livery = null, fp = false, share = null } = {}) {
    super();
    this.kit = kit;
    this.rotation.order = 'YXZ';
    // 뼈: 부품마다 하나, 기준점(pivot)에
    const bones = PARTS.map((d) => { const b = new THREE.Bone(); b.name = d.name; return b; });
    const root = new THREE.Bone();
    root.name = 'root';
    PARTS.forEach((d, i) => {
      const b = bones[i];
      const parent = d.parent ? bones[PARTS.findIndex((p) => p.name === d.parent)] : root;
      const pp = d.parent ? PARTS.find((p) => p.name === d.parent).pivot : [0, 0, 0];
      b.position.set(d.pivot[0] - pp[0], d.pivot[1] - pp[1], d.pivot[2] - pp[2]);
      parent.add(b);
    });
    this.add(root);
    this.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(bones);
    this.bones = Object.fromEntries(bones.map((b) => [b.name, b]));
    this.shared = !!share;
    this.paint = share ? share.paint : kit.materials.paintFor(livery);
    this.glass = share ? share.glass : kit.materials.glassFor((livery && livery.number) || '7', fp ? 0.12 : 0.42);
    this.helmet = share ? share.helmet : kit.materials.helmetFor(livery || {});
    const disc = kit.materials.get('disc');
    this.disc = share ? share.disc : disc ? disc.clone() : null; // (v0.048 브레이크 달아오름: 차마다 따로 빛남)
    this.own = { paint: this.paint, glass: this.glass, helmet: this.helmet }; // 차마다 따로인 재질
    if (this.disc) this.own.disc = this.disc;
    this.meshes = {};
    for (const [mat, geo] of Object.entries(kit.geos)) {
      const m = this.own[mat] || kit.materials.get(mat);
      const sm = new THREE.SkinnedMesh(geo, m);
      sm.bind(this.skeleton, new THREE.Matrix4());
      sm.castShadow = mat !== 'glass' && mat !== 'lens' && mat !== 'decal';
      sm.receiveShadow = true;
      // v0.029: 화면(·거울·그림자) 밖이면 안 그림 — 차 전체를 감싸는 구로 판단 (예전엔 늘 그려서 뒤에 있는 AI 차도 그렸음)
      sm.frustumCulled = true;
      sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 3.2);
      this.add(sm);
      this.meshes[mat] = sm;
    }
    this.lamps = { head: kit.materials.get('lampHead'), tail: kit.materials.get('lampTail') };
    // 차 밑 그늘 (해 그림자와 별개로 늘 있는 부드러운 어둠: 바퀴·차체가 땅에 붙어 보이게)
    const ao = new THREE.Mesh(kit.aoGeo, kit.aoMat);
    ao.renderOrder = -1;
    this.add(ao);
    this.ao = ao;
    this.rest = Object.fromEntries(bones.map((b) => [b.name, b.position.clone()]));
    this.partsView = false;
  }

  setLivery(livery) {
    this.paint.userData.redraw(livery);
    // 뒷유리 번호
    const c = this.glass.userData.draw, g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.font = '900 118px "Arial Black", Arial, Helvetica, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(64, 68); g.scale(0.78, 1); g.fillText(String(livery.number || '7'), 0, 0); g.restore();
    this.glass.userData.numTex.needsUpdate = true;
    this.helmet.color.set(livery.base || '#a8121c'); // 운전자 헬멧 = 차 바탕색
  }

  // 이 차만의 재질·그림 버림 (공용 그물·재질은 kit에 남음, 다른 등급과 같이 쓰는 재질은 처음 모양이 버림)
  dispose() {
    if (this.shared) { this.removeFromParent(); return; }
    this.paint.userData.tex.dispose();
    this.paint.dispose();
    this.glass.userData.numTex.dispose();
    this.glass.dispose();
    this.helmet.dispose();
    if (this.disc) this.disc.dispose();
    this.removeFromParent();
  }

  // 등 밝기 (0 꺼짐 ~ 1 켜짐)
  setLamps(amt) {
    this.lamps.head.emissiveIntensity = 2.5 + 2.5 * amt; // 주간등은 늘 켜짐
    this.lamps.tail.emissiveIntensity = 4.5 + 4.0 * amt; // 미등은 늘 켜짐 (레이스), 해 지면 더 밝게 (빛 번짐)
  }

  // 바퀴 굴림 (rad, 누적), 앞바퀴 조향 (rad, + = 왼쪽)
  setWheels(spin, steer = 0) {
    for (const n of ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl']) this.bones[n].rotation.x = -spin;
    this.bones.hub_fr.rotation.y = steer;
    this.bones.hub_fl.rotation.y = steer;
    this.setSteerWheel((-steer * COCKPIT.steerRatio * 180) / Math.PI);
  }

  // 실내 핸들 각 (도, + = 오른쪽으로 돌림): 기둥 축으로 돎 (장갑도 같이)
  setSteerWheel(deg) {
    this.steerDeg = deg;
    this.bones.steer.quaternion.setFromAxisAngle(STEER_AXIS, (-deg * Math.PI) / 180);
  }

  // 부품 보기: k = 0 제자리 ~ 1 펼침 (부서짐 단위 확인용), colors: 부품마다 색
  explode(k, colors = k > 0) {
    for (const d of PARTS) {
      const b = this.bones[d.name], r = this.rest[d.name];
      if (d.parent) { b.position.copy(r); continue; }
      const p = d.pivot;
      if (d.name === 'body' || d.name === 'interior') { b.position.copy(r); continue; }
      const off = new THREE.Vector3(p[0] * 0.75, Math.max(0, p[1] - 0.45) * 0.9, p[2] * 0.28);
      if (d.name.startsWith('wheel') || d.name.startsWith('hub')) off.set(Math.sign(p[0]) * 0.55, 0, 0);
      if (d.glass) off.multiplyScalar(1.4);
      b.position.copy(r).addScaledVector(off, k);
    }
    if (colors !== this.partsView) {
      this.partsView = colors;
      for (const [mat, sm] of Object.entries(this.meshes)) {
        if (mat === 'glass' || mat === 'lens') { sm.visible = !colors; continue; }
        sm.material = colors ? this.kit.materials.get('parts') : this.own[mat] || this.kit.materials.get(mat);
      }
    }
  }
}
