// 셰이더 글을 빨리, 짧게 만들기 — tools/three-patch.py가 vendor/three.module.min.js 안에 넣음 (qp = 반복문 펴기, oS = #include 찾기, $t = 조각들, Gp = 셰이더 하나 만들기: three 안의 이름)
const sfDone = new Map(), sfNum = /NUM_SUN_LIGHTS|NUM_DIR_LIGHTS|NUM_SPOT_LIGHTS|NUM_SPOT_LIGHT_MAPS|NUM_SPOT_LIGHT_COORDS|NUM_RECT_AREA_LIGHTS|NUM_POINT_LIGHTS|NUM_HEMI_LIGHTS|NUM_SUN_LIGHT_SHADOWS|NUM_DIR_LIGHT_SHADOWS|NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS|NUM_SPOT_LIGHT_SHADOWS|NUM_POINT_LIGHT_SHADOWS|NUM_LIGHT_PROBE_GRIDS|NUM_CLIPPING_PLANES|UNION_CLIPPING_PLANES/g;
// 조각마다 설명·빈칸을 빼고 불빛 수를 넣고 반복문을 편 것을 한 번만 만들어 이어 붙임 (예전엔 셰이더마다 10만 자를 통째로 스무 번 훑었음)
function sfText(src, t) {
  const V = { NUM_SUN_LIGHTS: t.numSunLights, NUM_DIR_LIGHTS: t.numDirLights, NUM_SPOT_LIGHTS: t.numSpotLights, NUM_SPOT_LIGHT_MAPS: t.numSpotLightMaps, NUM_SPOT_LIGHT_COORDS: t.numSpotLightShadows + t.numSpotLightMaps - t.numSpotLightShadowsWithMaps, NUM_RECT_AREA_LIGHTS: t.numRectAreaLights, NUM_POINT_LIGHTS: t.numPointLights, NUM_HEMI_LIGHTS: t.numHemiLights, NUM_SUN_LIGHT_SHADOWS: t.numSunLightShadows, NUM_DIR_LIGHT_SHADOWS: t.numDirLightShadows, NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS: t.numSpotLightShadowsWithMaps, NUM_SPOT_LIGHT_SHADOWS: t.numSpotLightShadows, NUM_POINT_LIGHT_SHADOWS: t.numPointLightShadows, NUM_LIGHT_PROBE_GRIDS: t.numLightProbeGrids, NUM_CLIPPING_PLANES: t.numClippingPlanes, UNION_CLIPPING_PLANES: t.numClippingPlanes - t.numClipIntersection };
  const key = Object.values(V).join(); let M = sfDone.get(key); if (!M) sfDone.set(key, M = new Map());
  const one = (x) => qp(x.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/^[ \t]+|[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').replace(sfNum, (n) => V[n])).replace(oS, (m, n) => {
    let r = M.get(n); if (r === undefined) { const c = $t[n]; if (c === undefined) throw new Error('THREE.WebGLProgram: Can not resolve #include <' + n + '>'); M.set(n, r = one(c)); } return r; });
  return one(src);
}
// 글이 똑같은 셰이더는 하나만 (S: 이 그림판에서 만든 것들)
function sfOne(S, gl, type, text) { let s = S.get(text); if (!s) S.set(text, s = Gp(gl, type, text)); return s; }
// 안 쓰는 #if 갈래 빼기: 그래픽 카드로 보내는 글이 1/4로. 셰이더를 만드는 쪽(전처리)과 똑같이 위에서부터 따라가며 셈하고, 모르는 이름(GL_…, __…)이 낀 조건은 그대로 둠
const sfLine = new Map(); // 줄 → { k 종류, a 뒤에 적힌 것, T 조건을 나눈 것 (null 못 셈) } (같은 줄이 셰이더마다 나옴)
function sfRead(l) {
  const m = /^#(if|ifdef|ifndef|elif|else|endif|define|undef)\b\s*(.*)$/.exec(l), r = { k: m ? m[1] : '', a: m ? m[2].trim() : '', T: null, d: null }; sfLine.set(l, r);
  if (r.k === 'define') r.d = /^(\w+)(\(?)\s*(.*)$/.exec(r.a); if (r.k !== 'if' && r.k !== 'elif') return r;
  const T = r.a.match(/defined\s*\(\s*\w+\s*\)|defined\s+\w+|\w+|&&|\|\||[=!<>]=|[!<>()]/g) || []; if (T.join('').replace(/\s+/g, '') === r.a.replace(/\s+/g, '')) r.T = T.map((t) => { const d = /^defined\W+(\w+)/.exec(t); return d ? '?' + d[1] : t; }); return r;
}
function sfCut(s) {
  const D = new Map(), st = [], out = [], odd = /^(GL_|__)/; let from = 0, live = true; // D 정해진 이름들 (null = 모름) · st 열린 조건들 { k 지금 갈래가 참인가 (null 모름), dead 버리는 갈래 안 }
  const value = (T) => { // 조건 셈 → 0·1 또는 null (모름). '?이름' = defined(이름)
    let i = 0; if (!T) return null;
    const atom = () => {
      const t = T[i++] || ''; if (t === '!') return atom() ? 0 : 1; if (t === '(') { const v = or(); if (T[i++] !== ')') throw T; return v; } if (/^\d+$/.test(t)) return +t;
      const d = t[0] === '?', n = d ? t.slice(1) : t, v = D.get(n); if (odd.test(n) || v === null) throw T; if (d) return v === undefined ? 0 : 1; if (!/^\d+$/.test(v)) throw T; return +v;
    };
    const cmp = () => { let a = atom(); while (/^([=!<>]=|[<>])$/.test(T[i])) { const o = T[i++], b = atom(); a = +(o === '==' ? a === b : o === '!=' ? a !== b : o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : a >= b); } return a; };
    const and = () => { let a = cmp(); while (T[i] === '&&') { i++; const b = cmp(); a = a && b ? 1 : 0; } return a; };
    const or = () => { let a = and(); while (T[i] === '||') { i++; const b = and(); a = a || b ? 1 : 0; } return a; };
    try { const v = or(); return i === T.length ? (v ? 1 : 0) : null; } catch (e) { return null; }
  };
  const next = (p) => { const i = s.indexOf('\n#', p); return i < 0 ? -1 : i + 1; };
  for (let h = s[0] === '#' ? 0 : next(0), e; h >= 0; h = next(e)) {
    e = s.indexOf('\n', h); if (e < 0) e = s.length;
    const l = s.slice(h, e), { k, a, T, d } = sfLine.get(l) || sfRead(l); if (!k) continue;
    const t = st[st.length - 1], cut = () => { if (live) out.push(s.slice(from, h)); from = e + 1; };
    if (k === 'define') { if (live) D.set(d[1], d[2] || st.some((x) => x.k === null) ? null : d[3]); }
    else if (k === 'undef') { if (live) { if (st.some((x) => x.k === null)) D.set(a, null); else D.delete(a); } }
    else if (k === 'endif') { st.pop(); if (!t.dead && t.k !== null) { cut(); live = true; } }
    else if (k === 'else' || k === 'elif') {
      if (t.dead || t.k === null) continue; cut(); if (t.k) { live = false; continue; }
      if (k === 'else') live = true; else { t.k = value(T); live = t.k !== 0; if (t.k === null) out.push('#if ' + a + '\n'); }
    } else {
      if (!live) { st.push({ k: 0, dead: true }); continue; }
      const v = k === 'if' ? value(T) : odd.test(a) || D.get(a) === null ? null : D.has(a) === (k === 'ifdef') ? 1 : 0; st.push({ k: v, dead: false }); if (v !== null) { cut(); live = v === 1; }
    }
  }
  if (live) out.push(s.slice(from)); return out.join('');
}
