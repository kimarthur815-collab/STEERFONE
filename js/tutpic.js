// 튜토리얼 그림 (v0.146 사용자 결정 "큰 그림으로 보여 주기"): 왼쪽은 차가 어떻게 되는지, 오른쪽은 무엇을 누르는지 — 같은 박자로 되풀이되는 SVG
// step: 'drive' | 'drift' | 'boost' | 'back' | 'light', dev: 'kb' 키보드 · 'wheel' 핸들 폰 · 'solo' 이 폰(기울이기) · 'wbtn'·'sbtn' 버튼, kind 탈것, color 탈것 색 번호
const RED = '#e0222b', ON = '#23d27a', KEY = '#2b2d35', INK = '#f2f3f5';
// 켜졌다 꺼지는 덮개: ts = [[켜짐, 꺼짐], …] (0~1)
const blink = (ts, dur) => {
  const v = ['0'], t = ['0']; for (const [a, b] of ts) { if (a > 0) { v.push('1'); t.push(a); } else v[0] = '1'; if (b < 1) { v.push('0'); t.push(b); } }
  return `<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="${v.join(';')}" keyTimes="${t.join(';')}"/>`;
};
// 글쇠·단추: 눌리면 초록으로
const key = (x, y, w, h, label, ts, dur, id = '') => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="5" fill="${KEY}" stroke="#555a66" stroke-width="1.5"/><text x="${w / 2}" y="${h / 2}" class="tp-k">${label}</text>`
  + (ts || id ? `<g opacity="0"${id ? ` id="${id}"` : ''}><rect width="${w}" height="${h}" rx="5" fill="${ON}"/><text x="${w / 2}" y="${h / 2}" class="tp-k" fill="#08130c">${label}</text>${ts ? blink(ts, dur) : ''}</g>` : '') + '</g>';
const all = (a) => (a && a.length ? a : null);

// 오른쪽: 조작. P = { gas, brk, left, right, drift, boost } 각각 누르는 때 [[a, b], …], turn: 폰이 도는 각 values/keyTimes
function control(dev, P, dur, turn, boost, live) {
  if (dev === 'kb') {
    const k = (x, y, l, p, id) => key(x, y, 30, 30, l, all(p), dur, id);
    return k(205, 30, 'W', P.gas, live ? 'tpGo' : '') + k(171, 64, 'A', P.left) + k(205, 64, 'S') + k(239, 64, 'D', P.right) + k(278, 64, 'F', P.boost) + (P.back ? key(278, 30, 30, 30, 'R', P.back, dur) : '') + key(171, 104, 137, 28, '스페이스', all(P.drift), dur);
  }
  if (dev === 'wbtn' || dev === 'sbtn') {
    const b = (x, y, w, l, p, id) => key(x, y, w, 38, l, all(p), dur, id); // (실제 폰 화면과 같은 자리)
    return b(164, 84, 30, '◀', P.left) + b(197, 84, 30, '▶', P.right) + `<g class="tp-n">${b(232, 42, 41, '드리프트', P.drift) + b(275, 42, 41, boost, P.boost) + b(232, 84, 41, '브레이크') + b(275, 84, 41, '가속', P.gas, live ? 'tpGo' : '')}${P.back ? key(232, 8, 41, 28, '복귀', P.back, dur) : ''}</g>`;
  }
  // 폰: 가로로 쥔 두 엄지 (왼쪽 브레이크, 오른쪽 가속). 드리프트는 둘 다, 능력은 오른쪽을 톡톡 꾹
  const both = all(P.drift), gas = all(P.gas2 || P.gas), pad = (x, l, ts, id) => `<rect x="${x}" y="-30" width="56" height="60" rx="4" fill="${KEY}"/><g opacity="0"${id ? ` id="${id}"` : ''}><rect x="${x}" y="-30" width="56" height="60" rx="4" fill="${ON}"/><circle cx="${x + 28}" cy="10" r="15" fill="#f1c9a5"/>${ts ? blink(ts, dur) : ''}</g><text x="${x + 28}" y="-17" class="tp-s">${l}</text>`;
  return `<g transform="translate(240 90) scale(.88)"><g>${turn ? `<animateTransform attributeName="transform" type="rotate" dur="${dur}s" repeatCount="indefinite" calcMode="spline" values="${turn.v.join(';')}" keyTimes="${turn.t.join(';')}" keySplines="${turn.v.slice(1).map(() => '.4 0 .6 1').join(';')}"/>` : ''}`
    + `<rect x="-68" y="-38" width="136" height="76" rx="9" fill="#0c0d10" stroke="#8a909c" stroke-width="3"/>${pad(-60, '브레이크', both)}${pad(4, '가속', gas, live ? 'tpGo' : '')}</g>${P.back ? `<g transform="translate(-26 -74)">${key(0, 0, 52, 28, '복귀', P.back, dur)}</g>` : ''}</g>`;
}
// 위에서 본 차 (앞 = 위)
const car = `<rect x="-9" y="-17" width="18" height="34" rx="5" fill="${RED}"/><rect x="-6.5" y="-8" width="13" height="8" rx="2" fill="#10131a"/><rect x="-6" y="7" width="12" height="5" rx="1.5" fill="#10131a"/><rect x="-11" y="13" width="22" height="3" fill="#7d1218"/><rect x="-7" y="-17" width="4" height="3" fill="#fff6d0"/><rect x="3" y="-17" width="4" height="3" fill="#fff6d0"/>`;
const anim = (type, dur, v, t) => `<animateTransform attributeName="transform" type="${type}" dur="${dur}s" repeatCount="indefinite" values="${v.join(';')}" keyTimes="${t.join(';')}"/>`;
const word = (x, y, s, ts, dur, fill = INK, size = 15) => `<text x="${x}" y="${y}" class="tp-w" fill="${fill}" font-size="${size}" opacity="0">${s}${blink(ts, dur)}</text>`;

export function tutPic(step, { dev = 'kb', kind = 'sport', color = 0, boost = '부스트', live = false } = {}) {
  let L = '', R = '', dur = 4;
  if (step === 'drive') { // 길을 따라 왼쪽·오른쪽으로 흔들
    dur = 4; const t = [0, 0.2, 0.45, 0.7, 1];
    L = `<rect x="38" y="0" width="84" height="160" fill="#3a3d45"/><path d="M80 -40V200" stroke="#f2f3f5" stroke-width="3" stroke-dasharray="18 22"><animate attributeName="stroke-dashoffset" dur=".45s" repeatCount="indefinite" values="0;-40"/></path><path d="M41 0V160M119 0V160" stroke="#f2f3f5" stroke-width="2"/>`
      + `<g transform="translate(80 96)"><g>${anim('translate', dur, ['0 0', '-20 0', '0 0', '20 0', '0 0'], t)}<g>${anim('rotate', dur, [-16, 0, 16, 0, -16], t)}${car}</g></g></g>`;
    R = control(dev, { gas: [[0, 1]], left: [[0, 0.2], [0.9, 1]], right: [[0.4, 0.68]] }, dur, { v: [-24, 0, 24, 0, -24], t }, boost);
  } else if (step === 'drift') { // 커브에서 꼬리가 바깥으로 미끄러짐 (v0.160 연습 서킷의 드리프트 커브처럼 왼쪽으로: 오른쪽 그림을 뒤집음)
    dur = 3.6; const path = 'M34 190V96A58 58 0 0 1 92 38H190';
    L = `<path d="${path}" fill="none" stroke="#f2f3f5" stroke-width="58"/><path d="${path}" fill="none" stroke="#3a3d45" stroke-width="54"/>`
      + ['M22 92A70 70 0 0 1 88 26', 'M41 98A51 51 0 0 1 94 47'].map((d) => `<path d="${d}" fill="none" stroke="#0d0e11" stroke-width="4" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" dur="${dur}s" repeatCount="indefinite" values="1;1;0;0;1" keyTimes="0;.3;.72;.99;1"/></path>`).join('')
      + [[24, 78, 0.42], [33, 54, 0.5], [52, 36, 0.58], [74, 26, 0.66]].map(([x, y, t]) => `<circle cx="${x}" cy="${y}" r="4" fill="#d9dce2" opacity="0"><animate attributeName="opacity" dur="${dur}s" repeatCount="indefinite" values="0;0;.75;0;0" keyTimes="0;${t - 0.02};${t};${t + 0.22};1"/><animate attributeName="r" dur="${dur}s" repeatCount="indefinite" values="4;4;15;15" keyTimes="0;${t};${t + 0.22};1"/></circle>`).join('')
      + `<g><animateMotion dur="${dur}s" repeatCount="indefinite" path="${path}" keyPoints="0;.3;.74;1" keyTimes="0;.3;.74;1" calcMode="linear" rotate="auto"/><g transform="rotate(90)"><g>${anim('rotate', dur, [0, 0, 42, 46, 0, 0], [0, 0.28, 0.46, 0.64, 0.8, 1])}${car}</g></g></g>`;
    L = `<g transform="translate(160 0) scale(-1 1)">${L}</g>`;
    const D = [[0.3, 0.72]]; R = control(dev, { gas: [[0, 1]], left: [[0.26, 0.74]], drift: D }, dur, { v: [0, 0, -32, -32, 0, 0], t: [0, 0.2, 0.32, 0.7, 0.84, 1] }, boost) + word(240, 13, '꺾으면서 같이!', D, dur, ON, 14);
  } else if (step === 'boost') { // 능력: 스포츠카는 불꽃, 나머지는 그 탈것 그림
    dur = 3; const tap = dev === 'wheel' || dev === 'solo', hold = kind === 'sport' || kind === 'bike', on = tap ? [[0.2, 0.27], [0.34, hold ? 0.9 : 0.42]] : [[0.3, hold ? 0.9 : 0.42]], a = on[on.length - 1][0] + 0.03;
    const img = (extra) => `<g transform="translate(80 84)"><g>${extra}<image href="img/vehicles/${kind}-${color}.webp" x="-62" y="-42" width="124" height="84"/></g></g>`;
    L = `<g stroke="#5c6270" stroke-width="3">${[18, 44, 116, 142].map((x, i) => `<path d="M${x} -30V190" stroke-dasharray="26 34"><animate attributeName="stroke-dashoffset" dur="${(0.5 + i * 0.07).toFixed(2)}s" repeatCount="indefinite" values="0;-60"/></path>`).join('')}</g>`;
    if (kind === 'sport') L += `<g transform="translate(80 92)"><g>${anim('translate', dur, ['0 14', '0 14', '0 -26', '0 -26', '0 14'], [0, a, a + 0.2, 0.9, 1])}<g transform="scale(1.5)"><g opacity="0"><path d="M-6 16L-3 42L0 18L3 42L6 16Z" fill="#ffb02e"/><path d="M-3 16L0 32L3 16Z" fill="#fff3c4"/>${blink([[a, 0.9]], dur)}</g>${car}</g></g></g>`;
    else if (kind === 'bike') L += img(anim('rotate', dur, ['0 -34 30', '0 -34 30', '-26 -34 30', '-26 -34 30', '0 -34 30'], [0, a, a + 0.1, 0.9, 1]));
    else if (kind === 'rc') L += img(anim('scale', dur, [0.45, 0.45, 1.25, 1.25, 0.45], [0, a, a + 0.12, 0.92, 1]));
    else if (kind === 'classic') L += img(anim('rotate', dur, [0, 0, -10, 10, 0, 0], [0, a, a + 0.08, a + 0.16, a + 0.24, 1])) + `<circle cx="80" cy="84" r="60" fill="none" stroke="${ON}" stroke-width="4" opacity="0">${blink([[a, a + 0.35]], dur)}</circle>`;
    else L += `<ellipse cx="80" cy="132" rx="46" ry="7" fill="#000" opacity=".4"/>` + img(anim('translate', dur, ['0 0', '0 0', '0 -34', kind === 'sled' ? '0 -34' : '0 0', '0 0'], [0, a, a + 0.2, kind === 'sled' ? 0.82 : a + 0.4, 1]));
    R = control(dev, { gas: [], gas2: on, boost: on }, dur, null, boost) + (tap ? word(240, 24, '톡', [on[0]], dur, ON, 20) + word(240, 24, hold ? '톡, 꾹!' : '톡톡!', [on[1]], dur, ON, 20) : '');
  } else if (step === 'back') { // 복귀: 벽에 막힘 → 누르면 도로 가운데로 (v0.160)
    dur = 3.2; const on = [[0.42, 0.56]];
    L = `<rect x="30" y="0" width="72" height="160" fill="#3a3d45"/><path d="M66 -40V200" stroke="#f2f3f5" stroke-width="3" stroke-dasharray="18 22"/><path d="M33 0V160M99 0V160" stroke="#f2f3f5" stroke-width="2"/><rect x="140" y="0" width="12" height="160" fill="#b9bdc5"/><path d="M140 0V160" stroke="${RED}" stroke-width="5" stroke-dasharray="14 14"/>`
      + `<g transform="translate(122 84) rotate(82)"><g>${car}<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="1;0" keyTimes="0;.56"/></g></g><g transform="translate(66 84)"><g opacity="0">${car}${blink([[0.6, 1]], dur)}</g></g>`
      + word(122, 34, '쿵', [[0.02, 0.4]], dur, '#ffcf1a', 18);
    R = control(dev, { gas: [], back: on }, dur, null, boost);
  } else { // 출발 신호: 보기 = 되풀이 그림 / live = 진짜 신호를 그대로 비춤 (tutPicLight)
    dur = 5; const go = [[0.7, 0.96]], lamp = (i) => `<rect x="${8 + i * 29}" y="34" width="26" height="60" rx="4" fill="#15161a" stroke="#4a4e58"/><circle cx="${21 + i * 29}" cy="50" r="9" fill="#33363e"/><circle cx="${21 + i * 29}" cy="77" r="9" fill="#33363e"/><g fill="#ff2a22"${live ? ` id="tpL${i}"` : ''} opacity="0"><circle cx="${21 + i * 29}" cy="50" r="9"/><circle cx="${21 + i * 29}" cy="77" r="9"/>${live ? '' : blink([[0.04 + i * 0.11, 0.68]], dur)}</g>`;
    L = [0, 1, 2, 3, 4].map(lamp).join('') + (live ? `<text id="tpWord" x="80" y="126" class="tp-w" font-size="19"></text>` : word(80, 126, '기다려요…', [[0, 0.68]], dur, '#ffcf1a', 19) + word(80, 126, '꺼졌다! 누르기', [[0.68, 0.98]], dur, ON, 19));
    R = control(dev, { gas: live ? null : go, gas2: live ? null : go }, dur, null, boost, live);
  }
  return `<svg viewBox="0 0 320 160" aria-hidden="true"><defs><clipPath id="tpC"><rect width="160" height="160"/></clipPath></defs><g clip-path="url(#tpC)"><rect width="160" height="160" fill="${step === 'light' ? '#22252c' : '#2c4a33'}"/>${step === 'boost' ? '<rect width="160" height="160" fill="#22252c"/>' : ''}${L}</g>${R}</svg>`;
}
// 진짜 신호 비추기: n 켜진 불 수, go 꺼졌나, wait 아직 아님
export function tutPicLight(root, n, go) {
  const s = `${n}|${go}`; if (root._tp === s) return; root._tp = s;
  for (let i = 0; i < 5; i++) { const e = root.querySelector(`#tpL${i}`); if (e) e.setAttribute('opacity', i < n ? 1 : 0); }
  const w = root.querySelector('#tpWord'), g = root.querySelector('#tpGo'); if (w) { w.textContent = go ? '지금 누르기!' : '기다려요…'; w.setAttribute('fill', go ? ON : '#ffcf1a'); } if (g) g.setAttribute('opacity', go ? 1 : 0);
}
