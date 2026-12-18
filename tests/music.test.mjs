// (v0.148) 맵마다 배경 음악: 맵마다 곡이 있고, 파일이 있고, 웹에 맞게 작음 — node tests/music.test.mjs
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../js/maps.js';
import { MAP_MUSIC, DEFAULT_MUSIC, musicFor } from '../js/music.js';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const id of Object.keys(MAPS)) {
  assert.ok(MAP_MUSIC[id], `${id} 맵에 곡이 있음`);
  const st = statSync(root + MAP_MUSIC[id]);
  assert.ok(st.size > 200e3 && st.size < 4e6, `${id} 곡 크기 ${st.size}`);
  assert.equal(musicFor(id), MAP_MUSIC[id]);
}
assert.equal(new Set(Object.values(MAP_MUSIC)).size, Object.keys(MAP_MUSIC).length, '맵마다 다른 곡');
assert.equal(musicFor('없는맵'), DEFAULT_MUSIC, '모르는 맵이면 기본 곡');
console.log('music ok');
