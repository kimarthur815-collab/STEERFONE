// 필살기 미리 보기 장면 시험 (v0.243, js/ult/show.js): 자리 고르기 · 탈것마다 켜지고 닿고 제때 끝나는지 · 카메라 값 · 가속 단추가 딱딱 안 끊기는지
import assert from 'node:assert';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Car } from '../js/car.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { buildOver } from '../js/over.js';
import { VEHICLES } from '../js/vehicles.js';
import { ULT, ultOn } from '../js/ult/ult.js';
import { UltShow, SCENE, SKILL_SCENE, showSpot } from '../js/ult/show.js';
import { ULT_ICON } from '../js/ult/icon.js';

const kinds = Object.keys(VEHICLES), STEP = 1 / 240;
assert.deepEqual(Object.keys(SCENE).sort(), [...kinds].sort(), '탈것마다 장면이 있음'); for (const k of kinds) assert.ok(ULT[k], k);
// 아이콘: 탈것마다 하나씩, 길 두 개(밝은 면 · 전체)에서 네 개까지. 96×96 칸을 안 넘고 가벼움
let bytes = 0; for (const k of kinds) { const I = ULT_ICON[k]; assert.ok(I && I.length >= 2 && I.length <= 4, `아이콘 ${k}`); for (const d of I) { bytes += d.length; assert.match(d, /^M[-\d. MLCZ]+Z$/, `아이콘 ${k} 길`); for (const x of d.match(/-?\d*\.?\d+/g)) assert.ok(+x > -1 && +x < 97, `아이콘 ${k} 칸 밖 ${x}`); } }
assert.ok(bytes < 45e3, `아이콘 길 ${bytes}`); assert.deepEqual(Object.keys(ULT_ICON).sort(), [...kinds].sort());
console.log('장면과 아이콘 여덟 개 ok');

const inside = (tr, s, len, [a, b]) => { const L = tr.length, q = (((a - s) % L) + L) % L, w = (((s - a) % L) + L) % L; return q < len || w < b - a; };
for (const id of [...PLAY_MAPS, 'circuit']) {
  const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.over = buildOver(tr); tr.obstacles = buildObstacles(tr, T, {});
  for (const len of [420, 520, 620]) { const s = showSpot(tr, len); assert.ok(s >= 0 && s < tr.length); if (tr.tunnel) assert.ok(!inside(tr, s, len, tr.tunnel), `${id} 터널을 피함`); if (tr.gap) assert.ok(!inside(tr, s, len, tr.gap), `${id} 끊긴 길을 피함`); }
  const out = []; for (const kind of id === 'coast' ? kinds : ['sport', 'horse', 'bit', 'rc']) {
    const me = new Car(), foes = [0, 1, 2].map(() => new Car()); me.kind = kind; me.meta = { id: 'me' }; foes.forEach((c, k) => { c.kind = ['sport', 'classic', 'sport'][k]; c.meta = { id: 'a' + k }; });
    const S = new UltShow(tr, me, foes, kind); let hp = 100, slow = 1, ice = 0, cut = 0, wall = 0; const g0 = S.inp.map((i) => i.gas);
    while (!S.over) {
      S.step(STEP); if (me.out) wall += STEP; for (const c of foes) { hp = Math.min(hp, c.dmg.hp); slow = Math.min(slow, c.slowK ?? 1); ice = Math.max(ice, c.iceU || 0); }
      S.inp.forEach((i, k) => { if (g0[k] - i.gas > 0.5) cut++; g0[k] = i.gas; }); // (한 번에 놓으면 배기 불꽃이 터짐)
      if (Math.round(S.t / STEP) % 24 === 0) { const C = S.cam([me, ...foes]); if (C) { for (const x of [...C.pos, ...C.look, C.fov]) assert.ok(Number.isFinite(x), `${id} ${kind} 카메라 ${S.t}`); assert.ok(C.fov > 20 && C.fov < 100); assert.ok(C.pos[1] > T.heightAt(C.pos[0], -C.pos[2]) - 0.4, `${id} ${kind} 카메라가 땅속이 아님 ${S.t.toFixed(1)}초`); } }
    }
    assert.ok(S.on0 !== undefined && S.ended > S.on0, `${id} ${kind} 켜지고 끝남`); assert.ok(!ultOn(me)); assert.ok(S.t < 11, `${id} ${kind} ${S.t.toFixed(1)}초`); assert.ok(me.dmg.dead === (kind === 'rc') && wall < 0.05, `${id} ${kind} 나는 길 위`); // (RC카는 제 배터리와 같이 터짐)
    if (kind === 'runner') assert.ok(slow < 0.5, '느려짐'); else if (kind === 'sled') assert.ok(ice > 0.5, '얼음'); else assert.ok(hp < 97, `${id} ${kind} 상대에게 닿음 ${hp}`);
    assert.ok(cut < 12, `${id} ${kind} 가속을 딱딱 끊음 ${cut}`); out.push(`${kind} ${S.t.toFixed(1)}초`);
  }
  for (const kind of Object.keys(SKILL_SCENE)) { // (v0.249) 발동 능력을 길에서 보여 주는 것 (클래식 '로봇 팔'): 앞차를 잡아 앞지르고 끝남. 손이 바닥을 짚거나 앞차를 못 지나가면 안 됨
    const me = new Car(), foes = [0, 1, 2].map(() => new Car()); me.kind = kind; me.meta = { id: 'me' }; foes.forEach((c, k) => { c.kind = ['sport', 'classic', 'sport'][k]; c.meta = { id: 'a' + k }; }); const S = new UltShow(tr, me, foes, kind, 'skill'), L = tr.length, ahead = () => { const d = foes[0].trackS - me.trackS; return d - Math.round(d / L) * L; }; let real = 0, held = false, slow = 1; assert.ok(ahead() > 15);
    while (!S.over) { const k = S.rate; assert.ok(k > 0.15 && k <= 1, `빠르기 ${k}`); slow = Math.min(slow, k); S.step(STEP); real += STEP / k; if (me.arm && me.arm.ph === 1) { assert.equal(me.arm.o, foes[0], '앞차를 잡음'); held = true; } assert.ok(!me.out && !me.dmg.dead); if (Math.round(S.t / STEP) % 24 === 0) { const C = S.cam([me, ...foes]); if (C) { for (const x of [...C.pos, ...C.look, C.fov]) assert.ok(Number.isFinite(x)); assert.ok(C.pos[1] > T.heightAt(C.pos[0], -C.pos[2]) - 0.4, `${id} 카메라가 땅속 ${S.t.toFixed(1)}초`); } } }
    assert.ok(held && slow < 0.3 && ahead() < -3, `${id} ${kind} 앞지름 ${ahead()}`); assert.ok(real > 4 && real < 7, `${id} ${kind} 능력 ${real}초`); out.push(`${kind} 능력 ${real.toFixed(1)}초`);
  }
  console.log(id, out.join(' · '));
}
console.log('show ok');
