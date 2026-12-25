// 튜토리얼 그림 (v0.146 사용자 결정 "큰 그림으로 보여 주기"): 왼쪽은 차가 어떻게 되는지, 오른쪽은 무엇을 누르는지 — 같은 박자로 되풀이되는 SVG
// step: 'drive' | 'drift' | 'boost' | 'back' | 'light', dev: 'kb' 키보드 · 'pad' 게임패드 · 'wheel' 핸들 폰 · 'solo' 이 폰(기울이기) · 'wbtn'·'sbtn' 버튼, kind 탈것, color 탈것 색 번호
import { ko } from './ko.js';
import { asset } from './assets.js';
import { SCORE } from './score.js';
const RED = '#d8222b', ON = '#ffc400', KEY = '#26282c', INK = '#f2f3f5'; // (v0.170 새 화면: 누르는 건 노랑, 글쇠는 흰색)
// 켜졌다 꺼지는 덮개: ts = [[켜짐, 꺼짐], …] (0~1)
const blink = (ts, dur) => {
  const v = ['0'], t = ['0']; for (const [a, b] of ts) { if (a > 0) { v.push('1'); t.push(a); } else v[0] = '1'; if (b < 1) { v.push('0'); t.push(b); } }
  return `<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="${v.join(';')}" keyTimes="${t.join(';')}"/>`;
};
// 글쇠(네모)·폰 단추(동그라미, rx): 눌리면 노랗게
const key = (x, y, w, h, label, ts, dur, id = '', rx = 0) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${rx}" ${rx ? 'fill="#0d0d0d" fill-opacity=".5" stroke="#fff" stroke-opacity=".7" stroke-width="1.4"' : 'fill="#fff"'}/><text x="${w / 2}" y="${h / 2}" class="tp-k${rx ? '' : ' tp-d'}">${label}</text>`
  + (ts || id ? `<g opacity="0"${id ? ` id="${id}"` : ''}><rect width="${w}" height="${h}" rx="${rx}" fill="${ON}"/><text x="${w / 2}" y="${h / 2}" class="tp-k tp-d">${label}</text>${ts ? blink(ts, dur) : ''}</g>` : '') + '</g>';
const all = (a) => (a && a.length ? a : null);

// 오른쪽: 조작. P = { gas, brk, left, right, drift, boost } 각각 누르는 때 [[a, b], …], turn: 폰이 도는 각 values/keyTimes
function control(dev, P, dur, turn, boost, live, PL) {
  if (dev === 'pad') { // (v0.240 게임패드) 위: LT·RT, 왼쪽: 스틱(꺾는 만큼 움직임)과 십자키 ↑, 오른쪽: 단추 넷
    const b = (x, y, l, p) => key(x, y, 27, 27, l, all(p), dur, '', 13.5), at = (ts, t) => (ts || []).some(([q, z]) => t >= q && t < z), T = Array.from({ length: 21 }, (_, i) => i / 20);
    const m = P.left || P.right ? T.map((t) => `${at(P.left, t) ? -9 : at(P.right, t) ? 9 : 0} 0`) : null; // 스틱이 기우는 쪽
    return `<rect x="168" y="46" width="146" height="106" rx="34" fill="#17181b" stroke="#8a909c" stroke-width="2"/>`
      + key(178, 20, 46, 21, PL.lt, null, dur) + key(258, 20, 46, 21, PL.rt, live ? null : all(P.gas), dur, live ? 'tpGo' : '')
      + `<circle cx="204" cy="84" r="20" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/><g transform="translate(204 84)"><g>${m ? anim('translate', dur, m, T) : ''}<circle r="11" fill="${m ? ON : '#fff'}"/></g></g>`
      + key(224, 112, 22, 22, '↑', all(P.back), dur) + b(265, 53, PL.y) + b(241, 77, PL.x, P.boost) + b(289 - 3, 77, PL.b) + b(265, 101, PL.a, P.drift);
  }
  if (dev === 'kb') {
    const k = (x, y, l, p, id) => key(x, y, 30, 30, l, all(p), dur, id);
    return k(205, 30, 'W', P.gas, live ? 'tpGo' : '') + k(171, 64, 'A', P.left) + k(205, 64, 'S') + k(239, 64, 'D', P.right) + k(278, 64, 'F', P.boost) + (P.back ? key(278, 30, 30, 30, 'R', P.back, dur) : '') + key(171, 104, 137, 28, ko('스페이스'), all(P.drift), dur);
  }
  if (dev === 'wbtn' || dev === 'sbtn') {
    if (dev === 'sbtn') return ''; // (v0.170 이 폰의 단추는 화면에 진짜로 있으니 그것이 노랗게 깜빡임 — css body[data-step])
    const b = (x, y, d, l, p, id) => key(x, y, d, d, l, all(p), dur, id, d / 2); // (실제 폰 화면과 같은 자리)
    return b(164, 92, 31, '◀', P.left) + b(198, 92, 31, '▶', P.right) + `<g class="tp-n">${b(236, 53, 37, ko('드리프트'), P.drift) + b(277, 45, 37, boost, P.boost) + b(234, 94, 38, ko('브레이크')) + b(274, 86, 44, ko('가속'), P.gas, live ? 'tpGo' : '')}${P.back ? key(168, 34, 34, 34, ko('복귀'), P.back, dur, '', 17) : ''}</g>`;
  }
  // 폰: 가로로 쥔 두 엄지 (왼쪽 브레이크, 오른쪽 가속). 드리프트는 둘 다, 능력은 오른쪽을 톡톡 꾹
  const both = all(P.drift), gas = all(P.gas2 || P.gas), pad = (x, l, ts, id) => `<rect x="${x}" y="-30" width="56" height="60" rx="2" fill="${KEY}"/><g opacity="0"${id ? ` id="${id}"` : ''}><rect x="${x}" y="-30" width="56" height="60" rx="2" fill="${ON}"/><circle cx="${x + 28}" cy="10" r="15" fill="#f1c9a5"/>${ts ? blink(ts, dur) : ''}</g><text x="${x + 28}" y="-17" class="tp-s">${l}</text>`;
  return `<g transform="translate(240 90) scale(.88)"><g>${turn ? `<animateTransform attributeName="transform" type="rotate" dur="${dur}s" repeatCount="indefinite" calcMode="spline" values="${turn.v.join(';')}" keyTimes="${turn.t.join(';')}" keySplines="${turn.v.slice(1).map(() => '.4 0 .6 1').join(';')}"/>` : ''}`
    + `<rect x="-68" y="-38" width="136" height="76" rx="9" fill="#0c0d10" stroke="#8a909c" stroke-width="3"/>${pad(-60, ko('브레이크'), both)}${pad(4, ko('가속'), gas, live ? 'tpGo' : '')}</g>${P.back ? `<g transform="translate(-26 -74)">${key(0, 0, 52, 28, ko('복귀'), P.back, dur)}</g>` : ''}</g>`;
}
// 위에서 본 차 (앞 = 위)
const car = `<rect x="-9" y="-17" width="18" height="34" rx="5" fill="${RED}"/><rect x="-6.5" y="-8" width="13" height="8" rx="2" fill="#10131a"/><rect x="-6" y="7" width="12" height="5" rx="1.5" fill="#10131a"/><rect x="-11" y="13" width="22" height="3" fill="#7d1218"/><rect x="-7" y="-17" width="4" height="3" fill="#fff6d0"/><rect x="3" y="-17" width="4" height="3" fill="#fff6d0"/>`;
const anim = (type, dur, v, t) => `<animateTransform attributeName="transform" type="${type}" dur="${dur}s" repeatCount="indefinite" values="${v.join(';')}" keyTimes="${t.join(';')}"/>`;
const word = (x, y, s, ts, dur, fill = INK, size = 15) => `<text x="${x}" y="${y}" class="tp-w" fill="${fill}" font-size="${size}" opacity="0">${s}${blink(ts, dur)}</text>`;

export function tutPic(step, { dev = 'kb', kind = 'sport', color = 0, boost = ko('부스트'), live = false, pad = null } = {}) {
  let L = '', R = '', dur = 4;
  if (step === 'drive') { // 길을 따라 왼쪽·오른쪽으로 흔들
    dur = 4; const t = [0, 0.2, 0.45, 0.7, 1];
    L = `<rect x="38" y="0" width="84" height="160" fill="#3a3d45"/><path d="M80 -40V200" stroke="#f2f3f5" stroke-width="3" stroke-dasharray="18 22"><animate attributeName="stroke-dashoffset" dur=".45s" repeatCount="indefinite" values="0;-40"/></path><path d="M41 0V160M119 0V160" stroke="#f2f3f5" stroke-width="2"/>`
      + `<g transform="translate(80 96)"><g>${anim('translate', dur, ['0 0', '-20 0', '0 0', '20 0', '0 0'], t)}<g>${anim('rotate', dur, [-16, 0, 16, 0, -16], t)}${car}</g></g></g>`;
    R = control(dev, { gas: [[0, 1]], left: [[0, 0.2], [0.9, 1]], right: [[0.4, 0.68]] }, dur, { v: [-24, 0, 24, 0, -24], t }, boost, false, pad);
  } else if (step === 'drift') { // 커브에서 꼬리가 바깥으로 미끄러짐 (v0.160 연습 서킷의 드리프트 커브처럼 왼쪽으로: 오른쪽 그림을 뒤집음)
    dur = 3.6; const path = 'M34 190V96A58 58 0 0 1 92 38H190';
    L = `<path d="${path}" fill="none" stroke="#f2f3f5" stroke-width="58"/><path d="${path}" fill="none" stroke="#3a3d45" stroke-width="54"/>`
      + ['M22 92A70 70 0 0 1 88 26', 'M41 98A51 51 0 0 1 94 47'].map((d) => `<path d="${d}" fill="none" stroke="#0d0e11" stroke-width="4" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" dur="${dur}s" repeatCount="indefinite" values="1;1;0;0;1" keyTimes="0;.3;.72;.99;1"/></path>`).join('')
      + [[24, 78, 0.42], [33, 54, 0.5], [52, 36, 0.58], [74, 26, 0.66]].map(([x, y, t]) => `<circle cx="${x}" cy="${y}" r="4" fill="#d9dce2" opacity="0"><animate attributeName="opacity" dur="${dur}s" repeatCount="indefinite" values="0;0;.75;0;0" keyTimes="0;${t - 0.02};${t};${t + 0.22};1"/><animate attributeName="r" dur="${dur}s" repeatCount="indefinite" values="4;4;15;15" keyTimes="0;${t};${t + 0.22};1"/></circle>`).join('')
      + `<g><animateMotion dur="${dur}s" repeatCount="indefinite" path="${path}" keyPoints="0;.3;.74;1" keyTimes="0;.3;.74;1" calcMode="linear" rotate="auto"/><g transform="rotate(90)"><g>${anim('rotate', dur, [0, 0, 42, 46, 0, 0], [0, 0.28, 0.46, 0.64, 0.8, 1])}${car}</g></g></g>`;
    L = `<g transform="translate(160 0) scale(-1 1)">${L}</g>`;
    const D = [[0.3, 0.72]]; R = control(dev, { gas: [[0, 1]], left: [[0.26, 0.74]], drift: D }, dur, { v: [0, 0, -32, -32, 0, 0], t: [0, 0.2, 0.32, 0.7, 0.84, 1] }, boost, false, pad) + (dev === 'sbtn' ? '' : word(240, 13, ko('꺾으면서 같이!'), D, dur, ON, 14));
  } else if (step === 'boost') { // 능력: 스포츠카는 불꽃, 나머지는 그 탈것 그림
    dur = 3; const tap = dev === 'wheel' || dev === 'solo', hold = kind === 'sport' || kind === 'bike', on = tap ? [[0.2, 0.27], [0.34, hold ? 0.9 : 0.42]] : [[0.3, hold ? 0.9 : 0.42]], a = on[on.length - 1][0] + 0.03;
    const img = (extra) => `<g transform="translate(80 84)"><g>${extra}<image href="${asset(`img/vehicles/${kind}-${color}.webp`)}" x="-62" y="-42" width="124" height="84"/></g></g>`;
    L = `<g stroke="#5c6270" stroke-width="3">${[18, 44, 116, 142].map((x, i) => `<path d="M${x} -30V190" stroke-dasharray="26 34"><animate attributeName="stroke-dashoffset" dur="${(0.5 + i * 0.07).toFixed(2)}s" repeatCount="indefinite" values="0;-60"/></path>`).join('')}</g>`;
    if (kind === 'sport') L += `<g transform="translate(80 92)"><g>${anim('translate', dur, ['0 14', '0 14', '0 -26', '0 -26', '0 14'], [0, a, a + 0.2, 0.9, 1])}<g transform="scale(1.5)"><g opacity="0"><path d="M-6 16L-3 42L0 18L3 42L6 16Z" fill="#ffb02e"/><path d="M-3 16L0 32L3 16Z" fill="#fff3c4"/>${blink([[a, 0.9]], dur)}</g>${car}</g></g></g>`;
    else if (kind === 'bike') L += img(anim('rotate', dur, ['0 -34 30', '0 -34 30', '-26 -34 30', '-26 -34 30', '0 -34 30'], [0, a, a + 0.1, 0.9, 1]));
    else if (kind === 'bit') { // (v0.163) 흩어졌다 앞에 다시: 차가 사라지는 동안 네모들이 위로 흘러감
      const q = [[-34, 0, '#ff4fb4'], [-12, 10, '#37c6ff'], [14, -6, '#f3f1e4'], [32, 8, '#ff4fb4'], [-24, 26, '#f3f1e4'], [4, 24, '#37c6ff'], [26, 30, '#e8232f']];
      L += `<g>${anim('translate', dur, ['0 22', '0 22', '0 -34', '0 -34', '0 22'], [0, a, a + 0.13, 0.93, 1])}<g>${img('')}<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="1;0;1" keyTimes="0;${a.toFixed(3)};${(a + 0.12).toFixed(3)}"/></g></g>`
        + q.map(([x, y, c], i) => `<g opacity="0" transform="translate(${80 + x} ${100 + y})"><g>${anim('translate', dur, ['0 0', '0 0', '0 -56', '0 -56'], [0, a, a + 0.1 + i * 0.006, 1])}<rect width="9" height="9" fill="${c}"/></g>${blink([[a, a + 0.12 + i * 0.006]], dur)}</g>`).join('');
    } else if (kind === 'rc') L += img(anim('scale', dur, [0.45, 0.45, 1.25, 1.25, 0.45], [0, a, a + 0.12, 0.92, 1]));
    else if (kind === 'classic') L += img(anim('rotate', dur, [0, 0, -10, 10, 0, 0], [0, a, a + 0.08, a + 0.16, a + 0.24, 1])) + `<circle cx="80" cy="84" r="60" fill="none" stroke="${ON}" stroke-width="4" opacity="0">${blink([[a, a + 0.35]], dur)}</circle>`;
    else L += `<ellipse cx="80" cy="132" rx="46" ry="7" fill="#000" opacity=".4"/>` + img(anim('translate', dur, ['0 0', '0 0', '0 -34', kind === 'sled' ? '0 -34' : '0 0', '0 0'], [0, a, a + 0.2, kind === 'sled' ? 0.82 : a + 0.4, 1]));
    R = control(dev, { gas: [], gas2: on, boost: on }, dur, null, boost, false, pad) + (tap ? word(240, 24, ko('톡'), [on[0]], dur, ON, 20) + word(240, 24, hold ? ko('톡, 꾹!') : ko('톡톡!'), [on[1]], dur, ON, 20) : '');
  } else if (step === 'back') { // 복귀: 벽에 막힘 → 누르면 도로 가운데로 (v0.160)
    dur = 3.2; const on = [[0.42, 0.56]];
    L = `<rect x="30" y="0" width="72" height="160" fill="#3a3d45"/><path d="M66 -40V200" stroke="#f2f3f5" stroke-width="3" stroke-dasharray="18 22"/><path d="M33 0V160M99 0V160" stroke="#f2f3f5" stroke-width="2"/><rect x="140" y="0" width="12" height="160" fill="#b9bdc5"/><path d="M140 0V160" stroke="${RED}" stroke-width="5" stroke-dasharray="14 14"/>`
      + `<g transform="translate(122 84) rotate(82)"><g>${car}<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="1;0" keyTimes="0;.56"/></g></g><g transform="translate(66 84)"><g opacity="0">${car}${blink([[0.6, 1]], dur)}</g></g>`
      + word(122, 34, ko('쿵'), [[0.02, 0.4]], dur, '#ffcf1a', 18);
    R = control(dev, { gas: [], back: on }, dur, null, boost, false, pad);
  } else { // 출발 신호: 보기 = 되풀이 그림 / live = 진짜 신호를 그대로 비춤 (tutPicLight)
    dur = 5; const go = [[0.7, 0.96]], lamp = (i) => `<rect x="${8 + i * 29}" y="34" width="26" height="60" rx="4" fill="#15161a" stroke="#4a4e58"/><circle cx="${21 + i * 29}" cy="50" r="9" fill="#33363e"/><circle cx="${21 + i * 29}" cy="77" r="9" fill="#33363e"/><g fill="#ff2a22"${live ? ` id="tpL${i}"` : ''} opacity="0"><circle cx="${21 + i * 29}" cy="50" r="9"/><circle cx="${21 + i * 29}" cy="77" r="9"/>${live ? '' : blink([[0.04 + i * 0.11, 0.68]], dur)}</g>`;
    L = [0, 1, 2, 3, 4].map(lamp).join('') + (live ? `<text id="tpWord" x="80" y="126" class="tp-w" font-size="19"></text>` : word(80, 126, ko('기다려요…'), [[0, 0.68]], dur, '#ffcf1a', 19) + word(80, 126, ko('꺼졌다! 누르기'), [[0.68, 0.98]], dur, ON, 19));
    R = control(dev, { gas: live ? null : go, gas2: live ? null : go }, dur, null, boost, live, pad);
  }
  return `<svg viewBox="0 0 ${dev === 'sbtn' ? 160 : 320} 160" aria-hidden="true"><defs><clipPath id="tpC"><rect width="160" height="160"/></clipPath></defs><g clip-path="url(#tpC)"><rect width="160" height="160" fill="${step === 'light' ? '#22252c' : '#2c4a33'}"/>${step === 'boost' ? '<rect width="160" height="160" fill="#22252c"/>' : ''}${L}</g>${R}</svg>`;
}
// (v0.161 사용자 결정 '시작 누르면 그림 카드 한 번') 그랑프리·서바이벌 설명 그림. kind·color: 내 탈것, maps: 맵 id들 (그랑프리에서 도는 차례), n: 맵 수
const CUP = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 -11H9V-4A9 9 0 0 1 2 4V8H6V11H-6V8H-2V4A9 9 0 0 1 -9 -4Z" fill="#ffcf1a"/><path d="M-9 -8H-13A5 5 0 0 0 -8 0M9 -8H13A5 5 0 0 1 8 0" fill="none" stroke="#ffcf1a" stroke-width="2"/></g>`;
const veh = (kind, color, w, h) => `<image href="${asset(`img/vehicles/${kind}-${color}.webp`)}" x="${-w / 2}" y="${-h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax meet"/>`;
export function rulePic(rule, { kind = 'sport', color = 0, maps = [], n = 3 } = {}) {
  const dur = 6.4; let s = '';
  if (rule === 'gp') { // 맵마다 등수 점수를 받아 합계에 쌓임
    const w = n === 2 ? 112 : 92, gap = n === 2 ? 20 : 10, x0 = (320 - (w * n + gap * (n - 1))) / 2, h = 54, pts = n === 2 ? [10, 8] : [10, 6, 8], pos = { 10: 1, 8: 2, 6: 3 }, W = 0.78 / n; let sum = 0; const cx = (i) => x0 + i * (w + gap) + w / 2;
    for (let i = 0; i < n; i++) {
      const a = 0.02 + i * W, b = a + W, m = maps[i % Math.max(1, maps.length)]; sum += pts[i];
      s += `<g transform="translate(${cx(i) - w / 2} 10)"><clipPath id="rlC${i}"><rect width="${w}" height="${h}"/></clipPath><g clip-path="url(#rlC${i})"><image href="${asset(`img/maps/${m}.jpg`)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/><rect width="${w}" height="${h}" fill="#0b0c0f" opacity=".62"><animate attributeName="opacity" dur="${dur}s" repeatCount="indefinite" calcMode="discrete" values=".62;.08;.62" keyTimes="0;${a};${b > 0.97 ? 0.97 : b}"/></rect></g>`
        + `<rect width="${w}" height="${h}" fill="none" stroke="${ON}" stroke-width="3" opacity="0">${blink([[a, b]], dur)}</rect><text x="6" y="12" class="tp-k" style="text-anchor:start">${ko`맵 ${i + 1}`}</text></g>`
        + word(cx(i), 78, ko`${pos[pts[i]]}등 +${pts[i]}점`, [[a + W * 0.55, 0.98]], dur, ON, 14)
        + word(150, 128, ko`합계 ${sum}점`, [[a + W * 0.55, i < n - 1 ? b + W * 0.55 : 0.98]], dur, INK, 22);
    }
    const k = [0], p = [`${cx(0) - w} 62`]; for (let i = 0; i < n; i++) { const a = 0.02 + i * W; k.push(a, a + W * 0.4, a + W * 0.98); p.push(`${cx(i) - w * 0.9} 62`, `${cx(i)} 62`, `${cx(i)} 62`); } k.push(1); p.push(`${cx(n - 1)} 62`);
    s += `<g>${anim('translate', dur, p, k.map((x) => +x.toFixed(3)))}${veh(kind, color, 58, 40)}</g><path d="M18 98H302" stroke="#3a3d45" stroke-width="2"/>`
      + `<g opacity="0">${CUP(76, 128, 1.3)}${blink([[0.84, 0.98]], dur)}</g>` + word(252, 129, ko('가장 높으면 우승'), [[0.84, 0.98]], dur, '#ffcf1a', 13);
  } else if (rule === 'race') { // 기본 (v0.208): 늦게 들어와도 기술 점수를 더해 이김
    const [p1, p2] = SCORE.pos, add = p1 - p2 + 30, foe = kind === 'classic' ? ['sport', 3] : ['classic', 3], row = (y, k, c, t) => `<g transform="translate(0 ${y})"><g>${anim('translate', dur, ['-60 0', '-60 0', '52 0', '52 0'], [0, 0.02, t, 1])}${veh(k, c, 68, 44)}</g></g>`;
    s = `<path d="M0 66H320M0 136H320" stroke="#3a3d45" stroke-width="2"/><path d="M98 10V140" stroke="#f2f3f5" stroke-width="5" stroke-dasharray="6 6"/>` + row(62, ...foe, 0.14) + row(132, kind, color, 0.24)
      + word(168, 40, ko`${1}등 +${p1}점`, [[0.16, 0.98]], dur, INK, 14) + word(168, 98, ko`${2}등 +${p2}점`, [[0.26, 0.98]], dur, INK, 14) + word(168, 121, `${ko('드리프트')} +${add}`, [[0.44, 0.98]], dur, ON, 14)
      + word(270, 40, ko`합계 ${p1}점`, [[0.62, 0.98]], dur, INK, 15) + word(270, 98, ko`합계 ${p2 + add}점`, [[0.62, 0.98]], dur, ON, 15) + word(270, 121, ko('가장 높으면 우승'), [[0.76, 0.98]], dur, '#ffcf1a', 11);
  } else { // 서바이벌: 한 바퀴마다 맨 뒤가 펑
    const K = [['classic', 3], ['horse', 2], ['bike', 1]].filter(([q]) => q !== kind), list = [[kind, color], ...K, ['rc', 5]].slice(0, 4), at = [262, 188, 116, 46], T = [0.72, 0.48, 0.24];
    s = `<rect x="-160" y="44" width="640" height="72" fill="#3a3d45"/><path d="M-160 46H480M-160 114H480" stroke="#f2f3f5" stroke-width="2"/><path d="M-200 80H520" stroke="#f2f3f5" stroke-width="2.5" stroke-dasharray="22 18" opacity=".7"><animate attributeName="stroke-dashoffset" dur=".4s" repeatCount="indefinite" values="0;40"/></path>`;
    for (let i = 3; i >= 0; i--) {
      const [q, c] = list[i], t = i ? T[i - 1] : 1, tall = q === 'horse' || q === 'bike' || q === 'runner';
      s += `<g transform="translate(${at[i]} 104)"><g>${anim('translate', 0.5 + i * 0.07, ['0 0', '0 -2', '0 0'], [0, 0.5, 1])}<g>${veh(q, c, tall ? 50 : 68, tall ? 52 : 44)}${i ? `<animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="1;0" keyTimes="0;${t}"/>` : ''}</g></g></g>`;
      if (i) s += `<g transform="translate(${at[i]} 84)"><g opacity="0"><path d="M0 -34L8 -13L28 -22L17 -3L36 8L13 10L12 32L-2 14L-20 27L-14 7L-36 4L-17 -6L-26 -25L-8 -14Z" fill="#ff8a1e"/><path d="M0 -20L5 -8L17 -13L10 -2L21 5L8 6L7 19L-1 8L-12 16L-8 4L-21 2L-10 -4L-15 -15L-5 -8Z" fill="#ffe08a"/>${blink([[t - 0.005, t + 0.07]], dur)}</g></g>`
        + word(160, 22, ko`${4 - i}바퀴 끝, 꼴찌 탈락!`, [[t - 0.02, t + 0.14]], dur, '#ff8a1e', 16);
      else s += `<g transform="translate(${at[0]} 34)"><g opacity="0">${CUP(0, 0, 1)}${blink([[0.88, 0.99]], dur)}</g></g>` + word(130, 22, ko('끝까지 남으면 우승!'), [[0.88, 0.99]], dur, '#ffcf1a', 17);
    }
    s += [1, 2, 3].map((i) => word(160, 136, ko`${i}바퀴째`, [[[0, 0.24, 0.48][i - 1] + 0.001, [0.24, 0.48, 0.72][i - 1]]], dur, '#a3a8b0', 13)).join('');
  }
  return `<svg viewBox="0 0 320 150" aria-hidden="true"><rect x="-160" width="640" height="150" fill="#17181b"/>${s}</svg>`;
}
// 진짜 신호 비추기: n 켜진 불 수, go 꺼졌나, wait 아직 아님
export function tutPicLight(root, n, go) {
  const s = `${n}|${go}`; if (root._tp === s) return; root._tp = s;
  for (let i = 0; i < 5; i++) { const e = root.querySelector(`#tpL${i}`); if (e) e.setAttribute('opacity', i < n ? 1 : 0); }
  const w = root.querySelector('#tpWord'), g = root.querySelector('#tpGo'); if (w) { w.textContent = go ? ko('지금 누르기!') : ko('기다려요…'); w.setAttribute('fill', go ? ON : '#ffcf1a'); } if (g) g.setAttribute('opacity', go ? 1 : 0);
}

// (v0.175 사용자 "조작법 처음 바꾸면 간단한 설명 나오게좀") 조작법 그림: k 'btn' 화면 단추 · 'tilt' 기울이기 · 'manual' 수동 변속 (kb 키보드로 하는 중).
//   글 세 줄과 같은 차례로: 꺾기 → 가속·브레이크 → 드리프트 (수동은 올리기 → 내리기)
export function ctrlPic(k, { kb = false, keys = ['E', 'Q'], boost = ko('부스트') } = {}) {
  const dur = 7.5, frame = (w, h) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="15" fill="#0c0d10" stroke="#8a909c" stroke-width="3"/>`;
  const turn = (v, t) => `<animateTransform attributeName="transform" type="rotate" dur="${dur}s" repeatCount="indefinite" calcMode="spline" values="${v.join(';')}" keyTimes="${t.join(';')}" keySplines="${v.slice(1).map(() => '.4 0 .6 1').join(';')}"/>`;
  const drive = (v, t, x = 0, y = 0) => `<g transform="translate(${x} ${y})"><g>${turn(v, t)}${car}</g></g>`; // 위에서 본 차가 누른 쪽으로 꺾임
  let s = '';
  if (k === 'btn') {
    const b = (x, y, r, l, p) => key(x - r, y - r, r * 2, r * 2, l, p, dur, '', r), L = [[0.03, 0.15]], R = [[0.19, 0.31]], G = [[0.36, 0.47]], B = [[0.5, 0.61]], D = [[0.68, 0.96]];
    s = `<g transform="translate(160 78)">${frame(286, 132)}${drive([0, -24, 0, 24, 0, 0, 34, 34, 0], [0, 0.07, 0.16, 0.25, 0.33, 0.68, 0.76, 0.93, 1], -2, -24)}<g class="tp-n">`
      + b(-104, 22, 21, '◀', L) + b(-58, 22, 21, '▶', [...R, ...D]) + b(110, 34, 25, ko('가속'), [...G, ...D]) + b(59, 38, 22, ko('브레이크'), B) + b(67, -9, 21, ko('드리프트'), D) + b(113, -17, 20, boost) + '</g></g>';
  } else if (k === 'tilt') {
    const half = (x, l, ts) => `<rect x="${x}" y="-54" width="112" height="108" fill="${KEY}"/><g opacity="0"><rect x="${x}" y="-54" width="112" height="108" fill="${ON}"/>${blink(ts, dur)}</g><text x="${x + 56}" y="38" class="tp-s">${l}</text><g opacity="0"><text x="${x + 56}" y="38" class="tp-s" style="fill:#0d0d0d">${l}</text>${blink(ts, dur)}</g>`;
    const G = [[0.42, 0.53]], B = [[0.56, 0.66]], D = [[0.72, 0.96]];
    s = `<g transform="translate(160 75) scale(.78)"><g>${turn([0, -16, 0, 16, 0, 0, 16, 16, 0], [0, 0.09, 0.19, 0.29, 0.38, 0.7, 0.78, 0.92, 1])}${frame(246, 124)}${half(-114, ko('브레이크'), [...B, ...D])}${half(2, ko('가속'), [...G, ...D])}</g>`
      + `${drive([0, -24, 0, 24, 0, 0, 40, 40, 0], [0, 0.09, 0.19, 0.29, 0.38, 0.7, 0.78, 0.92, 1], 0, -14)}</g>`;
  } else { // 수동: 막대가 다 차면 올리기, 느려지면 내리기
    const U = [[0.2, 0.26], [0.46, 0.52]], Dn = [[0.8, 0.86]], g = (n, ts) => `<text x="92" y="66" class="tp-w" fill="${INK}" font-size="70" opacity="0" style="font-family:var(--fn)">${n}${blink(ts, dur)}</text>`;
    const w = [0, 150, 70, 150, 60, 60, 24, 96, 96], t = [0, 0.2, 0.26, 0.46, 0.52, 0.66, 0.8, 0.86, 1];
    s = g(1, [[0, 0.24]]) + g(2, [[0.24, 0.5], [0.84, 1]]) + g(3, [[0.5, 0.84]])
      + `<rect x="18" y="116" width="150" height="8" fill="#fff" opacity=".28"/><rect x="18" y="116" height="8" width="0" fill="#fff"><animate attributeName="width" dur="${dur}s" repeatCount="indefinite" values="${w.join(';')}" keyTimes="${t.join(';')}"/></rect><g opacity="0"><rect x="18" y="116" width="150" height="8" fill="${ON}"/>${blink([[0.17, 0.22], [0.43, 0.48]], dur)}</g>`
      + (kb ? key(236, 26, 42, 42, keys[0], U, dur) + key(236, 84, 42, 42, keys[1], Dn, dur) : key(236, 22, 46, 46, '▲', U, dur, '', 23) + key(236, 82, 46, 46, '▼', Dn, dur, '', 23))
      + word(212, 47, ko('올리기'), U, dur, ON, 15).replace('<text ', '<text style="text-anchor:end" ') + word(212, 106, ko('내리기'), Dn, dur, ON, 15).replace('<text ', '<text style="text-anchor:end" ');
  }
  return `<svg viewBox="0 0 320 150" aria-hidden="true"><rect x="-160" width="640" height="150" fill="#17181b"/>${s}</svg>`;
}
