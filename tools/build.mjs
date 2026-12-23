// 묶기: js/ 140여 개 파일을 dist/ 몇 개로 합치고 줄임 (게임은 dist를 엶) + 파일마다 내용으로 만든 값을 붙임 + 서비스 워커 목록
//   node tools/build.mjs          (esbuild가 필요: npm i --no-save esbuild. 다른 자리에 있으면 ESBUILD=/그/자리/node_modules/esbuild/lib/main.js)
//   올리기 전에 tools/stamp.py가 저절로 부름. js·css·그림을 고치면 다시 묶어야 게임에 들어감 (tests/dist.test.mjs가 빠뜨리면 알려 줌)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => join(ROOT, ...p), h8 = (b) => createHash('sha256').update(b).digest('hex').slice(0, 8); // (sw.js도 같은 셈으로 확인함)
export const walk = (d) => (existsSync(at(d)) ? readdirSync(at(d)).sort().flatMap((n) => { const p = `${d}/${n}`; return statSync(at(p)).isDirectory() ? walk(p) : [p]; }) : []);
// 묶는 데 들어가는 것 전체의 값 (dist/src.txt에 적어 두고, 시험이 지금 파일과 견줌)
export const srcHash = () => h8([...walk('js').filter((f) => !/\/preview-/.test(f)), ...walk('vendor').filter((f) => f.endsWith('.js')), ...walk('css'), ...walk('assets'), ...walk('audio'), ...walk('img'), ...walk('fonts')].map((f) => `${f}:${h8(readFileSync(at(f)))}`).join('\n'));

// 도시 물건들의 차례·자리로 만든 값 (tools/city-vis.json이 지금 자리와 맞는지)
export const visKey = (list) => h8(JSON.stringify(list.map((b) => [b.k || 0, Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), Math.round(b.w * 100), Math.round(b.h * 100)])));

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const { build, transform } = await import(process.env.ESBUILD ? pathToFileURL(process.env.ESBUILD).href : 'esbuild');
  // 게임이 쓰는 파일만 (원본 모델 등은 뺌)
  const SKIP = /^assets\/classic\/(car|car-tripo|robot)\.glb$/, files = {};
  for (const d of ['assets', 'audio', 'img']) for (const f of walk(d)) if (!SKIP.test(f) && /\.(glb|webp|jpg|png|mp3|bin)$/.test(f)) files[f] = h8(readFileSync(at(f)));
  rmSync(at('dist'), { recursive: true, force: true }); mkdirSync(at('dist'));
  // 도시: 무엇을 어디에 둘지 미리 셈해 둠 (js/env/cityplan.js packCity, 건물 자세함 1·2)
  const out = {}, js = (f) => import(pathToFileURL(at(f)).href), { cityScene, packCity } = await js('js/env/cityplan.js'), { makeTrack } = await js('js/maketrack.js'), { MAPS } = await js('js/maps.js'), CT = makeTrack(MAPS.city);
  const { packVis } = await js('js/env/cityvis.js'), V = existsSync(at('tools/city-vis.json')) ? JSON.parse(readFileSync(at('tools/city-vis.json'), 'utf8')) : null; // 자리마다 보이는 것 (tools/city-vis.py)
  for (const top of [1, 2]) { const f = `dist/city${top}.json`, D = packCity(cityScene(CT, top)); if (V && V.key === visKey(D.list)) D.vis = packVis(V); else console.warn('도시 자리가 바뀌어서 보이는 것 표를 못 씀 → python3 tools/city-vis.py 로 다시 만들 것'); const c = JSON.stringify(D); writeFileSync(at(f), c); out[f] = files[f] = h8(c); }
  const three = { name: 'three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: at('vendor/three.module.min.js') })); } };
  for (const [name, entry] of [['work', 'js/work.js'], ['game', 'js/main.js'], ['phone', 'js/phone.js']]) { // (work: 다른 코어에서 셈하는 일꾼 — 게임이 불러서 먼저 묶음)
    const r = await build({ entryPoints: [at(entry)], bundle: true, format: name === 'work' ? 'iife' : 'esm', minify: !process.env.DBG, target: 'es2022', charset: 'utf8', legalComments: 'none', write: false, plugins: [three], define: { __HASH__: JSON.stringify(files) } });
    const code = r.outputFiles[0].contents, f = `dist/${name}.js`; writeFileSync(at(f), code); out[f] = h8(code); if (name === 'work') files[f] = out[f];
  }
  // 모양: 글꼴 정의와 세 파일을 하나로 (주소는 dist 기준으로)
  const css = async (list) => (await transform(list.map((f) => readFileSync(at(f), 'utf8').replace(/url\((['"]?)(?!data:|#)([^'")]+)\1\)/g, (m, q, u) => { const p = relative(ROOT, resolve(at(dirname(f)), u)).replace(/\\/g, '/'); return `url(../${p}?v=${h8(readFileSync(at(p.split('?')[0])))})`; })).join('\n'), { loader: 'css', minify: true, charset: 'utf8' })).code;
  for (const [name, list] of [['game', ['fonts/steer/steer.css', 'css/style.css', 'css/pick.css', 'css/bit.css']], ['phone', ['fonts/steer/steer.css', 'css/style.css', 'css/pick.css', 'css/phone.css']]]) { const c = await css(list), f = `dist/${name}.css`; writeFileSync(at(f), c); out[f] = h8(c); }
  writeFileSync(at('dist/src.txt'), srcHash() + '\n');
  writeFileSync(at('dist/files.json'), JSON.stringify({ dist: out, files }));
  for (const f in out) console.log(f, (statSync(at(f)).size / 1024).toFixed(0) + ' KB', out[f]);
}
