# 진짜 게임(main.js)을 빠르게 돌리며 필살기를 마구 누름 + 남은 연출 찾기
import sys
from bf import *
import bf
UX = r"""() => { const B = BF, S = B.S, R = B.R, $ = B.$, X = window.UXS = { n: 0, off: [9, 9], jc: 0, slow: 0, uses: {}, was: new Map(), odd: new Map(), note(k, m) { const a = X.odd.get(k) || { n: 0, ex: '' }; a.n++; if (!a.ex) a.ex = m; X.odd.set(k, a); } };
  const key = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
  const busy = (c) => c.held || c.thrown || (c.th && c.th.ph < 2) || c.raid || c.volt || c.bomb || c.rush;
  window.UX = () => { const w = S.world, m = S.mode, race = S.race, p2 = S.others.find((c) => c.p2), me = [S.car, p2]; X.n++; const T = `${m} ${S.menu.mode} t=${race ? race.time.toFixed(1) : '-'} ${S.car.kind}${p2 ? '/' + p2.kind : ''}`;
    if (['race', 'free'].includes(m)) me.forEach((c, i) => { if (!c || !c.ult) return; if (R() < 0.012) c.ult.g = 1; if (R() < 0.03) key(i ? 'Quote' : 'KeyG'); if (c.ult.n !== X.was.get(c)) { X.was.set(c, c.ult.n); if (c.ult.n) X.uses[c.kind] = (X.uses[c.kind] || 0) + 1; } });
    for (const o of S.others) if (!o.p2 && o.ult && R() < 0.004) o.ult.g = 1;
    if (!['race', 'free', 'finish', 'watch'].includes(m) || S.paused) return;
    me.forEach((c, i) => { if (!c || !c.ult) return; const on = c.ult.t > 0 || busy(c) || c.hushT >= 0; X.off[i] = on ? 0 : X.off[i] + 1 / 30; });
    const quiet = Math.min(X.off[0], p2 ? X.off[1] : 9) > 1.6 && !S.slomos.some((s) => s.t >= 0) && !S.jcs.some((j) => j.t >= 0);
    if (quiet && ['race', 'free'].includes(m)) { if (document.body.classList.contains('cine')) X.note('다 끝났는데 레터박스', T); if (S.UCUT && (S.UCUT.slot[0] || S.UCUT.slot[1])) X.note('컷신이 안 끝남', T); if (/ucut/.test(document.body.className)) X.note('글자판이 안 돌아옴', T); if (S.UCUT && w.film) X.note('컷신 카메라가 남음', T); if (S.UCUT && ['ucName', 'ucName2'].some((i) => document.getElementById(i).classList.contains('on'))) X.note('필살기 이름이 남음', T); if (w._fmN) X.note('가까운 끝이 남음', T); if (w._fp && w._fp.k > 0.01) X.note('다 끝났는데 1인칭', T + ' ' + w._fp.k); if ((w._sky1 || 0) > 0.01) X.note('다 끝났는데 위에서 보는 화면', T); if (Math.abs(w.camera.near - 0.8) > 0.03 && m !== 'watch') X.note('카메라 가까운 끝이 안 돌아옴', T + ' ' + w.camera.near); if (w._flm > 0.05) X.note('영화 색이 안 풀림', T + ' ' + w._flm); if (Math.abs((w._vlt && w._vlt.f) || 0) > 0.6) X.note('폭주 화각이 남음', T); }
    if (S.jcs.some((j) => j.t > 6)) X.note('점프 느린 화면이 6초 넘게', T + ' ' + JSON.stringify(S.jcs.map((j) => [+j.t.toFixed(1), j.end, j.hit])));
    const rush = [S.car, ...S.others].some((c) => c.rush); for (const c of [S.car, ...S.others]) { if (!rush && !(c.hushT >= 0) && (c.slowK ?? 1) < 0.999) X.note('까닭 없이 느림', T + ` ${c.kind} ${c.slowK}`); if (c.out == null && !busy(c) && !c.ride && !(c.skyT > 0) && c.hint >= 0 && !c.gone && Math.abs(c.z - S.track.z[c.hint]) > 1.8) X.note('길에서 뜸', T + ` ${c.kind} ${(c.z - S.track.z[c.hint]).toFixed(1)}`); }
    if (race && ['finish', 'watch'].includes(m) && race.racer(S.car).done) { X.fin = (X.fin || 0) + 1 / 30; if (X.fin > 4 && (S.car.raid || S.car.volt || (S.car.bomb && S.car.bomb.ph === 1))) X.note('완주한 지 4초인데 아직 필살기', T); } else X.fin = 0;
    // 화면에 있는 것
    if (m === 'race' && quiet && !race.racer(S.car).done) { const h = $('speed'); if (h && !B.vis(h)) X.note('속도계가 안 보임', T); }
  }; return 1; }"""
_js = bf.JS.replace("S.frame(T += 1000 / 30);", "S.frame(T += 1000 / 30); if (window.UX) window.UX(f);")
assert _js != bf.JS
def ub(p, mp='coast', ls=None, w=640, h=360, extra='', q='min'):
    b = launch(p); errs = []; g = page(b, errs, 'A', ls, mp=mp, w=w, h=h, extra=extra, q=q); g.set_default_timeout(900000)
    g.evaluate("() => { __sf.TEST.manual = true; __sf.TEST.rdt = 1 / 30; }"); g.evaluate(_js); g.evaluate(UX); return b, g, errs
def odd(g, errs, tag, tips=False):
    r = g.evaluate("() => { const o = [...UXS.odd].map(([k, v]) => [k, v.n, v.ex]); UXS.odd.clear(); return { o, uses: UXS.uses }; }"); print(f'<<{tag}>> 쓴 횟수', r['uses'], '남은 연출:', '없음' if not r['o'] else '', flush=True)
    bd = g.evaluate("() => { const b = BF.S.sfx.bad; BF.S.sfx.bad = null; return b || ''; }")
    if bd: print('   ■ 잘못된 숫자 소리', bd, flush=True)
    for k, n, ex in r['o']: print('   ■', k, n, '번 —', ex, flush=True)
    report(g, errs, tag, tips)
