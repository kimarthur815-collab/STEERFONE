// 게임 화면 (PC·노트북·TV·폰·태블릿, 가로만)
// QR로 폰 연결(또는 키보드) → 메뉴(레이스/자유 주행, 바퀴 수, AI 실력) → 출발 신호 → 레이스 → 결과
import { DisplayNet } from './net.js';
import { RULES, GP_N, GP_LAPS, gpList, gpToggle, survivalOut, gpScores, survScores, survLaps, gpKeep } from './modes.js';
import { musicFor } from './music.js';
import { tutPic, tutPicLight, rulePic, ctrlPic } from './tutpic.js';
import { ko, josa, clock } from './ko.js';
import { makeGround } from './terrain.js';
import { makeCircuitGround } from './circuit.js';
import { gantrySpan } from './env/circuitview.js';
import { MAPS, PLAY_MAPS, MAP_KEY, mapChoice, nextMapId } from './maps.js';
import { PROP_SIZE } from './desert.js';
import { WINTER } from './winter.js';
import { mapCard, gpDraw, gpHelp } from './mapcard.js';
import { buildObstacles } from './obstacles.js';
import { buildOver } from './over.js';
import { TREE } from './env/trees.js';
import { bitUi, drawBitCar } from './bit/hud.js'; // (v0.163 8비트 화면)
import { OPT, optLabel, optNext, optHelp } from './menuopt.js'; // (v0.170 메뉴·설정의 고르는 단추)
import { KINDS, Online, packCar, applyCar, proxyStep, MAX_PLAYERS } from './online.js';
import { cleanName, NameTags, tagTop, tagHidden } from './names.js';
import { Pads, padLabels, isDown, pressed, rumble } from './pad.js';
import { makeTrack } from './maketrack.js';
import { ask, soon, crewDone } from './crew.js';
import { Rails } from './rails.js';
import { sfx, MIX, PASS_PEAK, pageShown } from './audio.js';
import { towView, towHit } from './sled/tow.js'; // (v0.149)
import { Car, BIKE, BIT, phoneToSteer, steerFeel, STEER_MAP, STEER_FEEL, collideCars, draftAll, rideAll, swapAll, swapStart, swapEnd, kickAll, kickHit, STEAL, BOOST, HORSE, RUNNER, SLED, RC as RADIO, boostTap, tapState } from './car.js';
import { bindBtnPad, btnRamp } from './btnpad.js';
import { trackFingers, pressNow } from './fingers.js'; // (v0.175 · v0.183 pressNow)
import { OWNER, ownerAll, ownerHit, ownerSlots, ownerSpot } from './rc/owner.js'; // (v0.160)
import { START, lightsOutAt, launchFor, aiReact, reactWord, startCam } from './start.js';
import { Recorder, replayFor, clearCam, showPlan } from './replay.js';
import { LapTape, loadBest, saveBest } from './ghost.js';
import { World, LIVERIES, SHOW, carLevels } from './scene.js';
import { sunAngles } from './env/daytime.js';
import { Podium } from './pick/podium.js';
import { Picker, hexColor } from './pick/picker.js';
import { VEHICLES } from './vehicles.js';
import { Race, gridSpot, LAP, coverBins } from './race.js';
import { strayStep, cutAhead, cutOver } from './stray.js';
import { SCORE, CarStats, scoreRace, revealPlan, driftRate, driftLevel, driftGrow } from './score.js';
import { racingLine, speedPlan, Driver, AI, parkInput, loadFit, fitAfter } from './ai.js';
import { OFF, FX, PART_INFO, BIKE_PART, Damage } from './damage.js';
const DMG_OFF = OFF; // (부품 상태 '떨어짐')
import { PART } from './carmodel/partlist.js';
import { PHONE_DISPLAY, autoFullscreen, goFullscreen, fullscreenAuto, setFullscreenAuto } from './device.js';
import { upFromBetaGamma, rollAngle, steerAngle, upright, holdFromUp, uiRotation, makeSteerFilter, STEER_SENS, STEER_SENS_KEY, sensOf } from './steer.js';
import { VERSION } from './version.js';
import { homeAdd } from './homeadd.js';
import { paceOf, qualityChoice, pickQuality, autoTier, QUALITY_KEY, probeGL, qualitySource, saveCap, tierBelow, GpuQueue } from './env/quality.js';
import qrcode from '../vendor/qrcode.js';
import { codeText } from './roomcode.js'; // (v0.179 방 코드 칸)
import { asset, FILES } from './assets.js';
import { nap, prepare, mark } from './warm.js';
import { ULT, ULT_START, ultAll, ultReset, ultOn, ultHas, ultName, ultStart, ultEnd } from './ult/ult.js'; // (필살기)
import { GRIPS, RELEASE, MORPH, grab, leapSeen, throwable, throwPhase, carried, ultBusy } from './ult/classic.js';
import { ARM, armAll, armStart, armPhase } from './classic/arm.js'; // (v0.245 클래식 '로봇 팔')
import { CHASE, chaseAll } from './chase.js'; // (v0.245 따라잡기)
import { EJECT, ejectTime, ejectSee, ejectSlow, hushWorld } from './ult/bike.js';
import { rushTime, rushWorld } from './ult/runner.js';
import { raidTime, raidShip } from './ult/raid.js';
import { voltTime } from './ult/volt.js';
import { ULT_VIEW } from './ult/view.js';
import { UltHud } from './ult/hud.js'; import { UltWarn } from './ult/warn.js';
import { UltShow, SKILL_SCENE } from './ult/show.js';
import { CUTS, Cuts, cutDrive, cutReal } from './ult/cut.js'; // (v0.248 필살기 컷신)

const $ = (id) => document.getElementById(id);
if (window.__toShell) await new Promise(() => {}); // (v0.165) 앱 안 브라우저 → open.html로 넘어가는 중이면 여기서 게임을 만들지 않음
$('ver').textContent = `v${VERSION}`;
if (PHONE_DISPLAY) document.body.classList.add('phone-display');
const TOUCH = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
if (TOUCH || /[?&]touch\b/.test(location.search)) document.body.classList.add('touch');
autoFullscreen('landscape');

// 필살기 (만드는 중): 여덟 탈것 것이 다 될 때까지는 주소 뒤에 ?ult 를 붙였을 때만 나옴
const ULTS = { toss: 3, on: !/[?&]noult\b/.test(location.search), now: 0, ev: [], hud: [null, null], was: [{ n: 0, g: 0, c: null }, { n: 0, g: 0, c: null }] }; ULT_VIEW.on = sfx.ult = ULTS.on;

// 맵 (v0.044): 해안 고가 / 서킷 … — 메뉴에서 고르면 이 기기에 기억
// (v0.202 사용자 "로딩시간 1초로 아예 기다릴 일 없게") 코스와 세상은 처음 화면이 뜬 뒤에 뒤에서 잘게 나눠 만듦 (아래 makeMap). 맵을 바꾸면 페이지는 그대로 두고 맵만 갈아 끼움 (swapMap)
//   다 만들기 전(W3.ok = false)에는 track이 없고, world는 NOWORLD (무엇을 시켜도 아무 일도 안 하는 빈 세상)
const NOWORLD = {}; for (const k of Object.getOwnPropertyNames(World.prototype)) if (k !== 'constructor') NOWORLD[k] = () => {};
let MAP = MAPS[mapChoice()], mapDef = null, track = null, drivers = [], world = NOWORLD;
const W3 = { ok: false, busy: false }; // ok: 지금 맵이 있음 · busy: 그릴 준비(셰이더)를 하는 중이라 아직 안 그림
const player = new Car();
player.abs = false; // 사람 차 브레이크 (AI보다 세고 페달이 서서히 — js/car.js brakeManual)
player.autoReturn = false; // v0.040 사용자 요청: 맵 밖으로 나가도 그대로 운전, 복귀는 R(복귀 버튼)로만. AI는 저절로 복귀
const AI_COUNT = 3;
const bots = Array.from({ length: AI_COUNT }, () => new Car()); // 남의 차 자리 3개 (오프라인 AI, 온라인은 사람·AI)
// 이번 판에 나온 남의 차 (오프라인 = AI 셋, 온라인 = 방 사람 + 빈자리 AI). 차마다 meta = { id, name, lv(색·번호) },
// remote = 다른 기기가 모는 차(받은 상태로 움직임), 아니면 이 기기가 AI로 몲
const others = [...bots];
const allCars = [player, ...bots]; // 물리 스텝마다 새로 만들지 않게 (v0.029) — 판마다 다시 채움
player.meta = { id: 'p0', name: ko('나'), lv: LIVERIES[0] };
bots.forEach((c, k) => { c.meta = { id: `a${k}`, name: `AI ${k + 1}`, lv: LIVERIES[k + 1] }; });
const SWAP = { ev: [], me: 0 }; // (v0.150 자리 뺏기: 보낼 소식 · 내 상태 0 없음 1 뺏음 2 뺏김 3 새 탈것이 오는 중)
function setOthers(list) {
  others.length = 0; others.push(...list);
  allCars.length = 0; allCars.push(player, ...others);
  ownerSlots(allCars); // (v0.160 RC카를 조종하는 사람이 서는 자리 — 판마다 처음으로)
}
// (성능 피드백) 3D를 못 켜는 기기·브라우저: 멈춰 있지 않고 까닭을 알려 줌 (preview-bg.js와 같은 확인)
function glFail(msg) {
  const t = $('ldTxt'); $('load').className = ''; $('load').hidden = false;
  t.textContent = msg; t.style.color = '#fff'; t.style.bottom = '6rem'; t.style.fontSize = '1.1rem';
}
const GL_MSG = {
  none: ko('이 브라우저에서는 3D를 켤 수 없어요. 크롬이나 사파리 최신 버전으로 열어 주세요.'),
  half: ko('이 기기의 그래픽이 밝은 빛 계산(HDR)을 지원하지 않아요. 다른 브라우저로 열어 주세요.'),
  lost: ko('그래픽이 멈췄어요 (메모리 부족 등). 새로고침해 주세요.'),
};
// 게임 중 그래픽 메모리가 모자라 3D가 꺼지면: 화면이 그냥 멈춰 있지 않게 알림 + 새로고침 단추.
// 브라우저가 곧 되살리면(폰에서 다른 앱 갔다 올 때 등) 지금처럼 그대로 두고, 3초 넘게(화면을 보는 동안) 안 돌아올 때만 알림
const GL_LOST = { at: 0, timer: 0 };
function glLostShow() {
  if (document.getElementById('glLost')) return;
  const d = document.createElement('div');
  d.id = 'glLost';
  d.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;background:rgba(10,11,14,.88);color:#fff;font:600 1rem/1.5 system-ui,sans-serif;text-align:center;padding:2rem';
  const p = document.createElement('p'); p.style.margin = '0'; p.textContent = GL_MSG.lost;
  const b = document.createElement('button'); b.textContent = ko('새로고침'); b.style.cssText = 'font:700 1rem system-ui,sans-serif;padding:.7rem 2rem;border:0;background:#ffc400;color:#0d0d0d;cursor:pointer';
  b.onclick = () => location.reload();
  d.append(p, b); document.body.append(d);
}
function glLostWait() {
  clearTimeout(GL_LOST.timer);
  GL_LOST.timer = setTimeout(() => { if (!GL_LOST.at) return; if (document.hidden) glLostWait(); else glLostShow(); }, 3000);
}
$('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); GL_LOST.at = performance.now(); glLostWait(); });
$('gl').addEventListener('webglcontextrestored', () => { GL_LOST.at = 0; clearTimeout(GL_LOST.timer); const d = document.getElementById('glLost'); if (d) d.remove(); revive(); });
// (v0.205 폰에서 다른 앱에 갔다 오면 하늘이 까맣던 것) 그래픽 카드에만 있던 그림을 다시 구운 뒤에 이어서 — 그동안 게임은 멈추고 맵 사진으로 덮음. 뒤에 만들어 둔 다른 맵은 버리고 나중에 다시
function revive() {
  inTurn(async () => {
    if (!W3.ok) return; if (!covered()) curtain(MAP.id); dropMaps(MAP.id); W3.busy = true;
    try { await world.revive(() => tickFrame(last)); } catch (e) { console.error(e); glLostShow(); }
    W3.busy = false; REST.n = 0; last = performance.now(); spareTime(); // (REST: 일시정지 중이었어도 뒤 화면을 다시 그림)
  });
}
// ---------- 맵(코스)과 세상 만들기 (v0.202) ----------
// MADE: 만들어 둔 맵들 (id → 일감). 메모리가 넉넉하면(8GB 이상 — 폰은 와이파이일 때만) 처음 화면·메뉴에 있는 동안 다른 맵도 뒤에서 하나씩 만들어 둬서 맵을 바꿔도 안 기다림.
//   (다른 맵 파일까지 다 이 기기에 저장돼 있으면(KEPT) 와이파이가 아니어도)
//   아니면(아이폰은 메모리를 알 수 없어서 여기) 지금 맵 하나만 — 바꿀 때 앞 맵을 치우고 만듦
//   폰에서 여러 맵을 들고 있다가 화면을 보는 중에 꺼지면(표시 'try'가 안 지워지고 남음) 그 뒤로는 하나씩만 ('no')
const MADE = new Map(), KEPT = 'steerfone.kept', MANY = 'steerfone.many', many = (v) => { try { const was = localStorage.getItem(MANY) || ''; if (was !== 'no' && was !== v) localStorage.setItem(MANY, v); } catch (e) { /* */ } };
const ROOMY = /[?&]all\b/.test(location.search) || (!navigator.webdriver && (() => {
  if (!TOUCH) return (navigator.deviceMemory || 8) >= 8;
  let was = '', kept = ''; try { was = localStorage.getItem(MANY); kept = localStorage.getItem(KEPT); } catch (e) { return false; } if (was === 'try') { many('no'); was = 'no'; }
  return was !== 'no' && navigator.deviceMemory >= 8 && !!navigator.connection && (navigator.connection.type === 'wifi' || !!kept) && !navigator.connection.saveData;
})());
if (ROOMY && TOUCH) { document.addEventListener('visibilitychange', () => many(!document.hidden && MADE.size > 1 ? 'try' : '')); window.addEventListener('pagehide', () => many('')); $('gl').addEventListener('webglcontextlost', () => { if (!document.hidden && MADE.size > 1) many('no'); }); }
const STOP = new Error('stop'); // 만들던 맵을 그만둠 (그래픽을 바꿨을 때)
let HERE = null; // 지금 맵 { id, M, def, T 코스, W 세상, D AI, stage 탈것 고르기 무대, podium 시상대 }
const sleep = (ms) => new Promise((f) => setTimeout(f, ms));
const idle = async (j = null) => { while ((driving() || SWP.on || document.hidden) && !(j && j.hurry)) await sleep(100); await nap(6); }; // (달리는 동안은 안 만듦. j: 기다리던 중에 그 맵을 고르면 바로 이어서)
function mapJob(id, hurry = false) {
  let j = MADE.get(id); if (j) { j.hurry ||= hurry; return j; }
  MADE.set(id, j = { id, hurry, dead: false, e: null });
  j.p = makeMap(id, async () => { if (!j.hurry) await idle(j); else await nap(); if (j.dead) throw STOP; }, j).then((e) => (j.e = e), (e) => { if (MADE.get(id) === j) MADE.delete(id); throw e; });
  j.p.catch(() => {}); return j;
}
function dropMaps(keep = '') { for (const j of [...MADE.values()]) { if (j.id === keep) continue; MADE.delete(j.id); j.dead = true; if (j.e) j.e.W.dispose(); } }
async function makeMap(id, rest, j) {
  const M = MAPS[id], def = M.def(), from = HERE && HERE.W; await rest();
  mark(`map ${id}`); const T = makeTrack(M, def), ai = ask('ai', id); await rest();
  T.rails = T.open ? null : new Rails(T); // 가드레일 (v0.027: 세게 박으면 찌그러지고 뚫림, 이번 판 동안 남음) — 서킷은 없음
  const W = await World.make($('gl'), T, { from, quiet: !!from }, (k) => { if (k > 0) mark(`world ${k}`); return rest(); });
  mark('rules'); mapRules(T, W); await rest(); W._warm(); await rest();
  if (j.hurry && from) await Promise.race([W.propsReady().catch(() => {}), sleep(2500)]); // (주유소·선인장 같은 맵 소품 모양 — 늦으면 그냥 시작)
  const s = T.start(), at = { ...viewOf(player, 1), x: s.x, y: s.y, z: s.z, heading: s.heading, pitch: 0, roll: 0, out: null };
  const view = () => W.update(at, 0, [], { kmh: 0, hit: 0, driving: false, rdt: 0 }, {}); view(); await rest();
  let all = false; const late = W.propsReady().then(() => (all = true)); await nap(0);
  const got = all; await prepare(W, () => { view(); W.render(0); }, rest, true);
  // (v0.212) 맵 소품이 그 뒤에 오면 오자마자 마저 준비. 안 하면 달리다 처음 보일 때 멈칫했음 (도시의 빛 그림 용 앞에서 사용자 PC로 140ms)
  if (!got) late.then(async () => { const L = W.lateParts(); await prepare(W, () => {}, async () => { await nap(); if (W.gone) throw STOP; }, L); W.showOnce(L); }).catch((e) => { if (e !== STOP) console.warn('late', e); });
  let { line, plan } = (await ai) || {}; if (!plan) { line = racingLine(T); plan = speedPlan(T, line); }
  return { id, M, def, T, W, D: bots.map((c, k) => new Driver(c, T, line, plan, { seed: k + 1 })), stage: null, podium: null };
}
// 만들어 둔 맵으로
function enterMap(e) {
  const old = HERE; HERE = e; if (old && old !== e) { old.stage = PK.stage; old.podium = PD.s; if (!old.W.gone) old.W.sleep(); }
  MAP = e.M; mapDef = e.def; track = e.T; drivers = e.D; world = PK.world = e.W; PK.stage = e.stage; PD.s = e.podium;
  menu.map = onlineNet.map = PK.map = e.id; bgmMap(); W3.ok = true;
  world.wake(old && old.W); world.camK = CAMK[menu.camk]; world.setPlayerKind(player.kind); world.setPlayerLivery(LIVERIES[myColor()]); // (v0.080 메뉴 뒤 배경 차도 고른 차로)
  world.setOpponents(0); world.setTime(FREE_TOD, true); world.lobbySun(screen === 'lobby'); if (screen === 'lobby') lobbyPlace(); else placeAtStart();
  last = performance.now();
}
// 맵에 맞춘 규칙: 맵 밖 땅 · 부딪히는 것들
function mapRules(track, world) {
  // (성능 피드백) 자동 등급인데 가장 낮은 해상도로도 계속 많이 느리면 한 단계 낮춤. (v0.249 사용자 "해상도 낮게 할까요 질문은 게임 끝난 다음에") 달리는 중에는 조용히 있다가 메뉴로 나왔을 때 물어봄
  if (qualitySource() === 'auto' && world.Q.name !== 'low' && slowNo() !== world.Q.name) world.dyn.onFloor = () => { SLOWQ.want = world.Q.name; };
  track.groundAt = (x, y) => world.terrain.heightAt(x, y); // 맵 밖으로 날아간 차가 떨어질 땅
  track.ground = track.edge ? makeCircuitGround(track, world.terrain) : makeGround(track, world.terrain); // (v0.040) 도로·갓길 비탈·지형·바다 + 땅 종류 (맵 밖 운전·모래·물 튐), 서킷은 탈출로·자갈
  track.obstacles = buildObstacles(track, world.terrain, { trees: world.forest ? world.forest.data : null, treeVariants: TREE.variants, rocks: world.props && world.props.rocks ? world.props.rocks.data : null, bushes: world.props && world.props.bushes ? world.props.bushes.data : null, gantry: gantrySpan(track) }); // 나무·바위·기둥·덤불
  if (world.desertList) for (const p of world.desertList) { // (v0.116) 사막 소품: 뷰트·후두·바위·선인장 (덤불은 지나감, v0.117 아치 다리도)
    const S = PROP_SIZE[p.kind], h = S.h * p.s;
    if (S.solid) track.obstacles.add(p.x, p.y, S.r * h, world.terrain.heightAt(p.x, p.y) - 0.5, (p.h || h) + 0.5);
  }
  if (world.cityW) for (const p of world.cityW.solids) track.obstacles.add(p.x, p.y, p.r, p.z, p.h).it = p.it; // 도시: 건물 둘레·기둥·가로등·터널 벽 (it: 박으면 부서질 것)
  if (world.blockW) for (const p of world.blockW.solids) track.obstacles.add(p.x, p.y, p.r, p.z, p.h); // 네모 세상: 나무·집·문 기둥
  track.air = world.cityW ? world.cityW.air : null; // (나는 썰매만 부딪히는 가게 차양)
  track.over = buildOver(track, gantrySpan(track)); // (v0.242) 머리 위 것: 신호등·터널 천장·문·육교
  if (world.winterP) for (const p of world.winterP.solids) track.obstacles.add(p.x, p.y, p.r, world.terrain.heightAt(p.x, p.y) - 0.5, p.h + 0.5); // (v0.143) 겨울 산장: 집·등불·전나무·큰 트리
}
// (v0.143) 눈사람: 차가 닿으면 펑 부서지고 속도는 거의 그대로 (사용자 결정). 기기마다 따로 셈 (온라인 남의 차도 부숨)
const menCars = [];
function snowmenTick(dt, cars) {
  const V = world.winterView; if (!V || !V.men) return; const L = world.winterP.snowmen; menCars.length = 0; for (const c of cars) if (c && !c.gone) menCars.push(c);
  for (const c of menCars) { if (c.sky > 0.4) continue; const ch = Math.cos(c.heading), sh = Math.sin(c.heading), hl = c.p.halfLength + 0.4, hw = c.p.halfWidth + 0.45;
    for (let i = 0; i < L.length; i++) { const s = L[i], dx = s.x - c.x, dy = s.y - c.y; if (s.gone > 0 || dx * dx + dy * dy > 20 || Math.abs(s.z - c.z) > 1.8) continue; const f = dx * ch + dy * sh, l = -dx * sh + dy * ch; if (Math.abs(f) > hl || Math.abs(l) > hw || Math.abs(c.u) < 1.5) continue;
      if (!V.smash(i)) continue; if (!c.remote) { c.u *= WINTER.snowman.slow; c.kickL = (c.kickL || 0) - 0.5; } world.snowPuff(s, c); S_men.push({ k: 'snow-poof', x: s.x, y: s.y, gain: 1, rate: 0.9 + Math.random() * 0.25 }); } }
  V.respawn(dt, menCars);
}
// 도시: 거리 물건·유리벽 부수기 (js/env/cityworld.js). 기기마다 따로 셈
// 네모 세상: 동전 · 부스트 발판 · 스테이지 문 (js/block/play.js). 이 기기가 셈하는 차만. 소리·반짝임은 화면의 주인 것, 남이 밟은 발판은 멀리서 들리게
const STG = { t: [0, 0], show: 2, name: [ko('초원'), ko('사막'), ko('바다'), ko('눈산'), ko('밤 도시')], tune: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 24, 24], first: true, tip: null }; // (tip: 이 기기에서 동전 안내를 봤나 — 처음 먹을 때 한 번만)
function stageSay(w, k) { const el = $(w ? 'stg2' : 'stg'); el.children[0].textContent = `STAGE ${k + 1}`; el.children[1].textContent = STG.name[k]; el.hidden = false; el.classList.remove('stg-in', 'stg-out'); void el.offsetWidth; el.classList.add('stg-in'); STG.t[w] = STG.show; }
function stageTick(rdt) { for (const w of [0, 1]) if (STG.t[w] > 0) { STG.t[w] -= rdt; const el = $(w ? 'stg2' : 'stg'); if (STG.t[w] <= 0) el.hidden = true; else if (STG.t[w] < 0.3) el.classList.add('stg-out'); } }
function blockTick(dt, cars) {
  const W = world.blockW; if (!W) return; const two = isSplit() ? p2car : null; W.who[0] = player; W.who[1] = two;
  if (screen === 'grid') { if (STG.first && !SWP.on) { STG.first = false; for (const w of two ? [0, 1] : [0]) { stageSay(w, 0); STG.t[w] += 0.5; } /* (맵 사진이 걷히는 동안만큼 더) */ } return; }
  W.tick(dt, cars); if (W.sounds.length) S_men.push(...W.sounds.splice(0));
  for (const e of W.play.tick(dt, cars).splice(0)) { const c = e.c, w = c === player ? 0 : c === two ? 1 : -1;
    if (e.t === 'coin') { if (w < 0) continue; if (STG.tip === null) { try { STG.tip = localStorage.getItem('steerfone.coinTip') || ''; } catch (err) { STG.tip = '1'; } } if (!STG.tip && !two && !showing()) { STG.tip = '1'; try { localStorage.setItem('steerfone.coinTip', '1'); } catch (err) { /* 저장 안 되는 브라우저 */ } showTip(ko('동전을 먹으면 게이지가 차요'), 3); } W.coinFx(e.i, c); sfx.play('coin', MIX.coin, 2 ** (STG.tune[e.run] / 12)); }
    else if (e.t === 'pad') { W.padFx(e.i, c); if (w >= 0) { sfx.play('pad-go', MIX.padGo, 1); buzz([30]); } else S_men.push({ k: 'pad-go', x: c.x, y: c.y, gain: 0.6, rate: 1 }); }
    else if (w >= 0 && !(race && race.racer(c) && race.racer(c).done)) { if (!showing()) stageSay(w, e.k); W.gateFx(e.k, c); sfx.play('stage', MIX.stage, 1); } } // (showing: 필살기 미리 보기에서는 글자 안내 없이)
}
// (v0.242) 머리 위 것에 부딪힘 (js/over.js): 불꽃·돌가루와 소리, 신호판 흔들림. 온라인 남의 차와 리플레이, 달리는 로봇은 보이는 자리로 신호판만 흔듦
const OVS = new WeakMap();
function overTick(dt, cars, rp) {
  const O = track && track.over; if (!O || !(dt > 0)) return; const clank = (x, y, k) => { S_men.push({ k: 'part-metal', x, y, gain: 0.5 + 0.5 * k, rate: 0.72 + Math.random() * 0.1 }); if (k > 0.5) S_men.push({ k: 'glass-crack', x, y, gain: 0.7, rate: 1.1 }); };
  if (rp) rp.views.forEach((v, k) => { if (v && REC.list[k]) O.peek(v, REC.list[k].kind); });
  else for (const c of cars) {
    if (c.gone) continue; const bot = c.robotOn && !(c.ult && c.ult.t > MORPH.dur - MORPH.up); if (bot || (c.remote && !c.robotOn)) { const o = O.peek(c, bot ? 'robot' : c.kind, bot ? 0.015 : 0.4); if (o) clank(c.x, c.y, bot ? 0.1 : 0.7); } // (bot: 다 일어선 로봇의 머리가 신호판을 건드림)
    const n = c.overs || 0, w = OVS.has(c) ? OVS.get(c) : n; OVS.set(c, n); if (n <= w || !c.overAt) continue;
    const a = c.overAt, k = Math.min(1, a.dv / 12); world.overHit(a, c); if (a.o.kg) clank(a.x, a.y, k); else S_men.push({ k: 'stomp', x: a.x, y: a.y, gain: 0.35 + 0.5 * k, rate: 0.85 + Math.random() * 0.1 });
  }
  if (world.winterView) for (const [x, y] of world.winterView.brush(dt, rp ? rp.views : cars)) if (!rp) S_men.push({ k: 'bells-up', x, y, gain: 0.35, rate: 1.4 + Math.random() * 0.2 }); // (겨울: 전구 줄에 스치면 출렁)
  O.tick(dt); if (world.gantry && world.gantry.userData.swing) world.gantry.userData.swing(dt, O.L);
}
function cityTick(dt, cars) { const W = world.cityW; if (!W) return; W.tick(dt, cars); if (W.sounds.length) S_men.push(...W.take()); }
const S_men = [], SOLO_CAR = [player];
// 길 밖 (덜컹 소리·진동·화면 떨림): 해안은 도로 밖(갓길 포함), 서킷은 풀(연석·아스팔트 탈출로는 도로) — 맵 밖은 땅 종류로 따로
const offRoad = (c) => !(c.sky > 0.2) && !track.city && !(track.block && !c.out) && (track.edge ? (c.out ? c.out.kind > 0 : c.surface === 1) : Math.abs(c.trackD) > track.roadHalf + (track.wide && c.hint >= 0 ? track.wide[c.hint] : 0));
// 하루 중 때: 레이스는 내 진행에 맞춰 늦은 오후(0) → 중간에 노을(0.5) → 푸른 저녁(1). 자유 주행·메뉴는 노을 무렵 고정
const FREE_TOD = 0.47; // (임시값: 해가 수평선에 막 닿는 무렵)
const RACE_TOD_END = 0.5; // 레이스 끝 = 해가 수평선에 닿는 노을 (밤 없음, 사용자 결정 v0.017)
let todMax = 0;
window.addEventListener('resize', () => { SL.rot = -1; soloLayout(); world.resize(); });

// 1P 입력 (2인용 대비해 폰마다 따로 둠)
const P1 = { link: null, angle: 0, gas: false, brake: false, zeroed: false };
// (v0.066 사용자 요청 "폰에서 버튼만으로 되게" — 사용자 결정: 왼쪽 ◀ ▶ · 가속·브레이크 + 부스트·사이드 따로 · 메뉴에서 고르게 · 폰 한 대 + 핸들 폰 둘 다)
//   버튼 상태 (1P: 폰 한 대 모드 또는 핸들 폰, 2P: 2P 핸들 폰) · st = 지금 꺾인 정도 −1..1 (누르는 동안 서서히)
const BTN1 = { btn: false, left: false, right: false, boost: false, side: false, st: 0 };
const BTN2 = { btn: false, left: false, right: false, boost: false, side: false, st: 0 };
const BTN_FEEL = { ...STEER_FEEL, center: 1 }; // 버튼: 가운데 섬세함 없이 그대로, 빠를수록 덜 꺾임(시속 90→240km 100%→70%)은 폰 핸들과 같게
const btnSteer = (b, kmh) => steerFeel(b.st, kmh, BTN_FEEL);
const soloBtn = () => SOLO.on && menu.steer === 'btn';
// (v0.240 게임패드) 1P·2P가 패드로 누르고 있는 것 (읽는 곳은 아래 padTick) · on 지금 이 사람이 패드로 하는 중 (키보드·폰을 만지면 꺼지고, 패드를 만지면 다시 켜짐)
const GPAD = new Pads(), PI = [0, 1].map(() => ({ s: null, on: false, steer: 0, gas: 0, brake: 0, g: false, sp: false, f: false })), PAD_FEEL = { ...STEER_FEEL, center: 0.62 };
const padL = (k = 0) => (PI[k].on && PI[k].s ? PI[k].s.L : null); // 그 사람 패드의 단추 이름 (패드로 안 하면 null)
const PADN = { n: 0, next: 0, ctx: '', sending: false, other: [-1, -1], said: false }; // n 꽂힌 수 · ctx 지금 'drive'·'menu' · other 1P·2P가 키보드나 화면·폰을 마지막으로 만진 때 · said 소리 안내를 했나
let soloBtnPad = null, soloTilt = null; // 버튼 판 · 기울이기의 페달 판 (아래에서 묶음 — soloPads가 일찍 부를 수 있어 위로)
let screen = 'lobby'; // lobby → menu → grid → race → finish, 또는 menu → free
let paused = false; // 폰 연결이 끊겨 멈춤
const PZ = { on: false }; // (v0.158 일시정지 판 — 아래 pauseOpen)
const RULEC = { on: '' }, RULE_KEY = 'steerfone.ruleSeen'; // (v0.161 방식 설명 카드 — 아래 ruleCard)
const CTRL = { key: 'steerfone.ctrlSeen', mem: {}, want: '', title: { btn: ko('버튼으로 하기'), tilt: ko('기울여서 하기'), manual: ko('수동 변속') }, // (v0.175 조작법 카드 — 아래 ctrlCard)
  lines: {
    btn: [ko('왼쪽 화살표를 누르면 그쪽으로 꺾여요'), ko('큰 버튼이 가속, 그 왼쪽이 브레이크예요'), ko('꺾으면서 드리프트를 누르면 미끄러져요')],
    tilt: [ko('폰을 핸들처럼 돌린 만큼 꺾여요'), ko('화면 오른쪽이 가속, 왼쪽이 브레이크예요'), ko('양쪽을 같이 누르면 드리프트예요')],
    manual: [ko('속도 밑의 막대가 다 차면 기어를 올려요'), ko('느려지면 내려야 다시 힘이 나요'), [ko('▲가 올리기, ▼가 내리기예요'), ko('E가 올리기, Q가 내리기예요')]], // [폰, 키보드]
  } };
const pauseable = (name = screen) => ['grid', 'race', 'free'].includes(name);
let kbMode = false; // '키보드로 하기'로 시작했으면 폰이 없어도 멈추지 않음
// 폰 한 대 모드: 이 폰이 화면이자 핸들. 폰을 돌린 각도(가운데 기준)로 조향, 화면 오른쪽 절반 가속·왼쪽 절반 브레이크
const SOLO = { on: false, up: null, zero: null, angle: 0, flat: false, gas: false, brake: false, hold: null };
const SOLO_FULL_DEG = 45; // 폰을 이만큼 돌리면 끝까지 꺾임 (사용자 결정)
const PACE = { d: [], was: 0, n: 1, k: 0, hz: 0 }; // (v0.175 발열 — 아래 paceSkip)
const LAPS = { min: 1, max: 20 }; // (v0.140 사용자 요청 "몇 바퀴 돌지 숫자 더 자세하게") 1·3·5 → 1~20
const menu = { rule: 'race', gpn: 3, mode: 'race', laps: 2, level: 'normal', gearbox: 'auto', aifill: 'on', ai2: 'on' }; // 처음 고른 값 (임시). ai2: 2인용 AI 차 — (v0.080 사용자 결정 "1인칭은 다 빼자": 시점 고르기 없이 늘 3인칭)
// 변속(자동/수동)은 고른 걸 다음에도 기억
try { if (localStorage.getItem('steerfone.gearbox') === 'manual') menu.gearbox = 'manual'; } catch (e) { /* 저장 안 되는 브라우저 */ }
// (v0.161 사용자 요청 "처음 하는 사람 난이도 쉬움으로 … 기본 바퀴수 2번으로") 바퀴는 2 (위), AI 실력은 고른 걸 기억 — 기억한 게 없으면 처음 하는 사람은 쉬움, 전에 하던 사람(튜토리얼을 본 사람)은 예전처럼 보통
try { const v = localStorage.getItem('steerfone.level'); menu.level = ['easy', 'normal', 'hard'].includes(v) ? v : localStorage.getItem('steerfone.tut') === '1' ? 'normal' : 'easy'; localStorage.setItem('steerfone.level', menu.level); } catch (e) { menu.level = 'easy'; }
// (v0.220 사용자 "가끔 바퀴수나 난이도 바뀔 때 있는 버그") 바퀴 수도 AI 실력처럼 고른 걸 기억 (고른 적이 없으면 2) — 예전엔 게임을 다시 열 때마다 2로 돌아갔음
try { const n = parseInt(localStorage.getItem('steerfone.laps'), 10); if (n >= LAPS.min && n <= LAPS.max) menu.laps = n; } catch (e) { /* */ }
menu.steer = 'tilt'; try { if (localStorage.getItem('steerfone.steer') === 'btn') menu.steer = 'btn'; } catch (e) { /* */ } // (v0.066) 폰 조향: 기울이기 · 버튼
// (v0.054 사용자 요청 "카메라가 차를 따라가는 감도 설정 가능하게") 3인칭 카메라가 차 방향을 따라가는 빠르기: 느리게·보통·빠르게
menu.camk = 'mid';
menu.sens = 'normal'; try { const v = localStorage.getItem(STEER_SENS_KEY); if (STEER_SENS[v]) menu.sens = v; } catch (e) { /* */ } // (v0.158 폰 한 대 모드 조향 감도 — 핸들 폰과 같은 저장 이름)
try { const v = localStorage.getItem('steerfone.camk'); if (['low', 'mid', 'high'].includes(v)) menu.camk = v; } catch (e) { /* */ }
const CAMK = { low: 0.7, mid: 1, high: 1.4 };
menu.fps = 'auto'; try { if (localStorage.getItem('steerfone.fps') === 'max') menu.fps = 'max'; } catch (e) { /* */ } // (v0.175)
// (v0.080 사용자 요청 "클래식 인게임에 넣어줘") 차: 스포츠카 · 클래식 (2인용은 1P·2P 따로) — 고른 걸 다음에도 기억. AI는 대마다 반반 (사용자 결정)
menu.car = 'sport'; menu.car2 = 'sport';
try { for (const k of ['car', 'car2']) { const v = localStorage.getItem(`steerfone.${k}`); if (KINDS.includes(v)) menu[k] = v; } } catch (e) { /* */ }
// (v0.103 사용자 요청 '색 6가지') 1P·2P 색 (LIVERIES 번호) — 고른 걸 기억. 같은 색은 먼저 고른 사람 것 (사용자 결정), AI는 남은 색
menu.color = 0; menu.color2 = 1;
try { for (const k of ['color', 'color2']) { const v = localStorage.getItem(`steerfone.${k}`); if (v !== null && LIVERIES[+v]) menu[k] = +v; } } catch (e) { /* */ }
const freeColors = (...used) => [1, 2, 3, 4, 5, 0].filter((i) => !used.includes(i));
// (v0.107) 순위표·점수판·미니맵·방 이름표에 쓰는 색: 검정·초록은 어두운 판에 묻혀서 탈것 고르기처럼 밝힌 색
const uiColor = (lv) => (['#16171a', '#0f5b3e'].includes(lv.base) ? hexColor(lv) : lv.base);
const myColor = () => (menu.mode === 'online' && onlineNet.inRoom ? onlineNet.myColor : menu.color);
const AIQ = []; // (v0.161) 다음 판 AI 탈것을 미리 뽑아 둔 것 (모양을 먼저 받아 두려고)
const fillAI = () => { while (AIQ.length < AI_COUNT) AIQ.push(KINDS[Math.floor(Math.random() * KINDS.length)]); return AIQ; };
const aiCar = () => fillAI().shift(); // (v0.095 사용자 결정 '세 가지를 똑같이 섞기' — 지금은 다섯)
const manual = () => menu.gearbox === 'manual';
// 그래픽 등급 (메뉴): 자동 · 아주 낮음 · 낮음 · 중간 · 높음 · 매우 높음 (v0.178). 바꾸면 기기에 기억하고 화면을 다시 불러옴 (나무·그림자 등을 새로 만들어야 해서)
menu.gfx = qualityChoice();
menu.fs = fullscreenAuto() ? 'auto' : 'off'; // (v0.121) 전체화면: 자동 · 끔
// (v0.124 사용자 요청 "ai 좀 유저에 맞춰서 난이도 조금 변경되게") AI 맞춤: 켬(기본)이면 혼자 하는 레이스에서 판 안·판 사이로 AI 실력을 조금씩 맞춤 (js/ai.js FIT·bandBehind)
menu.aifit = (() => { try { return localStorage.getItem('steerfone.aiFit') === 'off' ? 'off' : 'on'; } catch (e) { return 'on'; } })();
const RFIT = { on: false, level: 'normal', done: false }; // 이번 판이 맞춤을 쓰나 (완주하면 한 번 기록)
menu.map = MAP.id; // (v0.044) 맵: 바꾸면 기억하고 다시 불러옴 (나무·땅·벽을 새로 만들어야 해서)
const GFX_NAME = { min: ko('아주 낮음'), low: ko('낮음'), mid: ko('중간'), high: ko('높음'), ultra: ko('매우 높음') };
const gfxAuto = () => (menu.gfx === 'auto' ? (world.Q ? world.Q.name : autoTier()) : autoTier(null)); // (v0.213) '자동'이 실제로 쓰는 등급: 지금 자동이면 쓰고 있는 것, 아니면 자동으로 바꿨을 때 될 것 (바꾸면 '느려서 낮춤' 기억을 지움)
player.manual = manual();
player.kind = menu.car;
// 배경 음악 (v0.024, 사용자가 준 "Sunstruck Drive" — 앞뒤 빈 소리 자르고 소리 크기 맞춤): 첫 터치·클릭·키 뒤부터 계속 반복
// 메뉴 '음악'으로 켜고 끔 (이 기기에 기억). 브라우저는 사용자가 한 번 건드리기 전엔 소리를 못 냄
const bgm = new Audio();
function bgmMap() { const u = new URL(asset(musicFor(MAP.id)), document.baseURI).href; if (bgm.src !== u) { bgm.src = u; musicSync(); } } // (v0.148) 맵마다 다른 곡 (js/music.js)
bgm.loop = true;
bgm.preload = 'auto';
bgm.volume = 0.5; // (v0.083 사용자 "노래 10%정도 줄여줘": 0.55 → 0.5)
// (v0.121 사용자 요청 "배경음량 조절 설정") 메뉴 설정 '배경 음량' 0~100% (기본 50% = 예전 크기), 이 기기에 기억. 효과음은 따로 (그대로)
let musicVol = 50;
try { const v = parseInt(localStorage.getItem('steerfone.musicVol'), 10); if (v >= 0 && v <= 100) musicVol = v; } catch (e) { /* */ }
bgm.volume = musicVol / 100;
try { menu.music = localStorage.getItem('steerfone.music') === 'off' ? 'off' : 'on'; } catch (e) { menu.music = 'on'; }
function musicSync() {
  if (menu.music === 'on' && pageShown()) { if (bgm.paused) bgm.play().catch(() => { /* 아직 건드리기 전 */ }); } else bgm.pause();
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, () => { musicSync(); sfx.unlock(); }, { passive: true });
document.addEventListener('visibilitychange', () => { musicSync(); sfx.visible(pageShown()); });
// 효과음 (v0.030): 시동 뒤 초, 출발 신호 삐 몇 번, 완주음 틀었나, 이번 프레임 차끼리 부딪힌 세기, 옆 차 지나가는 소리 (차마다 지난 앞뒤 거리·마지막 튼 때)
const SND = { startT: 99, beepN: 0, fin: false, crash: 0, crashAt: 0, pass: new Map(), brk: 0, wallT: 0, gear: '', ev: new Map() };
// (v0.086) 부스트 켬 (클래식 로봇은 부스트가 아니라 변신 소리)
const boostOf = (c) => !!c && !c.robotOn && (c.remote ? !!c.boostOn : !!(c.boost && c.boost.on));
// 메뉴·화면 버튼 누르는 소리 (v0.031)
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button')) sfx.play('ui-click', MIX.ui); });
let race = null, lightsT = 0, finishT = 0;
const TEST = { hold: false, lights: null, botsHeld: false, rdt: null, manual: false }; // (v0.074 시험용: rdt = 한 프레임 진짜 시간 고정, manual = 스스로 다음 프레임을 부르지 않음 — 시험이 __sf.frame으로 한 장씩)
// 관전 (v0.036, 사용자 결정: 결승선을 먼저 통과하면 내 차 밖 3인칭으로 빠지고 → 아직 달리는 차를 관전 (v0.080부터 그 차 뒤에서),
// 볼 차는 버튼으로, 온라인에서는 내가 끝난 뒤 친구 차도). car = 보는 차 (null = 내 차), t = 그 차가 끝난 뒤 지난 시간
const WATCH = { car: null, t: 0 };
const AFTER = { finish: 4, next: 3 }; // 완주 뒤 3인칭으로 보는 시간, 보던 차가 끝나면 다음 차로 넘어가기까지 (초, 임시값) // (테스트: lights = 출발 신호 켜진 줄 수 고정)
let tipTimer = 0, tipAt = 0, wrongT = 0, wrongT2 = 0;

function placeAtStart() {
  if (!track) return; // (아직 맵을 만드는 중 — 다 되면 enterMap이 세움)
  const s = track.start();
  player.reset(s.x, s.y, s.heading, s.z);
  player.hint = 0;
}
// (v0.071 처음 화면) 해안: 출발선 근처 모래사장에 세우고 (노을·바다가 가드레일에 안 가리게), 카메라(해 쪽을 봄) 쪽을 보다가
//   왼쪽으로 SHOW.turn만큼 돌려 앞이 화면 가운데를 향하게 (사용자 요청 "차는 왼쪽에서 대각선으로 카메라 쪽을 보게").
//   서킷(이어서 할 때만 처음 화면)은 출발선 40m 앞 오른쪽 차선 (출발 신호 문이 카메라 뒤로 가게). 메뉴로 갈 때 출발선으로
const LOBBY_SPOT = { x: -182, y: -112 };
const LB = { rc: false }; // 처음 화면에 RC카로 자리를 잡았나
function lobbyPlace() {
  if (!track) return;
  if (MAP.id === 'coast') {
    const a = (sunAngles(FREE_TOD).az * Math.PI) / 180, hd = a - SHOW.shift + Math.PI - SHOW.turn; // 나침반 각 (북쪽에서 시계 방향)
    const { x, y } = LOBBY_SPOT, th = Math.PI / 2 - hd, c = Math.cos(th), sn = Math.sin(th);
    const g = (f, l) => track.groundAt(x + c * f - sn * l, y + sn * f + c * l); // 차 앞(f)·왼쪽(l) m 자리 모래 높이
    const rc = player.kind === 'rc', f = rc ? 0.33 : 1.4, w = rc ? 0.28 : 0.8; LB.rc = rc; // (v0.131 RC카는 바퀴 사이가 좁음)
    player.reset(x, y, th, (g(f, w) + g(f, -w) + g(-f, w) + g(-f, -w)) / 4);
    player.pitch = Math.atan((g(f, 0) - g(-f, 0)) / (2 * f)); // 비탈에 맞춰 앞뒤로 기울임
    player.hint = 0;
    return;
  }
  const i = Math.round((track.length - 40) / track.seg) % track.count, d = -2.2;
  player.reset(track.x[i] - track.ty[i] * d, track.y[i] + track.tx[i] * d, Math.atan2(track.ty[i], track.tx[i]), track.z[i]);
  player.hint = i;
}

// ---------- 화면 전환 ----------
let shownAt = 0; // 화면이 바뀐 때
// (v0.220) 달리며 누르고 있던 키는 메뉴가 뜬 뒤에도 눌린 채로 계속 들어와서(되풀이), 튜토리얼이 끝나거나 방장이 메뉴로 가면 모드·바퀴·AI 실력이 저절로 바뀌었음 → 뗐다가 새로 눌러야 먹음
const HELD = { now: new Set(), old: new Set() }; // now: 지금 눌려 있는 키 · old: 그중 달리다 메뉴로 올 때부터 눌려 있던 키
function show(name) {
  if (!['menu', 'lobby'].includes(screen) && ['menu', 'lobby'].includes(name)) HELD.old = new Set(HELD.now);
  const left = !['menu', 'lobby'].includes(screen) && ['menu', 'lobby'].includes(name) && performance.now() - tipAt > 300; // 달리다 메뉴로 나옴
  if (screen !== name) shownAt = performance.now();
  screen = name;
  if (RULEC.on && name !== 'menu') ruleDone(false); // (v0.161)
  if (SLOWQ.on && name !== 'menu') slowDone(null);
  if (PZ.on && !pauseable(name)) pauseClose(); // (v0.158 레이스가 끝나거나 화면이 바뀌면 일시정지 판도 닫힘)
  { const p = pauseable(name); $('menuBtn').classList.toggle('txt', !p); $('menuBtn').querySelector('span').textContent = p ? ko('일시정지') : ko('메뉴'); $('menuBtn').setAttribute('aria-label', p ? ko('일시정지') : ko('메뉴')); }
  if (PD.on && name !== 'score') { PD.s.close(); fadeV = 0.9; } // (v0.115 시상대를 치움)
  if (USH.ph) ushOver(); if (PK.live) { PK.close(); fadeV = 0.9; } // (v0.098 탈것 고르기 무대를 치움 — 장면이 바뀌니 잠깐 어둠에서)
  if (name === 'lobby') setTimeout(() => bgLoad(menu.mode), 900); // (메뉴로 들어갈 때 뒤 그림이 바로 있게)
  world.lobbySun(name === 'lobby'); // (v0.071 처음 화면은 노을 — 서킷도)
  $('lobby').hidden = name !== 'lobby';
  $('menu').hidden = name !== 'menu';
  paintMe();
  $('finish').hidden = name !== 'finish';
  $('score').hidden = name !== 'score'; // (v0.047 점수 합산)
  $('hud').hidden = !['grid', 'race', 'free', 'finish', 'watch'].includes(name); document.body.classList.toggle('drv', name === 'race' || name === 'free'); // (drv: 달리는 중 — 안내 글을 차 위쪽에)
  $('raceHud').hidden = !['grid', 'race', 'finish', 'watch'].includes(name);
  $('watchBar').hidden = name !== 'watch';
  if (name === 'watch' || left) { tipTimer = 0; $('tip').classList.add('off'); } // (운전하는 법 안내가 남아 있지 않게 · v0.216 메뉴에도 — 출발하고 바로 나오면 '빨간 불이 다 꺼지면…'이 메뉴 위에 떠 있었음)
  $('freeHud').hidden = name !== 'free';
  soloPads();
  $('soloBtns').hidden = !(SOLO.on && ['race', 'free'].includes(name));
  $('soloShift').hidden = !(SOLO.on && shifts() && ['grid', 'race', 'free'].includes(name)); document.body.classList.toggle('man', shifts());
  keyHint();
  if (name === 'menu') { setPanel(false); drawMenu(); if (!BG.pre) { BG.pre = true; setTimeout(() => { for (const k of ['set', 'race', 'free', 'online', 'split']) bgLoad(k); }, 1200); } }
  sendUi();
}
// 메뉴 안 '설정' 판 (v0.045): 변속·폰 조향·카메라·음악·그래픽 — 메뉴로 올 때마다 처음 판부터
function setPanel(on, focus = false) {
  const was = !$('mSet').hidden;
  $('mMain').hidden = on;
  $('mSet').hidden = !on;
  if (on) { GFXP.v = null; SETC.k = ''; } else if (was && GFXP.v) { const v = GFXP.v; GFXP.v = null; if (v !== menu.gfx) { changeGfx(v); return; } } // (v0.170 그래픽은 설정을 나갈 때 바꿈)
  drawOpts(); menuBg();
  if (focus) (on ? OPTB.find((b) => b.closest('#mSet') && !b.hidden) : $('setBtn')).focus({ preventScroll: true }); // (눌러서 열고 닫을 때만 — 키보드로 이어서 고르게)
}

// 새 판 (v0.034): 차 손상·길에 떨어진 조각 처음으로
function freshCars() {
  WATCH.car = null; WATCH.t = 0;
  player.dmg.reset();
  for (const c of bots) c.dmg.reset();
  world.clearWreck();
  for (const c of [player, ...bots]) c.deadT = c.safeT = 0;
  for (const id of ['notes', 'notes2']) if ($(id)) $(id).textContent = ''; HUDD.t = H2.hd.t = 0; // (v0.250 부서지자마자 '처음부터'를 누르면 앞 판의 부품 알림과 드리프트 표시가 새 판 출발선에 남았음)
}

// 2인용 화면 켜고 끔 (v0.042)
function splitMode(on) {
  world.setSplit(on);
  sfx.setSplit(on);
  document.body.classList.toggle('split', on);
  $('p2Tag').hidden = !on;
  if (on) p2Hud();
  for (const id of ['rb2', 'notes2', 'retire2', 'own2']) { const el = document.getElementById(id); if (el) el.hidden = !on; }
}

function enterMenu() {
  if (PZ.on) { PZ.on = false; $('pzBox').hidden = true; } // (v0.158)
  const first = screen === 'lobby' && !pendingJoin && !P2.link && !tutSeen(); // (v0.075 처음 한 번: 처음 화면에서 들어오면 바로 튜토리얼)
  const leave = MAP.tut && !first && TUTBACK; if (TUT.on) tutStop();
  if (leave) { const v = TUTBACK; TUTBACK = ''; changeMap(v); return; } // (연습 서킷에서 나옴 → 하던 맵의 메뉴로)
  if (LOST.size) { LOST.clear(); paused = false; $('pause').hidden = true; }
  netWait('qr', false); netWait('lost', false);
  if (screen === 'lobby') placeAtStart(); // (v0.071 처음 화면에선 출발선 앞에 세워 뒀음)
  if (onlineNet && onlineNet.role === 'host' && race && race.online) onlineNet.toRoom(); // 방장이 메뉴로 → 다들 방으로
  GP.on = false;
  clearGame();
  if (MP.open) mapPicker(false);
  show('menu');
  if (first) { startGame(true); return; }
  if (CTRL.want) ctrlCard(CTRL.want); // (v0.175)
  slowAsk(); // (v0.249)
  if (pendingJoin && net.code) { const c = pendingJoin; pendingJoin = null; menu.mode = 'online'; drawMenu(); doJoin(c); }
}
// 하던 판을 치움 (메뉴로 갈 때 · 맵을 갈아 끼울 때)
function clearGame() {
  if (USH.ph) ushOver(); // (v0.243)
  if (TUT.on) tutStop(); // (v0.205 튜토리얼을 하던 친구: 방장이 맵을 바꾸면 할 일 판이 메뉴에 남던 것)
  if (isSplit()) splitMode(false);
  swapClear();
  for (const c of [player, ...bots]) ultLeave(c); // (v0.235 필살기를 쓰다가 메뉴로 나오면 전투기로 뜬 채·느려진 채 메뉴 뒤에 남던 것)
  race = null;
  scoreReset();
  slomoEnd(); jumpReset(); ghostStop();
  freshCars();
  setOthers([]);
  world.setOpponents(0);
  world.setTime(FREE_TOD, true);
}

// 처음 화면으로 (v0.119 사용자 요청 "메인화면으로 갈 수 있게 … 제일 처음 화면"): 메뉴 오른쪽 위 '처음 화면'·Esc → 어떻게 할지(이 폰·키보드·폰 핸들)부터 다시 고름
let homeHold = false; // 이미 맞춰 둔 폰 핸들이 연결된 채 왔으면 폰 값이 와도 저절로 메뉴로 안 돌아감 ('연결된 폰으로 하기'나 폰의 '메뉴'를 눌러야)
function goHome() {
  if (screen !== 'menu' || PK.on || MP.open) return;
  if (onlineNet.inRoom) { onlineNet.leave(); onMsg(''); } // (온라인 방에 있었으면 방에서도 나감)
  kbMode = paused = false;
  $('pause').hidden = true;
  if (SOLO.on) { SOLO.on = false; soloLayout(); }
  homeHold = !!P1.link && !!P1.zeroed;
  $('lbPhone').hidden = !homeHold;
  fadeV = 0.9; // (차 자리가 바뀌니 잠깐 어둠에서)
  show('lobby');
  lobbyPlace();
  world.setTime(FREE_TOD, true);
  lobbyQr(!!P1.link && !homeHold);
}
function homePhone() { if (screen !== 'lobby' || !homeHold) return; homeHold = false; enterMenu(); }

// ---------- 레이스 방식 (v0.141, js/modes.js) ----------
const ruleNow = () => (['race', 'split', 'online'].includes(menu.mode) ? menu.rule : 'race'); // (v0.148 온라인도: 방장이 고름)
const pkGo = () => ko('맵 고르기');
// 그랑프리: i번째 맵, tot 지난 맵까지 점수, cars 나오는 차들 (맵이 바뀌어도 같은 AI·탈것·색), next 이번 맵까지 점수
const GP = { on: false, i: 0, maps: [], tot: {}, next: {}, cars: null };
const gpMore = () => !!race && race.rule === 'gp' && GP.on && GP.i < GP.maps.length - 1;
const gpNow = (id) => gpList(PLAY_MAPS, id, menu.gpn, MP.sel); // (v0.249 고른 맵들. 안 골랐으면 그 맵부터 차례로)
function gpStart() { Object.assign(GP, { on: true, i: 0, maps: gpNow(MAP.id), tot: {}, next: {}, cars: null }); }
// (v0.156 사용자 요청 "결과 화면에 다음 맵 버튼") 고른 탈것·설정 그대로 다음 맵으로 바로 출발 (온라인·그랑프리 중간은 빼고 — 거긴 첫 단추가 다음 맵)
const canNextMap = () => !!race && !race.online && !gpMore();
// 하나씩만 두는 기기(폰)도 결과 화면에 있는 동안 다음 맵은 미리 만들어 둠 (v0.202)
function upNext() { world.readyFor(fillAI()).catch(() => {}); const id = gpMore() ? GP.maps[GP.i + 1] : canNextMap() ? nextMapId(MAP.id) : ''; if (id && !ROOMY && !SWP.regear) mapJob(id); }
function nextMapPress() {
  if (screen !== 'score' || !SC.done || !canNextMap() || GP.going) return;
  GP.on = false; GP.going = true;
  changeMap(nextMapId(MAP.id), () => startGame());
}
function againPress() { // 점수 화면의 첫 단추: 그랑프리 중간이면 다음 맵, 아니면 다시 하기
  if (race && race.online && onlineNet.role !== 'host') return; // (온라인 친구: 방장이 정함)
  if (!gpMore()) { enterMenu(); startPress(true); return; } // (사용자 "다시할 때 캐릭터부터 다시하게 해주고": 탈것 고르기부터. 온라인은 방장이 누르면 다 같이 방으로 가서 고름)
  if (GP.going) return;
  GP.going = true; GP.i++; GP.tot = GP.next;
  const map = GP.maps[GP.i];
  const online = race.online; if (online) onlineNet.broadcast({ t: 'map', map, gp: { i: GP.i, maps: GP.maps, tot: GP.tot } }); // (친구들도 같이 다음 맵으로 — 방은 그대로)
  changeMap(map, () => startGame()); if (online) roomRule(true, true);
}
// (v0.202) 온라인에서 방장이 맵을 바꿈: 방을 그대로 둔 채 다들 맵만 갈아 끼우고, 다 만들면 방장에게 알림(ready). 방장은 다 될 때까지 기다렸다 같이 출발 (늦어도 FRIENDS_T초)
//   (v0.148~v0.201은 페이지를 다시 불러와서, 방을 다시 열고 친구들이 다시 들어와야 했음)
const FRIENDS_T = 25; // 방장이 기다리는 최대 초 (내가 정한 값)
let friendsN = 0;
function friendsReady(fn, n = 0, t0 = performance.now(), lim = FRIENDS_T) {
  if (!n) {
    n = ++friendsN; const same = onlineNet.ready(MAP.id);
    if (!race) { // (v0.208) 방에서 출발: 맵이 그대로여도 이 방식이 처음인 사람은 설명부터 봄 (다들 같은 맵이면 그만큼만 기다림)
      if (same) lim = LDR.first + 2;
      onlineNet.unready(); if (!SWP.on && !ruleSeen(menu.rule)) { curtain(MAP.id); roomRule(true); }
      onlineNet.broadcast({ t: 'map', map: MAP.id, go: 1, ...gpTell() });
    } else if (!same) onlineNet.broadcast({ t: 'map', map: MAP.id }); // (v0.205 방장이 혼자 다른 맵에서 놀다 와서 출발하면, 친구들은 맵이 바뀐 걸 몰라서 25초를 다 기다리던 것)
  }
  if (n !== friendsN) return; // (v0.205 기다리는 동안 '시작'을 또 눌렀음: 나중 것만 — 예전엔 두 번 출발했음)
  const all = onlineNet.ready(MAP.id), late = performance.now() - t0 > lim * 1000;
  if (late || (all && !(SWP.on && performance.now() < LDR.end))) { roomOk(); fn(); return; }
  if (!all) { if (SWP.on) $('ldTxt').textContent = ko('친구들을 기다리는 중이에요'); else showTip(ko('친구들을 기다리는 중이에요'), 1); }
  setTimeout(() => { if (onlineNet.role === 'host' && menu.mode === 'online') friendsReady(fn, n, t0, lim); else SWP.until = 0; }, 150);
}
// (v0.208 사용자 "맵 바꿀 때 온라인 방 사람 다 모드 설명 나오게좀") 방장이 맵을 바꾸면 방 사람 모두의 덮개에 지금 방식의 설명. 맵이 그대로여도 그 방식이 처음인 사람에게는 나옴
//   처음 보는 방식: '알겠어요'를 누르거나 first초 · 본 방식: again초 · 그랑프리 다음 맵: 만드는 동안만. 다들 볼 때까지 방장이 기다렸다 같이 출발 (초는 내가 정한 값)
const LDR = { first: 8, again: 3, end: 0, ask: false, go: false };
const roomLines = (r) => ruleLines(r) || [ko`${menu.laps}바퀴를 달려요`, ko('먼저 들어올수록 점수를 많이 받아요'), ko('드리프트와 점프 점수까지 더해서 가장 높으면 우승이에요')];
function roomRule(go, next = false) { // 덮은 다음에 부름(curtain). go: 곧 방장이 출발함 → 그때까지 덮어 둠, next: 그랑프리 다음 맵
  const r = menu.rule, now = performance.now();
  LDR.go = go; LDR.ask = !ruleSeen(r); LDR.end = now + (LDR.ask ? LDR.first : next ? 0 : LDR.again) * 1000;
  SWP.until = go ? now + (FRIENDS_T + 5) * 1000 : LDR.end;
  $('lrTitle').textContent = RULES[r]; $('lrLines').innerHTML = roomLines(r).map((t) => `<li>${t}</li>`).join('');
  $('lrPic').innerHTML = rulePic(r, { kind: menu.car, color: menu.color, n: menu.gpn, maps: GP.on ? GP.maps : gpNow(SWP.id) });
  $('lrOk').hidden = !LDR.ask; $('ldRule').hidden = false; if (LDR.ask) $('lrOk').focus({ preventScroll: true });
  sendUi();
}
function roomOk() { // 다 봄 (눌렀거나 시간이 지남)
  if (!LDR.ask) return;
  LDR.ask = false; LDR.end = 0; if (!LDR.go) SWP.until = 0;
  ruleMark(menu.rule); $('lrOk').hidden = true; sendUi();
}
$('lrOk').onclick = () => roomOk();
// 친구: 맵도 다 되고 설명도 다 봤으면 방장에게 알림
async function sayMap(id) {
  while (!W3.ok || (SWP.on && performance.now() < LDR.end)) await sleep(60);
  roomOk(); if (MAP.id !== id || onlineNet.role !== 'guest') return;
  onlineNet.sayReady(id); if (SWP.on && LDR.go) $('ldTxt').textContent = ko('친구들을 기다리는 중이에요');
}
// 서바이벌: 바퀴마다 꼴찌가 펑 → 한 대 남으면 우승
//   (v0.148 온라인) 방장만 정하고 {t:'surv'}로 알림 — 친구 기기는 받은 대로 (기기마다 따로 정하면 어긋날 수 있어서)
function survTick() {
  if (race.online && onlineNet.role !== 'host') return;
  const r = survivalOut(race.racers, race.round);
  if (r) survOut(r, race.time);
  const run = race.racers.filter((x) => !x.done && !x.car.quit);
  if (run.length === 1) survWin(run[0], race.time); // (v0.188 잠깐 소식이 끊긴 친구 때문에 서바이벌이 끝나던 것 — 정말 나간 차만 뺌)
}
function survOut(r, at) {
  if (r.out !== null) return;
  r.out = at; race.round++;
  const c = r.car, left = race.racers.filter((x) => !x.done && !x.car.quit).length, w = who(c), me = c === player || c.p2;
  if (c.swap) swapStop(c); // (v0.150 자리 뺏기 중이면 먼저 돌려줌)
  if (!c.remote) { c.ride = null; c.robotOn = false; c.bigT = 0; c.skyT = 0; c.safeT = 0; c.dmg.god = false; c.dmg.blast(); } // (온라인: 펑은 그 차를 모는 기기가 → 손상 소식으로 다들에게)
  showTip(me ? ko`${isSplit() ? `${w.name} ` : ''}탈락! 꼴찌로 ${race.round - 1}바퀴를 끝냈어요` : ko`${w.name} 탈락${left > 1 ? ko`, ${left}대 남았어요` : ''}`, 3);
  if (me) { if (c.p2) buzz2([120, 60, 260]); else buzz([120, 60, 260]); } // (v0.191 2P가 탈락하면 2P 폰이 떨림 — 예전엔 1P 폰)
  if (race.online && onlineNet.role === 'host') onlineNet.broadcast({ t: 'surv', out: c.meta.id, at });
}
function survWin(r, at) {
  if (r.finish !== null) return;
  r.finish = at;
  if (r.car === player || r.car.p2) showTip(ko`${isSplit() ? `${who(r.car).name} ` : ''}끝까지 살아남았어요!`, 3);
  if (race.online && onlineNet.role === 'host') onlineNet.broadcast({ t: 'surv', win: r.car.meta.id, at });
}
// 친구: 방장이 정한 탈락·우승
function survMsg(d) {
  if (!race || !race.online || race.rule !== 'surv' || race.over) return;
  const of = (id) => race.racers.find((x) => x.car.meta.id === id);
  if (d.out && of(d.out)) survOut(of(d.out), d.at);
  if (d.win && of(d.win)) survWin(of(d.win), d.at);
}
// 화면 위 경고: 이번 바퀴 꼴찌면 탈락까지 남은 거리 (바로 앞차가 결승선까지)
function drawElim(el, c) {
  let t = '';
  if (race && race.rule === 'surv' && c && screen === 'race' && !race.racer(c).done) {
    const run = race.standings().filter((r) => !r.done), k = run.findIndex((r) => r.car === c);
    if (k === run.length - 1 && run.length > 1 && race.time > KHINT.T + 0.5) { // (2인용은 조작키가 있던 자리라 그다음에)
      const left = Math.max(0, race.round * track.length - race.progress(run[k - 1]));
      t = ko`꼴찌! 탈락까지 ${left >= 100 ? Math.round(left / 10) * 10 : Math.round(left)}m`;
      el.classList.toggle('hurry', left < 300);
    }
  }
  if (el._t !== t) { el._t = t; el.textContent = t; el.hidden = !t; }
}

// (v0.160 사용자 요청 "서킷은 튜토리얼용으로") 튜토리얼은 연습 서킷에서: 다른 맵이면 서킷으로 바꿔 바로 시작, 끝나면 하던 맵의 메뉴로
let TUTBACK = ''; // 튜토리얼이 끝나면 돌아갈 맵 (연습 서킷에 있는 동안만)
function startGame(tut = false) { // tut: (v0.075) 튜토리얼 — 자유 주행처럼 혼자, 그 위에 할 일 판
  if (!W3.ok) { needWorld(() => startGame(tut)); return; }
  if (tut && !MAP.tut) { TUTBACK = MAP.id; changeMap('circuit', () => startGame(true)); return; }
  if (!tut && menu.mode === 'online' && onlineNet.role !== 'host') return; // 온라인: 방장만 시작
  if (tut || ruleNow() !== 'gp') GP.on = false; else if (!GP.on) gpStart();
  GP.going = false;
  if (isSplit() && (tut || menu.mode !== 'split')) splitMode(false);
  if (!tut && menu.mode === 'split') { // (v0.042) 한 화면 2인용: 1P·2P + AI 0·2대, 출발 자리는 섞음
    const n = menu.ai2 === 'on' ? 4 : 2, grid = [...Array(n).keys()].sort(() => Math.random() - 0.5);
    const c2 = menu.color2 === menu.color ? freeColors(menu.color)[0] : menu.color2, rest = freeColors(menu.color, c2);
    const cars = [{ id: 'me', grid: grid[0], lv: menu.color, car: menu.car }, { id: 'p1', grid: grid[1], lv: c2, car: menu.car2 }];
    for (let a = 0; a < n - 2; a++) cars.push({ id: `a${a}`, grid: grid[a + 2], lv: rest[a], car: aiCar() });
    startSound(menu.car);
    kitsThen(cars, () => beginRace({ laps: menu.laps, level: menu.level, cars, split: true }, 'me'));
    return;
  }
  wrongT = wrongT2 = 0;
  SND.startT = 0; SND.beepN = 0; SND.fin = false; SND.pass.clear(); SND.brk = 0; SND.wallT = 0; SND.gear = '';
  startSound(tut ? 'sport' : menu.car); // 시동
  if (world.winterView) world.winterView.resetMen(); if (world.cityW) world.cityW.reset(); if (world.blockW) world.blockW.reset();
  if (track.rails) track.rails.reset(); // 새 판: 가드레일 다시 멀쩡하게
  freshCars();
  if (tut || menu.mode === 'free') {
    race = null;
    player.stats = null; // (v0.060) 자유 주행 드리프트 평가는 새로
    setOthers([]);
    player.meta = { id: 'me', name: ko('나'), lv: LIVERIES[menu.color] }; world.setPlayerLivery(player.meta.lv);
    player.kind = tut ? 'sport' : menu.car; world.setPlayerKind(player.kind); boostLabel(); // (v0.080 · v0.220 사용자 요청 "튜툐리얼 탈것 상관없이 스포츠카 나오게")
    world.setOpponents(0);
    world.setTime(FREE_TOD, true);
    placeAtStart();
    player.boostReset(); ultNewRace(player);
    lapReset(true);
    jumpReset(); // (v0.074 자유 주행: 처음 한 번)
    show('free');
    if (tut) { tutStart(); ghostStart(); return; }
    ghostStart(); // (v0.103 이 맵·탈것의 기록·유령)
    showTip(soloBtn() ? ko`꺾으면서 드리프트를 누르면 미끄러져요\n${skillTip()[0]}` : SOLO.on ? ko('폰을 돌려서 꺾어요. 화면 오른쪽은 가속, 왼쪽은 브레이크\n양쪽을 같이 누르면 드리프트예요')
      : padL() ? ko`${padL().rt}로 달리고 ${padL().a}로 드리프트해요\n${padL().x}는 ${boostName(player.kind)}, 십자키 ↑는 복귀${shifts() ? ko`, ${padL().lb}와 ${padL().rb}는 변속` : ''}`
      : kbMode ? ko`WASD로 달리고 스페이스로 드리프트해요\nF는 ${boostName(player.kind)}, R은 복귀${shifts() ? ko(', E와 Q는 변속') : ''}` : ko('오른쪽 엄지로 가속, 왼쪽 엄지로 브레이크\n둘 다 누르면 드리프트예요'), 11); // (v0.220 조작키 안내도 5초 더: 6 → 11초)
    return;
  }
  if (menu.mode === 'online') { friendsReady(onlineStart); return; }
  // 레이스: 내 자리는 무작위, 나머지 자리는 AI
  const mySlot = Math.floor(Math.random() * (AI_COUNT + 1));
  const slots = [...Array(AI_COUNT + 1).keys()].filter((k) => k !== mySlot), rest = freeColors(menu.color);
  const cars = [{ id: 'me', grid: mySlot, lv: menu.color, car: menu.car }, ...bots.map((c, k) => ({ id: `a${k}`, grid: slots[k], lv: rest[k], car: aiCar() }))];
  kitsThen(cars, () => beginRace({ laps: menu.laps, level: menu.level, cars }, 'me'));
}
// (v0.215) 이번 판에 나올 탈것 모양이 아직이면(켜자마자 빨리 출발했을 때) 맵 사진으로 덮고 받은 뒤에 출발, 늦어도 2.5초.
//   v0.161에 넣었는데 v0.202에서 빠져서, 그 뒤로 일찍 출발하면 말·오토바이·썰매 같은 AI가 그 판 내내 스포츠카로 보였음
function kitsThen(cars, fn) {
  const kinds = (ruleNow() === 'gp' && GP.cars ? GP.cars : cars).map((c) => c.car), was = screen; if (!world.missing(kinds).length) { fn(); return; }
  curtain(MAP.id); SWP.until = performance.now() + 2600;
  Promise.race([world.readyFor(kinds).catch(() => {}), sleep(2500)]).then(() => { SWP.until = 0; if (screen === was) fn(); });
}

// 시작 소리: 차는 시동, 말은 울음 (v0.095)
function startSound(kind) { if (kind === 'bit') sfx.play('bit-on', MIX.bitOn); else if (kind === 'rc') sfx.play('rc-on', MIX.rcOn); else if (kind === 'sled') sfx.play('bells-up', MIX.bellsUp); else if (kind === 'runner') sfx.play('jump-air', MIX.jumpAir * 0.6, 1.2); else if (kind === 'horse') sfx.play('horse-neigh', MIX.neigh); else sfx.play('engine-start', MIX.start); }
// 레이스 시작 (오프라인·온라인 같이): msg.cars = [{ id, grid(출발 자리), lv(LIVERIES 번호), car('sport' | 'classic' | 'horse') }], myId = 그중 내 차
// 온라인 id: 사람 p0~p3(방 자리), AI a0~a2 — AI는 방장 기기가 몰고 다른 기기에선 받은 상태로
function beginRace(msg, myId) {
  const rule = msg.online ? (RULES[msg.rule] ? msg.rule : 'race') : ruleNow(); // (v0.148 온라인: 방장이 고른 방식)
  if (rule === 'gp' && msg.online) { if (msg.gp) Object.assign(GP, msg.gp, { on: true }); GP.going = false; } // (차·색은 방장이 이미 맞춰 보냄)
  else if (rule === 'gp') GP.cars = gpKeep(msg.cars, GP.cars);
  if (rule === 'surv') msg.laps = survLaps(msg.cars.length); // (한 바퀴에 한 대씩)
  else if (rule === 'gp') msg.laps = GP_LAPS; // (v0.157 그랑프리는 맵마다 한 바퀴)
  wrongT = wrongT2 = 0;
  if (TUT.on) tutStop(); // (v0.075 온라인 방장이 출발하면 튜토리얼은 끝)
  ghostStop();
  jumpReset(); // (v0.074 레이스: 첫 바퀴 첫 점프)
  SND.startT = 0; SND.beepN = 0; SND.fin = false; SND.pass.clear(); SND.brk = 0; SND.wallT = 0; SND.gear = '';
  if (world.winterView) world.winterView.resetMen(); if (world.cityW) world.cityW.reset(); if (world.blockW) world.blockW.reset();
  if (track.rails) track.rails.reset();
  swapClear(); // (v0.150 자리 뺏기를 풀고 나서 차 종류를 정함)
  freshCars();
  const put = (car, slot) => {
    const g = gridSpot(track, slot);
    car.reset(g.x, g.y, g.heading, g.z);
    car.hint = g.hint;
    car.step(0, { steer: 0, gas: 0, brake: 0 }, track); // 높이·코스 위치 맞추기
  };
  const online = msg.online, host = online && onlineNet.role === 'host', split = !!msg.split;
  const list = [];
  let k = 0;
  for (const e of msg.cars) {
    if (e.id === myId) {
      put(player, e.grid);
      player.meta = { id: e.id, name: split ? '1P' : ko('나'), lv: LIVERIES[e.lv] };
      player.kind = e.car || 'sport';
      continue;
    }
    const c = bots[k++];
    if (!c) break;
    put(c, e.grid);
    const ai = e.id[0] === 'a';
    c.remote = online && !(ai && host); // 방장 기기가 아닌 곳의 AI, 그리고 다른 사람 차
    c.net = null; c.gone = false; c.quit = false; c.relay = null; c.netT = 0; // (v0.188 지난 레이스의 남은 소식을 지움 — 다시 하기 뒤 친구가 출발선에서 '완주'로 뜨던 것)
    c.p2 = split && !ai; // (v0.042) 이 화면 2P: 사람처럼 (ABS 없음 · 맵 밖은 R로만 복귀 · 변속은 메뉴대로)
    c.autoReturn = !c.p2; c.abs = !c.p2; c.manual = c.p2 ? manual() : false;
    c.meta = { id: e.id, name: ai ? `AI ${+e.id.slice(1) + 1}` : split ? '2P' : onlineNet.nameOf(+e.id.slice(1)), lv: LIVERIES[e.lv] }; // (v0.239 적은 이름, 없으면 P1~P4)
    c.kind = e.car || 'sport';
    list.push(c);
  }
  setOthers(list);
  // (v0.124) AI 맞춤은 혼자 하는 레이스만 (온라인·2인용은 모두에게 같은 AI)
  RFIT.on = menu.aifit === 'on' && !online && !split; RFIT.level = msg.level; RFIT.done = false;
  const adapt = RFIT.on ? loadFit(msg.level) : 0;
  const turn = Math.floor(Math.random() * 3); // (v0.251 쉬움: 가까이 붙는 AI가 판마다 다르게)
  drivers.forEach((d, k) => { d.setLevel(msg.level, { fit: RFIT.on, adapt, cut: AI.cut, spot: (k + turn) % 3 }); d.side = 0; d.stuckT = d.backT = 0; });
  world.setOpponents(others.length, others.map((c) => c.meta.lv), others.map((c) => c.kind));
  world.setPlayerLivery(player.meta.lv);
  world.setPlayerKind(player.kind);
  boostLabel();
  race = new Race(track, [player, ...others], msg.laps); race.rule = rule; race.round = 1;
  for (const c of [player, ...others]) { c.stats = new CarStats(); c.boostReset(); ultNewRace(c, ULT_START); } // (v0.047 점수 합산) 그 차를 모는 기기가 셈 · (v0.048) 부스트 게이지 처음으로
  scoreReset();
  race.online = !!online;
  race.split = split;
  p2car = split ? others.find((c) => c.p2) || null : null;
  if (split && !p2car) { race.split = false; }
  splitMode(race.split);
  P2.fin = false;
  GAP.log.clear(); towerReset(); // (v0.065 줄을 새로)
  lightsT = -START.cam.hold; finishT = 0; // (v0.210 신호등부터 비추는 동안은 −)
  partyReset(); // (v0.055)
  REC.list = [player, ...others]; REC.reset(REC.list.length); RPL.on = null; RPL.dm = []; // (v0.057 리플레이 기록)
  REC.list.forEach((c, k) => { c.dmg.onEv = (e) => REC.dmg(k, screen === 'grid' ? lightsT - ST.out : race ? race.time : 0, e); }); // (v0.058 부서짐도)
  // (v0.051 출발) 불이 꺼지는 때 (무작위 — 온라인은 방장이 정한 것), 사람 차마다 부정 출발·반응, AI 반응
  ST.out = msg.out ?? lightsOutAt(); ST.outAt = 0; ST.tip = true;
  ST.me = [{ k: 1, car: player, jumped: false, react: null }];
  if (race.split && p2car) ST.me.push({ k: 2, car: p2car, jumped: false, react: null });
  drivers.forEach((d) => { d.react = aiReact(msg.level); d.go = false; });
  reactHide();
  todMax = 0;
  world.setTime(0, true);
  lapReset();
  ghostStart(true); // (v0.180 레이스에서도 바퀴 기록 저장)
  show('grid');
  if (!isSplit()) { const w = padL() ? ko`${padL().rt}를` : kbMode && !SOLO.on ? ko('W를') : ko('가속을'); showTip(rule === 'gp' ? ko`그랑프리 ${GP.i + 1}/${GP.maps.length}, ${MAP.name}\n빨간 불이 다 꺼지면 ${w} 누르세요` : rule === 'surv' ? ko`한 바퀴마다 꼴찌가 터져요\n빨간 불이 다 꺼지면 ${w} 누르세요` : ko`빨간 불이 다 꺼지면 ${w} 누르세요\n먼저 누르면 부정 출발이에요`, 6.5); } else { tipTimer = 0; $('tip').classList.add('off'); } // (v0.205 혼자 하던 판의 안내가 2인용 화면 글쇠 위에 남던 것)
}

// ---------- 출발 (v0.051): 부정 출발·반응 시간·출발 부스트 ----------
const ST = { out: 5, outAt: 0, me: [], tip: false };
const gasOf = (k) => (k === 1 ? input.gas : input2.gas);
// (v0.210) 출발 카메라: 0 신호등 앞 ~ 1 차 뒤 ~ 2 출발하고 제자리
const gridCam = () => (TEST.hold || !race ? 2 : screen === 'grid' ? startCam(lightsT) : screen === 'race' ? 1 + Math.min(1, race.time / START.cam.out) : 2);
// 빨간 불이 켜진 동안 가속: 앞으로 움찔(불이 꺼질 때까지는 세워 둠) + 엔진 고장 (불이 꺼진 때부터 5초 힘 절반, 보닛 연기)
function jumpStart(m, early, lurch = true) {
  m.jumped = true;
  if (lurch) m.car.u = Math.max(m.car.u || 0, START.jump.lurch);
  m.car.penT = Math.max(m.car.penT || 0, Math.max(0, ST.out - lightsT) + START.jump.t);
  if (m.car.stats) { m.car.stats.jumped = true; m.car.stats.ev.jumpAt = early; } // (v0.057 리플레이: 얼마나 일찍 = 그 레이스 시각)
  reactShow(m.k, early, true);
  if (m.k === 1) buzz([90, 50, 180]);
}
// 불이 다 꺼짐 = 출발
function lightsOut(now) {
  tipTimer = 0; $('tip').classList.add('off'); $('tip').textContent = ''; // (v0.238 '빨간 불이 다 꺼지면…'은 꺼지는 순간 지움 — 예전엔 출발하고도 2~3초 남아 내 차를 덮었음)
  show('race'); sfx.play('start-go', MIX.go);
  ST.outAt = now;
  for (const m of ST.me) if (m.jumped) m.car.penT = Math.max(m.car.penT, START.jump.t);
}
// 불이 꺼진 뒤: 처음 가속을 누른 때 = 반응 시간 (누른 순간 시각으로, 폰은 신호가 온 시각) → 출발 부스트
function startTick() {
  for (const m of ST.me) {
    if (m.jumped || m.react !== null || gasOf(m.k) <= 0.5) continue;
    const ev = PRESS[m.k], r = ev >= ST.outAt - 250 ? (ev - ST.outAt) / 1000 : race.time;
    if (r < 0) { jumpStart(m, r, false); m.car.penT = START.jump.t; continue; } // 불이 꺼지는 바로 그 프레임 전에 누름
    m.react = r;
    m.car.launchT = launchFor(r);
    if (m.car.stats) m.car.stats.react = r;
    reactShow(m.k, r, false, m.car.launchT);
  }
  keyTick();
  if (ST.tip && race.time > 3 && $('keys').hidden) { // 출발하고 나서 부스트 알림 (v0.048 · v0.220 조작키가 사라진 다음에)
    ST.tip = false;
    if (!isSplit()) showTip(skillTip().join('\n'), 5); // (2인용은 글쇠 안내에 있음)
  }
}
// (v0.170 짧게 두 줄로) 능력 쓰는 법: 어느 단추인지(화면 단추 · F · 가속 두 번) + 알아 두면 좋은 것
const skillKey = (name) => (padL() ? ko`${padL().x}를` : soloBtn() ? ko`${name} 단추를` : kbMode && !SOLO.on ? ko('F를') : ko('가속을 두 번'));
function skillTip(k = player.kind) {
  const key = skillKey(boostName(k));
  return k === 'runner' ? [ko`게이지가 가득 찼을 때 ${key} 누르면 옆 탈것을 빼앗아 ${STEAL.dur}초 동안 몰아요`, ko('안 부딪히면 점점 빨라져요')]
    : k === 'sled' ? [ko`${key} 누르고 있으면 하늘을 날아요`, ko('떼면 다시 내려와요')]
    : k === 'horse' ? [ko`${key} 누르면 차와 가드레일을 뛰어넘어요`, ko('풀밭과 모래에서도 안 느려져요')]
    : k === 'classic' ? [ko`게이지가 절반 찼을 때 ${key} 누르면 팔이 나가요`, ko('앞차를 잡아당기고 앞질러요')]
    : k === 'rc' ? [ko`게이지가 가득 찼을 때 ${key} 누르면 ${RADIO.dur}초 동안 커져요`, ko('출발선에 선 주인이 차에 치이면 잠깐 조종을 못 해요')]
    : k === 'bike' ? [ko`${key} 누르고 있으면 앞바퀴를 들고 앞차를 넘어요`, ko('공중에서 또 누르면 한 바퀴 더 돌아요')]
    : k === 'bit' ? [ko`${key} 누르면 앞차를 지나 ${BIT.dist}m 앞으로 가요`, ko('부서져도 한 번은 바로 이어서 달려요')]
    : [ko`${key} 누르고 있으면 빨라져요`, ko('드리프트하거나 앞차 뒤에 붙으면 게이지가 차요')];
}
// (v0.170) 키보드로 할 때: 화면 아래에 키 (예전엔 왼쪽 위에 늘 작은 글로 있었음). 출발 전부터, (v0.220 사용자 "조작키 좀 더 오래 남게" → 결정 '5초 더') 불이 꺼지고 KHINT.T초까지
const KHINT = { T: 5, on: false };
function keyTick() { if (!KHINT.on || screen !== 'race' || !race || race.time < KHINT.T) return; KHINT.on = false; for (const id of ['keys', 'keys2']) $(id).classList.add('out'); setTimeout(() => { if (!KHINT.on) keyHint(); }, 400); }
function keyHint() {
  const p1 = padL(0), p2 = padL(1), on = (screen === 'grid' || (screen === 'race' && !!race && race.time < KHINT.T)) && (!SOLO.on || !!p1) && !TUT.on, row = (a) => a.map(([k, t]) => `<span>${(Array.isArray(k) ? k : k.split(' ')).map((x) => `<kbd>${x}</kbd>`).join('')}${t}</span>`).join('');
  const one = on && (!!p1 || (isSplit() ? !p1Phone() : kbMode)), two = on && isSplit() && (!!p2 || !p2Phone()), b = boostName(player.kind);
  const padRow = (L, name, c, gears) => row([[L.rt, ko('가속')], [L.lt, ko('브레이크')], [[ko('왼쪽 스틱')], ko('조향')], [L.a, ko('드리프트')], [L.x, name], ...ult(L.y, c), ['↑', ko('복귀')], ...(gears ? [[`${L.lb} ${L.rb}`, ko('변속')]] : [])]); // (v0.240)
  $('keys').hidden = !one; $('keys2').hidden = !two; KHINT.on = one || two; if (KHINT.on) for (const id of ['keys', 'keys2']) $(id).classList.remove('out');
  const ult = (k, c) => (ULTS.on && c && ULT[c.kind] ? [[k, ko('필살기')]] : []);
  if (one) $('keys').innerHTML = p1 ? padRow(p1, b, player, shifts()) : row([['W', ko('가속')], ['S', ko('브레이크')], ['A D', ko('조향')], [ko('스페이스'), ko('드리프트')], ['F', b], ...ult('G', player), ['R', ko('복귀')], ...(shifts() ? [['Q E', ko('변속')]] : [])]);
  if (two) { const k2 = p2car ? p2car.kind : menu.car2; $('keys2').innerHTML = p2 ? padRow(p2, boostName(k2), p2car, gears2()) : row([['↑', ko('가속')], ['↓', ko('브레이크')], ['← →', ko('조향')], [[ko('오른쪽 Shift')], ko('드리프트')], ['Enter', boostName(k2)], ...ult("'", p2car), ['/', ko('복귀')], ...(manual() && !['horse', 'runner', 'sled'].includes(k2) ? [[', .', ko('변속')]] : [])]); } // (v0.193 2P 능력·수동 변속 키도 알려 줌 · v0.215 드리프트·능력은 글쇠 하나씩. ↑↓ 같이, ↑ 두 번도 그대로 됨)
}
if (window.ResizeObserver) new ResizeObserver(() => document.body.style.setProperty('--kh', `${$('keys').offsetHeight}px`)).observe($('keys')); // (v0.250 좁은 창에서 글쇠 안내가 세 줄이면 안내 글이 그 위로 — css '--kh')
// 반응 판: 가운데 위 (2인용은 그 사람 반쪽)
const RX = { t: [0, 0, 0] };
const CN = { at: 0 }; // 폰이 늦게 반응하기 시작한 때
function reactShow(k, r, jump, boost = 0) {
  const el = $(k === 1 ? 'react' : 'react2');
  if (!el) return;
  el.classList.toggle('jump', jump);
  el.querySelector('small').textContent = jump ? ko('부정 출발') : ko`반응 ${reactWord(r)}`;
  el.querySelector('b').textContent = jump ? (r < 0 ? `−${Math.abs(r).toFixed(2)}` : '0.00') : r.toFixed(3);
  el.querySelector('span').textContent = jump ? ko`${((k === 1 ? player : p2car) || player).kind === 'runner' ? ko('발이 꼬였어요') : ((k === 1 ? player : p2car) || player).kind === 'sled' ? ko('루돌프가 놀랐어요') : ((k === 1 ? player : p2car) || player).kind === 'horse' ? ko('말이 놀랐어요') : ko('엔진이 고장 났어요')}. 불이 꺼진 뒤 ${START.jump.t}초 동안 힘이 절반이에요` : boost > 0.05 ? ko`출발 부스트 ${boost.toFixed(1)}초` : ko('출발 부스트 없음');
  el.classList.add('tp'); // 내 차를 안 가리게 위로 (v0.080부터 늘 3인칭)
  el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  RX.t[k] = jump ? Math.max(0, ST.out - lightsT) + START.show : START.show;
}
function reactHide() { STG.first = true; STG.t[0] = STG.t[1] = 0; for (const id of ['stg', 'stg2']) $(id).hidden = true; for (const id of ['react', 'react2']) { const el = $(id); if (el) el.hidden = true; } RX.t[1] = RX.t[2] = 0; }
function reactTick(dt) {
  for (const k of [1, 2]) {
    if (RX.t[k] <= 0) continue;
    RX.t[k] -= dt;
    if (RX.t[k] <= 0) { const el = $(k === 1 ? 'react' : 'react2'); if (el) el.hidden = true; }
  }
}

// ---------- 메뉴 (게임 화면에서 마우스·터치로, 폰에서도) ----------
// (v0.220) 바퀴·AI 실력·방식·맵 수·빈자리는 온라인 방에선 방장 것을 따름. 예전엔 방장 것을 친구의 내 값에 그대로 덮어써서, 방에서 나온 뒤에도 남았음
//   (그랑프리를 하고 나오면 1바퀴, 서바이벌이면 3바퀴) → 방장 것을 보는 동안만 내 값을 맡아 두고(MYSET), 방에서 나오거나 다른 탭으로 가면 돌려줌
const MYSET = { v: null, keys: ['laps', 'level', 'rule', 'gpn', 'aifill'] };
const roomSet = () => ({ laps: menu.laps, level: menu.level, rule: menu.rule, gpn: menu.gpn, ai: menu.aifill === 'on' }); // 방장: 방을 만들 때 지금 고른 것을 실음
function setView() {
  if (onlineNet.role === 'guest' && menu.mode === 'online') {
    const S = onlineNet.set; MYSET.v ||= Object.fromEntries(MYSET.keys.map((k) => [k, menu[k]]));
    menu.laps = S.laps; menu.level = S.level; menu.aifill = S.ai ? 'on' : 'off'; if (RULES[S.rule]) menu.rule = S.rule; if (GP_N.includes(S.gpn)) menu.gpn = S.gpn; // (v0.148 방식·맵 수도)
  } else if (MYSET.v) { Object.assign(menu, MYSET.v); MYSET.v = null; }
}
function setMenu(key, value) {
  const guest = menu.mode === 'online' && onlineNet.role === 'guest'; // 온라인 친구는 바퀴·AI를 방장이 정함
  if (key === 'mode' && ['race', 'free', 'online'].includes(value)) menu.mode = value;
  else if (key === 'mode' && value === 'split') { if (SOLO.on) { showTip(ko('2인용은 게임 화면이 따로 있을 때만 돼요'), 3); return; } menu.mode = value; }
  else if (key === 'ai2' && ['on', 'off'].includes(value)) menu.ai2 = value;
  else if (key === 'rule' && RULES[value]) { if (guest) return; menu.rule = value; onlineNet.setOption('rule', value); } // (v0.141 · v0.148 온라인은 방장이 정해 다들에게)
  else if (key === 'gpn' && GP_N.includes(+value)) { if (guest) return; menu.gpn = +value; onlineNet.setOption('gpn', +value); } // (v0.143)
  else if ((key === 'car' || key === 'car2') && KINDS.includes(value)) { // (v0.080) 차
    menu[key] = value;
    try { localStorage.setItem(`steerfone.${key}`, value); } catch (e) { /* */ }
    if (key === 'car') { onlineNet.setCar(value); if (screen === 'menu' || screen === 'lobby') { player.kind = value; if (!PK.live) world.setPlayerKind(value); } } // (메뉴 뒤 배경 차도 바로)
  }
  else if ((key === 'color' || key === 'color2') && LIVERIES[+value]) { // (v0.103) 색
    menu[key] = +value;
    try { localStorage.setItem(`steerfone.${key}`, value); } catch (e) { /* */ }
    if (key === 'color') { onlineNet.setCar(menu.car, +value); paintMe(); }
    return;
  }
  else if (key === 'laps') { if (guest) return; const n = /^[+-]/.test(String(value)) ? menu.laps + (+value) : +value; if (!Number.isInteger(n)) return; menu.laps = Math.max(LAPS.min, Math.min(LAPS.max, n)); try { localStorage.setItem('steerfone.laps', String(menu.laps)); } catch (e) { /* */ } onlineNet.setOption('laps', menu.laps); } // ('+1'·'-1' = 하나씩)
  else if (key === 'level' && ['easy', 'normal', 'hard'].includes(value)) { if (guest) return; menu.level = value; try { localStorage.setItem('steerfone.level', value); } catch (e) { /* */ } onlineNet.setOption('level', value); }
  else if (key === 'aifill' && ['on', 'off'].includes(value)) { if (guest) return; menu.aifill = value; onlineNet.setOption('ai', value === 'on'); }
  else if (key === 'gfx' && (value === 'auto' || GFX_NAME[value])) {
    if (value !== menu.gfx) changeGfx(value);
    return;
  } else if (key === 'map' && PLAY_MAPS.includes(value)) {
    if (guest) { showTip(ko('맵은 방장이 골라요'), 2); return; }
    if (value !== menu.map) { const room = guestsSee(); if (room) onlineNet.broadcast({ t: 'map', map: value }); changeMap(value); if (room) roomRule(false); }
    return;
  } else if (key === 'music' && ['on', 'off'].includes(value)) {
    menu.music = value;
    try { localStorage.setItem('steerfone.music', value); } catch (e) { /* */ }
    musicSync();
  } else if (key === 'camk' && CAMK[value]) {
    menu.camk = value; world.camK = CAMK[value];
    try { localStorage.setItem('steerfone.camk', value); } catch (e) { /* */ }
  } else if (key === 'fps' && ['auto', 'max'].includes(value)) { // (v0.175)
    menu.fps = value; PACE.n = paceOf(PACE.hz, value);
    try { localStorage.setItem('steerfone.fps', value); } catch (e) { /* */ }
  } else if (key === 'steer' && ['tilt', 'btn'].includes(value)) { // (v0.066) 폰 조향
    if (value === menu.steer) return;
    menu.steer = value;
    try { localStorage.setItem('steerfone.steer', value); } catch (e) { /* */ }
    if (SOLO.on) { soloSwitch(); if (value === 'tilt' && SOLO.zero === null) { if (!ctrlSeen('tilt')) CTRL.want = 'tilt'; soloTiltStart(); } }
    if (CTRL.want !== value) ctrlCard(value); // (v0.175)
  } else if (key === 'sens' && STEER_SENS[value]) { // (v0.158 폰 한 대 모드 조향 감도)
    menu.sens = value;
    try { localStorage.setItem(STEER_SENS_KEY, value); } catch (e) { /* */ }
  } else if (key === 'aifit' && ['on', 'off'].includes(value)) { // (v0.124)
    menu.aifit = value;
    try { localStorage.setItem('steerfone.aiFit', value); } catch (e) { /* */ }
  } else if (key === 'fs' && ['auto', 'off'].includes(value)) { // (v0.121)
    menu.fs = value;
    setFullscreenAuto(value === 'auto');
  } else if (key === 'gearbox' && ['auto', 'manual'].includes(value)) {
    menu.gearbox = value;
    player.manual = manual();
    try { localStorage.setItem('steerfone.gearbox', value); } catch (e) { /* */ }
    if (value === 'manual') ctrlCard('manual'); // (v0.175)
  } else return;
  if (key === 'mode') setView();
  drawMenu();
  sendUi();
}
// 온라인 방장이 메뉴에 있나 (맵을 바꾸면 친구들도 같이 — v0.188 방을 연 채 레이스 탭에서 혼자 하는 건 빼고)
const guestsSee = () => onlineNet.role === 'host' && menu.mode === 'online';
// 맵 바꾸기 (v0.044, v0.202 페이지를 다시 안 불러오고 맵만 갈아 끼움): 고른 맵을 기억하고, 다 되면 then() (없으면 메뉴로)
function changeMap(v, then = enterMenu) {
  try { if (!MAPS[v].tut) localStorage.setItem(MAP_KEY, v); } catch (e) { /* 저장 안 되는 브라우저 */ }
  const u = new URL(location.href); if (u.searchParams.has('map')) { u.searchParams.delete('map'); history.replaceState(history.state, '', u.href); } // (주소 값이 기억보다 앞서서 — 나중에 새로고침해도 고른 맵 그대로)
  swapMap(v, then);
}
function changeGfx(v) {
  try { if (v === 'auto') { localStorage.removeItem(QUALITY_KEY); saveCap(null); } else localStorage.setItem(QUALITY_KEY, v); } catch (e) { /* */ } // (자동을 다시 고르면 '느려서 낮춤' 기억도 지움)
  menu.gfx = v;
  swapMap(MAP.id, () => { show('menu'); }, true);
}
// 맵 사진으로 덮고 → 하던 판을 치우고 → 그 맵으로(없으면 만들고) → then() → 몇 장 그려진 뒤 덮개를 걷음. 여러 번 부르면 차례로 (SWP.q)
//   on: 덮개가 있음(그동안 출발 신호·튜토리얼은 기다림), n: then() 뒤에 그린 장 수, until: 이때까지는 메뉴여도 안 걷음 (온라인 친구: 방장이 출발할 때까지)
const SWP = { on: false, n: 0, until: 0, q: null, id: '', t0: 0, ms: 1200, regear: false };
const inTurn = (fn) => { SWP.q = SWP.q.then(fn).catch((e) => { console.error(e); W3.busy = false; }); }; // (하나가 잘못돼도 다음 것은 돌게)
function swapMap(id, then, regear = false) {
  curtain(id);
  inTurn(async () => {
    curtain(id); W3.ok = false; await sleep(30); // (덮개가 먼저 보이게)
    if (PZ.on) { PZ.on = false; $('pzBox').hidden = true; }
    LOST.clear(); paused = false; $('pause').hidden = true;
    clearGame(); if (MP.open) mapPicker(false);
    if (screen !== 'menu') show('menu'); else if (PK.live) PK.close();
    if (regear || SWP.regear || (!ROOMY && !MADE.has(id))) { SWP.regear = false; dropMaps(); } // (하나씩만 두는 기기: 먼저 치우고 만듦)
    try { enterMap(await mapJob(id, true).p); if (!ROOMY) dropMaps(id); } catch (e) { console.error(e); location.reload(); await new Promise(() => {}); } // (고른 맵은 기억해 둠)
    GP.going = false; if (onlineNet.role === 'guest') sayMap(id);
    then(); await warmFrame(); spareTime();
  });
}
// (v0.249) '그래픽을 낮출까요?': want 느렸던 등급 (레이스·자유 주행이 끝나고 메뉴에 왔을 때 물어봄), then 대답한 뒤 이어서 할 것 (점수 화면의 '다시 하기')
//   '낮추기' = 바로 한 단계 낮춰 다시 만듦 (자동 그대로, 이 기기는 다음부터 그 등급으로 시작), '그대로 하기' = 이 등급에서는 다시 안 물어봄
const SLOWQ = { want: '', on: false, then: null, key: 'steerfone.slowNo' };
function slowNo() { try { return localStorage.getItem(SLOWQ.key) || ''; } catch (e) { return SLOWQ.no || ''; } }
const slowTxt = () => ko`화면이 자꾸 느려졌어요. '${GFX_NAME[tierBelow(SLOWQ.want)]}'으로 낮추면 더 부드럽게 달려요. 설정에서 다시 바꿀 수 있어요`;
function slowAsk() {
  if (!SLOWQ.want || SLOWQ.on || screen !== 'menu' || SWP.on || RULEC.on || PK.on) return;
  if (qualitySource() !== 'auto' || world.Q.name !== SLOWQ.want) { SLOWQ.want = ''; return; } // (그사이 설정에서 바꿨음)
  SLOWQ.on = true; SLOWQ.then = null; $('slTxt').textContent = slowTxt(); $('menu').hidden = true; $('slowBox').hidden = false; $('slOk').focus({ preventScroll: true }); sendUi();
}
function slowDone(go) { // go: true 낮추기 · false 그대로 · null 나중에 다시 (온라인에서 방장이 출발하는 등 다른 화면으로 넘어감)
  if (!SLOWQ.on) return;
  const from = SLOWQ.want, then = SLOWQ.then; SLOWQ.on = false; SLOWQ.then = null; $('slowBox').hidden = true; if (go !== null) SLOWQ.want = '';
  if (screen !== 'menu') return;
  $('menu').hidden = false; $('startBtn').focus({ preventScroll: true }); sendUi();
  if (go) { saveCap(tierBelow(from)); swapMap(MAP.id, () => { show('menu'); if (then) then(); }, true); return; }
  if (go === false) { SLOWQ.no = from; try { localStorage.setItem(SLOWQ.key, from); } catch (e) { /* */ } }
  if (then) then();
}
$('slOk').onclick = () => slowDone(true); $('slNo').onclick = () => slowDone(false);
// 다음 프레임에 나올 셰이더를 한꺼번에 나란히 준비한 뒤에 그리기 시작 (js/warm.js — 그리는 시늉 한 번)
async function warmFrame() { const W = world; W3.busy = true; await prepare(W, () => tickFrame(last)); W.fresh(); W3.busy = false; last = performance.now(); }
// 세상이 다 되면 fn. 아직이면(켜자마자 아주 빨리 '시작'까지 눌렀을 때만) 덮고 기다림
function needWorld(fn) { if (W3.ok) { fn(); return; } curtain(MAP.id); inTurn(async () => { fn(); await warmFrame(); }); }
function curtain(id) {
  const L = $('load'), C = $('ldCar').style; SWP.n = 0; if (SWP.on && SWP.id === id) return;
  SWP.on = true; SWP.id = id; SWP.t0 = performance.now(); $('ldRule').hidden = true; LDR.ask = false; LDR.end = 0; // (v0.208 방식 설명은 roomRule이 다시 넣음)
  $('ldName').textContent = MAPS[id].name; $('ldTxt').textContent = ''; $('ldBg').src = asset(MAPS[id].tut ? 'img/maps/circuit.jpg' : `img/ui/map-${id}.webp`);
  L.hidden = false; L.classList.remove('done'); C.transition = 'none'; C.transform = 'translateX(-100%)'; void L.offsetWidth;
  C.transition = `transform ${SWP.ms}ms linear`; C.transform = 'translateX(-8%)'; // (지난번에 걸린 만큼에 맞춰 달림 — 화면 합성 쪽 움직임이라 만드는 동안에도 안 끊김)
}
function curtainTick(now) {
  if (!SWP.on || (now < SWP.until && !driving()) || ++SWP.n <= 3) return;
  SWP.on = false; SWP.until = 0; SWP.ms = Math.min(4000, Math.max(500, now - SWP.t0));
  const L = $('load'); $('ldCar').style.transition = 'transform .15s linear'; $('ldCar').style.transform = 'none'; L.classList.add('done'); setTimeout(() => { if (!SWP.on) L.hidden = true; }, 450);
}
// 누르면 한 번, 누르고 있으면 계속 (바퀴 − +)
//   (v0.220) 두 손가락이 같이 닿거나, 누른 채 다른 창·다른 화면으로 넘어가면 뗀 줄을 몰라서 혼자 끝까지(1이나 20) 가던 것 → 새로 누르면 앞 것을 멈추고, 안 보이거나 창을 떠나면 멈춤
function holdStep(btns, fn) {
  for (const b of btns) {
    let t = 0; const stop = () => { clearTimeout(t); t = 0; };
    let l = false; const go = (ms) => { t = setTimeout(() => { if (!b.offsetParent || b.disabled) return; fn(b, l); go(90); }, ms); };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; stop(); l = leftHit(b, e); fn(b, l); go(420); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    window.addEventListener('blur', stop);
    b.addEventListener('click', (e) => { if (!e.detail) fn(b); }); // (키보드로 누름)
  }
}
// (v0.103) 메뉴·처음 화면 뒤의 내 차 색 (온라인 방이면 방장이 정한 색)
function paintMe() { if (!PK.live && (screen === 'menu' || screen === 'lobby')) world.setPlayerLivery(LIVERIES[myColor()]); }
// 메뉴 뒤 그림 (v0.170): 모드마다 다른 게임 장면, 설정은 따로. 새 그림이 다 온 뒤에 바꿈 (맵 고르기는 카드가 다 덮음)
const BG = { cur: '', im: {} };
function bgLoad(k) { let i = BG.im[k]; if (!i) { i = BG.im[k] = new Image(); i.alt = ''; i.decoding = 'async'; i.src = asset(`img/ui/${k}.webp`); $('mBg').append(i); i.addEventListener('load', () => { i.ok = true; if (BG.cur === k) bgShow(); }); } return i; }
function bgShow() { const i = BG.im[BG.cur]; if (i && i.ok) for (const k in BG.im) BG.im[k].classList.toggle('on', k === BG.cur); }
function menuBg() { const k = !$('mSet').hidden ? 'set' : menu.mode; $('menu').classList.toggle('set', k === 'set'); if (BG.cur === k) return; $('menu').dataset.bg = k; BG.cur = k; bgLoad(k); bgShow(); }
// 정지 그림이 화면을 다 덮는 동안(처음 화면·메뉴)은 뒤의 3D를 쉬게 함 — 안 보이는 걸 그리느라 폰·약한 PC가 뜨거워지지 않게
const LOBBY_IMG = document.querySelector('#lobby .bgs img');
const covered = () => !TEST.manual && !PK.live && (screen === 'lobby' ? LOBBY_IMG.complete && LOBBY_IMG.naturalWidth > 0 : screen === 'menu' && !!(BG.im[BG.cur] && BG.im[BG.cur].ok));
// 고르는 단추 (.opt, js/menuopt.js): 누르면 다음 값, 왼쪽 ‹ 를 누르면 앞 값. 그래픽은 바꾸면 다시 불러와야 해서 설정을 나갈 때 바뀜 (GFXP)
const OPTB = [...document.querySelectorAll('#menu .opt[data-k]')], GFXP = { v: null }, SETC = { k: '' };
for (const b of OPTB) b.innerHTML = b.closest('#mSet') ? `<span>${OPT[b.dataset.k].n}</span><i class="l"></i><b></b><i class="r"></i>` : `<small>${OPT[b.dataset.k].n}</small><i class="l"></i><b></b><i class="r"></i>`;
const optVal = (k) => (k === 'gfx' && GFXP.v ? GFXP.v : menu[k]);
// (v0.179 사용자 "그래픽이랑 바퀴 왼쪽 버튼이 안됨") 예전엔 ‹ 화살표 그림(8px)을 딱 맞게 눌러야만 앞 값이었고 그 둘레를 누르면 다음 값으로 감
//   (값이 둘뿐인 줄은 앞이나 뒤나 같아서 티가 안 났음) → 화살표가 있는 칸 전체(화살표부터 값 글자 앞까지, 양옆 여백 포함)를 누르면 앞 값
function leftHit(b, e) {
  const l = b.querySelector('.l'), v = b.querySelector('b');
  if (!l || !v || !l.getClientRects().length) return false; // (‹ 가 안 보이는 줄)
  if (e.target.closest && e.target.closest('.l')) return true;
  if (!(e.clientX || e.clientY)) return false; // (키보드로 누름)
  const s = b.querySelector('small'); if (s && e.clientY < s.getBoundingClientRect().bottom) return false; // (메뉴 칸 위쪽 이름 줄)
  const L = l.getBoundingClientRect(), V = v.getBoundingClientRect(), sp = b.querySelector('span'); // (설정 줄: 왼쪽에 이름 칸이 있음 → 그 칸은 다음 값)
  const x0 = sp ? Math.max(sp.getBoundingClientRect().right, L.left - Math.max(8, V.left - L.right)) : -Infinity; // (메뉴 칸: 값 글자 왼쪽은 다)
  return e.clientX >= x0 && e.clientX < V.left;
}
function optStep(k, d) {
  if (k === 'fs' && !FULL_OK) { if (HA) $('haBox').hidden = false; return; } // (아이폰: 켜고 끄기 대신 '주소창 없이 하기')
  if (k === 'laps') setMenu('laps', d > 0 ? '+1' : '-1');
  else if (k === 'gfx') { GFXP.v = optNext(k, optVal(k), d); drawOpts(); } else setMenu(k, optNext(k, menu[k], d));
}
function setCur(k) { SETC.k = k; drawOpts(); } // 설정에서 지금 만지는 줄 (밝게 + 아래 설명)
function drawOpts() {
  $('fpsRow').hidden = !(PACE.hz > 110); // (빠른 화면에서만)
  for (const b of OPTB) {
    const k = b.dataset.k, t = k === 'fs' && !FULL_OK ? ko('하는 법') : k === 'laps' ? String(menu.laps) : optLabel(k, optVal(k), gfxAuto()), v = b.querySelector('b');
    if (v.textContent !== t) v.textContent = t;
    b.classList.toggle('cur', k === SETC.k);
  }
  const k = SETC.k, g = k === 'gfx' && GFXP.v && GFXP.v !== menu.gfx;
  $('setHelp').textContent = !k ? '' : k === 'gfx' ? (g ? ko('설정을 나가면 바뀌어요') : menu.gfx === 'auto' ? ko`이 기기에는 '${GFX_NAME[gfxAuto()]}'이 맞아요` : ko('느리면 낮게, 넉넉하면 높게 해 보세요')) : k === 'fs' && !FULL_OK ? ko('아이폰은 홈 화면에 추가하면 주소창이 없어져요') : optHelp(k, menu[k]);
}
function drawMenu() {
  paintMe();
  for (const b of $('mModes').children) { const on = b.dataset.v === menu.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  for (const r of document.querySelectorAll('#menu .race-only')) r.hidden = menu.mode === 'free' || (r.classList.contains('laps-row') && ruleNow() !== 'race') || (r.classList.contains('gp-row') && ruleNow() !== 'gp') || (r.dataset.k === 'aifit' && menu.mode !== 'race'); // (v0.219 'AI 맞춤'은 혼자 하는 레이스에서만 먹음 — 온라인·2인용에선 켜도 끄도 그대로라 안 보임)
  $('ruleHelp').hidden = ruleNow() === 'race'; $('ruleHelp').textContent = ruleNow() === 'gp' ? ko`고른 맵 ${menu.gpn}개를 한 바퀴씩 달려요. 등수 점수를 더해서 우승을 가려요` : ko('한 바퀴마다 꼴찌가 터져요. 마지막까지 남으면 우승이에요');
  for (const r of document.querySelectorAll('#menu .split-only')) r.hidden = menu.mode !== 'split';
  for (const r of document.querySelectorAll('#menu .solo-only')) r.hidden = !SOLO.on; // (v0.158 조향 감도: 핸들 폰은 폰 쪽 설정)
  $('onCar').innerHTML = ko`<small>탈것</small><b>${VEHICLES[menu.car].name}</b><i class="r"></i>`; // (v0.098 온라인: 친구는 '시작'이 없어서 여기서 고름)
  $('tutBtn').hidden = menu.mode === 'online'; // (v0.075 온라인 방에선 튜토리얼 단추 숨김)
  drawOpts();
  menuBg();
  drawP2();
  drawOnline();
}
for (const b of $('mModes').children) b.onclick = () => setMenu('mode', b.dataset.v);
for (const b of OPTB) {
  const k = b.dataset.k, dir = (e) => (leftHit(b, e) ? -1 : 1);
  if (k === 'laps') continue;
  b.onclick = (e) => { if (b.closest('#mSet')) SETC.k = k; optStep(k, dir(e)); drawOpts(); };
}
holdStep(OPTB.filter((b) => b.dataset.k === 'laps'), (b, l) => optStep('laps', l ? -1 : 1)); // (바퀴 ‹ ›: 누르고 있으면 계속)
$('mSets').addEventListener('focusin', (e) => { const r = e.target.closest('.opt'); if (r && e.target.matches(':focus-visible')) setCur(r.dataset.k || ''); });
$('startBtn').onclick = () => startPress();
$('tutBtn').onclick = () => { if (screen === 'menu' && menu.mode !== 'online') startGame(true); }; // (v0.075 온라인 방에선 안 함)
$('tuSkip').onclick = () => { if (TUT.on) enterMenu(); };
// 맵 고르기 (v0.067 사용자 요청 "맵 선택을 좀 나중에 하고 그림이랑 같이 보게" — 사용자 결정: '시작'을 누르면 맵 고르기 판, 경치 사진 + 코스 모양)
//   카드를 누르면 바로 출발. 다른 맵이면 맵을 바꿔 다시 불러온 뒤 메뉴에 오면 바로 출발 (온라인은 친구들이 다시 들어와야 해서 메뉴에서 멈춤)
//   gp: (v0.249 사용자 "그랑프리 맵 선택 가능하게") 그랑프리에서 달릴 맵을 차례로 고르는 중, sel: 고른 차례 (다음에도 그대로 떠 있음)
const MP = { open: false, gp: false, sel: null, key: 'steerfone.gpMaps' };
const gpTell = () => (menu.rule === 'gp' ? { maps: GP.on ? GP.maps : MP.sel } : {}); // (온라인: 친구들 설명 그림에도 고른 맵들이 나오게)
// (v0.170) 맵마다 화면 높이를 다 쓰는 경치 사진. 지금 맵·가리키는 맵이 넓어짐, 누르면 바로 출발 (js/mapcard.js)
function mapCards() { $('mapCards').innerHTML = PLAY_MAPS.map((id) => mapCard(MAPS[id], id === menu.map)).join(''); }
function mapPicker(on) {
  MP.open = on; MP.gp = on && ruleNow() === 'gp';
  if (MP.gp) { if (!MP.sel) try { MP.sel = (localStorage.getItem(MP.key) || '').split(',').filter((id) => PLAY_MAPS.includes(id)); } catch (e) { MP.sel = []; } MP.sel = MP.sel.slice(0, menu.gpn); }
  if (on) mapCards();
  $('mMain').hidden = on; $('mMap').hidden = !on; $('mMap').classList.toggle('gp', MP.gp); gpShow();
  if (on) { $('mSet').hidden = true; const c = MP.gp && MP.sel.length === menu.gpn ? $('mapGo') : document.querySelector(`#mapCards .mapcard${MP.gp ? '' : '.on'}`); if (c) c.focus({ preventScroll: true }); } // (키보드: Enter로 바로 출발)
  sendUi();
}
function gpShow() { // 그랑프리: 카드의 숫자 · 아래 안내 · 출발 단추
  $('mapGo').hidden = $('mapHelp').hidden = !MP.gp; if (!MP.gp) return;
  gpDraw($('mapCards'), MP.sel); $('mapGo').disabled = MP.sel.length < menu.gpn; $('mapHelp').textContent = gpHelp(MP.sel, menu.gpn, (id) => MAPS[id].name);
}
function gpPick(v) {
  if (v === 'go') { if (MP.sel.length === menu.gpn) gpGo(); return; }
  if (v === 'random') MP.sel = PLAY_MAPS.map((id) => [Math.random(), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, menu.gpn); else if (PLAY_MAPS.includes(v)) MP.sel = gpToggle(MP.sel, v, menu.gpn); else return;
  gpShow(); sendUi(); if (MP.sel.length === menu.gpn && !matchMedia('(hover:none)').matches) $('mapGo').focus({ preventScroll: true }); // (키보드·패드: 다 고르면 바로 Enter로 출발)
}
function gpGo() {
  try { localStorage.setItem(MP.key, MP.sel.join()); } catch (e) { /* */ }
  const v = MP.sel[0]; friendsPicked(() => mapStart(v));
}
// 탈것 고르기 (v0.098 사용자 요청 "탈 것 선택창좀 만들어줘 캐릭터 선택창 …" — 사용자 결정: '시작'을 누를 때마다, 왼쪽 3D·오른쪽 육각형, 능력을 누르면 3D에서, 폰에도)
//   시작 → 탈것 고르기 (2인용은 1P 다음 2P) → 맵 고르기 → 출발. 온라인 친구는 '시작'이 없어서 메뉴의 '탈것' 단추로 같은 화면을 엶 (v0.220 방장이 시작을 눌러도 같이 뜸 — 아래 PICK)
const PK = new Picker({ world, map: MAP.id, skillShow: SKILL_SCENE, sfx, mix: MIX, liveries: LIVERIES, onPaint: (i) => { setMenu(PK.who === 2 ? 'color2' : 'color', i); sendUi(); }, rot: () => SL.rot, onDemo: () => sendUi(), onShow: (what) => ushGo(what), onShowQuit: () => ushQuit(), onNext: () => carNext(), onBack: () => carBack(),
  onPick: (kind) => setMenu(PK.who === 2 ? 'car2' : 'car', kind) });
let pkFrom = 'start'; // 'start' 시작을 눌러서 · 'menu' 메뉴의 '탈것' 단추 · 'room' 온라인 친구가 준비하는 중 (v0.220 방장이 시작을 눌러서 뜸 · v0.249 '준비하기'를 눌러서)
function carPicker(who = 1, from = 'start') {
  if (!W3.ok) { needWorld(() => carPicker(who, from)); return; }
  if (from === 'start') pickAsk();
  const duo = from === 'start' && menu.mode === 'split';
  pkFrom = from;
  if (MP.open) mapPicker(false);
  $('menu').hidden = true;
  if (!PK.live) fadeV = 1; // (3D가 어둠에서 떠오름)
  if (who === 2 && menu.color2 === menu.color) menu.color2 = freeColors(menu.color)[0]; // (1P가 먼저 고른 색)
  PK.open({ who, kind: who === 2 ? menu.car2 : menu.car, paint: who === 2 ? menu.color2 : myColor(), taken: who === 2 ? { [menu.color]: '1P' } : takenInRoom(), tag: duo ? `${who}P` : '', next: from === 'room' ? ko('준비 완료') : from !== 'start' ? ko('이걸로 하기') : duo && who === 1 ? ko('2P 고르기') : pkGo(),
    other: who === 2 ? { kind: menu.car, lv: LIVERIES[menu.color] } : null });
  sendUi();
}
// 온라인 방에서 남이 쓰는 색 { 번호: 'P2' }
function takenInRoom() { return menu.mode === 'online' && onlineNet.inRoom ? Object.fromEntries(Object.entries(onlineNet.takenColors()).map(([c, sl]) => [c, [...onlineNet.nameOf(sl)].slice(0, 2).join('')])) : {}; }
function carNext() {
  if (pkFrom !== 'start') { const go = pkFrom === 'room'; carClose(); if (go) pickDone(); return; } // (온라인 친구: '준비 완료')
  if (menu.mode === 'split' && PK.who === 1) { carPicker(2); return; }
  PK.hide(); $('menu').hidden = false;
  mapPicker(true);
}
function carBack() { if (PK.who === 2) carPicker(1); else { PICK.ask = false; carClose(); } }
function carClose() { PK.close(); fadeV = 0.9; if (LB.rc !== (player.kind === 'rc') && ['menu', 'lobby'].includes(screen)) lobbyPlace(); $('menu').hidden = screen !== 'menu'; world.setPlayerKind(player.kind); drawMenu(); sendUi(); $(pkFrom === 'menu' ? 'onCar' : 'startBtn').focus({ preventScroll: true }); if (pkFrom === 'start') PICK.n++; }
// (v0.220 사용자 "2인용에서 방장만 탈 것 선택 할 수 있는 버그" → 결정 '방장이 시작하면 다 같이') 방장이 '시작'을 누르면 친구들 화면에도 탈것 고르기가 뜸.
//   예전엔 방장에게만 떴고, 친구는 메뉴의 작은 '탈것' 단추로만 바꿀 수 있었음 (고르는 중에 방장이 출발하면 거기서 끊김)
//   (v0.249 사용자 "온라인 다른 사람 준비완료 다 해야 가능하게하고 준비완료 표시 뜨게하고 따른 사람 준비할 때 방장 화면에 좀 뜨게") 친구는 방에서 '준비하기' → 탈것 고르기 → '준비 완료'.
//     방장의 '시작'은 친구가 모두 준비해야 눌리고, 자리마다 '준비 완료'가 뜨고, 누가 준비할 때마다 방장 화면에 알림. 한 판이 끝나면 다시 준비
//     '다시 하기'로 바로 고르러 갔거나 그동안 새 친구가 들어왔으면: 준비 안 한 친구 화면에 탈것 고르기를 띄우고, 방장이 맵까지 고른 뒤 모두 준비할 때까지 기다렸다 바로 출발 (예전엔 20초 뒤에 그냥 출발했음)
//   n: 기다리는 차례 (뒤로 가거나 다른 맵을 고르면 앞 것은 그만) · ask: (친구) 준비하는 중 (탈것을 고르는 중)
const PICK = { n: 0, ask: false };
const waitNames = () => onlineNet.waiting.map((sl) => onlineNet.nameOf(sl)).join(', ');
function pickAsk() { PICK.n++; if (guestsSee()) onlineNet.askPick(); }
function friendsPicked(fn, n = 0) { // 방장: 친구들이 모두 준비했으면 fn (온라인이 아니면 바로)
  if (n && (n !== PICK.n || !guestsSee() || screen !== 'menu')) return; // (기다리는 중에 뒤로 갔거나, 다른 맵을 다시 골랐거나, 방을 닫음)
  if (!guestsSee() || !onlineNet.waiting.length) { PICK.n++; fn(); return; }
  if (!n) { n = ++PICK.n; onlineNet.askPick(null, 1); }
  showTip(ko`${waitNames()} 준비를 기다리고 있어요\n모두 준비하면 바로 출발해요`, 1);
  setTimeout(() => friendsPicked(fn, n), 200);
}
// 친구: 방장이 고르러 들어감 → 아직 준비 안 했으면 탈것 고르기가 뜸. wait: 방장은 다 고르고 기다리는 중
function pickMsg(d) {
  if (onlineNet.role !== 'guest' || onlineNet.amReady) return;
  if (PK.on && pkFrom === 'room') { if (d.wait) showTip(ko('다들 기다리고 있어요. 준비 완료를 눌러 주세요'), 4); return; }
  PICK.ask = true; pickOpen();
}
function pickFree() { PICK.ask = false; if (pkFrom === 'room') { pkFrom = 'menu'; if (PK.on) { $('pkNext').textContent = ko('이걸로 하기'); sendUi(); } } } // (방에서 나옴: 고르던 것은 마저 고르게 둠)
function pickOpen(late = false) {
  if (!PICK.ask || onlineNet.role !== 'guest') return;
  if (race && race.online) { PICK.ask = false; return; }
  menu.mode = 'online'; setView();
  if (driving()) enterMenu(); // (기다리며 혼자 달리던 중이면 그만두고)
  if (!late && (SWP.on || !W3.ok)) { inTurn(async () => pickOpen(true)); return; } // (맵을 바꾸는 중이면 끝난 뒤에)
  if (RULEC.on) ruleDone(false); if (SLOWQ.on) slowDone(null); if (!$('mSet').hidden) setPanel(false);
  carPicker(1, 'room'); showTip(ko('방장이 시작을 눌렀어요. 탈것을 고르고 준비 완료를 눌러 주세요'), 4);
}
function rdyPress() { // 친구의 '준비하기' · '준비 해제' (방장의 '시작' 자리)
  if (screen !== 'menu' || PK.on) return;
  if (onlineNet.amReady) { onlineNet.sayGo(false); onMsg(ko('준비를 해제했어요')); return; }
  PICK.ask = true; carPicker(1, 'room');
}
function pickDone() { PICK.ask = false; onlineNet.sayGo(true); onMsg(ko('준비 완료! 방장이 시작하길 기다려요'), 'ok'); }
const mapBack = () => carPicker(menu.mode === 'split' ? 2 : 1);
function startPress(again = false) { // again: 점수 화면의 '다시 하기' (친구들이 준비하는 동안 먼저 고름)
  if (screen !== 'menu' || PK.on) return;
  if (menu.mode === 'online' && onlineNet.role === 'guest') { rdyPress(); return; }
  if (menu.mode === 'online' && onlineNet.role !== 'host') return startGame(); // (방이 없음)
  if (!again && guestsSee() && onlineNet.waiting.length) { showTip(ko`${waitNames()} 준비를 기다리고 있어요`, 2.5); return; }
  if (RULEC.on) return; if (SLOWQ.on) { SLOWQ.then = () => startPress(again); return; } // (다시 하기: 대답한 뒤에)
  if (ruleLines(ruleNow()) && !ruleSeen(ruleNow())) { ruleCard(); return; }
  carPicker(1);
}
// (v0.161 사용자 요청 "그랑프리나 서바이벌 처음하는 사람 간단하게 설명하게" — 사용자 결정 '시작 누르면 그림 카드 한 번'): 방식마다 한 번, '알겠어요'를 누르면 탈것 고르기로 (Esc = 메뉴로)
const ruleSeen = (r) => { try { return (localStorage.getItem(RULE_KEY) || '').split(',').includes(r); } catch (e) { return RULEC.mem === r; } };
const ruleMark = (r) => { RULEC.mem = r; try { localStorage.setItem(RULE_KEY, [...new Set([...(localStorage.getItem(RULE_KEY) || '').split(','), r])].filter(Boolean).join()); } catch (e) { /* */ } };
const ruleLines = (r) => (r === 'gp' ? [ko`맵 ${menu.gpn}개를 골라서 한 바퀴씩 이어 달려요`, ko('1등은 10점, 2등은 8점을 받아요'), ko('점수를 다 더해서 가장 높으면 우승이에요')] : r === 'surv' ? [ko('한 바퀴 돌 때마다 꼴찌가 터져요'), ko('꼴찌만 아니면 계속 달려요'), ko('마지막까지 남으면 우승이에요')] : null);
function ruleCard() {
  const r = RULEC.on = ruleNow();
  $('rlTitle').textContent = RULES[r]; $('rlPic').innerHTML = rulePic(r, { kind: menu.car, color: menu.color, n: menu.gpn, maps: gpNow(menu.map) });
  $('rlLines').innerHTML = ruleLines(r).map((t) => `<li>${t}</li>`).join('');
  $('menu').hidden = true; $('ruleCard').hidden = false; $('rlOk').focus({ preventScroll: true });
  sendUi();
}
function ruleDone(go) {
  const r = RULEC.on; if (!r) return;
  RULEC.on = ''; $('ruleCard').hidden = true; $('rlPic').innerHTML = '';
  if (CTRL.lines[r]) ctrlMark(r);
  if (screen !== 'menu') return;
  $('menu').hidden = false;
  if (CTRL.lines[r]) { sendUi(); (OPTB.find((b) => b.offsetParent && b.dataset.k === (r === 'manual' ? 'gearbox' : 'steer')) || $('startBtn')).focus({ preventScroll: true }); return; }
  if (!go) { $('startBtn').focus({ preventScroll: true }); sendUi(); return; }
  ruleMark(r); carPicker(1);
}
$('rlOk').onclick = () => ruleDone(true);
// (v0.175 사용자 "조작법 처음 바꾸면 간단한 설명 나오게좀"): 버튼 · 기울이기 · 수동 변속으로 처음 바꿨을 때 한 번, 위의 방식 카드와 같은 모양으로.
//   늘 쓰던 것을 다시 고르면 안 나옴. 튜토리얼이 그 조작으로 가르쳤으면 본 것으로 침. 메뉴가 아닐 때 바꾸면(처음 화면 · 폰에서 가운데 맞추는 중) 메뉴로 왔을 때 나옴
function ctrlSeen(k) { try { return (localStorage.getItem(CTRL.key) || '').split(',').includes(k); } catch (e) { return !!CTRL.mem[k]; } }
function ctrlMark(k) { CTRL.mem[k] = true; if (CTRL.want === k) CTRL.want = ''; try { if (!ctrlSeen(k)) localStorage.setItem(CTRL.key, [...(localStorage.getItem(CTRL.key) || '').split(','), k].filter(Boolean).join()); } catch (e) { /* */ } }
const ctrlKb = () => !SOLO.on && !P1.link;
const ctrlLines = (k) => CTRL.lines[k].map((t) => (typeof t === 'string' ? t : padL() ? ko`${padL().rb}가 올리기, ${padL().lb}가 내리기예요` : t[ctrlKb() ? 1 : 0]));
function ctrlCard(k) {
  if (ctrlSeen(k) || RULEC.on || (k !== 'manual' && ctrlKb())) return;
  if (screen !== 'menu' || PK.on || MP.open || !$('soloZero').hidden) { CTRL.want = k; return; }
  CTRL.want = ''; RULEC.on = k;
  $('rlTitle').textContent = CTRL.title[k]; $('rlPic').innerHTML = ctrlPic(k, { kb: ctrlKb() || !!padL(), keys: padL() ? [padL().rb, padL().lb] : undefined, boost: boostName(player.kind) }); $('rlLines').innerHTML = ctrlLines(k).map((t) => `<li>${t}</li>`).join('');
  $('menu').hidden = true; $('ruleCard').hidden = false; $('rlOk').focus({ preventScroll: true });
  sendUi();
}
// 처음 화면에서 조종 방법을 고름: 지난번과 같으면 이미 아는 것
function ctrlPick(k, was) { if (was === k) ctrlMark(k); else if (!ctrlSeen(k)) CTRL.want = k; }
function pickMap(v) {
  if (!MP.open || screen !== 'menu') return; // (v0.188 맵 고르기가 닫혀 있는데 폰에서 '랜덤'이 오면 'OO에서 달려요'만 뜨고 아무 일도 없던 것)
  if (menu.mode === 'online' && onlineNet.role === 'guest') { showTip(ko('맵은 방장이 골라요'), 2); return; }
  if (MP.gp) { gpPick(v); return; }
  if (v === 'random') { const ids = PLAY_MAPS; v = ids[Math.floor(Math.random() * ids.length)]; showTip(ko`${MAPS[v].name}에서 달려요`, 2.5); } // (v0.068)
  if (!MAPS[v]) return;
  friendsPicked(() => mapStart(v));
}
function mapStart(v) { // 고른 맵(그랑프리는 첫 맵)에서 출발
  if (v === menu.map) { mapPicker(false); startGame(); return; }
  const room = guestsSee(); if (room) onlineNet.broadcast({ t: 'map', map: v, go: 1, ...gpTell() });
  changeMap(v, () => startGame()); if (room) roomRule(true);
}
$('mapCards').onclick = (e) => { const b = e.target.closest('[data-map]'); if (b) pickMap(b.dataset.map); };
$('mapBack').onclick = () => mapBack();
$('mapRand').onclick = () => pickMap('random'); $('mapGo').onclick = () => pickMap('go'); // (v0.068 사용자 요청 "랜덤맵 추가" · v0.249 그랑프리 출발)
$('onCar').onclick = () => { if (screen === 'menu' && !PK.on) carPicker(1, 'menu'); };
$('setBtn').onclick = () => setPanel(true, true);
$('setDone').onclick = () => setPanel(false, true);
$('finGoBtn').onclick = () => { if (screen === 'finish') watchResults(); }; // (v0.113 '바로 발표 보기')
$('finMenuBtn').onclick = () => enterMenu();
$('finWatchBtn').onclick = () => watchStart();
$('wPrev').onclick = () => watchStep(-1);
$('wNext').onclick = () => watchStep(1);
$('wResult').onclick = () => watchResults();
pressNow($('menuBtn'), () => menuPress()); // (v0.158 달리는 중이면 일시정지 · v0.187 페달을 밟은 채로도)
const volShow = () => { $('musicVolV').textContent = musicVol; $('musicVol').style.setProperty('--v', musicVol); };
$('musicVol').value = musicVol; volShow();
$('musicVol').oninput = (e) => { // (v0.121) 움직이는 대로 바로 들림. 음악이 꺼져 있었으면 켬 (0%면 그대로)
  musicVol = +e.target.value; bgm.volume = musicVol / 100; volShow(); setCur('');
  try { localStorage.setItem('steerfone.musicVol', String(musicVol)); } catch (e2) { /* */ }
  if (musicVol > 0 && menu.music === 'off') setMenu('music', 'on');
};
$('musicVol').addEventListener('keydown', (e) => { if (!['Escape', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.stopPropagation(); }); // (방향키로 조절할 때 메뉴가 같이 움직이지 않게)
$('homeBtn').onclick = () => goHome();
$('lbPhone').onclick = () => homePhone();

// ---------- 키보드 (WASD, 2인용이 아니면 방향키도 — v0.129). 키를 누르는 동안은 폰보다 키보드가 우선 ----------
const KB = { w: false, a: false, s: false, d: false, sp: false, f: false, steer: 0 }; // (v0.129) sp 스페이스 = 드리프트(가속+브레이크), f = 가속+부스트 — 버튼 운전의 '드리프트'·'부스트'와 같음
const KB_STEER = { in: 2.5, out: 5 }; // 조향이 끝까지 가는 속도·가운데로 돌아오는 속도 (1/s, 임시값)
const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: 'sp', KeyF: 'f' }; // 한글 입력 상태여도 같은 자리 키로 인식
// 처음 화면·메뉴를 키보드만으로 (v0.129 사용자 요청 "UI나 조작 쉽게"): ↑ ↓ 줄, ← → 고르기, Enter 시작 (설정 판은 완료). 처리했으면 true
function menuKey(e) {
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter', foc = document.activeElement, seen = (b) => b.offsetParent && !b.disabled;
  if (screen === 'lobby') {
    if (!enter || e.repeat || $('lbMain').hidden || (foc && foc.tagName === 'BUTTON' && seen(foc))) return false; // (단추에 초점이 있으면 그 단추)
    (homeHold ? $('lbPhone') : document.querySelector('#lbMain .kb')).click();
    return true;
  }
  if (screen !== 'menu' || PK.on || MP.open) return false;
  // (v0.170) ↑ ↓ 다음 것 · ← → 값 바꾸기 (모드 줄은 옆 모드) · Enter 시작 (맨 위 글자 단추·방 단추는 그 단추, 설정에선 나가기)
  const set = !$('mSet').hidden, items = [...(set ? $('mSet') : $('mMain')).querySelectorAll('button, input')].filter(seen), mode = !!foc && foc.parentElement === $('mModes');
  const list = items.filter((b) => b.parentElement !== $('mModes') || b.classList.contains('on')), at = list.indexOf(mode ? $('mModes').querySelector('.on') : foc), k = foc && foc.dataset ? foc.dataset.k : '';
  if (enter) {
    if (e.repeat) return true;
    if (at >= 0 && !mode && !k && foc.id !== 'musicVol') return false; // 다른 단추면 그 단추를 누름
    (set ? $('setDone') : $('startBtn')).click();
    return true;
  }
  const dy = e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0, dx = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
  if (!dy && !dx) return false;
  if (at < 0) { (set ? list.find((b) => b.dataset.k) : $('mModes').querySelector('.on')).focus(); return true; }
  if (dx && mode) { const m = [...$('mModes').children], t = m[(m.indexOf(foc) + dx + m.length) % m.length]; t.click(); t.focus(); return true; }
  if (dx && k) { if (!foc.disabled) { optStep(k, dx); drawOpts(); } return true; }
  if (dx && foc.id === 'musicVol') return false;
  list[(at + (dy || dx) + list.length) % list.length].focus();
  return true;
}
window.addEventListener('keydown', (e) => {
  if (!PADN.sending) { document.body.classList.remove('padnav'); const t = performance.now(); if (KEYS[e.code] || e.code === 'KeyE' || e.code === 'KeyQ') PADN.other[!isSplit() || !p1Phone() ? 0 : 1] = t; if (KEYS2[e.code]) PADN.other[isSplit() ? 1 : 0] = t; } // (v0.240 키보드로 몰기 시작하면 패드는 쉼)
  if (!e.repeat) HELD.now.add(e.code); else if (HELD.old.has(e.code) && !driving()) { e.preventDefault(); return; } // (v0.220)
  if (SWP.on && LDR.ask && !e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { roomOk(); e.preventDefault(); return; } // (v0.208 덮개의 방식 설명)
  if (SWP.on && !driving()) { if (KEYS[e.code]) KB[KEYS[e.code]] = true; if (KEYS2[e.code]) KB2[KEYS2[e.code]] = true; if (!e.ctrlKey && !e.metaKey && !/^F\d/.test(e.code)) e.preventDefault(); return; } // (v0.202 맵 사진으로 덮은 동안: 메뉴는 안 눌리고, 누르고 있는 가속은 그대로)
  if (SLOWQ.on) { const no = document.activeElement === $('slNo'); if (!e.repeat) { if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) slowDone(!no); else if (e.code === 'Escape') slowDone(false); else if (/^Arrow|^Tab$/.test(e.code)) $(no ? 'slOk' : 'slNo').focus({ preventScroll: true }); } if (!/^F\d/.test(e.code)) e.preventDefault(); return; } // (v0.249 그래픽을 낮출까요)
  if (RULEC.on) { if (!e.repeat && ['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) ruleDone(e.code !== 'Escape'); if (!/^F\d/.test(e.code)) e.preventDefault(); return; } // (v0.161 설명 카드)
  if (PK.on && PK.key(e)) { e.preventDefault(); return; } // (v0.098 탈것 고르기)
  if (MP.open && screen === 'menu') { // 맵 고르기: ← → 카드, Esc 뒤로 (Enter는 초점이 있는 카드)
    const cs = [...document.querySelectorAll('#mapCards .mapcard'), $('mapRand'), ...(MP.gp && !$('mapGo').disabled ? [$('mapGo')] : [])], i = cs.indexOf(document.activeElement), d = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0;
    if (d) { cs[(Math.max(0, i) + d + cs.length) % cs.length].focus(); e.preventDefault(); return; }
    if (e.code === 'Escape') { mapBack(); e.preventDefault(); return; }
    if (e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { e.preventDefault(); return; } // (v0.107 탈것 고르기에서 Enter를 누르고 있으면 맵까지 골라져 바로 출발하던 것)
  }
  if (menuKey(e)) { e.preventDefault(); return; }
  if (!e.repeat && e.code === 'KeyW') gasEdge(!isSplit() || !p1Phone() ? 1 : 2, true, e.timeStamp, 0); // (v0.048 부스트: 2인용에서 1P가 폰이면 WASD는 2P)
  if (!e.repeat && e.code === 'ArrowUp') gasEdge(isSplit() ? 2 : 1, true, e.timeStamp, 0);
  if (!e.repeat && (e.code === 'Space' || e.code === 'KeyF')) PRESS[!isSplit() || !p1Phone() ? 1 : 2] = e.timeStamp; // (출발 반응: 이것도 가속)
  if (KEYS[e.code]) KB[KEYS[e.code]] = true;
  if (KEYS2[e.code]) KB2[KEYS2[e.code]] = true; // (v0.042 2인용은 2P, v0.129 혼자면 내 차)
  const act2 = isSplit() && !paused && (KEYS2[e.code] === 'sp' || KEYS2[e.code] === 'f'); // (v0.215 사용자가 고른 2번: 2P도 드리프트·부스트 글쇠를 따로)
  if (!e.repeat && act2) PRESS[2] = e.timeStamp;
  if (driving() && (e.code.startsWith('Arrow') || e.code === 'Space' || act2)) e.preventDefault(); // (Enter는 2인용으로 달릴 때만 막음 — 일시정지 판의 단추는 눌려야 함)
  const p1kb = !isSplit() || !p1Phone(); // 2인용에서 1P가 폰이면 WASD·R·E·Q는 2P 것
  if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyQ')) (p1kb ? doShift : doShift2)(e.code === 'KeyE' ? 1 : -1);
  if (e.code === 'KeyR' && !e.repeat) (p1kb ? doReset : doReset2)();
  if (ULTS.on && !e.repeat && (e.code === 'KeyG' || (isSplit() && e.code === 'Quote'))) (e.code === 'KeyG' && p1kb ? doUlt : doUlt2)(); // (필살기)
  if (!e.repeat && isSplit() && (e.code === 'Slash' || e.code === 'Numpad0' || e.code === 'NumpadDecimal')) doReset2();
  if (!e.repeat && isSplit() && (e.code === 'Period' || e.code === 'Comma')) doShift2(e.code === 'Period' ? 1 : -1);
  if (['watch', 'finish', 'score'].includes(screen) && performance.now() - shownAt < 700 && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { e.preventDefault(); return; } // (v0.216) 결승선에서 마구 누르던 드리프트·부스트 글쇠가 결과까지 넘기지 않게
  if (screen === 'watch' && !e.repeat) { // 관전: ←·→(A·D) 차 바꾸기, Enter 결과
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') watchStep(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') watchStep(1);
    else if (e.code === 'Enter') { e.preventDefault(); watchResults(); }
  } else if (screen === 'finish' && !e.repeat && e.code === 'Enter' && canEnd()) { e.preventDefault(); watchResults(); } // (v0.113)
  else if (screen === 'score' && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); scoreNext(); } // (v0.112 한 항목씩 넘기기 — 예전엔 통째로 건너뛰기)
  if (e.code === 'Escape' && driving()) { if (!e.repeat) menuPress(); } // (v0.158 달리는 중이면 일시정지, 한 번 더 누르면 계속)
  else if (e.code === 'Escape' && screen === 'menu' && !e.repeat && e.target.tagName !== 'INPUT') { if (!$('mSet').hidden) setPanel(false, true); else goHome(); } // (v0.119 · repeat: 꾹 눌러도 한 번에 하나씩)
});
window.addEventListener('keyup', (e) => {
  HELD.now.delete(e.code); HELD.old.delete(e.code);
  if (e.code === 'KeyW') gasEdge(!isSplit() || !p1Phone() ? 1 : 2, false, e.timeStamp);
  if (e.code === 'ArrowUp') gasEdge(isSplit() ? 2 : 1, false, e.timeStamp);
  if (KEYS[e.code]) KB[KEYS[e.code]] = false; if (KEYS2[e.code]) KB2[KEYS2[e.code]] = false;
});
window.addEventListener('blur', () => {
  HELD.now.clear(); HELD.old.clear();
  // (v0.050) 창을 벗어나면 가속 키도 뗀 걸로 — 안 그러면 부스트가 켜진 채 남아서, 돌아와 한 번만 눌러도 부스트가 됐음
  const t = performance.now();
  if (KB.w) gasEdge(!isSplit() || !p1Phone() ? 1 : 2, false, t);
  if (KB2.up) gasEdge(isSplit() ? 2 : 1, false, t);
  KB.w = KB.a = KB.s = KB.d = KB.sp = KB.f = false; KB2.up = KB2.down = KB2.left = KB2.right = KB2.sp = KB2.f = false;
});
for (const b of document.querySelectorAll('.kb')) {
  b.onclick = () => {
    if (!LOST.size || LOST.has(0)) kbMode = true; // (2P 폰만 끊겼으면 2P만 키보드로)
    LOST.clear();
    paused = PZ.on && !pzOnline(); // (v0.191 일시정지 판이 열려 있으면 그대로 멈춤)
    $('pause').hidden = true;
    if (screen === 'lobby') enterMenu();
    b.blur();
  };
}

// ---------- 게임패드 (v0.240 사용자가 고른 7번 "게임패드가 안 돼요") ----------
// 읽어서 다듬는 것은 js/pad.js. 달릴 때는 입력(PI)으로, 메뉴에서는 키보드 글쇠로 바꿔 보냄 (메뉴마다 키보드로 하는 법이 이미 있어서)
//   왼쪽 스틱·십자키 조향 · RT 가속 · LT 브레이크 · A(자동 변속이면 RB도) 드리프트 · X(LB도) 능력 · Y 필살기 · 십자키 ↑(View도) 복귀 · Menu 일시정지 · 수동 변속은 LB·RB
//   혼자면 마지막에 쓴 패드, 2인용이면 꽂힌 차례로 1P·2P (1P가 폰이면 첫 패드가 2P)
function padTick(now, dt) {
  if (!navigator.getGamepads || (!PADN.n && now < PADN.next)) return;
  PADN.next = now + 500; // (패드가 없으면 0.5초에 한 번만 봄)
  let raw; try { raw = navigator.getGamepads(); } catch (e) { PADN.next = Infinity; return; } // (다른 페이지 안에 끼워 넣어 막힌 곳)
  const L = GPAD.read(raw, now, dt), n = L.length, here = document.hasFocus() || TEST.manual, was = PADN.n; PADN.n = n;
  if (n !== was) padCount(n, was);
  if (!n && !was) return;
  const ctx = pauseable() && !paused && !PZ.on && !RULEC.on && !SLOWQ.on ? 'drive' : 'menu';
  if (ctx !== PADN.ctx || !here) { PADN.ctx = ctx; GPAD.settle(); } // (화면이 바뀌면 누르고 있던 단추는 뗄 때까지 안 먹음)
  if (P1.gas || P1.brake) PADN.other[0] = now; if (P2.gas || P2.brake) PADN.other[1] = now; // (폰 핸들)
  const seat = GPAD.seats(isSplit(), p1Phone()), on0 = PI[0].on, on1 = PI[1].on;
  for (const k of [0, 1]) { PI[k].s = seat[k]; PI[k].on = !!seat[k] && seat[k].used > PADN.other[k]; padDrive(k, ctx === 'drive' && here); }
  if (ctx === 'menu' && here) for (const s of L) padMenu(s, now);
  if (PI[0].on !== on0 || PI[1].on !== on1) { document.body.classList.toggle('padlive', PI[0].on); if (KHINT.on || screen === 'grid') keyHint(); if (screen === 'menu') drawP2(); } // (안내를 지금 쓰는 것으로)
}
// k번째 사람의 패드 → 입력. go: 달리는 중
function padDrive(k, go) {
  const I = PI[k], s = I.s, on = go && I.on;
  const g = on && s.on; if (g !== I.g) { I.g = g; gasEdge(k + 1, g, padAt(s), 0); } // (가속 두 번 = 부스트, 출발 반응)
  if (!on) { I.steer = I.gas = I.brake = 0; I.sp = I.f = false; return; }
  const gears = k ? gears2() : shifts(); // (수동 변속이면 LB·RB는 기어)
  I.steer = s.steer; I.gas = s.gas; I.brake = s.brake; I.sp = isDown(s, 'a') || (!gears && isDown(s, 'rb')); I.f = isDown(s, 'x') || (!gears && isDown(s, 'lb'));
  if (pressed(s, 'a') || pressed(s, 'x') || (!gears && (pressed(s, 'rb') || pressed(s, 'lb')))) PRESS[k + 1] = padAt(s); // (출발 반응: 이것도 가속)
  if (gears && pressed(s, 'rb')) (k ? doShift2 : doShift)(1); if (gears && pressed(s, 'lb')) (k ? doShift2 : doShift)(-1);
  if (pressed(s, 'y')) (k ? doUlt2 : doUlt)();
  if (pressed(s, 'view') || (pressed(s, 'up') && performance.now() - s.crossT > 400)) (k ? doReset2 : doReset)(); // (십자키로 꺾다가 위를 스친 것은 아님)
  if (pressed(s, 'menu')) menuPress();
}
const padAt = (s) => { const t = performance.now(), g = s && s.gp ? s.gp.timestamp : 0; return g > t - 60 && g <= t ? g : t; }; // 누른 때 (패드가 알려 준 시각이 이번 장 안이면 그것)
const PADK = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
function padMenu(s, now) {
  const d = GPAD.nav(s, now); if (d) padKey(PADK[d[0]], d[1]);
  if (pressed(s, 'a')) padKey('Enter');
  if (pressed(s, 'b') && !['watch', 'finish', 'score'].includes(screen)) padKey('Escape');
  if (pressed(s, 'x') && PK.on) padKey('Space'); // (탈것 고르기: 능력 보기)
  if (pressed(s, 'y') && PK.on) padKey('KeyG'); // (v0.243 필살기 보기)
  if (pressed(s, 'menu')) padKey(PZ.on ? 'Escape' : 'Enter');
}
// 위에 덮인 판부터. 이 안에서는 방향 단추로 단추 사이를 옮겨 다니고 A로 누름 (나머지 화면은 키보드로 하는 법 그대로)
const PADBOX = ['haBox', 'slowBox', 'pause', 'soloZero', 'pzBox', 'finish', 'score', 'lobby'];
const padSeen = (b) => !!b && !b.disabled && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden';
const padBox = () => PADBOX.map($).find((el) => el && !el.hidden && el.getClientRects().length > 0 && (el.id !== 'score' || SC.done)) || null;
function padKey(code, rep = false) {
  document.body.classList.add('padnav'); if (PK.on) { const L = (GPAD.list.find((s) => s.now) || GPAD.list[0]).L; $('pkSkillKey').textContent = L.x; if ($('pkUltKey')) $('pkUltKey').textContent = L.y; }
  const box = padBox(), f = document.activeElement, d = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : code === 'ArrowDown' || code === 'ArrowRight' ? 1 : 0;
  if (box) {
    const at = (b) => b.getBoundingClientRect(), L = [...box.querySelectorAll('button')].filter(padSeen).sort((a, b) => { const p = at(a), q = at(b); return Math.abs(p.top - q.top) > 8 ? p.top - q.top : p.left - q.left; }), i = L.indexOf(f), // (보이는 차례로)
      main = L.find((b) => b.classList.contains('go') && !b.classList.contains('alt')) || L[0];
    if (d) { if (L.length) (i < 0 ? main : L[(i + d + L.length) % L.length]).focus({ preventScroll: true }); return; }
    if (code === 'Enter') { if (performance.now() - shownAt < 700 && ['finish', 'score'].includes(screen)) return; const b = i >= 0 ? f : box.id === 'finish' ? null : main; if (b) { b.click(); if (box.id === 'lobby') padSound(); return; } }
    if (code === 'Escape' && box.id === 'lobby') { if (!$('lbSet').hidden) lobbyQr(false); return; }
    if (code === 'Escape' && box.id === 'haBox') { $('haOk').click(); return; }
  }
  if (d && f && f.id === 'musicVol' && (code === 'ArrowLeft' || code === 'ArrowRight')) { f.value = +f.value + d * 5; f.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const o = { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true }, e = new KeyboardEvent('keydown', { ...o, repeat: rep });
  PADN.sending = true; try { document.body.dispatchEvent(e); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); } finally { PADN.sending = false; }
  if (!e.defaultPrevented && !rep && (code === 'Enter' || code === 'Space') && f && f.tagName === 'BUTTON' && padSeen(f)) f.click();
}
// 브라우저는 패드 단추로는 소리를 안 켜 줌 → 한 번 알려 줌
function padSound() { if (PADN.said || !navigator.userActivation || navigator.userActivation.hasBeenActive) return; PADN.said = true; setTimeout(() => { if (!navigator.userActivation.hasBeenActive) showTip(ko('소리는 화면을 한 번 누르거나 키보드를 치면 켜져요'), 6); }, 600); }
function padCount(n, was) {
  for (const b of document.querySelectorAll('.kb')) b.textContent = n ? ko('게임패드로 하기') : ko('키보드로 하기');
  if (n > was) { if (screen !== 'lobby') showTip(ko('게임패드가 연결됐어요'), 2.5); }
  else if (PI.some((I) => I.on && !GPAD.list.includes(I.s))) { if (pauseable() && !paused) { pauseOpen(); $('pzNote').textContent = ko('게임패드 연결이 끊겼어요'); } else showTip(ko('게임패드 연결이 끊겼어요'), 3); } // (달리던 패드가 빠지면 멈춤)
  if (screen === 'menu') drawP2();
}
window.addEventListener('gamepadconnected', () => { PADN.next = 0; });
window.addEventListener('pointerdown', (e) => { document.body.classList.remove('padnav'); if (e.pointerType !== 'mouse' && driving()) PADN.other[0] = performance.now(); }, { capture: true, passive: true }); // (폰 화면을 만지면 화면 단추가 다시 보임)

// 수동 변속 (키보드 E·Q, 핸들 폰 ▲▼, 폰 한 대 모드 ▲▼): 달리는 중에만
function doShift(d) {
  if (!manual() || paused || !['grid', 'race', 'free'].includes(screen)) return;
  player.shift(d);
}

// 도로 가운데로 다시 놓기 (폰 '복귀' 버튼, 키보드 R)
// v0.034: 복귀하면 조금 수리 (15%, 10초에 한 번 — 떨어진 부품은 그대로). 부서져 있는 동안은 복귀도 안 됨 (5초 뒤 새 차)
function doReset() {
  if (!['race', 'free'].includes(screen) || paused || player.dmg.dead) return;
  if (TUT.on && TUT.ok < 0 && TUT_STEPS[TUT.i].key === 'long') { tutRunUp(); return; } // (v0.093)
  if (TUT.on && TUT.hold) return; // (v0.111 출발 신호를 기다리는 중)
  if (ownCam(player)) return; // (v0.160 조종기를 놓친 동안)
  if (ultBusy(player)) { showTip(ko('지금은 복귀할 수 없어요'), 1.4); return; } // (v0.235 필살기로 날거나 던져지는 동안 — 예전엔 길로 내려놓았다가 다시 하늘로 튀었음)
  if (TUT.on) TUT.resets++; // (v0.075 튜토리얼 '복귀')
  const far = strayed(player); player.resetToTrack(track);
  const fix = player.dmg.repair(performance.now() / 1000);
  showTip(far ? ko('너무 많이 건너뛰어서 뒤로 돌아왔어요') : fix > 0 ? ko`도로로 돌아왔어요. 수리 +${Math.round(fix)}%` : fix < 0 ? ko`도로로 돌아왔어요. 수리는 ${Math.ceil(-fix)}초 뒤에 다시 돼요` : ko('도로로 돌아왔어요'), 2);
}

// 2P 복귀·변속 (v0.042): 두 번째 폰 '복귀'·▲▼, 키보드 / (또는 숫자판 0)·. ,
function doReset2() {
  if (!isSplit() || screen !== 'race' || paused || !p2car || p2car.dmg.dead || ownCam(p2car)) return;
  if (ultBusy(p2car)) { showTip(ko('지금은 복귀할 수 없어요'), 1.4); return; }
  const far = strayed(p2car); p2car.resetToTrack(track);
  const fix = p2car.dmg.repair(performance.now() / 1000);
  showTip(far ? ko('2P가 너무 많이 건너뛰어서 뒤로 돌아왔어요') : fix > 0 ? ko`2P가 도로로 돌아왔어요. 수리 +${Math.round(fix)}%` : fix < 0 ? ko`2P가 도로로 돌아왔어요. 수리는 ${Math.ceil(-fix)}초 뒤에 다시 돼요` : ko('2P가 도로로 돌아왔어요'), 2);
}
function doShift2(d) {
  if (!manual() || paused || !isSplit() || !p2car || !['grid', 'race'].includes(screen)) return;
  p2car.shift(d);
}
// 메뉴의 2P 조작 안내 (두 번째 폰 연결 상태)
function drawP2() {
  const el = $('p2State');
  if (!el) return;
  if (!P2.link && GPAD.list.length > (p1Phone() ? 0 : 1)) { const L = GPAD.list[p1Phone() ? 0 : 1].L; el.textContent = ko('2P는 게임패드로 달려요'); el.classList.add('ok'); $('p2Help').textContent = ko`${L.rt} 가속, ${L.lt} 브레이크, ${L.a} 드리프트, ${L.x} 능력, 십자키 ↑ 복귀`; return; } // (v0.240)
  el.textContent = P2.link ? (P2.zeroed ? ko('2P 폰 핸들 연결됨') : ko("2P 폰 연결됨. 폰에서 '가운데 맞추기'를 누르세요")) : ko`2P는 ${p1Phone() ? ko('WASD나 방향키') : ko('방향키')}로 달려요`;
  el.classList.toggle('ok', !!P2.link);
  $('p2Help').innerHTML = P2.link ? ko('폰을 돌려서 꺾고, 오른쪽 엄지로 가속, 왼쪽 엄지로 브레이크') + (p1Phone() ? '' : ko('<br>1P는 키보드 WASD, 복귀는 R'))
    : ko`${p1Phone() ? ko('드리프트는 스페이스, 부스트는 F, 복귀는 R') : ko('드리프트는 오른쪽 Shift, 부스트는 Enter, 복귀는 /. 1P는 WASD와 R')}<br>2P도 폰을 핸들로 쓰려면 두 번째 폰으로 이 QR을 찍으세요`;
}

// ---------- 폰 연결 ----------
function qrImg(url) {
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; // (v0.202 GIF 대신 선 그림: 만드는 시간이 1/20, 더 또렷함)
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-.35 -.35 ${n + 0.7} ${n + 0.7}" shape-rendering="crispEdges"><path fill="#fff" d="M-1-1h${n + 2}v${n + 2}h-${n + 2}z"/><path d="${d}"/></svg>`)}`;
}
function lobbyMsg(text, cls = '') {
  $('lobbyMsg').textContent = text;
  $('lobbyMsg').className = cls;
}
// (v0.071 사용자 결정 "기본이 키보드나 폰이고 설정으로 QR 뜨게") 처음 화면 '설정' → 폰 핸들 연결 QR 판, '돌아가기'로 닫음
// (v0.166) 아이폰 브라우저에서만: '앱으로 설치하기' → 홈 화면에 추가하는 법
const FULL_OK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const HA = homeAdd(navigator.userAgent, { standalone: navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches), full: FULL_OK });
if (!FULL_OK) $('fsRow').hidden = !HA; // (전체화면이 안 되는 기기: 켜고 끄기 대신 하는 법, 홈 화면에서 연 것은 줄을 뺌)
if (HA) {
  document.body.classList.add('ha'); // (v0.175 세로 화면에 설치 막대 자리를 냄)
  $('haWhere').textContent = HA.where;
  for (const b of document.querySelectorAll('.ha-open')) { b.hidden = false; b.onclick = () => { $('haBox').hidden = false; }; }
  $('haOk').onclick = () => { $('haBox').hidden = true; };
}
function lobbyQr(on) { netWait('qr', on); $('lbMain').hidden = on; $('lbSet').hidden = !on; $('lobby').classList.toggle('qr', on); }
$('lbSetBtn').onclick = () => lobbyQr(true);
$('lbBack').onclick = () => lobbyQr(false);

const net = new DisplayNet();
function netWait(why, on) { net.wait(why, on); } // (v0.168 중계로도 폰을 기다림)
// (v0.140) 이 탭의 방 코드를 기억: 새로고침해도 같은 방이라 폰이 저절로 다시 붙음 (QR을 다시 안 찍음)
const ROOM_KEY = 'steerfone.room';
const roomWas = (() => { try { return JSON.parse(sessionStorage.getItem(ROOM_KEY) || 'null'); } catch (e) { return null; } })();
const roomSave = () => { try { sessionStorage.setItem(ROOM_KEY, JSON.stringify({ code: net.code, key: net.key, used: !!(P1.link || P2.link || (roomWas && roomWas.used && roomWas.code === net.code)) })); } catch (e) { /* */ } };
net.open(roomWas && roomWas.code, roomWas && roomWas.used ? 10 : 3, (roomWas && roomWas.key) || null, !!(roomWas && roomWas.used)).then(() => {
  roomSave();
  if (onlineNet.role === 'host' && !onlineNet.hrl) { onlineNet._hostRelay(); drawMenu(); } // (v0.188 방 코드가 생기기 전에 방을 열었으면 중계 듣기를 이제 시작 — 예전엔 중계로 오는 친구가 못 들어옴)
  const url = net.phoneUrl(0), q1 = ko`<img alt="1P 폰 연결 QR" src="${qrImg(url)}">`, q2 = ko`<img alt="2P 폰 연결 QR" src="${qrImg(net.phoneUrl(1))}">`;
  for (const id of ['qr', 'qr2']) $(id).innerHTML = `<figure data-p="0">${q1}<figcaption><b>1P</b><span></span></figcaption></figure><figure data-p="1">${q2}<figcaption><b>2P</b><span></span></figcaption></figure>`; // (v0.140 사용자 "하나만 떠서 1P만 뜨는 것도 불편" → 둘 다)
  $('qrP2').innerHTML = q2; // (v0.042 2인용 두 번째 폰)
  drawQr();
  $('url').textContent = url;
  $('urlCopy').hidden = !navigator.clipboard; // (v0.045 긴 주소 대신 '주소 복사' — 카메라로 못 찍을 때)
  $('urlCopy').onclick = () => navigator.clipboard.writeText(url).then(() => { $('urlCopy').textContent = ko('복사했어요'); setTimeout(() => { $('urlCopy').textContent = ko('주소 복사'); }, 2000); }).catch(() => { $('url').hidden = false; $('urlCopy').hidden = true; });
  if (!P1.link && !P2.link) lobbyMsg(ko('폰 카메라로 QR을 찍으세요. 둘이 하면 2P도 찍어요'));
  if (pendingJoin && screen === 'menu') { const c = pendingJoin; pendingJoin = null; menu.mode = 'online'; drawMenu(); doJoin(c); } // (메뉴가 연결보다 먼저 떴으면 여기서 들어감)
}).catch((e) => {
  lobbyMsg(ko`연결 서버에 접속할 수 없어요 (${e.type || e.message || e}). 새로고침해 주세요`, 'err');
});

net.on('phone', (slot, link) => {
  if (slot === 1) { // (v0.042 2P 폰)
    P2.link = link; P2.zeroed = false; drawP2(); drawQr(); roomSave();
    if (menu.mode !== 'split' && menu.mode !== 'online' && (screen === 'lobby' || (screen === 'menu' && !PK.on && !MP.open))) { setMenu('mode', 'split'); showTip(ko('2P 폰이 연결돼서 2인용으로 바꿨어요'), 2.5); } // (v0.140)
    if (screen === 'lobby') { if (!P1.link) lobbyMsg(ko('2P 폰이 연결됐어요. 1P도 찍어 주세요'), 'ok'); lobbyQr(true); }
    sendUi(); return;
  }
  if (slot !== 0) return;
  P1.link = link; drawQr(); roomSave();
  homeHold = false; $('lbPhone').hidden = true;
  if (screen === 'lobby') { lobbyMsg(link.relay ? ko('폰이 연결됐어요. 지금은 늦게 반응해요. 바로 붙게 하는 법이 폰 화면에 나와 있어요') : ko('폰이 연결됐어요. 폰에서 조종 방법을 고르세요'), 'ok'); lobbyQr(true); }
  sendUi();
});
net.on('phone-lost', (slot) => {
  if (slot === 1) { p2Lost(); return; }
  if (slot !== 0) return;
  P1.link = null; drawQr();
  homeHold = false; $('lbPhone').hidden = true;
  phoneLost();
});
function btnFrom(b, s) { b.btn = !!s.btn; b.left = !!s.left; b.right = !!s.right; b.boost = !!s.boost; b.side = !!s.side; } // (v0.066 핸들 폰 버튼)
// (v0.098) 탈것 고르기를 폰에서: 자기 차례인 폰만 (2P 폰이 없으면 1P 폰이 2P 것도)
const vehMine = (slot) => (PK.who === 2 && P2.link ? slot === 1 : slot === 0);
function vehEvent(slot, v) {
  if (!PK.on || !vehMine(slot)) return;
  if (/^c\d$/.test(v)) PK.color(+v[1], true); else if (v === 'next' || v === 'back') { PK._click(); PK[v](); } else if (v === 'demo') PK.skill(true); else if (v === 'ult') { if (PK.showing) PK._quit(); else PK.ult(true); } else if (v === 'l' || v === 'r') PK.step(v === 'l' ? -1 : 1, true); else { PK._click(); PK.pick(v); }
}
// 끊긴 폰을 기다리는 판 (LOST: 0 = 1P, 1 = 2P). 다시 붙어서 값이 오면 이어서 달림
const LOST = new Set();
function lostShow(slot) { LOST.add(slot); netWait('lost', true); if (race && race.online) { P1.gas = P1.brake = false; } else paused = true; $('pause').hidden = false; drawQr(); } // (v0.188 온라인은 멈추지 않음 — 방장 핸들 폰이 끊기면 방 전체가 멈추던 것)
function lostBack(slot) { if (!LOST.delete(slot)) return; if (LOST.size) { drawQr(); return; } netWait('lost', false); paused = PZ.on && !pzOnline(); $('pause').hidden = true; } // (v0.188 일시정지 판이 열려 있으면 그대로 멈춤)
function phoneLost() {
  if (screen === 'lobby') lobbyMsg(ko('폰이 다시 연결되는 중… 안 되면 QR을 다시 찍으세요'), 'err');
  else if (!kbMode && !SOLO.on && ['grid', 'race', 'free'].includes(screen)) lostShow(0);
}
// (v0.140) 2P 폰이 끊김: 예전엔 말없이 키보드로 넘어갔음 → 2인용으로 달리던 중이면 1P처럼 멈추고 기다림
function p2Lost() {
  const was = !!P2.link && P2.zeroed;
  if (P2.gas) gasEdge(2, false, performance.now()); // (v0.191 부스트 누르던 중에 끊기면 다시 붙은 뒤 한 번 밟자마자 부스트가 나가던 것)
  P2.link = null; P2.zeroed = false; P2.gas = P2.brake = false; drawP2(); drawQr();
  if (was && isSplit() && ['grid', 'race'].includes(screen) && !p2Done()) lostShow(1);
}
// QR 두 개의 상태: 연결된 쪽은 흐리게 + '연결됨', 끊김 판에선 끊긴 쪽만
function drawQr() {
  for (const id of ['qr', 'qr2']) for (const f of $(id).querySelectorAll('figure')) {
    const k = +f.dataset.p, on = !!(k ? P2.link : P1.link), ok = k ? P2.zeroed : P1.zeroed;
    f.classList.toggle('ok', on); f.querySelector('span').textContent = on ? (ok ? ko('준비됨') : ko('연결됨')) : '';
    f.hidden = id === 'qr2' && !LOST.has(k);
  }
  $('pauseWho').textContent = LOST.has(1) ? (LOST.has(0) ? ko('1P와 2P 폰') : ko('2P 폰')) : isSplit() ? ko('1P 폰') : ko('폰');
}
net.on('input', (slot, s) => {
  if (slot === 1) { if (!P2.link) { P2.link = net.phones.get(1) || null; drawQr(); } const z = P2.zeroed; if (s.zeroed) lostBack(1); if (!!s.gas !== !!P2.gas) gasEdge(2, !!s.gas, performance.now()); P2.angle = s.angle; P2.gas = s.gas; P2.brake = s.brake; P2.zeroed = s.zeroed; btnFrom(BTN2, s); if (z !== s.zeroed) { drawP2(); drawQr(); lobbyGo(); } return; }
  if (slot !== 0) return;
  if (!!s.gas !== !!P1.gas) gasEdge(1, !!s.gas, performance.now()); // (v0.048 부스트: 폰 가속 두 번)
  P1.angle = s.angle; P1.gas = s.gas; P1.brake = s.brake; P1.zeroed = s.zeroed; btnFrom(BTN1, s);
  if (!s.zeroed) { homeHold = false; return; }
  if (!P1.link) P1.link = net.phones.get(0) || null;
  lobbyGo();
  lostBack(0);
});
// 처음 화면 → 메뉴: 붙은 폰이 모두 가운데를 맞췄을 때 (2P 폰이 붙어 있으면 2P도 기다림 — v0.140)
function lobbyGo() {
  if (screen !== 'lobby' || homeHold || !P1.link || !P1.zeroed) return;
  if (P2.link && !P2.zeroed) { lobbyMsg(ko("2P 폰에서 '가운데 맞추기'를 누르세요"), 'ok'); return; }
  enterMenu();
}
net.on('event', (slot, ev) => {
  if (SWP.on && !driving() && ev.key !== 'steer') { if (ev.kind === 'card') roomOk(); return; } // (v0.205 맵 사진으로 덮은 동안은 폰에서도 메뉴가 안 눌림 — 예전엔 폰에서 '시작'을 또 누르면, 달리기 시작한 뒤에 탈것 고르기가 위에 떠 버렸음)
  if (slot === 1) { // 2P 폰: 복귀·변속·메뉴·시작
    if (ev.kind === 'reset') doReset2(); else if (ev.kind === 'ult') doUlt2();
    else if (ev.kind === 'shift') doShift2(ev.d > 0 ? 1 : -1);
    else if (ev.kind === 'set' && ev.key === 'steer') { if (['tilt', 'btn'].includes(ev.value)) { menu.steer2 = ev.value; sendUi(); } } // (v0.191 2P 폰 조향은 2P 것만 — 예전엔 한쪽이 바꾸면 다른 폰도 바뀜)
    else if (ev.kind === 'set' && screen === 'menu') setMenu(ev.key, ev.value);
    else if (ev.kind === 'start' && screen === 'menu') startPress();
    else if (ev.kind === 'card') { if (SLOWQ.on) slowDone(ev.value !== 'no'); else ruleDone(true); } // (v0.161)
    else if (ev.kind === 'map' && screen === 'menu') { if (ev.value === 'back') mapBack(); else pickMap(ev.value); } // (v0.067)
    else if (ev.kind === 'veh') vehEvent(slot, ev.value); // (v0.098 탈것 고르기)
    else if (ev.kind === 'again' && screen === 'score' && SC.done) againPress();
    else if (ev.kind === 'nextmap') nextMapPress(); // (v0.156)
    else if (ev.kind === 'next' && screen === 'finish') { if (canEnd()) watchResults(); } // (v0.113 '바로 발표 보기')
    else if (ev.kind === 'skip' && screen === 'score') scoreSkip();
    else if (ev.kind === 'next' && screen === 'score') scoreNext(); // (v0.112)
    else if (ev.kind === 'menu' && driving()) menuPress(); // (v0.158 달리는 중이면 일시정지)
    else if (ev.kind === 'resume') pauseClose();
    else if (ev.kind === 'restart') pauseRestart();
    else if (ev.kind === 'quit') pauseQuit();
    return;
  }
  if (slot !== 0) return;
  if (ev.kind === 'reset') doReset(); else if (ev.kind === 'ult') doUlt();
  else if (ev.kind === 'shift') doShift(ev.d > 0 ? 1 : -1);
  else if (ev.kind === 'set' && (screen === 'menu' || ev.key === 'steer')) setMenu(ev.key, ev.value);
  else if (ev.kind === 'start' && screen === 'menu') startPress();
  else if (ev.kind === 'card') { if (SLOWQ.on) slowDone(ev.value !== 'no'); else ruleDone(true); } // (v0.161)
  else if (ev.kind === 'tutorial' && screen === 'menu' && !MP.open && menu.mode !== 'online') startGame(true); // (v0.075)
  else if (ev.kind === 'map' && screen === 'menu') { if (ev.value === 'back') mapBack(); else pickMap(ev.value); } // (v0.067)
  else if (ev.kind === 'veh') vehEvent(slot, ev.value); // (v0.098 탈것 고르기)
  else if (ev.kind === 'again' && screen === 'score' && SC.done) againPress();
  else if (ev.kind === 'nextmap') nextMapPress(); // (v0.156)
  else if (ev.kind === 'next' && screen === 'finish') { if (canEnd()) watchResults(); } // (v0.113 '바로 발표 보기')
  else if (ev.kind === 'skip' && screen === 'score') scoreSkip();
  else if (ev.kind === 'next' && screen === 'score') scoreNext(); // (v0.112)
  else if (ev.kind === 'watch' && screen === 'watch') watchStep(ev.d > 0 ? 1 : -1);
  else if (ev.kind === 'watch' && screen === 'finish') watchStart();
  else if (ev.kind === 'results' && screen === 'watch') watchResults();
  else if (ev.kind === 'menu' && screen === 'lobby') homePhone();
  else if (ev.kind === 'menu' && driving()) menuPress(); // (v0.158 달리는 중이면 일시정지)
  else if (ev.kind === 'resume') pauseClose();
  else if (ev.kind === 'restart') pauseRestart();
  else if (ev.kind === 'quit') pauseQuit();
});

// ---------- 온라인 (v0.033): 방 만들기·코드로 들어가기, 방장이 출발 신호, 상태 주고받기 ----------
const onlineNet = new Online(net, VERSION, MAP.id);
onlineNet.car = menu.car; onlineNet.color = menu.color; // (v0.080 방에 알릴 내 차 · v0.103 색)
try { onlineNet.name = cleanName(localStorage.getItem('steerfone.name')); } catch (e) { /* 저장을 막아 둔 브라우저 */ } // (v0.239)
let pendingJoin = new URLSearchParams(location.search).get('join') || null; // 친구가 보낸 링크로 열었으면 메뉴에 들어가자마자 그 방으로
const ONQR = { code: '' };
const onMsg = (t, cls = '') => { $('onMsg').textContent = t; $('onMsg').className = `hint online-only ${cls}`; };
function doJoin(code) {
  code = codeText(code); // (v0.179 한글 자판·소문자·띄어 쓴 것도)
  onMsg(ko('방 찾는 중…'));
  onlineNet.join(code).then(() => { onMsg(ko('들어갔어요. 준비하기를 눌러 주세요'), 'ok'); }).catch((e) => {
    if (e.cancel) return; // (v0.188 새로 누른 들어가기·방 만들기에 밀려 끝난 것)
    if (e.map && MAPS[e.map] && e.map !== MAP.id) { onMsg(ko`방장이 고른 ${josa(MAPS[e.map].name, '으로', '로')} 바꿔서 들어가요`); changeMap(e.map, () => { show('menu'); doJoin(code); }); return; } // (v0.044) 맵이 다르면 방장 맵으로
    onMsg(e.message, 'err');
  });
}
function onlineStart() {
  if (onlineNet.role !== 'host') return;
  const people = onlineNet.players.map((p) => p.slot).sort((a, b) => a - b);
  const of = (sl) => onlineNet.players.find((p) => p.slot === sl) || {}, cars = people.map((sl) => ({ id: `p${sl}`, lv: of(sl).color ?? sl, car: of(sl).car || 'sport' })); // (v0.080 사람마다 고른 차 · v0.103 색)
  if (menu.aifill === 'on') {
    const free = freeColors(...cars.map((c) => c.lv));
    for (let a = 0; cars.length < MAX_PLAYERS; a++) cars.push({ id: `a${a}`, lv: free[a], car: aiCar() });
  }
  const rule = ruleNow(); // (v0.148)
  if (rule === 'surv' && cars.length < 2) { showTip(ko('서바이벌은 차가 2대 이상 있어야 해요\n친구를 부르거나 빈자리를 AI로 채워 주세요'), 3.5); return; }
  const grid = [...cars.keys()].sort(() => Math.random() - 0.5);
  cars.forEach((e, i) => { e.grid = grid[i]; });
  if (rule === 'gp') { // (맵이 바뀌어도 같은 차·색 — 친구들에게 보내기 전에)
    const prev = GP.cars, kept = (e) => !!(prev && prev.some((x) => x.id === e.id)), seen = new Set();
    gpKeep(cars, prev);
    for (const e of [...cars.filter(kept), ...cars.filter((e) => !kept(e))]) { if (seen.has(e.lv)) { const f = freeColors(...cars.map((c) => c.lv)); if (f.length) e.lv = f[0]; } seen.add(e.lv); } // (v0.188 새로 채운 AI가 남은 AI와 같은 색·번호이던 것)
    GP.cars = gpKeep(cars, null);
  }
  const msg = { t: 'start', online: true, map: MAP.id, rule, laps: rule === 'surv' ? survLaps(cars.length) : rule === 'gp' ? GP_LAPS : menu.laps, level: menu.level, cars, out: lightsOutAt() }; // (v0.051 불이 꺼지는 때도 방장이 정해 다 같이)
  if (rule === 'gp') msg.gp = { i: GP.i, maps: GP.maps, tot: GP.tot };
  onlineNet.start(msg);
  beginRace(msg, 'p0');
}
const carById = (id) => others.find((c) => c.meta.id === id);
onlineNet.on('state', (slot, pkt, lag) => { // 방장: 친구 차 상태
  const c = race && race.online ? carById(`p${slot}`) : null;
  if (c && c.remote && !c.quit) { applyCar(c, pkt, lag); c.relay = pkt; c.netT = performance.now(); if (c.gone) c.gone = false; }
});
onlineNet.on('world', (cars, lag) => { // 친구: 방장이 모아 보낸 다른 차들
  if (!race || !race.online) return;
  for (const id in cars) {
    if (id === `p${onlineNet.slot}`) continue;
    const c = carById(id);
    if (c && c.remote && !c.quit) { applyCar(c, cars[id], lag); c.netT = performance.now(); if (c.gone) c.gone = false; }
  }
});
// 손상 (v0.034): 남의 차가 부서진 것 (그 차를 모는 기기가 보냄)
function applyDmg(id, e) {
  if (!race || !race.online || !Array.isArray(e)) return;
  const c = carById(id);
  if (c && c.remote) for (const ev of e) { c.dmg.apply(ev); if (Array.isArray(ev) && ev[0] === '0') { c.relay = null; c.dmg.liveT = performance.now(); } } // (v0.188 새 차로 나온 친구가 다른 친구 화면엔 부서진 채 남던 것)
}
onlineNet.on('dmg', applyDmg);
// (v0.150 사용자 요청 "마라토너 발동능력 자리 뺏기로") 자리 뺏기: 시작·끝은 뺏은 차를 모는 기기가 정하고 온라인으론 소식을 보냄
const swapOk = (c) => screen === 'race' && !!race && !c.gone && !(race.racer(c) && race.racer(c).done); // 레이스 중인 차만 (완주·탈락 빼고)
function swapTick() {
  for (const e of SWAP.ev.splice(0)) if (race && race.online && onlineNet.inRoom) onlineNet.sendSwap({ a: e.a.meta.id, b: e.b.meta.id, on: e.on });
  const me = player.swap ? (player.swap.thief ? 1 : player.swap.come ? 3 : 2) : 0;
  if (me !== SWAP.me) {
    const was = SWAP.me; SWAP.me = me; boostLabel(); sendUi(); // (v0.155 폰 능력 단추 이름도 그 탈것으로)
    $('soloShift').hidden = !(SOLO.on && shifts() && ['grid', 'race', 'free'].includes(screen)); document.body.classList.toggle('man', shifts()); // (v0.188 폰 한 대·수동: 마라토너가 차를 뺏으면 변속 단추도)
    if (me === 3 && screen === 'race') showTip(ko('새 탈것이 오고 있어요'), 1.6); // (v0.176 뛰던 자리에서 새 탈것에 탐)
    if (me === 1) showTip(ko`${who(player.swap.mate).name}의 탈것을 빼앗았어요\n${STEAL.dur}초 동안 ${boostName(player.kind)}도 쓸 수 있어요`, 2.5); // (v0.155 내리기 대신 그 탈것 능력)
    else if (me === 2) { showTip(ko`${who(player.swap.mate).name}에게 자리를 뺏겼어요\n${STEAL.dur}초 뒤에 새 탈것이 와요`, 2.5); buzz([80, 40, 80]); }
  }
  // (v0.193 2인용: 2P가 뺏거나 뺏겨도 알림·2P 폰 진동 — 예전엔 1P만)
  const c2 = isSplit() ? p2car : null, me2 = c2 && c2.swap ? (c2.swap.thief ? 1 : c2.swap.come ? 3 : 2) : 0;
  if (me2 !== (SWAP.me2 || 0)) {
    SWAP.me2 = me2; sendUi();
    if (me2 === 1) showTip(ko`2P가 ${who(c2.swap.mate).name}의 탈것을 빼앗았어요`, 2.5);
    else if (me2 === 2) { showTip(ko`2P가 ${who(c2.swap.mate).name}에게 자리를 뺏겼어요`, 2.5); buzz2([80, 40, 80]); }
  }
}
function swapStop(c) { if (c.swap) swapEnd(c, track, false, !c.swap.thief); } // (서바이벌 탈락: 기기마다 같은 때에 풂 · 뺏긴 사람이 탈락하면 제 탈것을 바로)
function swapClear() { for (const c of [player, ...bots]) if (c.swap) swapEnd(c, null, false, true); SWAP.ev.length = 0; SWAP.me = 0; SWAP.me2 = 0; }
// 남의 기기가 보낸 자리 뺏기 (a = 뺏은 차, b = 뺏긴 차 · 나도 b일 수 있음)
// (오토바이 발차기) 이 기기 오토바이가 찬 것을 알리고, 남의 오토바이가 찬 것은 이 기기가 모는 탈것이면 밀림
const KICK = { ev: [] };
function kickTick() { for (const e of KICK.ev.splice(0)) if (race && race.online && onlineNet.inRoom) onlineNet.sendKick({ a: e.a.meta.id, b: e.b.meta.id, s: e.s }); }
function kickMsg(d) {
  const a = allCars.find((c) => c.meta && c.meta.id === d.a), b = allCars.find((c) => c.meta && c.meta.id === d.b);
  if (!a || !b || !a.remote || a.kind !== 'bike') return;
  a.kicks = (a.kicks || 0) + 1; a.kkS = d.s; if (!b.remote && swapOk(b)) kickHit(b, a, d.s);
}
// (v0.245 클래식 '로봇 팔') 이 기기가 쏜 것을 알리고, 남이 쏜 것은 받은 때부터 이 기기에서도 같은 셈으로 (잡힌 차가 이 기기 것이면 여기서 당겨짐)
const ARMS = { ev: [], w: [{}, {}] };
function armTick() {
  for (const e of ARMS.ev.splice(0)) if (race && race.online && onlineNet.inRoom) onlineNet.sendArm({ a: e.a.meta.id, b: e.b ? e.b.meta.id : '' });
  [player, isSplit() ? p2car : null].forEach((c, i) => { // 못 쏘면 까닭을 · 잡거나 잡히면 진동
    if (!c) return; const W = ARMS.w[i], n = c.armNos || 0, g = c.grips || 0, t = c.tugs || 0;
    if (W.c === c) {
      if (n > W.n && !showing()) showTip((i ? '2P ' : '') + (c.armWhy === 'gap' ? ko('끊긴 길 앞에서는 못 써요') : ko('길 위에서만 쓸 수 있어요')), 1.4);
      if (g > W.g) { if (i) buzz2([25, 30, 90]); else buzz([25, 30, 90]); } else if (t > W.t) { if (i) buzz2([60, 40, 60, 40, 140]); else buzz([60, 40, 60, 40, 140]); }
    }
    W.c = c; W.n = n; W.g = g; W.t = t;
  });
}
function armMsg(d) {
  const find = (id) => allCars.find((c) => c.meta && c.meta.id === id), a = find(d.a), b = d.b ? find(d.b) : null;
  if (race && race.online && track && a && a.remote && a.kind === 'classic' && a !== b && !!d.b === !!b) armStart(a, b, track, 0.08);
}
// (v0.160) RC카를 조종하는 사람 치기: 친 차를 모는 기기가 정하고(js/rc/owner.js) 온라인으로 알림 → 그 RC카를 모는 기기에서 5초 동안 조종이 안 되고 화면이 그 사람에게 감
const OWN = { ev: [], on: [false, false] };
function ownTick() {
  for (const e of OWN.ev.splice(0)) {
    if (race && race.online && onlineNet.inRoom) onlineNet.sendOwn({ a: e.a.meta.id, b: e.b.meta.id, v: e.v });
    ownSay(e.a, e.b);
  }
}
function ownSay(a, b) {
  if (a === player && a !== b) { showTip(ko`${b === player || !race ? '' : ko`${who(b).name}의 `}RC카를 조종하는 사람을 쳤어요!`, 2); buzz(90); }
  b.ownBy = a === b ? ko('내 RC카가 조종하는 사람을 쳤어요!') : ko`조종하는 사람이 ${who(a).name}에게 치였어요!`;
  if (b === player) buzz([120, 60, 200]);
}
function ownMsg(d) {
  const a = allCars.find((c) => c.meta && c.meta.id === d.a), b = allCars.find((c) => c.meta && c.meta.id === d.b);
  if (!race || !race.online || !a || !b || !a.remote || !Array.isArray(d.v)) return;
  if (ownerHit(b, +d.v[0] || 0, +d.v[1] || 0, a)) ownSay(a, b);
}
// 화면이 조종하는 사람에게 가 있나: 레이스(자유 주행) 중에 그 차를 모는 사람만, 부서졌거나 다 들어왔으면 안 감
const ownCam = (c) => (c.ownT > 0 && c.kind === 'rc' && !c.remote && ['race', 'free'].includes(screen) && !c.dmg.dead && !(race && race.racer(c).done) ? { slot: c.ownS } : null);
function swapMsg(d) {
  if (!race || !race.online) return;
  const id = (x) => (x === player.meta.id ? player : carById(x)), a = id(d.a), b = id(d.b);
  if (!a || !b || a === b || !a.remote) return;
  if (d.on && b.swap && b.swap.come && !b.remote) swapEnd(b, track); // (v0.188 새 탈것을 기다리던 내 차를 남이 뺏으면 기다림을 먼저 끝냄 — 기기마다 결과가 달라지던 것)
  if (d.on) { if (!a.swap && !b.swap && a.kind === 'runner') swapStart(a, b); } // (둘이 같은 차를 동시에 뺏으면 먼저 온 쪽만)
  else if (a.swap && a.swap.mate === b) swapEnd(a, track);
}
onlineNet.on('ctl', (d) => {
  if (d.t === 'dmg') { applyDmg(d.id, d.e); return; }
  if (d.t === 'start') { menu.mode = 'online'; setView(); menu.level = d.level; if (RULES[d.rule]) menu.rule = d.rule; if (d.rule === 'race') menu.laps = d.laps; const go = () => { startSound(menu.car); beginRace(d, `p${onlineNet.slot}`); }; if (MAPS[d.map] && d.map !== MAP.id) changeMap(d.map, go); else needWorld(go); }
  else if (d.t === 'pick') pickMsg(d); // (v0.220 다 같이 탈것 고르기)
  else if (d.t === 'swap') swapMsg(d); // (v0.150 남의 자리 뺏기)
  else if (d.t === 'kick') kickMsg(d); // (남의 오토바이 발차기)
  else if (d.t === 'throw') throwMsg(d); // (필살기: 남의 로봇이 앞차를 움켜쥠)
  else if (d.t === 'arm') armMsg(d); // (v0.245 남의 클래식이 로봇 팔을 쏨)
  else if (d.t === 'own') ownMsg(d); // (v0.160 남의 차가 RC카 조종하는 사람을 침)
  else if (d.t === 'surv') survMsg(d); // (v0.148 온라인 서바이벌: 방장이 정한 탈락·우승)
  else if (d.t === 'map') { // (v0.202 방장이 맵을 바꿈 → 나도 그 맵으로 갈아 끼우고 기다림. gp: 그랑프리 다음 맵)
    if (onlineNet.role !== 'guest' || !MAPS[d.map]) return;
    if (race && race.online && !d.gp) { if (MAP.id === d.map) onlineNet.sayReady(d.map); return; } // (아직 지난 판 화면: 방장이 안 기다리게)
    menu.mode = 'online'; setView(); // (v0.220 다른 탭을 보던 친구에게도 방식 설명이 방장 것으로)
    if (Array.isArray(d.maps)) MP.sel = d.maps.filter((id) => PLAY_MAPS.includes(id));
    if (d.gp) Object.assign(GP, d.gp, { on: true, going: true });
    if ((SWP.on ? SWP.id : MAP.id) !== d.map) { // (go·gp: 방장이 출발하면 바로 이어지게 덮개를 그때까지. 다 만들면 swapMap이 알림)
      onMsg(ko`방장이 고른 ${josa(MAPS[d.map].name, '으로', '로')} 바꿨어요`);
      changeMap(d.map, () => { menu.mode = 'online'; show('menu'); }); roomRule(!!(d.go || d.gp), !!d.gp);
    } else { if (d.go && !SWP.on && !driving() && !ruleSeen(menu.rule)) { curtain(d.map); roomRule(true); } sayMap(d.map); }
  }
  else if (d.t === 'gone') { const c = race && race.online ? carById(d.id) : null; if (c && c.remote) { c.quit = true; goneCar(c); } } // (v0.188 나간 친구 차가 3초 동안 계속 달려와 부딪히던 것)
  else if (d.t === 'endAt') { if (race && race.online && !race.over) race.endAt = race.time + d.left; } // (v0.047 방장이 정한 남은 시간)
  else if (d.t === 'over') { if (race && race.online) raceOver(d.order); } // 레이스 끝 → 내 기록을 방장에게
  else if (d.t === 'score') { if (race && race.online && screen === 'score' && !SC.res) startReveal(d.res); } // 방장이 낸 점수로 발표
  else if (d.t === 'lobby') { if (race && race.online) { enterMenu(); onMsg(ko('방장이 방으로 돌아왔어요')); } }
  else if (d.t === 'bye') { SWP.until = 0; onlineNet.leave(true); if (race && race.online) enterMenu(); drawMenu(); onMsg(ko('방장이 방을 닫았어요'), 'err'); showTip(ko('방장이 방을 닫았어요'), 3); }
});
onlineNet.on('out', () => { setView(); pickFree(); }); // (v0.220) 친구 방에서 나옴 (스스로 · 방장이 닫음 · 끊김): 바퀴·AI 실력 등이 내 값으로
onlineNet.on('rdy', (slot, on) => { // 방장 화면에 알림 (탈것·맵을 고르는 중이거나 혼자 달리는 중이어도 뜸)
  const name = onlineNet.nameOf(slot); if (on) sfx.play('drift-rate', MIX.rate * 0.8);
  showTip(!on ? ko`${name} 준비 해제` : onlineNet.waiting.length ? ko`${name} 준비 완료` : ko`${name} 준비 완료\n모두 준비됐어요`, 2.5);
});
onlineNet.on('joined', (slot) => { if (guestsSee() && screen === 'menu' && (PK.on || MP.open)) onlineNet.askPick(slot); }); // (고르는 동안 새로 들어온 친구도)
onlineNet.on('closed', (why) => { SWP.until = 0; if (race && race.online) enterMenu(); drawMenu(); onMsg(why, 'err'); showTip(why, 3); });
onlineNet.on('room', () => {
  setView();
  if (screen === 'menu') drawMenu();
  if (menu.mode === 'online' && screen === 'menu') { if (PK.on) PK.setTaken(takenInRoom(), myColor()); } // (v0.103 색은 방장이 정함)
  sendUi();
});
onlineNet.on('left', (slot) => { // (v0.188 quit: 정말 나감 — 3초 소식 끊김과 나눔 · 다른 친구들에게도 바로 알림)
  const c = race && race.online ? carById(`p${slot}`) : null; if (c) { c.quit = true; goneCar(c); }
  if (race && race.online) onlineNet.broadcast({ t: 'gone', id: `p${slot}` });
});
// 나간 차·소식이 끊긴 차: 멀리 치워서 안 보이고 안 부딪히게 (순위표엔 '나감')
function goneCar(c) { c.gone = true; c.net = null; c.x = c.y = 1e5; c.u = c.v = c.r = 0; }
function onlineTick(dt) {
  if (!onlineNet.inRoom || !race || !race.online) { // 온라인이 아니면 보낼 손상 소식은 버림
    player.dmg.net.length = 0;
    for (const c of bots) c.dmg.net.length = 0;
    return;
  }
  // 내 기기가 모는 차(나 + 방장이면 AI)의 손상 소식
  for (const c of [player, ...others]) if (!c.remote && c.dmg.net.length) onlineNet.sendDmg(c.meta.id, c.dmg.net.splice(0));
  const now = performance.now();
  for (const c of others) if (c.remote && !c.gone && c.netT && now - c.netT > 3000) goneCar(c);
  for (const c of others) if (c.remote && !c.gone && c.netT && now - c.netT > 300) c.u = c.v = c.r = 0; // (v0.188 소식이 끊긴 차는 제자리에 — 예전엔 마지막 속도로 벽을 뚫고 계속 감)
  const cars = {};
  if (onlineNet.role === 'host') for (const c of others) { if (c.gone) continue; if (!c.remote) cars[c.meta.id] = packCar(c, race); else if (c.relay) cars[c.meta.id] = c.relay; }
  onlineNet.tick(dt, packCar(player, race), cars);
}
// 메뉴의 온라인 칸
function drawOnline() {
  const on = menu.mode === 'online', R = onlineNet.role;
  for (const el of document.querySelectorAll('#menu .online-only')) el.hidden = !on;
  if (!on) { $('startBtn').disabled = false; $('startBtn').classList.remove('alt'); $('startBtn').textContent = ko('시작'); for (const b of OPTB) b.disabled = false; return; }
  $('onJoinRow').hidden = !!R;
  $('onRoom').hidden = !R;
  $('onCodeShow').textContent = onlineNet.code || '-';
  const qc = onlineNet.code || ''; if (ONQR.code !== qc) { ONQR.code = qc; $('onQr').hidden = !qc; if (qc) $('onQr').src = qrImg(onlineNet.link()); } // (v0.179 사용자 "온라인 QR넣어주고": 폰 카메라로 찍으면 이 방으로)
  const mine = onlineNet.slot;
  $('onPlayers').innerHTML = [0, 1, 2, 3].map((sl) => {
    const p = onlineNet.players.find((x) => x.slot === sl), lv = LIVERIES[p ? p.color ?? sl : sl];
    return p ? `<i class="pl${sl === mine ? ' me' : ''}" style="--c:${uiColor(lv)}"><span>${sl === mine ? cleanName(p.name) || ko('나') : onlineNet.nameOf(sl)}</span>${sl === 0 ? ko('<small>방장</small>') : p.ready ? ko('<small class="rdy">준비 완료</small>') : ko('<small>준비 전</small>')}</i>` : `<i class="pl empty">${menu.aifill === 'on' ? 'AI' : ko('빈자리')}</i>`;
  }).join('');
  for (const b of document.querySelectorAll('#menu .opt.race-only, #menu .opt.host-set')) b.disabled = R === 'guest';
  const st = $('startBtn');
  const W = R === 'host' ? onlineNet.waiting.length : 0, n = onlineNet.players.length - 1, rdy = R === 'guest' && onlineNet.amReady; // (v0.249 모두 준비해야 '시작')
  st.disabled = !R || W > 0; st.classList.toggle('alt', rdy);
  st.textContent = R === 'host' ? (W ? ko`친구 준비 ${n - W}/${n}` : ko('시작')) : R === 'guest' ? (rdy ? ko('준비 해제') : ko('준비하기')) : ko('방을 만들거나 들어가 주세요');
}
$('onCreate').onclick = () => { onlineNet.create(roomSet()); onMsg(ko('친구가 QR을 찍거나 방 코드를 넣으면 들어와요'), 'ok'); drawMenu(); };
// (v0.179 사용자 "코드 입력안되는 버그") 폰 자판은 글자를 '조합하는 중'에 칸을 고쳐 쓰면 글자가 겹치거나 사라짐 → 조합이 끝난 뒤에만 고쳐 씀 (대문자는 보이는 것만 css로)
const codeFix = () => { const el = $('onCode'), v = codeText(el.value); if (el.value !== v) el.value = v; };
$('onJoin').onclick = () => doJoin($('onCode').value);
$('onCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') setTimeout(() => doJoin($('onCode').value), 0); }); // (자판이 조합 중인 글자를 넣은 뒤)
$('onCode').addEventListener('input', (e) => { if (!e.isComposing) codeFix(); });
$('onCode').addEventListener('compositionend', () => setTimeout(codeFix, 0));
$('onCode').addEventListener('blur', codeFix);
// (v0.239 사용자가 고른 6번) 이름: 적는 대로 두고, 다 적으면(Enter·다른 데 누름) 다듬어 기억하고 방에 있으면 바로 다들에게
function setName(v) {
  const n = cleanName(v), el = $('onName'); if (el.value !== n) el.value = n;
  try { if (n) localStorage.setItem('steerfone.name', n); else localStorage.removeItem('steerfone.name'); } catch (e) { /* */ }
  if (n !== onlineNet.name) onlineNet.setName(n);
}
$('onName').value = onlineNet.name;
$('onName').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) $('onName').blur(); });
$('onName').addEventListener('blur', () => setTimeout(() => setName($('onName').value), 0)); // (자판이 조합하던 글자를 넣은 뒤)
$('onCopy').onclick = () => {
  const url = onlineNet.link();
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => onMsg(ko('방 링크를 복사했어요. 친구에게 보내 주세요'), 'ok')).catch(() => onMsg(url));
};
window.addEventListener('pagehide', () => { if (onlineNet.inRoom) onlineNet.leave(); }, { capture: true }); // 창 닫을 때 방장·친구에게 바로 알림 (v0.188 capture: 연결을 끊는 net의 pagehide보다 먼저 — 예전엔 끊긴 뒤라 '나가요'가 안 갔음)
$('onLeave').onclick = () => { onlineNet.leave(); onMsg(ko('방에서 나왔어요')); drawMenu(); };

// 폰에 지금 화면을 알려 줌 (바뀔 때 + 1초마다)
function sendUi() {
  if (!P1.link && !P2.link) return;
  const msg = { t: 'ui', screen, menu: { ...menu, gfxAuto: gfxAuto() }, kind: player.kind }; // (v0.081 kind: 모는 차 — 클래식이면 폰 '부스트' 단추가 '로봇 팔')
  if (PZ.on) msg.pause = pzInfo(); // (v0.158 일시정지 판을 폰에도)
  if (RULEC.on) msg.card = CTRL.lines[RULEC.on] ? { title: CTRL.title[RULEC.on], lines: ctrlLines(RULEC.on) } : { title: RULES[RULEC.on], lines: ruleLines(RULEC.on) }; // (v0.161 방식 설명 카드 · v0.175 조작법 카드)
  else if (SLOWQ.on) msg.card = { title: ko('그래픽을 낮출까요?'), lines: [slowTxt()], ok: ko('낮추기'), no: ko('그대로 하기') }; // (v0.249)
  else if (SWP.on && LDR.ask) msg.card = { title: RULES[menu.rule], lines: roomLines(menu.rule) }; // (v0.208)
  if (screen === 'menu' && menu.mode === 'online') { const b = $('startBtn'); msg.go = { t: b.textContent, off: b.disabled, alt: b.classList.contains('alt') }; } // (v0.249 폰의 '시작'도 준비하기 · 준비 해제로)
  if (screen === 'menu' && PK.on) msg.veh = { kind: PK.kind, who: PK.who, tag: $('pkTag').textContent, next: pkFrom === 'room' ? ko('준비 완료') : pkFrom !== 'start' ? ko('이걸로 하기') : PK.who === 1 && menu.mode === 'split' ? ko('2P 고르기') : pkGo(), paint: PK.paint, hc: hexColor(PK.lv), cols: LIVERIES.map((l) => l.base), taken: PK.taken, demo: PK.stage.demo ? PK.stage.demoDur : USH.ph && USH.what === 'skill' ? 5.5 : 0, mine: vehMine(0) }; // (v0.098)
  if (screen === 'menu' && MP.open) msg.pick = PLAY_MAPS.map((id) => MAPS[id]).map((m) => ({ id: m.id, name: m.name, tag: m.tag })); if (screen === 'menu' && MP.gp) msg.gp = { n: menu.gpn, sel: MP.sel }; // (v0.067 맵 고르기 · v0.249 그랑프리)
  if (screen === 'finish' && race) {
    const r = race.racer(player);
    msg.result = { rank: race.rankOf(player), of: race.racers.length, time: r.finish, out: r.out != null, canWatch: watchList().length > 0, canEnd: canEnd() }; // (v0.188 out: 서바이벌 탈락이면 폰에도 '탈락')
  }
  if (screen === 'watch' && WATCH.car && race) msg.watch = { name: who(WATCH.car).name, pos: race.rankOf(WATCH.car) };
  if (screen === 'score') msg.score = scoreUi(player);
  if (P1.link) net.send(0, msg);
  if (P2.link) { // (v0.042 2P 폰: 2P 결과)
    const m2 = { ...msg, menu: { ...msg.menu, steer: menu.steer2 || menu.steer }, kind: p2car ? p2car.kind : menu.car2 };
    if (msg.veh) m2.veh = { ...msg.veh, mine: vehMine(1) };
    if (screen === 'finish' && race && p2car) { const r = race.racer(p2car); m2.result = { rank: race.rankOf(p2car), of: race.racers.length, time: r.finish, out: r.out != null, canWatch: false, canEnd: canEnd() }; }
    if (screen === 'score' && p2car) m2.score = scoreUi(p2car);
    net.send(1, m2);
  }
}
setInterval(sendUi, 1000);
// (v0.103 사용자 요청) 폰 핸들에도 속도·순위·능력 게이지: 달리는 동안 바뀐 때만, 1초에 10번까지
const PH = { t: 0, link: [null, null], last: ['', ''] };
function phoneHud(now) {
  if (now - PH.t < 100) return;
  PH.t = now;
  if (!['grid', 'race', 'free'].includes(screen)) { PH.last = ['', '']; return; }
  [[P1, player], [P2, isSplit() ? p2car : null]].forEach(([P, c], i) => {
    if (PH.link[i] !== P.link) { PH.link[i] = P.link; PH.last[i] = ''; }
    if (!P.link || !c) return;
    const B = c.boost, d = { t: 'hud', v: Math.round(Math.abs(c.kmh * (c.slowK ?? 1))), g: B ? Math.round(B.g * 100) : 0, b: (B && B.on) || c.big || c.sky > 0.02 ? 1 : 0, k: c.kind, ro: c.kind === 'classic' && c.robotOn ? 1 : undefined, r: race ? race.rankOf(c) : 0, n: race ? race.racers.length : 0, st: stuckOn(i) ? 1 : 0 }; if (ULTS.on && c.ult && ultHas(c)) { d.u = Math.floor(c.ult.g * 100); if (ultOn(c)) { d.ua = Math.round((c.ult.t / ULT[c.kind].dur) * 100); const q = ultMore(c); if (q) d.um = q; } else if (c.ult.g >= 1 && ULT[c.kind].aim && !c.ult.aim) d.un = 1; } const s = JSON.stringify(d); // (v0.158 st: 걸림 → 복귀 단추 빛남)
    if (s !== PH.last[i]) { PH.last[i] = s; net.send(i, d); }
  });
}

function showTip(text, secs) {
  $('tip').textContent = text;
  $('tip').classList.remove('off');
  tipTimer = secs; tipAt = performance.now();
}

// ---------- 폰 한 대 모드 ----------
function soloOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  SOLO.up = upFromBetaGamma(e.beta, e.gamma);
  const t = e.timeStamp || performance.now();
  if (t - (SOLO.layoutT || 0) > 300) { SOLO.layoutT = t; soloLayout(); } // (쥔 방향을 아직 모를 때 센서로)
  if (SOLO.zero === null) return;
  SOLO.flat = upright(SOLO.up) < 0.25; // 거의 눕히면 각도를 못 읽으니 마지막 값 유지
  if (!SOLO.flat) SOLO.angle = soloFilter(steerAngle(SOLO.up, SOLO.zero), t, upright(SOLO.up));
  soloSample(SOLO.angle, t);
}
// (v0.038 사용자 "화면이 툭툭 끊겨… 갑자기 확 돌아감"): 센서 값 다듬기 — 튐 막기 + One Euro (js/steer.js makeSteerFilter)
const soloFilter = makeSteerFilter(); // (v0.158 steer.js로 옮김 — 핸들 폰도 같은 필터)
// (v0.038) 폰 한 대 모드: 브라우저가 화면을 돌려도 (아이폰 세로 고정, 핸들을 크게 돌려 화면이 세로로 바뀜) 게임은 쥔 방향 그대로 —
// 페이지(body)를 통째로 돌려 세움 (폰 핸들 화면 phone.js와 같은 방법). 한 대 모드가 아니면 그대로
function screenAngle() {
  const o = window.screen.orientation; // (v0.205 이 파일의 screen은 '지금 화면' 이름이라, 여태 브라우저의 화면 방향을 못 읽고 옛 방법으로만 알았음)
  const a = o && typeof o.angle === 'number' ? o.angle : typeof window.orientation === 'number' ? window.orientation : 0;
  return ((a % 360) + 360) % 360;
}
// 기기 기본 방향이 세로인지 (폰). 기본이 가로인 기기(PC·일부 태블릿)는 센서 축이 달라 돌려 세우지 않음
function naturalPortrait() {
  const o = window.screen.orientation;
  if (o && typeof o.type === 'string' && typeof o.angle === 'number') { const a = ((o.angle % 360) + 360) % 360; return o.type.startsWith('portrait') === (a === 0 || a === 180); }
  return typeof window.orientation === 'number'; // 옛 아이폰 사파리
}
const SL = { rot: -1, w: 0, h: 0 };
function soloLayout() {
  const a = screenAngle();
  let hold = null;
  if ((SOLO.on || !$('soloZero').hidden) && naturalPortrait()) {
    if (SOLO.hold) hold = SOLO.hold;
    else if (a === 90 || a === 270) hold = a;
    else if (SOLO.up && upright(SOLO.up) > 0.4 && Math.abs(SOLO.up[0]) > Math.abs(SOLO.up[1]) * 1.3) { hold = holdFromUp(SOLO.up); if (SOLO.turn) SOLO.turn = hold; }
    else if (SOLO.turn) hold = SOLO.turn;
  }
  const rot = hold === null ? 0 : uiRotation(hold, a);
  const W = window.innerWidth, H = window.innerHeight;
  if (rot === SL.rot && W === SL.w && H === SL.h) return;
  SL.rot = rot; SL.w = W; SL.h = H;
  const b = document.body.style, swap = rot === 90 || rot === 270, sw = swap ? H : W, sh = swap ? W : H;
  document.body.classList.toggle('solo-rot', rot !== 0); document.documentElement.classList.toggle('r90', rot === 90); document.documentElement.classList.toggle('r270', rot === 270);
  if (rot === 0) { b.position = b.left = b.top = b.width = b.height = b.transform = ''; }
  else { b.position = 'fixed'; b.left = '50%'; b.top = '50%'; b.width = `${sw}px`; b.height = `${sh}px`; b.transform = `translate(-50%, -50%) rotate(${rot}deg)`; }
  const r = document.documentElement.style;
  r.setProperty('--vw', `${sw / 100}px`); r.setProperty('--vh', `${sh / 100}px`);
  world.resize();
}
window.addEventListener('orientationchange', () => setTimeout(soloLayout, 50));
if (window.screen.orientation) window.screen.orientation.addEventListener('change', soloLayout);
// 화면 기울이기·화면 속 핸들은 센서 값이 올 때만 바뀌면 (센서 간격 ≠ 화면 주사율) 세상이 덜컥덜컥 돌아서,
// 마지막 두 센서 값 사이를 시간에 맞춰 섞어 매 프레임 부드럽게 (센서 한 번 간격만큼 늦게: 약 16ms)
const SV = { t0: 0, a0: 0, t1: 0, a1: 0, gap: 16, n: 0, rate: 0, rt: 0 };
function soloSample(a, t) {
  const g = t - SV.t1;
  if (g > 1 && g < 100) SV.gap += (g - SV.gap) * 0.1;
  SV.t0 = SV.t1; SV.a0 = SV.a1; SV.t1 = t; SV.a1 = a;
  SV.n++; // 센서 횟수 (화면 왼쪽 위에 초당 몇 번인지)
}
function soloViewAngle(now) {
  const t = now - SV.gap;
  if (t >= SV.t1 || SV.t1 - SV.t0 > 150) return SV.a1;
  if (t <= SV.t0) return SV.a0;
  return SV.a0 + ((SV.a1 - SV.a0) * (t - SV.t0)) / (SV.t1 - SV.t0);
}
async function soloPermission() {
  const asks = [];
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) asks.push(DeviceOrientationEvent.requestPermission());
  const res = await Promise.all(asks.map((p) => p.catch(() => 'denied')));
  return res.every((r) => r === 'granted');
}
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SOLO.on) keepAwake(); });
async function soloBegin() {
  if (menu.steer === 'btn' || PADN.n) { soloBtnStart(); return; } // (v0.240 게임패드를 물린 폰도 가운데 맞추기 없이 바로) (v0.066 버튼 운전: 센서·가운데 맞추기 없이 바로)
  const ok = await soloPermission();
  if (!ok) { lobbyMsg(ko('모션 센서 권한이 없어서 버튼으로 할게요. 설정에서 바꿀 수 있어요'), 'err'); menu.steer = 'btn'; try { localStorage.setItem('steerfone.steer', 'btn'); } catch (e) { /* */ } /* (v0.193 기억 — 예전엔 다음에 열면 또 기울이기·권한 묻기) */ soloBtnStart(); return; }
  window.addEventListener('deviceorientation', soloOrient);
  goFullscreen('landscape');
  keepAwake();
  $('lobby').hidden = true;
  soloZeroShow(steerTilt());
}
$('solo').onclick = () => soloBegin();
// (v0.038 세로로 고정된 폰: 쥔 방향을 센서로 알아내 페이지를 돌려 세움)
// (v0.217) 센서를 모르면(버튼 조종은 센서를 안 물어봄) 왼쪽으로 눕혀 쥔 것으로 보고 돌림 — 예전엔 버튼 조종이면 아이폰·앱 속 브라우저에서 눌러도 '폰을 가로로 돌려 주세요'에 그대로 갇혔음.
//   안드로이드 크롬은 전체 화면이 되며 스스로 돌아가니 0.6초 기다려 봄
$('soloPortrait').onclick = () => {
  if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) window.addEventListener('deviceorientation', soloOrient);
  setTimeout(() => { SOLO.turn = SOLO.turn || 90; soloLayout(); }, 600);
  if (SOLO.on) goFullscreen('landscape'); else soloBegin(); // (하던 중에 전체 화면이 풀려 세로가 된 것이면 하던 판 그대로 — 예전엔 메뉴로 나갔음)
};
function soloSetZero() {
  if (!SOLO.up) { $('soloHint').textContent = ko('모션 센서 값이 아직 안 들어왔어요'); return false; }
  if (upright(SOLO.up) < 0.4) { $('soloHint').textContent = ko('폰을 핸들처럼 세워서 쥔 채로 눌러 주세요'); return false; }
  SOLO.zero = rollAngle(SOLO.up);
  SOLO.hold = holdFromUp(SOLO.up); // 쥔 방향 (화면 세우기)
  SOLO.angle = 0;
  SOLO.flat = false;
  SV.a0 = SV.a1 = 0;
  soloFilter.reset();
  soloLayout();
  return true;
}
$('soloZeroBtn').onclick = () => {
  if (!soloSetZero()) return;
  try { if (CTRL.want !== 'tilt') ctrlPick('tilt', localStorage.getItem('steerfone.steer')); localStorage.setItem('steerfone.steer', 'tilt'); } catch (e) { /* */ } // (v0.161 다음부턴 '가운데 맞추기'가 먼저)
  SOLO.on = true;
  $('soloZero').hidden = true;
  $('pause').hidden = true;
  paused = false;
  enterMenu();
};
pressNow($('soloRezero'), () => { if (soloSetZero()) showTip(ko('가운데 맞춤'), 1.2); }); // (v0.187 페달을 밟은 채로도)
// (v0.161 → v0.238) 조종 방법 판: '기울여서 하기'가 먼저 (해 본 적이 있으면(tilt) 이름이 '가운데 맞추기'). 센서 값이 2.5초 안 오면 '버튼으로'가 노란색
let soloWait = 0;
function steerTilt() { try { return localStorage.getItem('steerfone.steer') === 'tilt'; } catch (e) { return false; } }
function soloZeroShow(tilt) {
  $('soloZero').classList.remove('nosens'); $('soloZero').hidden = false;
  $('soloZT').textContent = tilt ? ko('가운데 맞추기') : ko('어떻게 조종할까요?');
  $('soloZeroBtn').querySelector('b').textContent = tilt ? ko('가운데 맞추기') : ko('기울여서 하기');
  $('soloHint').textContent = tilt ? ko('폰을 돌리면 꺾여요. 얼마나 예민할지는 설정에서 바꿀 수 있어요') : ko('나중에 설정에서 바꿀 수 있어요');
  clearTimeout(soloWait);
  soloWait = setTimeout(() => { if (SOLO.up || $('soloZero').hidden) return; $('soloZero').classList.add('nosens'); $('soloHint').textContent = ko('모션 센서 값이 안 들어와요. 이 기기는 센서가 없거나 권한이 꺼져 있어요'); }, 2500);
}
// (v0.066) 폰 한 대 버튼 운전
function soloBtnStart() {
  goFullscreen('landscape');
  keepAwake();
  $('lobby').hidden = true;
  $('soloZero').hidden = true;
  SOLO.on = true;
  soloSwitch();
  enterMenu();
}
$('soloBtnMode').onclick = () => { menu.steer = 'btn'; try { ctrlPick('btn', localStorage.getItem('steerfone.steer')); localStorage.setItem('steerfone.steer', 'btn'); } catch (e) { /* */ } window.removeEventListener('deviceorientation', soloOrient); soloBtnStart(); };
// 기울이기로 바꿀 때 (아직 가운데를 안 맞췄으면): 센서 권한 → 가운데 맞추기
async function soloTiltStart() {
  const ok = await soloPermission();
  if (!ok) { menu.steer = 'btn'; try { localStorage.setItem('steerfone.steer', 'btn'); } catch (e) { /* */ } soloSwitch(); drawMenu(); showTip(ko('모션 센서 권한이 없어서 버튼으로 해요'), 3); return; }
  window.addEventListener('deviceorientation', soloOrient);
  soloZeroShow(true);
}
// 조향 방식에 맞는 판 (페달 판 / 버튼 판)과 '가운데' 단추
function soloSwitch() { BTN1.btn = soloBtn(); BTN1.st = 0; soloPads(); }
function soloPads() {
  const on = SOLO.on && ['grid', 'race', 'free'].includes(screen), b = soloBtn();
  $('soloPad').hidden = !(on && !b);
  $('soloBtnPad').hidden = !(on && b);
  $('soloRezero').hidden = b;
  document.body.classList.toggle('solobtn', on && b); // (도움말을 ◀ ▶ 위로)
  document.body.classList.toggle('sbtn', SOLO.on && b); // (v0.093 내구도·속도판을 한 줄로 — 관전 때도)
  if (!(on && b) && soloBtnPad) soloBtnPad.release();
  if (!(on && !b) && soloTilt) soloTilt.release();
}
// (v0.175) 로딩 화면 때부터 대고 있던 엄지도 달리기 시작하면 받아 줌. 출발 신호 동안은 안 받음 — 얹어 두기만 했는데 부정 출발이 되지 않게,
//   신호가 꺼진 바로 뒤에도 조금 기다림 — 얹어 두기만 해도 '완벽한 출발'이 되지 않게
const soloAdopt = () => (screen === 'free' ? !TUT.on : screen === 'race' && !!race && race.time > 0.6);
soloBtnPad = bindBtnPad($('soloBtnPad'), (st) => {
  if (st.gas !== SOLO.gas) gasEdge(1, st.gas, performance.now()); // (가속 두 번 부스트도 그대로 됨)
  SOLO.gas = st.gas; SOLO.brake = st.brake;
  BTN1.left = st.left; BTN1.right = st.right; BTN1.boost = st.boost; BTN1.side = st.side;
}, soloAdopt);
pressNow($('soloReset'), () => doReset()); // (v0.183 페달을 밟은 채로도 눌리게)
// 페달: 손가락마다 지금 있는 쪽(왼쪽 절반 브레이크, 오른쪽 절반 가속). 두 엄지를 같이 눌러도 됨
// (v0.038: 페이지를 돌려 세웠을 때도 맞게 — 가속 판의 실제 화면 위 자리로)
const padSide = (x, y) => { const r = $('soloPad').querySelector('.gas').getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? 'gas' : 'brake'; };
soloTilt = trackFingers($('soloPad'), { at: padSide, adopt: soloAdopt, change: (on) => {
  const g = on.has('gas'), b = on.has('brake');
  if (g !== SOLO.gas) gasEdge(1, g, performance.now());
  SOLO.gas = g; SOLO.brake = b;
  $('soloPad').querySelector('.gas').classList.toggle('on', g);
  $('soloPad').querySelector('.brake').classList.toggle('on', b);
} });
// 수동 변속 버튼: 누르는 순간 바로 (떼기를 기다리지 않음)
for (const [id, d] of [['soloUp', 1], ['soloDown', -1]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('on'); doShift(d); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => el.classList.remove('on'));
}

// ---------- 루프: 물리는 1/240초 고정 간격, 그리기는 화면 주사율대로 ----------
const STEP = 1 / 240;
let acc = 0, last = performance.now(), hudT = 0, navT = 0;
const input = { steer: 0, gas: 0, brake: 0, boost: false };
// 부스트 (v0.048 사용자 결정: 가속을 두 번 누르면 → 누르고 있는 동안): 누름·뗌이 생길 때마다 boostTap (키보드·폰 신호·폰 한 대 화면 —
//   프레임이 느려도 짧은 두 번을 놓치지 않게 신호가 올 때 바로, 키보드·터치는 그 일이 생긴 시각으로)
const BT1 = tapState(), BT2 = tapState();
// 가속을 누르고 뗄 때마다 (which 1 = 1P·2 = 2P, tMs = 그 일이 생긴 시각 performance.now 기준): 부스트 두 번 누름 + (v0.051) 출발 반응을 잴 누른 시각
const PRESS = [0, -1, -1];
function gasEdge(which, down, tMs, flick) {
  boostTap(which === 1 ? BT1 : BT2, down, tMs / 1000, flick);
  if (down) PRESS[which] = tMs;
}
const held = { steer: 0, gas: 0, brake: 1, hold: true }; // 출발 전·완주 뒤: 세워 두기
// ---------- 한 화면 2인용 (v0.042 사용자 결정: 좌우 반반 · 폰 두 대 / 폰 하나 + 키보드 / 키보드 하나에 둘 · AI는 메뉴에서 · 시점은 각자) ----------
// 2P = 두 번째 폰(자리 1) 또는 키보드 방향키 (1P가 폰이면 WASD도 2P). 2P 차는 AI 자리 하나(bots[0])를 씀
const P2 = { link: null, angle: 0, gas: false, brake: false, zeroed: false };
const KB2 = { up: false, down: false, left: false, right: false, sp: false, f: false, steer: 0 }; // (sp·f: v0.215 2P 드리프트·부스트 — 2인용에서만 씀)
const KEYS2 = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'sp', Enter: 'f', NumpadEnter: 'f' };
const input2 = { steer: 0, gas: 0, brake: 0, boost: false };
// (v0.163 오토바이 공중 회전 더 돌기) 가속이나 능력(키보드 F)을 뗐다 다시 누른 횟수. 진짜 시간으로 셈 — 첫 점프 슬로모션에서는 게임 시간이 느려서 물리 쪽에서 세면 놓침. 0.04초보다 짧게 뗀 건 손가락이 떨린 것
function pressTick(i, rdt) {
  const P = i._pr || (i._pr = { g: true, b: true, gt: 0, bt: 0 }), g = i.gas > 0.5, b = !!i.boost; if (i.taps === undefined) i.taps = 0;
  if ((g && !P.g && P.gt > 0.04) || (b && !P.b && P.bt > 0.04)) i.taps++; P.gt = g ? 0 : P.gt + rdt; P.bt = b ? 0 : P.bt + rdt; P.g = g; P.b = b;
}
let p2car = null, hitMax2 = 0;
const isSplit = () => !!(race && race.split);
const p1Phone = () => !!(P1.link && !kbMode && !SOLO.on);
const p2Phone = () => !!(P2.link && P2.zeroed);
const driving = () => ['grid', 'race', 'free', 'finish', 'watch', 'score'].includes(screen); // (v0.047 점수 합산 뒤에도 차가 서는 모습)

// 그리기용 차 상태: 물리(1/240초)와 화면 주사율(60·90·120Hz, 들쭉날쭉)이 안 맞으면 프레임마다 움직인 양이
// 들쭉날쭉해서 덜컥여 보이니, 마지막 두 물리 상태 사이를 남은 시간만큼 섞어서 그림
const LERP_KEYS = ['x', 'y', 'z', 'heading', 'pitch', 'roll'];
const prevState = new Map(), viewState = new Map();
function savePrev() {
  for (let i = -1; i < bots.length; i++) {
    const c = i < 0 ? player : bots[i];
    let p = prevState.get(c);
    if (!p) prevState.set(c, (p = {}));
    p.x = c.x; p.y = c.y; p.z = c.z; p.heading = c.heading; p.pitch = c.pitch; p.roll = c.roll; p.flip = c.flip || 0; // LERP_KEYS (하나씩 써야 새 물건이 안 생김)
  }
}
const botViews = [];
const seen = (c, v) => { if (c.kind === 'bike') ejectSee(v, track); /* (필살기 '오토바이 날리기': 길에서 뜬 높이) */ if (c.kind === 'sport' && v.ut > 0 && v.ut < 1.1) v.pitch += 0.045 * Math.min(1, v.ut / 0.08) * Math.min(1, (1.1 - v.ut) / 0.6); return v; }; // (v0.248 필살기 '불길'을 켜는 순간: 뒷바퀴가 도로를 밀어 앞머리가 들림 — 리플레이에서도)
function viewOf(c, a) {
  let v = viewState.get(c);
  if (!v) viewState.set(c, (v = {}));
  v.accLat = c.accLat; v.accLong = c.accLong; v.u = c.u; v.v = c.v; v.delta = c.delta; v.dmg = c.dmg; v.gone = !!c.gone; v.blink = c.safeT > 0 && !(c.kind === 'bit' && c.safeT > 1); // (v0.110 막 다시 나온 차는 깜빡임 · v0.163 8비트는 네모가 다 쌓인 뒤부터)
  // (v0.040) out = 맵 밖에서 구르는 중(바로 서 있지 않음), offmap = 맵 밖 (바로 서서 달려도), wc = 바퀴마다 닿은 땅 (모래·물 튐)
  v.out = !!c.out && !c.out.upright; v.offmap = !!c.out; v.wc = c.out ? c.out.wc || null : null; v.inGas = c.inGas || 0; v.hint = c.hint; v.d = c.trackD;
  v.inBrk = c.inBrk || 0; v.gear = c.gear; v.rpm = c.rpm; v.boost = c.remote ? !!c.boostOn : !!(c.boost && c.boost.on); // (v0.048 배기 불꽃·디스크·부스트)
  v.pen = c.remote ? !!c.penOn : (c.penT || 0) > 0; // (v0.051 부정 출발 엔진 고장: 보닛 연기)
  v.robot = !!c.robotOn; // (v0.081 클래식 로봇)
  v.ult = ultOn(c); v.ut = v.ult && ULT[c.ult.k] ? Math.max(0.001, ULT[c.ult.k].dur - c.ult.t - (1 - a) * STEP) : 0; v.burn = c.remote ? !!c.burnOn : c.burnT > 0; // (필살기를 쓰는 중 · ut 켠 뒤 초: 켜는 순간의 몸짓 · 불에 타는 중)
  v.th = c.kind === 'classic' ? throwPhase(c) : 0; if (c.th) v.tk = GRIPS.indexOf(c.th.o.kind); v.hd = c.held ? 1 : c.thrown ? 2 : 0; v.hu = c.thrown ? c.thrown.up || 0 : 0; v.aim = c.ult && c.ult.aim ? allCars.indexOf(c.ult.aim) + 1 : 0; // (필살기 '던지기': 로봇의 단계 · 던지는 탈것 번호 · 들렸나 1 날아가나 2 · hu 튕겨 오른 빠르기 m/s · 노리는 차 + 1)
  v.arm = c.arm ? armPhase(c, (1 - a) * STEP) : 0; if (c.arm) { v.armO = c.arm.o ? allCars.indexOf(c.arm.o) : -1; v.armAt = c.arm.at; v.armD = c.arm.ad; } // (v0.245 '로봇 팔': 단계 0~3 · 잡은 차 번호, −1 = 바닥 · 바닥 자리)
  if (c.kind === 'bike') { v.th = ejectTime(c, (1 - a) * STEP); v.tk = c.bomb && c.bomb.o ? allCars.indexOf(c.bomb.o) : -1; if (c.bomb && !c.bomb.o && c.bomb.ph === 0 && c.ult && c.ult.aim) v.tk = allCars.indexOf(c.ult.aim); } // (필살기 '오토바이 날리기': 켠 뒤 초 · 노린 차)
  v.slow = c.slowK ?? 1; v.cold = c.coldK ?? 1; if (c.kind === 'runner') v.th = rushTime(c, (1 - a) * STEP); else if (c.kind === 'bit') v.th = raidTime(c, (1 - a) * STEP); else if (c.kind === 'rc') v.th = voltTime(c, (1 - a) * STEP); // (필살기 '잔상': 이 탈것의 시간이 흐르는 빠르기 · 켠 뒤 초)
  v.trm = c.tramples || 0; v.herd = c.herd || null; v.herdT = c.herd ? c.herd.t - (1 - a) * STEP : 0; // (필살기 '말 떼')
  v.sky = c.sky; // (v0.142 썰매 하늘 날기)
  if (c.kind === 'sled') towView(c, v); // (v0.149 줄에 매인 썰매 자리)
  v.big = c.big; // (v0.135 RC카 거대화)
  v.gl = c.glitch; // (v0.163 8비트 글리치)
  v.own = c.kind === 'rc' && c.ownT > 0; v.ownV = c.ownV; v.ownS = c.ownS; v.ownCam = v.own && (c === player || c.p2) && !!ownCam(c); // (v0.160 조종하는 사람: 치임·날아가는 쪽·서는 자리)
  v.sw = c.swap ? (c.swap.thief ? 1 + allCars.indexOf(c.swap.mate) : c.swap.come ? -2 : -1) : 0; // (v0.150 자리 뺏기: 뺏은 탈것 모습(그 차 자리 + 1) · −1 = 끌려난 레이서(마라토너 몸) · v0.176 −2 = 그 레이서에게 새 탈것이 오는 중)
  v.ride = c.riding; v.high = c.kind === 'runner' ? c.high || 0 : 0; // (v0.133 마라토너)
  if (c.kind === 'bike') { v.whl = c.wheelie; v.kicks = c.kicks || 0; v.kkS = c.kkS || 1; v.flip = c.flip || 0; } else { v.whl = undefined; v.flip = 0; } // (오토바이 윌리·발차기 · v0.162 공중 회전)
  v.down = !!c.down; v.air = !!c.air; // (v0.095 말: 쓰러짐 · 공중)
  // (v0.039) 사이드브레이크·길 밖·드리프트 (타이어 연기·바퀴 자국·카메라) — 온라인 다른 사람은 페달로
  v.hb = c.remote ? (c.inGas || 0) > 0.5 && (c.inBrk || 0) > 0.5 : !!c.hb; v.off = c.surface === 1; v.drift = (c.driftT || 0) > 0;
  // (v0.043) 급브레이크 자국 세기 — 온라인 다른 사람은 페달로 (브레이크 꽉, 가속 안 함, 앞으로 초속 6m 넘게)
  v.brk = c.remote ? ((c.inBrk || 0) > 0.7 && (c.inGas || 0) < 0.5 && (c.gear || 1) >= 1 && c.u > 6 ? Math.min(1, (c.inBrk - 0.7) / 0.3 + 0.5) : 0) : c.brkSkid || 0;
  const p = prevState.get(c);
  if (!p || a >= 1 || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) > 5) { for (const k of LERP_KEYS) v[k] = c[k]; return seen(c, v); } // 순간 이동(복귀 등)은 섞지 않음
  const wrap = (d) => d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
  const dh = wrap(c.heading - p.heading), dr = wrap((c.roll || 0) - (p.roll || 0));
  // (v0.038 구르는 차: 거의 수직으로 서면 방향·기울기 풀이가 반 바퀴씩 바뀜 → 그때는 섞지 않음)
  if (Math.abs(dh) > 1.2 || Math.abs(dr) > 1.2) { for (const k of LERP_KEYS) v[k] = c[k]; return seen(c, v); }
  v.x = p.x + (c.x - p.x) * a; v.y = p.y + (c.y - p.y) * a; v.z = p.z + (c.z - p.z) * a; v.pitch = p.pitch + wrap(c.pitch - p.pitch) * a;
  v.roll = (p.roll || 0) + dr * a;
  v.heading = p.heading + dh * a;
  if (v.flip > p.flip && p.flip > 0) v.flip = p.flip + (c.flip - p.flip) * a; // (v0.164 오토바이 공중 회전: 느린 화면에서 툭툭 끊겨 돌던 것)
  return seen(c, v);
}

// 부딪힘 출렁임 (v0.038 사용자 요청 "자동차끼리 부딫혀도 부딫힌 느낌이랑 실감이 안나"): 차끼리·벽에서 받은 속도 변화(c.kick)만큼
// 차체가 기울었다가 스프링처럼 돌아옴 (보이는 자세에만 더함, 물리는 그대로). 옆으로 밀리면 반대로 기울고, 앞이 막히면 앞이 숙여짐
const JOLT = { w: 10, z: 0.3, roll: 0.07, pitch: 0.045, max: 0.14 }; // 출렁임 빠르기(rad/s)·줄어듦, 초속 1m당 기울기 빠르기, 가장 크게 8°
function jolt(v, c, dt) {
  const kl = c.kickL || 0, kt = c.kickT || 0;
  c.kickL = 0; c.kickT = 0;
  v.jR = v.jR || 0; v.jP = v.jP || 0;
  v.jRv = (v.jRv || 0) - kt * JOLT.roll; v.jPv = (v.jPv || 0) + kl * JOLT.pitch;
  for (let t = dt; t > 1e-6; t -= 1 / 120) {
    const h = Math.min(t, 1 / 120), w = JOLT.w, z = JOLT.z;
    v.jRv += (-w * w * v.jR - 2 * z * w * v.jRv) * h; v.jR = Math.max(-JOLT.max, Math.min(JOLT.max, v.jR + v.jRv * h));
    v.jPv += (-w * w * v.jP - 2 * z * w * v.jPv) * h; v.jP = Math.max(-JOLT.max, Math.min(JOLT.max, v.jP + v.jPv * h));
  }
  if (!c.out) { v.roll = (v.roll || 0) + v.jR; v.pitch += v.jP; }
  return v;
}

// 핸들 화면 랩 시간: 출발선을 앞으로 지날 때마다 새 바퀴 (처음 지나기 전은 0), 가장 빠른 바퀴
const lapClock = { t: 0, best: 0, on: false, lastS: 0 };
// 가장 빠른 바퀴 저장 + 유령 차 (v0.103 js/ghost.js): 맵·탈것마다 따로. 결승선을 처음 지난 때부터 적고 유령도 그때부터 달림
// (v0.180 사용자 "다 하면 기록 저장되게좀" · "랩타임 기록임") 레이스·온라인·그랑프리에서도 내 바퀴를 같은 기록에 저장 (유령은 자유 주행에서만 보임).
//   2인용·튜토리얼은 빼고, 자리 뺏기로 다른 탈것을 몬 바퀴도 뺌
const GH = { on: false, tape: new LapTape(), best: null, v: {}, show: false, dirty: false, kind: '' };
function ghostStart(inRace = false) { // 자유 주행·레이스 시작: 이 맵·탈것의 기록을 불러옴
  GH.on = (inRace ? !isSplit() : screen === 'free') && !TUT.on; GH.show = !inRace; GH.run = false; GH.dirty = GH.ult = false; GH.kind = player.kind; GH.tape.reset();
  GH.best = GH.on ? loadBest(MAP.id, player.kind, track.length) : null;
  if (!inRace) lapClock.best = GH.best ? GH.best.t : 0;
  world.setGhost(GH.best && GH.show ? player.kind : null);
}
// 매 프레임: 내 모습을 테이프에 적고, 유령의 지금 모습을 돌려줌
function ghostView(me) {
  GH.gv = null;
  if (!GH.on || !(screen === 'free' || screen === 'race') || !GH.run || !lapClock.on) return null;
  if (player.swap || player.kind !== GH.kind) GH.dirty = true; // (자리 뺏기 중인 바퀴는 기록 안 함)
  if (ultOn(player) || player.chase > CHASE.lap) GH.dirty = GH.ult = true; // (필살기를 쓴 바퀴도 — 바퀴마다 같은 조건으로 재려고)
  if (!paused) GH.tape.add(lapClock.t, me);
  GH.gv = GH.show && GH.best ? GH.best.tape.pose(lapClock.t, GH.v) : null;
  return GH.gv;
}
function ghostStop() { GH.on = GH.run = false; GH.best = null; world.setGhost(null); }
// 결승선을 지남: t = 방금 바퀴 시간 (출발하고 처음 지나는 거면 0), was = 그전 기록
function ghostLap(t, was) {
  if (!GH.on) return;
  const rec = GH.best ? GH.best.t : 0; // (레이스는 이번 판 기록이 아니라 저장된 기록과 비교)
  if (t && !GH.dirty && player.kind === GH.kind && (!rec || t < rec) && GH.run && GH.tape.n > 20) {
    GH.best = { t, tape: GH.tape }; GH.tape = new LapTape();
    saveBest(MAP.id, player.kind, track.length, t, GH.best.tape);
    if (GH.show) world.setGhost(player.kind);
    showTip(rec ? ko`새 기록 ${fmt2(t)}\n${(rec - t).toFixed(2)}초 빨라졌어요` : GH.show ? ko`첫 기록 ${fmt2(t)}\n다음 바퀴부터 유령이 같이 달려요` : ko`첫 기록 ${fmt2(t)}\n자유 주행에서 이 기록의 유령과 달릴 수 있어요`, 5);
  } else { GH.tape.reset(); if (t && GH.ult && GH.show && GH.run && (!rec || t < rec)) showTip(ko('필살기를 쓴 바퀴는 기록에 안 들어가요'), 3); }
  GH.run = true; GH.dirty = GH.ult = false; GH.kind = player.kind;
}
function lapReset(on = false) { lapClock.way = null; lapClock.skip = false; lapClock.x0 = player.x; lapClock.y0 = player.y; lapClock.far = 0; lapClock.tp = player.teleported || 0; lapClock.t = 0; lapClock.best = 0; lapClock.on = on; lapClock.lastS = sNow(); lapClock.fresh = true; lapBins(); } // on: 바로 재기 시작 (자유 주행)
// 지금 코스 위치: 방금 놓은 차는 trackS가 0으로 비어 있어서, 출발선 위면 다음 스텝에 L 바로 앞으로 나와 거꾸로 넘은 것처럼 보였음 (v0.182)
function sNow() { return track.closest(player.x, player.y, player.hint, player.z).s; }
// (v0.182 사용자 "자유주행 할 때 한번 통과하고 계속 이어할 수 있으면 가속도 붙어서 계속하는 게 너무 유리해" → 고른 것 '멈춰서 다시 출발')
//   자유 주행에서 결승선을 앞으로 지나면 (기록을 남긴 뒤) 출발선에 멈춘 채로 다시 놓음 → 모든 바퀴가 선 자리 출발.
//   선 채로 출발선 위에서 시작해 sliver초 안에 바로 넘는 조각만 빼고, 거꾸로 넘었다 다시 넘어도 다시 놓음 (뒤로 물러났다 달려 들어오는 것도 막음)
const FREE_LAP = { sliver: 5 };
function freeRestart() {
  if (player.stats && player.stats.cur) player.stats.cur = null; // (v0.192 결승선을 드리프트로 넘으면 옮겨질 때 '부딪힘 · BAD 0점'이 뜨던 것 — 그 드리프트는 조용히 버림)
  ultStop(player); // (v0.235 쓰던 필살기도 바퀴와 함께 끝 — 예전엔 출발선에서 처음부터 다시 켜졌음)
  player.boostReset(); // (v0.193 사용자 "고쳐주고": 바퀴마다 부스트 게이지·쓰던 능력도 처음으로 — 모든 바퀴가 같은 출발)
  placeAtStart();
  player.teleported = (player.teleported || 0) + 1;
  lapClock.tp = player.teleported; lapClock.way = null; lapClock.skip = false; lapClock.lastS = sNow(); lapClock.t = 0; lapClock.on = true; lapClock.fresh = true; lapBins();
  lapClock.x0 = player.x; lapClock.y0 = player.y; lapClock.far = 0;
  fadeV = 1; // (잠깐 어두웠다 밝아짐)
}
// (v0.106) 이번 바퀴에 도로 위로 지난 칸: 레이스와 같은 규칙(race.js LAP — 코스 절반 넘게 지나야 한 바퀴).
//   예전엔 결승선 둘레를 맴돌다 20초 뒤 다시 넘기만 해도 한 바퀴로 쳐서, 그게 '기록'으로 저장되고 진짜 기록이 안 남았음
function lapBins() { const n = Math.max(1, Math.round(track.length / LAP.bin)); if (!lapClock.bins || lapClock.bins.length !== n) lapClock.bins = new Uint8Array(n); else lapClock.bins.fill(0); lapClock.cov = 0; }
function lapTick(dt) {
  if (screen === 'free') { // (v0.238 자유 주행은 어디로 다시 들어가도 돌려놓지 않고, 크게 질러간 바퀴만 기록에서 뺌)
    const W = lapClock.way, bad = W && W.off && W.bad, at = W && W.tp;
    if (strayStep(player, track, lapClock) === 2 || (bad && lapClock.way.tp !== at)) { lapClock.skip = true; lapClock.way = null; }
  }
  const L = track.length, s = player.trackS, last = lapClock.lastS, B = lapClock.bins;
  if (lapClock.fresh) lapClock.far = Math.max(lapClock.far || 0, Math.hypot(player.x - (lapClock.x0 ?? player.x), player.y - (lapClock.y0 ?? player.y))); // (v0.192 출발선에서 얼마나 움직였나)
  // (v0.040) 복귀로 옮겨진 건 선을 지난 게 아님, 맵 밖은 결승선 둘레만 (race.js LAP과 같게)
  const tp = (player.teleported || 0) !== (lapClock.tp || 0), near = !tp && Math.abs(player.trackD) < track.wallHalf + LAP.near;
  lapClock.tp = player.teleported || 0;
  // (v0.249) 인정된 질러가기: 건너뛴 칸도 지난 칸으로, 길에서 먼 데로 출발선을 지났으면 길에 돌아온 지금 한 바퀴 (race.js와 같게)
  const W = screen === 'free' ? lapClock.way : player.way, n = W ? W.n || 0 : 0, cut = n > (lapClock.cutN || 0) && !tp && cutAhead(track, W), over = cut && cutOver(track, W); lapClock.cutN = n;
  if (cut && !(over && lapClock.passed)) lapClock.cov += coverBins(B, L, W.from, over ? L : W.to);
  const past = over && !lapClock.passed; if (!(W && W.off)) lapClock.passed = false;
  if (!tp && Math.abs(player.trackD) < (track.wide && player.hint >= 0 ? track.wallAt(player.hint) : track.wallHalf) + LAP.road) { const b = Math.min(B.length - 1, Math.floor((s / L) * B.length)); if (!B[b]) { B[b] = 1; lapClock.cov++; } }
  if (past || (near && last > L * 0.8 && s < L * 0.2 && L - last + s < LAP.jump)) {
    lapClock.passed = !!(W && W.off); const lapT = lapClock.on && !lapClock.skip && lapClock.t > 20 && lapClock.cov >= B.length * LAP.need ? lapClock.t : 0, was = lapClock.best; // 출발 직후 선을 넘는 짧은 조각은 빼고
    if (lapClock.skip && screen === 'free' && !TUT.on) showTip(ko('크게 질러간 바퀴는 기록에 안 들어가요'), 3);
    lapClock.skip = false;
    if (lapT) {
      lapClock.best = was ? Math.min(was, lapT) : lapT;
      if (!(race && race.racer(player).done)) sfx.play('finish', MIX.lap); // 한 바퀴 (마지막 바퀴는 완주음)
    }
    const sliver = lapClock.fresh && (lapClock.far || 0) < 3; // (출발선에 선 채 시작해 바로 넘는 조각 · v0.192 시간 대신 움직인 거리로 — 5초 넘게 서 있다 출발하면 한 번 더 출발선으로 옮겨지던 것)
    lapClock.on = true;
    lapClock.t = 0; lapBins(); lapClock.fresh = false;
    ghostLap(lapT, was); // (v0.180 레이스도)
    if (screen === 'free' && !TUT.on && !sliver) { freeRestart(); return; }
  } else {
    if (near && last < L * 0.2 && s > L * 0.8 && last + L - s < LAP.jump) { lapBins(); lapClock.fresh = false; } // 거꾸로 넘으면 이번 바퀴는 처음부터 다시 돌아야 함
    if (lapClock.on && !(lapClock.fresh && (lapClock.far || 0) < 0.5)) lapClock.t += dt; // (v0.192 서 있는 동안은 시계를 안 돌림)
  }
  if (over) lapClock.cov += coverBins(B, L, 0, W.to);
  lapClock.lastS = s;
}

// (v0.158 조작감 피드백 '빛나게') 걸려서 못 움직임: 가속을 밟는데 1.5초 넘게 거의 안 움직이거나(벽·차에 걸림), 맵 밖에서 뒤집혀 멈췄거나 너무 멀면
//   → 핸들 폰·이 폰의 '복귀' 단추가 크게 빛남 (키보드는 알림 한 번). 움직이거나 복귀하면 꺼짐
const STUCK = { kmh: 4, t: 1.5, s: [{ t: 0, on: false }, { t: 0, on: false }] };
function stuckTick(k, c, inp, dt) {
  const S = STUCK.s[k], live = ['race', 'free'].includes(screen) && !paused && !c.dmg.dead && !c.ride && !c.down && !(c.ownT > 0) && !(c.swap && !c.swap.thief) && !(race && race.racer(c) && race.racer(c).done) && !(TUT.on && TUT.hold);
  S.t = live && (inp.gas || 0) > 0.5 && Math.abs(c.kmh) < STUCK.kmh ? S.t + dt : 0;
  const o = c.out, fell = live && !!c.fell, far = !!o && (o.stuckT > 1.5 || !!o.far), tb = k === 0 && TUT.on && TUT.ok < 0 && TUT.end < 0 && TUT_STEPS[TUT.i].key === 'back', on = tb || live && (S.t > STUCK.t || fell || far); // fell: (도시) 고가에서 밑의 다른 길로 떨어짐 · far: 뒤집히거나 너무 멂 (알림은 offTick)
  if (on === S.on) return;
  S.on = on;
  if (k === 0) $('soloReset').classList.toggle('rescue', on);
  if (tb) return; // (튜토리얼 판이 알려 줌)
  const pd = !!padL(k), rk = pd ? ko('십자키 ↑') : k ? '/' : 'R'; // (v0.240)
  if (on && fell && (pd || (k === 1 ? !p2Phone() : kbMode && !SOLO.on))) showTip(ko`${k ? ko('2P가 ') : ''}아래 길로 떨어졌어요. ${rk}를 누르면 고가로 돌아가요`, 3.5);
  else if (on && fell && k === 0 && SOLO.on) showTip(ko('아래 길로 떨어졌어요. 깜빡이는 복귀를 누르세요'), 3.5);
  else if (on && (k === 1 ? !p2Phone() : !far && (pd || (kbMode && !SOLO.on)))) showTip(ko`${k ? ko('2P가 ') : ''}걸렸어요. ${rk}를 누르면 돌아와요`, 2.5); // (폰은 단추가 빛나서 알림 없음, 1P가 뒤집히거나 너무 멀면 offTick 알림 · v0.196 맵 밖에서 벽에 끼어도 알림 · v0.191 키보드 2P는 맵 밖도 여기서 — 예전엔 아무 알림 없었음)
  else if (on && !far && k === 0 && SOLO.on) showTip(ko('걸렸어요. 깜빡이는 복귀를 누르세요'), 2.5);
}
const stuckOn = (k) => STUCK.s[k].on;

// (v0.158 조작감 피드백 '만들어') 일시정지: 달리는 중(출발 신호·레이스·자유 주행) 메뉴·Esc·폰 '일시정지' → 바로 끝내지 않고 이 판
//   계속하기 · 처음부터(혼자 하는 기본 레이스·자유 주행·2인용) · 메뉴로. 온라인은 남들이 달리니 멈추지 않고 판만 띄움
const pzOnline = () => !!(race && race.online);
const pzRestart = () => !pzOnline() && !TUT.on && !GP.on;
function pzInfo() {
  const online = pzOnline(), host = online && onlineNet.role === 'host';
  return {
    note: online ? (host ? ko('온라인이라 레이스는 계속 흘러가요. 메뉴로 가면 다 같이 방으로 돌아가요') : ko('온라인이라 레이스는 계속 흘러가요')) : TUT.on ? ko('튜토리얼이에요') : GP.on ? ko('메뉴로 가면 그랑프리가 끝나요') : '',
    restart: pzRestart(), menu: TUT.on ? ko('튜토리얼 끝내기') : online && !host ? ko('방에서 나가기') : ko('메뉴로'),
  };
}
function pauseOpen() {
  if (PZ.on || !pauseable()) return;
  PZ.on = true;
  if (!pzOnline()) paused = true;
  soloTilt.release(); soloBtnPad.release();
  const I = pzInfo();
  $('pzNote').textContent = I.note; $('pzRestart').hidden = !I.restart; $('pzMenu').textContent = I.menu;
  $('pzBox').hidden = false;
  $('pzGo').focus({ preventScroll: true });
  sendUi();
}
function pauseClose() {
  if (!PZ.on) return;
  PZ.on = false;
  $('pzBox').hidden = true;
  paused = LOST.size > 0;
  sendUi();
}
function pauseRestart() { if (!PZ.on || !pzRestart()) return; pauseClose(); startGame(); }
function pauseQuit() { // (v0.188 친구가 '방에서 나가기'를 누르면 정말 방에서 나감 — 예전엔 메뉴로만 가서 방장의 다음 레이스에 끌려 들어감)
  if (!PZ.on) return;
  const out = pzOnline() && onlineNet.role === 'guest' && !TUT.on;
  pauseClose(); enterMenu();
  if (out) { onlineNet.leave(); onMsg(ko('방에서 나왔어요')); drawMenu(); }
}
// 메뉴 단추·Esc·폰 '메뉴'(일시정지): 달리는 중이면 일시정지 판, 판이 열려 있으면 닫기, 그 밖(완주 뒤·관전·결과)은 예전처럼 메뉴로
function menuPress() { if (PZ.on) pauseClose(); else if (pauseable()) pauseOpen(); else if (driving()) enterMenu(); }
$('pzGo').onclick = () => pauseClose();
$('pzRestart').onclick = () => pauseRestart();
$('pzMenu').onclick = () => pauseQuit();

// 맵 밖 (v0.040): 처음 나가면 한 번, 뒤집히거나 물에 떠서 못 움직이면, 너무 멀리 가면 — 'R(복귀)' 알려 줌
const OFFMAP = { was: false, tipT: 0 };
function offTick(dt) {
  const J = player.out, hop = J && ((J.hop && Math.abs(player.trackD) < track.wallHalf) || (J.jump && (J.fell || Math.abs(player.trackD) < track.wallHalf))); // (v0.162 고침: 점프대에서 그냥 뛰어도 '맵 밖' 안내가 떴음)
  const o = hop && !(J.stuckT > 1.5) ? null : J, key = padL() ? ko('십자키 ↑') : SOLO.on || !kbMode ? ko('복귀 버튼') : 'R';
  OFFMAP.tipT -= dt;
  if (o && !OFFMAP.was && ['race', 'free'].includes(screen) && !track.edge) showTip(ko`맵 밖이에요. 그대로 달려도 돼요\n돌아가려면 ${key}`, 3); // (서킷은 탈출로가 코스 일부라 알림 없음)
  OFFMAP.was = !!o;
  if (!o || OFFMAP.tipT > 0 || !['race', 'free'].includes(screen)) return;
  if (o.stuckT > 1.5) { showTip(o.floating ? ko`물에 떠서 못 가요. ${key}로 돌아가세요` : ko`뒤집혔어요. ${key}로 돌아가세요`, 3); OFFMAP.tipT = 5; }
  else if (o.far) { showTip(ko`코스에서 너무 멀어요. ${key}로 돌아가세요`, 3); OFFMAP.tipT = 5; }
}

// (v0.238 사용자가 고른 1번 '크게 질러가면 나간 자리로') 인정 안 되는 길 옆까지 가면 미리 알리고, 그 길로 들어서서 뒤로 돌려놓았으면 (js/race.js) 그것도 알림
const strayed = (c) => !!(c.way && c.way.off && c.way.bad);
const STRAYED = [{ c: null, n: 0, on: false }, { c: null, n: 0, on: false }];
function strayTick() {
  [player, isSplit() ? p2car : null].forEach((c, i) => {
    const S = STRAYED[i], n = c ? c.strays || 0 : 0, two = isSplit() ? `${i + 1}P ` : '';
    if (!c || S.c !== c || screen !== 'race') { S.c = c; S.n = n; S.on = false; return; }
    if (n > S.n) { showTip(two + ko('너무 많이 건너뛰어서 뒤로 돌아왔어요'), 3); if (!isSplit()) fadeV = 0.9; if (!i) buzz([40, 40, 40]); }
    const on = strayed(c); if (on && !S.on) showTip(two + ko('너무 많이 건너뛰었어요. 이 길로 들어가면 뒤로 돌아가요'), 3);
    S.n = n; S.on = on;
  });
}

// 이번 화면 프레임 동안 벽에 부딪힌 가장 큰 세기 (m/s): 화면 흔들림·진동용
let hitMax = 0;
let fadeV = 0, fadeShown = 0;
const PARK = { me: {}, bots: bots.map(() => ({})) }; // 부서진 차 조종 (길가로 붙어 섬)
// (v0.110 사용자 요청 "리타이어 5초 뒤 늦게 다시 스폰되게") 부서지면(내구도 0) 레이스가 끝나는 게 아니라, 그 자리에서 t초 있다가 가까운 도로 위에
//   새 차(사용자 결정 '100% 새 차')로 다시 나옴 — 나·2P·AI 모두 (온라인은 그 차를 모는 기기가). 나온 뒤 safe초는 깜빡이며 안 부딪히고 안 다침 (임시값)
const RESPAWN = { t: 5, safe: 2 };
function respawnTick(c, dt) {
  if (!c.dmg.dead) { c.deadT = 0; return; }
  if (race && (race.over || race.racer(c).done)) return; // (다 들어왔거나 레이스가 끝났으면 그대로)
  const cont = c.canContinue; // (v0.163 8비트 컨티뉴: 한 판에 한 번, 그 자리에서 바로)
  if ((c.deadT += dt) < (cont ? BIT.wait : RESPAWN.t)) return;
  c.deadT = 0;
  if (cont) {
    c.continueHere(track); const d2 = drivers[bots.indexOf(c)]; if (d2) { d2.stuckT = d2.backT = 0; d2.side = 0; }
    if (c === player || c.p2) { sfx.play('bit-cont', MIX.bitCont, 1, isSplit() ? (c.p2 ? 0.55 : -0.55) : 0); showTip(ko`${c.p2 ? '2P ' : ''}컨티뉴! 그 자리에서 이어서 달려요 (한 판에 한 번)`, 2.5); }
    return;
  }
  c.resetToTrack(track); c.dmg.revive(); c.safeT = RESPAWN.safe;
  const dv = drivers[bots.indexOf(c)];
  if (dv) { dv.stuckT = dv.backT = 0; dv.side = 0; }
  if (c !== player && !c.p2) return;
  startSound(c.kind);
  showTip(ko`${c.p2 ? '2P ' : ''}${c.kind === 'sled' ? ko('루돌프가 다시 왔어요') : c.kind === 'runner' ? ko('마라토너가 일어났어요') : c.kind === 'horse' ? ko('말이 일어났어요') : ko('새 차가 나왔어요')}. 다시 달려요`, 2.5);
}
function physics(dt) {
  if (screen === 'free') {
    respawnTick(player, dt);
    player.step(dt, player.dmg.dead ? parkInput(player, track, PARK.me) : TUT.on && TUT.hold ? held : input, track);
    if (player.kind === 'runner') rideAll([player], track);
    if (player.kind === 'runner' || player.swap) swapAll([player], track, dt); // (혼자 달리면 뺏을 차가 없음 — 알림만)
    if (player.kind === 'rc') { ownerAll(allCars, track, dt, OWN.ev); ownTick(); } // (v0.160 제 RC카로 저를 칠 수도 있음)
    if (player.kind === 'classic') { armAll(SOLO_CAR, track, dt, null, ARMS.ev); armTick(); } // (v0.245 혼자 달리면 앞길 바닥을 잡음)
    if (ULTS.on) ultTick(SOLO_CAR, dt, !TUT.on);
    hitMax = Math.max(hitMax, player.hit);
    railSound();
    lapTick(dt);
    freeStats(dt); // (v0.060) 자유 주행에서도 드리프트 평가
    return;
  }
  const racing = screen === 'race', finished = screen === 'finish' || screen === 'watch';
  const mine = racing && !race.racer(player).done; // 완주하면 3인칭으로 빠지는 동안에도 세워 둠
  for (const c of allCars) if (!c.remote) respawnTick(c, dt);
  player.step(dt, player.dmg.dead ? parkInput(player, track, PARK.me) : mine ? input : held, track); // 출발 전·완주 뒤엔 브레이크
  const myProg = race.progress(race.racer(player));
  const hum = race.split ? [player, p2car].filter((h) => h && !race.racer(h).done).map((h) => race.progress(race.racer(h))) : [];
  const splitGap = (p) => (hum.length ? hum.reduce((g, h) => (Math.abs(h - p) < Math.abs(g) ? h - p : g), Infinity) : 0);
  for (const c of others) {
    if (c.remote) { // 온라인 남의 차: 받은 상태로 + 그 기기가 센 바퀴·완주
      proxyStep(c, dt, track);
      if (c.net && c.net.seen) { const r = race.racer(c); r.cross = c.net.cross; r.back = c.net.back; if (c.net.finish !== null && c.net.finish <= race.time + 2) r.finish = c.net.finish; } // (v0.188 지난 레이스의 완주 시간은 버림)
      continue;
    }
    const k = bots.indexOf(c);
    if (c.p2) { // (v0.042) 이 화면 2P: 2P 입력으로, 출발 전·완주 뒤엔 세워 둠, 부서지면 길가로
      const mine2 = racing && !race.racer(c).done;
      c.step(dt, c.dmg.dead ? parkInput(c, track, PARK.bots[k]) : mine2 ? input2 : held, track);
      continue;
    }
    if ((!racing && !finished) || TEST.botsHeld) { c.step(dt, held, track); continue; } // (TEST.botsHeld: 시험용 — AI 차를 세워 둠)
    if (c.dmg.dead) { c.step(dt, parkInput(c, track, PARK.bots[k]), track); continue; } // 부서짐: 길가에 섬
    if (race.racer(c).done) { c.step(dt, parkInput(c, track, PARK.bots[k]), track); continue; } // (v0.193 사용자 "ai 다끝나면 멈추게좀": 완주한 AI는 길가로 비켜 천천히 섬 — 예전엔 계속 달림)
    const dv = drivers[k];
    if (racing && !dv.go) { // (v0.051 출발) AI도 반응 시간만큼 있다가 출발 — 빠를수록 출발 부스트
      if (race.time < (dv.react || 0)) { c.step(dt, held, track); continue; }
      dv.go = true; c.launchT = launchFor(dv.react); if (c.stats) c.stats.react = dv.react;
    }
    const gap = race.split ? splitGap(race.progress(race.racer(c))) : myProg - race.progress(race.racer(c)); // (v0.193 사용자 "고쳐주고": 2인용은 아직 달리는 사람 중 가까운 쪽 기준 — 예전엔 1P만 봄)
    c.step(dt, drivers[k].control(gap, allCars), track);
    if (!(c.ownT > 0) && !ultBusy(c)) drivers[k].watchdog(dt, race.time); // (v0.160 조종하는 사람이 넘어져 서 있는 건 걸린 게 아님)
  }
  const all = allCars;
  draftAll(all); // 슬립스트림 (다음 스텝 공기 저항)
  for (let a = 0; a < all.length; a++) {
    for (let b = a + 1; b < all.length; b++) {
      const hit = collideCars(all[a], all[b]);
      if (hit > 0.3 && race) { const t = race.time; if (all[a].stats) all[a].stats.contact(all[b].meta.id, t); if (all[b].stats) all[b].stats.contact(all[a].meta.id, t); } // (v0.047 누가 부쉈나)
      if (hit > 1.5) { // 부딪힌 세기 (m/s). 내 차가 아니면 멀수록 작게
        const near = a === 0 ? 1 : 1 / (1 + Math.hypot(all[a].x - player.x, all[a].y - player.y) / 15);
        SND.crash = Math.max(SND.crash, hit * near);
      }
    }
  }
  for (const c of all) if (c.tow && !c.remote) for (const o of all) if (o !== c) { const h = towHit(c, o); if (h > 2) SND.crash = Math.max(SND.crash, h * (c === player || o === player ? 0.6 : 0.2)); } // (v0.149 끌려오는 썰매가 다른 차와 부딪힘)
  rideAll(all, track); // (v0.133 마라토너 얻어 타기 — 모두 움직인 뒤에)
  swapAll(all, track, dt, swapOk, SWAP.ev); swapTick(); // (v0.150 자리 뺏기)
  kickAll(all, dt, swapOk, KICK.ev); kickTick(); // (오토바이 발차기)
  armAll(all, track, dt, swapOk, ARMS.ev, race.time); armTick(); // (v0.245 클래식 '로봇 팔')
  if (racing || finished) { ownerAll(all, track, dt, OWN.ev); ownTick(); } // (v0.160 RC카를 조종하는 사람 치기)
  if (racing || finished) { race.update(dt); chaseAll(all, ultProg, dt); // (v0.245 뒤처질수록 조금 빨라짐)
    if (race.rule === 'surv') survTick(dt); gapLog(); statsTick(dt); }
  if (ULTS.on) ultTick(all, dt, racing || finished);
  hitMax = Math.max(hitMax, player.hit);
  if (p2car && race && race.split) hitMax2 = Math.max(hitMax2, p2car.hit || 0); // (v0.191 2P도 차끼리 부딪힌 것까지 — 예전엔 2P가 차에 받혀도 번쩍·소리·진동이 없었음)
  railSound();
  if (racing) lapTick(dt);
}

// ---------- 필살기 (js/ult) ----------
function ultNewRace(c, g = 0) { if (track) track.frost = null; if (ULTS.on) ultReset(c, g); else c.ult = null; c.fire = null; c.burnT = c.burnK = 0; c.burnOn = false; }
// 하던 판에서 나감 · 자유 주행에서 바퀴를 새로 시작함: 쓰던 필살기를 끝냄 (날거나 들려 있었으면 길에 내려놓음)
function ultStop(c) { if (!ULTS.on || !c.ult) return; const fly = ultBusy(c); if (ultOn(c)) ultEnd(c); if (fly) { c.held = c.thrown = null; c.pitch = c.roll = 0; if (track && c.hint >= 0) c.resetToTrack(track); } c.ult.cut = c.ult.req = false; c.herd = null; c.slowK = c.coldK = 1; c.hushT = -1; }
function ultLeave(c) { ultStop(c); ultNewRace(c); }
// 로봇이 앞차를 움켜쥠: 던지는 로봇을 모는 기기가 정하고 온라인으로 알림 → 모든 기기가 그때부터 같은 셈으로 (js/ult/classic.js grab)
const ultGrab = (a, b, j = 0) => { if (race && race.online && onlineNet.inRoom) onlineNet.sendThrow({ a: a.meta.id, b: b.meta.id, j }); };
function throwMsg(d) {
  const a = allCars.find((c) => c.meta && c.meta.id === d.a), b = allCars.find((c) => c.meta && c.meta.id === d.b);
  if (ULTS.on && a && b && a !== b && a.remote && a.kind === 'bike') { if (a.bomb) a.bomb.o = b; else a.bombO = b; return; } // (오토바이가 노린 차)
  if (ULTS.on && a && b && a !== b && a.remote && a.kind === 'classic') { if (d.j) leapSeen(a, b); else if (b.remote ? !b.gone : throwable(b) && swapOk(b)) grab(a, b); } // (j: 이제 막 뛰어듦 — 몸짓만)
}
const ULT_CTX = { on: false, now: 0, t: 0, ev: null, rank: null, prog: null, ok: null, ai: null, fill: null, grab: ultGrab, leap: (a, b) => ultGrab(a, b, 1), eject: (a, b) => { if (b) ultGrab(a, b); } };
const ultRank = (c) => (race.racers.length > 1 ? (race.rankOf(c) - 1) / (race.racers.length - 1) : 1), ultProg = (c) => race.progress(race.racer(c)), ultRuns = (c) => !c.gone && !race.racer(c).done, ultBot = (c) => c !== player && !c.p2;
const ULT_AI = { easy: 0.6, normal: 1, hard: 1.2 }, ULT_FREE = 5, ultRate = (c) => (!race ? ULT_FREE : ultBot(c) && !c.remote ? ULT_AI[menu.level] || 1 : 1); // (저절로 차는 빠르기: AI는 난이도에 따라, 자유 주행은 연습하기 좋게 다섯 배)
function ultTick(cars, dt, on) {
  const X = ULT_CTX, r = !!race; X.on = on; X.now = ULTS.now += dt; X.t = r ? race.time : ULTS.now; X.ev = ULTS.ev; X.rank = r ? ultRank : null; X.prog = r ? ultProg : null; X.ok = r ? ultRuns : null; X.ai = r ? ultBot : null; X.fill = ultRate;
  ultAll(cars, track, dt, X);
  for (const c of ULTS.ev.splice(0)) { if (c === player) buzz([40, 30, 220]); else if (c === p2car) buzz2([40, 30, 220]); }
  [player, isSplit() ? p2car : null].forEach((c, i) => { // 눌렀는데 못 씀: 까닭을 알림 · 붙잡힘: 진동
    if (!c || !c.ult) return; const n = c.ult.nos, g = c.grabs || 0, W = ULTS.was[i];
    if (n > W.n && W.c === c) showTip((i ? '2P ' : '') + (c.ult.no === 'tunnel' ? ko('터널 안에서는 못 던져요') : c.ult.no === 'off' ? ko('길 위에서만 쓸 수 있어요') : ko('앞에 던질 차가 없어요')), 1.4);
    if (g > W.g && W.c === c) { if (!i) buzz([50, 40, 120]); else buzz2([50, 40, 120]); }
    const mo = c.morphs || 0; if (mo > W.mo && W.c === c && !i && !isSplit() && ULTS.toss > 0) { ULTS.toss--; showTip(ko`${skillKey(ko('던지기'))} 누르면 앞차를 던져요`, 2.6); } // (v0.247 로봇이 되면 로봇 팔 단추가 던지기로 바뀜 — 처음 세 번만)
    W.n = n; W.g = g; W.mo = mo; W.c = c;
  });
}
const fireNear = (c) => { let k = 0; if (ULTS.on) for (const e of allCars) if (!e.gone && ((ultOn(e) && e.kind === 'sport') || (e.remote ? e.burnOn : e.burnT > 0))) k = Math.max(k, e === c ? 1 : 1 / (1 + ((e.x - c.x) ** 2 + (e.y - c.y) ** 2) / 200)); return k; }; // 가장 가까운 불 0~1 (소리)
// 단추·키 (키보드 G · 2P는 ' · 폰은 동그란 게이지)
function doUlt() { if (['race', 'free'].includes(screen) && !paused && player.ult && !TUT.on) player.ult.req = true; }
function doUlt2() { if (isSplit() && screen === 'race' && !paused && p2car && p2car.ult) p2car.ult.req = true; }
// ---------- 필살기 미리 보기 (v0.243 사용자 "탈것 목록에서 궁극기 설명 밑에 뜨고 미리 보기 가능하게좀 해주고") ----------
// 탈것 고르기에서 누르면 무대가 어두워졌다가, 지금 맵의 길에서 진짜로 달리며 필살기를 한 번 쓰고(js/ult/show.js) 다시 무대로. 아무 데나 누르면 바로 그만
//   (v0.249) what: 'ult' 필살기 · 'skill' 발동 능력 (앞차가 있어야 하는 클래식 '로봇 팔' — SKILL_SCENE. 나머지 탈것의 능력은 예전처럼 무대에서)
const USH = { ph: 0, what: 'ult', t: 0, s: null, was: null, V: [], out: 0.2, in: 0.32, end: 0.32, want: 0, hold: false }; // ph: 0 안 함 · 1 무대가 어두워짐 · 2 보여 주는 중 · 3 어두워지며 끝남 · out·in·end 어두워지고 밝아지는 초
const showing = () => USH.ph >= 2; if (!ULTS.on) { $('pkUlt').hidden = true; $('pkUltKey').nextSibling.remove(); $('pkUltKey').remove(); } // (?noult: 필살기를 끈 주소)
function ushGo(what) {
  USH.want = 0; USH.what = what; if (USH.ph || (what === 'ult' && !ULTS.on) || !W3.ok || !PK.on || !PK.live) return false; if (PK.stage.next || PK.stage.wait || PK.stage.warm > 0 || PK.stage.light < 0.6) { USH.want = performance.now() + 1500; return false; } // (탈것이 막 바뀌는 중에 눌렀으면 다 나타난 뒤에)
  PK._hush(); PK.stage._end(); USH.ph = 1; USH.t = 0; PK.show(1, what); sendUi(); return true;
}
function ushQuit() { if (USH.ph === 2) { USH.ph = 3; USH.t = 0; PK.show(3); } } // 그만 보기
function ushBegin() {
  const kind = PK.kind, lv = PK.lv, c2 = world.missing(['classic']).length ? 'sport' : 'classic', kinds = kind === 'sport' ? [c2, 'sport', c2] : ['sport', c2, 'sport'], lvs = [2, 1, 3, 0].map((i) => LIVERIES[i]).filter((l) => l !== lv); // (첫 상대는 밤에도 잘 보이는 색)
 
  USH.was = { stats: player.stats, meta: player.meta, manual: player.manual }; PK.stage.leave();
  if (world.winterView) world.winterView.resetMen(); if (world.cityW) world.cityW.reset(); if (world.blockW) world.blockW.reset(); if (track.rails) track.rails.reset(); swapClear(); freshCars();
  bots.forEach((c, k) => { c.kind = kinds[k]; c.meta = { id: `a${k}`, name: '', lv: lvs[k] }; c.manual = false; }); player.kind = kind; player.manual = false; player.meta = { id: 'me', name: ko('나'), lv };
  setOthers([...bots]); world.setOpponents(bots.length, lvs, kinds); world.setPlayerLivery(lv); world.setPlayerKind(kind);
  USH.s = new UltShow(track, player, bots, kind, USH.what); USH.s.key = USH.what === 'skill' ? (CUT_KEY[MAP.id] ?? 60) * 0.9 : PK.stage.S.key ?? 30; USH.ph = 2; USH.t = 0; acc = 0; hitMax = 0; prevState.clear(); SND.ev.clear(); SND.startT = 9; SND.gear = ''; S_men.length = 0; ultHushClear();
  cutReset(); world.film = ushFilm;
  world.setTime(PK.stage.tod, true); PK.show(2); cineSync();
  // 이 필살기에 나올 셰이더를 어두운 동안 한꺼번에 준비 (느린 컴퓨터에서 장면 중간에 멈칫하지 않게. 한 번 본 것은 거의 안 걸림). 오래 걸리면 까만 화면에 이름과 설명이 먼저 나옴
  const S = USH.s; if (USH.what === 'skill') world.armV.warm = 4; else if (world.ultV) world.ultV.warm(); W3.busy = USH.hold = true; inTurn(async () => { try { if (kind === 'bike' && world.ultV) await Promise.race([world.ultV.eject.eyes.load(), sleep(5000)]); if (USH.s === S) await warmFrame(); } finally { USH.hold = W3.busy = false; last = performance.now(); } });
}
const USO = { human: (c) => c === player, show: () => true }, ushFilm = (W) => { if (UCUT.slot[0]) { USH.cut = -1; return cutFilm(W); } const F = USH.s && USH.s.cam(USH.V); if (F) W.post.haze.uniforms.uBlur.value = 0; if (USH.s && USH.s.cut !== USH.cut) { USH.cut = USH.s.cut; W.post.snap(); } return F; };
const ultHushClear = () => { for (const c of [player, ...bots]) { c.slowK = c.coldK = 1; c.hushT = -1; } RW.k = 1; };
// 판을 치움. 화면이 다른 데로 넘어가는 길이면 무대는 그쪽에서 닫음
function ushOver() {
  if (!USH.ph) return; const run = USH.ph >= 2; USH.ph = 0; USH.s = null; PK.show(0); if (!run) return;
  world.film = null; cutReset(); cutWire(null); for (const c of [player, ...bots]) ultLeave(c); swapClear(); freshCars(); if (track) track.frost = null; if (track && track.rails) track.rails.reset(); ultHushClear();
  setOthers([]); world.setOpponents(0); player.kind = menu.car; Object.assign(player, USH.was, { abs: false, autoReturn: false }); placeAtStart(); prevState.clear(); hitMax = 0; acc = 0;
  sfx.update({ active: false }); if (ULTS.on) sfx.muffle(0); PK.stage.back(); cineSync(); sendUi();
}
function ushTick(now, rdt, realMs) {
  const U = USH; U.t += rdt; onlineTick(rdt); botViews.length = 0;
  if (U.ph === 1) { world.update(PK.tick(rdt), rdt, botViews, { kmh: 0, hit: 0, driving: false, rdt }, { pick: PK.stage }); fadeV = Math.min(1, U.t / U.out); if (U.t >= U.out + 0.03) ushBegin(); }
  else {
    const S = U.s; HE[0] = player; HE[1] = null; RW.k = Math.min(rushWorld(HE), hushWorld(HE));
    UCM[0] = player; UCM[1] = null; const dt = rdt * Math.min(U.hold ? 1 : UCUT.tick(rdt, allCars, UCM, track, USO), player.bomb ? ejectSlow(player.bomb.t) : 1, U.hold ? 1 : S.rate); realDt = rdt; acc += dt; cutWire(ushFilm); if (!U.hold) cutSound(); // (v0.248 진짜로 쓸 때와 같은 컷신)
    while (acc >= STEP) { savePrev(); S.step(STEP); hitMax = Math.max(hitMax, player.hit); railSound(); acc -= STEP; }
    if (world.winterView) snowmenTick(dt * RW.k, allCars); if (world.cityW) cityTick(dt * RW.k, allCars); if (world.blockW) blockTick(dt * RW.k, allCars);
    const a = acc / STEP; for (const c of others) botViews.push(jolt(viewOf(c, a), c, dt * (c.slowK ?? 1))); const me = jolt(viewOf(player, a), player, dt * (player.slowK ?? 1)); U.V[0] = me; for (let k = 0; k < botViews.length; k++) U.V[k + 1] = botViews[k];
    overTick(dt * RW.k, allCars, null); if (!U.hold) sounds(now, rdt, offRoad(player), hitMax);
    world.update(me, dt * RW.k, botViews, { kmh: player.kmh, hit: hitMax, driving: true, hb: player.hb, boost: player.boost.on || (player.ultF > 1 && !player.rush), leap: !!(player.th && player.th.ph === 0), gl: player.glitch, rdt }, { dc: dt });
    if (U.ph === 2 && S.over) ushQuit(); fadeV = U.ph === 3 ? Math.min(1, U.t / U.end) : Math.max(0, 1 - Math.max(0, U.t - 0.06) / U.in); if (U.ph === 3 && U.t >= U.end + 0.03) ushOver();
  }
  if (fadeV !== fadeShown) { $('fade').style.opacity = fadeV.toFixed(3); fadeShown = fadeV; }
  if (U.hold && !world.renderer.warm) return; // (준비하는 동안은 까만 화면 그대로)
  world.setTime(PK.stage.tod); world.render(rdt * RW.k, realMs); hitMax = 0; phoneHud(now); if (tipTimer > 0 && (tipTimer -= rdt) <= 0) $('tip').classList.add('off');
}
// ---------- 필살기 컷신 (v0.248 사용자 "궁쓸 때 애니매이션이랑 카메라 구도 최대한 멋지게 만들자") ----------
// 규칙과 카메라 셈은 js/ult/cut.js. 여기서는 이 화면의 차에 잇기만: 시간(slomoScale) · 대신 몰기 · 카메라(world.film) · 글자판 숨기기
const CUT_KEY = { desert: 170, coast: 170, circuit: 170, winter: 110, city: 60, block: 45 }; // 주인공을 비추는 등 (밝은 낮일수록 세게 — 해를 등지고 서도 얼굴이 보이게)
const UCUT = new Cuts(), UCM = [null, null], UCO = { human: (c) => humanCar(c), show: (c) => ['race', 'free'].includes(screen) && !TUT.on && !(race && race.racer(c).done) }, UCP = {}, UCH = [false, false];
function cutTick(rdt) {
  if (!ULTS.on || paused || USH.ph) return 1; if (!driving() || !track) { cutReset(); return 1; } // (미리 보기는 ushTick이 따로)
  const L = race ? allCars : SOLO_CAR; UCM[0] = player; UCM[1] = isSplit() ? p2car : null; let k = UCUT.tick(rdt, L, UCM, track, UCO); for (const c of L) if (c.bomb && humanCar(c)) k = Math.min(k, ejectSlow(c.bomb.t)); // (온라인: 누가 켜든 모두 같이 느려짐 — 사용자 "온라인이면 그냥 주변 다 느려지게 하자 걍")
  for (const [c, D] of UCUT.far) { sfx.play('slowmo', MIX.slowmo * 0.5, 1.15); if (D.name !== false && ['race', 'free', 'watch', 'finish'].includes(screen)) showTip(ko`${c.meta.name}님이 ${ultName(c.kind)} 썼어요`, 1.7); } // (온라인: 왜 느려졌는지 알게 — 안 그러면 렉처럼 보임)
  cutSound(); cutClass(); return k;
}
const cutReset = () => { UCUT.clear(); cutClass(); };
// 켜는 소리의 한가운데(쌓기 끝 · 충전 끝 · 던지는 휙)를 느려진 그림에 맞춤: 소리 → [표, 그때의 게임 초, 소리 속 초]. 느려지지 않는 AI 것은 그대로
const CUT_SND = Object.fromEntries([['raid-up', 'bit', 0.9, 0.87], ['volt-charge', 'rc', 0.85, 0.85]].map(([k, d, g, s]) => [k, [CUTS[d], s / cutReal(CUTS[d], g)]])), TOSS_RATE = 0.8 / cutReal(CUTS.toss, 0.8);
const cutRate = (k) => { const q = CUT_SND[k]; return q && UCUT.slow.some((S) => S.D === q[0] && S.t < 0.25) ? q[1] : 1; };
// 시간이 느려지는 '웅'과, 카메라가 휙 돌아오는 바람 (2인용은 쓴 사람 쪽에서)
function cutSound() { const pan = (i) => (isSplit() ? (i ? 0.55 : -0.55) : 0); for (const i of UCUT.born) sfx.play('slowmo', MIX.slowmo * 0.8, 1.15, pan(i)); for (let i = 0; i < 2; i++) { const C = UCUT.slot[i]; if (C && !C.whoosh && C.t > C.D.T - 0.08) { C.whoosh = true; sfx.play('jump-air', MIX.jumpAir * 0.7, 1.25, pan(i)); } } }
// 지금 화면이 컷신이면 장면 카메라를 넘기고, 밖에서 보는 동안은 1인칭 손 등을 안 그리게 (js/scene.js)
function cutWire(film) { if (world.film !== film) world.film = film; const o = world.cutOut || (world.cutOut = [false, false]); for (let i = 0; i < 2; i++) o[i] = !!UCUT.slot[i] && UCUT.slot[i].out; if (world.ultV) { world.ultV.ice.mist = o[0] || o[1] ? 0.16 : 1; world.ultV.surge.calm = world.ultV.ship.calm = o[0] || o[1]; } }
function cutClass() { for (let i = 0; i < 2; i++) { const C = UCUT.slot[i], on = !!C && C.back < 0.35 && !USH.ph; if (on !== UCH[i]) { UCH[i] = on; document.body.classList.toggle(i ? 'ucut2' : 'ucut1', on); const el = $(i ? 'ucName2' : 'ucName'); if (on && C.D.name !== false) el.textContent = ultName(C.c.kind); el.classList.toggle('on', on && C.D.name !== false); } } }
// 컷신 동안 길을 따라 알아서 달림, 돌아오는 동안 사람에게 넘김
function cutInput() { for (let i = 0; i < 2; i++) { const h = UCUT.hands(i); if (!(h > 0)) continue; const I = i ? input2 : input, c = UCUT.slot[i].c, a = cutDrive(c, race ? allCars : SOLO_CAR, track, UCUT.mem[i]); I.steer += (a.steer - I.steer) * h; if (h > 0.5) { I.gas = a.gas; I.brake = a.brake; if (a.brake) I.boost = false; } } }
function cutFilm(W) {
  const i = W.rigIdx || 0, C = UCUT.slot[i]; if (!C) return null; const v = viewState.get(C.c); if (!v) return null; if (C.wantHead) { const g = i ? W.opponents[others.indexOf(C.c)] : W.meOut; const p = g && g.headAt ? g.headAt(UCP.v || (UCP.v = W.camera.position.clone())) : null; if (p) { (C.head ||= {}).x = p.x; C.head.y = -p.z; C.head.z = p.y; } } const A = W.camera.aspect, O = C.cam(v, C.foe ? viewState.get(C.foe) : null, W.pose(UCP), A); if (!O) return null; if (C.seen !== C.cut) { C.seen = C.cut; W.post.snap(); }
  const now = C.time, wh = [0, 0]; if (C.seenY && C.seenY[2] === C.cut && now > C.seenY[3]) { const v2 = 2 * Math.tan((O.f * Math.PI) / 360), q = (x) => Math.max(-0.17, Math.min(0.17, x)); wh[0] = q((0.62 * Math.atan2(Math.sin(O.yaw - C.seenY[0]), Math.cos(O.yaw - C.seenY[0]))) / (v2 * A)); wh[1] = q((0.62 * (O.pitch - C.seenY[1])) / v2); } if (!C.seenY || now > C.seenY[3] || C.seenY[2] !== C.cut) C.seenY = [O.yaw, O.pitch, C.cut, now]; // (휙 도는 만큼 배경이 길게 흐름)
  { const b = Math.max(0, C.back * 1.8 - 0.8), g = W.post.grade.uniforms; W.post.haze.uniforms.uBlur.value *= b; g.uFlash.value *= 0.2 + 0.8 * b; g.uCA.value *= 0.3 + 0.7 * b; } const cp = Math.cos(O.pitch), dx = Math.cos(O.yaw) * cp, dy = Math.sin(O.yaw) * cp, dz = Math.sin(O.pitch), pos = [O.x, O.z, -O.y], D = Math.max(0.9, C.D0 || 5), K = i ? 0 : ((CUT_KEY[MAP.id] ?? 60) + (MAP.id === 'block' ? 70 * (W.lampAmt || 0) : 0)) * (C.c.kind === 'bit' && ['city', 'winter', 'block'].includes(MAP.id) ? 0.2 : 1), l = Math.hypot(dx, dy) || 1;
  return { pos, look: [O.x + dx, O.z + dz, -(O.y + dy)], fov: O.f, roll: O.roll, near: 0.2, hero: C.h && C.h.crowd ? null : [v.x, v.z, -v.y], keep: C.foe ? (C.foe === player ? 0 : others.indexOf(C.foe) + 1) : -1, dof: C.dof, whip: wh, key: K ? { pos: [O.x - (dy / l) * 0.28 * D, O.z + 0.32 * D, -(O.y + (dx / l) * 0.28 * D)], to: [O.x + dx * D, O.z + dz * D, -(O.y + dy * D)], i: K * (D / 7.5) ** 2, k: 1 - C.back } : null };
}
// (v0.251 사용자가 고른 4번) 필살기를 아직 한 번도 안 써 본 기기: 다 차면 게이지 옆에 쓰는 법. 한 번 쓰면 다시는 안 나옴 (2P는 따로 셈)
const UKN = { key: ['steerfone.ultUsed', 'steerfone.ultUsed2'], v: [null, null] };
const ultKnown = (i) => { if (UKN.v[i] === null) { try { UKN.v[i] = localStorage.getItem(UKN.key[i]) === '1'; } catch (e) { UKN.v[i] = false; } } return UKN.v[i]; };
const ultLearn = (i) => { UKN.v[i] = true; try { localStorage.setItem(UKN.key[i], '1'); } catch (e) { /* 저장 안 되는 브라우저 */ } };
const ultHow = (key) => (key ? ko`${key === "'" ? ko('따옴표') : key}를 누르면 써요` : SOLO.on ? ko('누르면 써요') : ko('폰의 동그라미를 누르면 써요'));
const UWN = [new UltWarn(), new UltWarn()]; // (v0.251 사용자가 고른 2번) 뒤에서 오는 남의 필살기
const ULT_OK = { ok: ultRuns }, ultMore = (c) => (ULT[c.kind].more && ultOn(c) ? ULT[c.kind].more(c, race ? allCars : SOLO_CAR, track, race ? ULT_OK : null) : 0); // 쓰는 동안 한 번 더 누를 수 있나 (0 아니오 · 1 예 · 2 지금이 좋음)
function ultHud(dt) {
  if (!ULTS.on) return;
  const run = ['race', 'free'].includes(screen) && !TUT.on && !KHINT.on, two = isSplit();
  [player, two ? p2car : null].forEach((c, i) => {
    let H = ULTS.hud[i]; const show = run && !!c && !!c.ult && ultHas(c) && !(race && race.racer(c).done) && !(c.bomb && c.bomb.t > 0.3) && !(c.raid && c.raid.t > 0.3) && !(c.volt && c.volt.ph >= 2) && !UCH[i]; // (1인칭으로 보는 동안은 계기판을, 위에서 보는 동안은 전투기를, 앞에서 보는 동안은 RC카를 안 가리게)
    if (!H) { if (!show) return; H = ULTS.hud[i] = new UltHud(i, i ? doUlt2 : doUlt); }
    const key = padL(i) ? padL(i).y : SOLO.on || (two ? (i ? p2Phone() : p1Phone()) : !kbMode) ? '' : i ? "'" : 'G'; if (show && ultOn(c) && !ultKnown(i)) ultLearn(i);
    const N = UWN[i], n0 = N.n, warn = show && race && !paused ? N.tick(c, allCars, track, dt, ultRuns) : N.kind; if (N.n !== n0) (i ? buzz2 : buzz)([70, 50, 70]);
    H.draw(show ? c : null, dt, { key, warn, warnName: ultName(warn), warnN: N.n, tip: show && !ultKnown(i) ? ultHow(key) : '', dur: show ? ULT[c.kind].dur : 1, name: show ? ultName(c.kind) : '', no: show && !!ULT[c.kind].aim && !ULT[c.kind].free && !c.ult.aim, more: show ? ultMore(c) : 0, act: show && ULT[c.kind].act ? ULT[c.kind].act() : '', full: () => { sfx.play('ult-full', MIX.ultFull, 1, two ? (i ? 0.55 : -0.55) : 0); if (!i) buzz([45, 60, 45, 60, 160]); } });
  });
}

// 2P 떨림 (두 번째 폰 또는 패드)
function buzz2(p) { if (padL(1)) rumble(PI[1].s, p, performance.now()); else if (P2.link) net.send(1, { t: 'vib', p }); }
// 폰 진동 (v0.025): 이 폰으로 하면 바로, 다른 폰이 핸들이면 그 폰에 보냄 (아이폰 사파리는 진동을 못 씀)
const VIB = { wall: 0, road: 0, slip: 0, gear: '' };
function buzz(p) {
  if (padL()) { rumble(PI[0].s, p, performance.now()); return; } // (v0.240)
  if (SOLO.on) { if (navigator.vibrate) navigator.vibrate(p); } else if (P1.link && !kbMode) net.send(0, { t: 'vib', p });
}
function feel(now, offroad, hit) {
  if (!['race', 'free'].includes(screen) || paused) { VIB.gear = player.gearLabel; return; }
  if (player.dmg.dead !== !!VIB.dead) { VIB.dead = player.dmg.dead; if (VIB.dead) { buzz(320); return; } } // 부서짐: 길게 한 번
  const kmh = player.kmh;
  if (hit > 1.2 && now - VIB.wall > 160) { buzz(Math.min(140, 30 + hit * 12)); VIB.wall = now; return; } // 벽
  if (offroad && kmh > 20 && now - VIB.road > 130) { buzz(22); VIB.road = now; return; } // 길 밖 (갓길·흙)
  if (player.kerb && kmh > 25 && now - VIB.road > 85) { buzz(12); VIB.road = now; return; } // (v0.044 서킷) 연석: 잘게 드르륵
  if ((player.hbPulled || 0) !== (VIB.hb || 0)) { const same = VIB.hbCar === player; VIB.hb = player.hbPulled || 0; VIB.hbCar = player; if (same) { buzz(35); return; } } // 사이드 당김 (v0.039)
  if (player.hb && Math.abs(player.v) > 1.5 && now - VIB.slip > 60) { buzz(16); VIB.slip = now; return; } // 사이드로 뒷바퀴 미끄러짐
  const slip = Math.abs(player.v) > 2.5 && kmh > 30;
  if (slip && now - VIB.slip > 110) { buzz(10); VIB.slip = now; return; } // 옆으로 미끄러짐
  if (player.gearLabel !== VIB.gear) { if (VIB.gear && kmh > 5) buzz(8); VIB.gear = player.gearLabel; } // 변속
}

// 지금 때 (레이스: 내가 간 거리 / 전체 거리, 뒤로 가도 시간은 되돌리지 않음)
function timeOfDay() {
  if (!race) return FREE_TOD;
  if (screen === 'grid') return 0;
  const p = race.progress(race.racer(player)) / (race.laps * track.length);
  todMax = Math.max(todMax, Math.min(1, Math.max(0, p)));
  return todMax * RACE_TOD_END;
}

// 물리 스텝마다: 벽에 닿아 있나(긁힘), 가드레일 뚫림 (내 차는 그대로, AI 차는 멀수록 작게)
function railSound() {
  if (player.hit > 0) SND.wallT = 0.12;
  for (const c of allCars) {
    if (c.railHit !== 'break') continue;
    const near = c === player ? 1 : 1 / (1 + Math.hypot(c.x - player.x, c.y - player.y) / 15);
    SND.brk = Math.max(SND.brk, near);
  }
}

// 효과음 (v0.030): 엔진·타이어·바람은 계속 맞추고, 차끼리 충돌·옆 차 지나감은 그때그때
// v0.031: 벽 충돌·가드레일 뚫림 = 차끼리 충돌 소리, 벽 긁힘·길 밖 덜컹·변속 = 만든 소리
function sounds(now, dt, offroad, hit) {
  const active = (driving() || showing()) && !paused;
  if (active) SND.startT += dt;
  // 관전 중이면 보는 차 소리 (엔진·타이어·바람)
  const fc = focusCar(), mine = fc === player;
  if (!mine) offroad = offRoad(fc);
  const kmh = fc.kmh;
  const hbOn = fc.remote ? (fc.inGas || 0) > 0.5 && (fc.inBrk || 0) > 0.5 : fc.hb;
  const slip = fc.out || offroad || kmh < 12 ? 0 : hbOn ? Math.min(1, Math.abs(fc.v) / (kmh / 12)) : Math.max(0, Math.min(1, (Math.abs(fc.v) - 1.5) / 4)); // (v0.209 드리프트: 17° 넘게 빠지면 가장 크게)
  if ((fc.hbPulled || 0) !== (SND.hbN ?? -1)) { if (SND.hbN !== undefined && SND.hbFc === fc && !fc.legs && fc.kind !== 'rc' && fc.kind !== 'bit') sfx.play('handbrake', MIX.hb, 0.95 + Math.random() * 0.1); SND.hbN = fc.hbPulled || 0; SND.hbFc = fc; } // 사이드 당기는 소리 (v0.039)
  SND.wallT -= dt;
  const scrape = mine && SND.wallT > 0 && !player.out ? Math.max(0.25, Math.min(1, kmh / 120)) : 0;
  const offK = fc.out && fc.out.upright ? fc.out.kind : -1; // 맵 밖을 달림 (v0.040): 풀·흙·모래·물 = 덜컹 소리 (모래·물은 조금 묵직하게)
  const rough = (offroad && !fc.out) || offK > 0 ? (kmh > 5 ? Math.max(0.25, Math.min(1, kmh / (offK >= 2 ? 60 : 80))) : 0) : 0;
  const thr = !mine || showing() ? fc.inGas || 0 : ['race', 'free'].includes(screen) && !player.dmg.dead && !playerDone() ? input.gas : 0;
  sfx.update({ active, rpm: (fc.kind === 'bike' ? fc.rpm * 1.35 : fc.rpm) * (0.5 + 0.5 * (fc.slowK ?? 1)), redline: fc.p.redline, throttle: thr, kmh: kmh * (fc.slowK ?? 1), slip, scrape, offroad: rough, startT: SND.startT, engineOff: fc.dmg.dead || !!(fc.bomb && fc.bomb.ph === 1) || !!(fc.raid && fc.raid.ph === 1 && fc.raid.t > 0.35) || !!(fc.volt && fc.volt.ph === 3), boost: boostOf(fc), horse: fc.legs, rc: fc.kind === 'rc' && (fc.big ? 2 : 1), sled: fc.kind === 'sled' && (fc.sky > 0.02 ? 2 : 1), bit: fc.kind === 'bit', fire: fireNear(fc), herd: world.ultV ? world.ultV.herd.near : 0, ice: world.ultV ? world.ultV.ice.near : 0, rush: world.ultV ? (fc.rush ? 1 : 0.75) * world.ultV.neon.near : 0, raid: world.ultV ? (fc.raid ? 1 : world.ultV.ship.near) * (fc.raid ? raidShip(fc.raid.t) : 0.8) : 0, volt: world.ultV ? world.ultV.surge.rush * (fc.volt ? 1 : 0.8) : 0, arm: fc.arm && fc.arm.ph === 1 && fc.arm.r < 0.28 ? 1 : 0 }); if (ULTS.on) sfx.muffle(active ? Math.min(1, (1 - RW.k) / 0.7) * (fc.hushT >= 0 ? 0.62 : 1) : 0); // (필살기 '잔상': 느려진 세상은 먹먹하게)
  { const bo = boostOf(fc) && !fc.legs; if (bo && !SND.boost && SND.boostFc === fc && active) sfx.play('boost-start', MIX.boost, 0.95 + Math.random() * 0.1); SND.boost = bo; SND.boostFc = fc; } // (v0.086 부스트 켤 때 쉬익)
  if (isSplit() && p2car) { // (v0.042 2인용) 2P 엔진·타이어·바람은 오른쪽 귀, 사이드 소리·벽 충돌도
    const c = p2car, k2 = c.kmh, off2 = offRoad(c), ok2 = c.out && c.out.upright ? c.out.kind : -1;
    const slip2 = c.out || off2 || k2 < 12 ? 0 : c.hb ? Math.min(1, Math.abs(c.v) / (k2 / 12)) : Math.max(0, Math.min(1, (Math.abs(c.v) - 1.5) / 4));
    const rough2 = (off2 && !c.out) || ok2 > 0 ? (k2 > 5 ? Math.max(0.25, Math.min(1, k2 / 80)) : 0) : 0;
    sfx.update({ active, rpm: c.kind === 'bike' ? c.rpm * 1.35 : c.rpm, redline: c.p.redline, throttle: screen === 'race' && !p2Done() ? input2.gas : 0, kmh: k2, slip: slip2, scrape: 0, offroad: rough2, startT: SND.startT, engineOff: c.dmg.dead || !!(c.bomb && c.bomb.ph === 1) || !!(c.raid && c.raid.ph === 1 && c.raid.t > 0.35) || !!(c.volt && c.volt.ph === 3), boost: boostOf(c), horse: c.legs, rc: c.kind === 'rc' && (c.big ? 2 : 1), /* (v0.191 2P 거대화 RC도 큰 소리) */ sled: c.kind === 'sled' && (c.sky > 0.02 ? 2 : 1), bit: c.kind === 'bit', fire: fireNear(c) }, 1);
    { const bo = boostOf(c) && !c.legs; if (bo && !P2.boost && active) sfx.play('boost-start', MIX.boost, 0.95 + Math.random() * 0.1, 0.55); P2.boost = bo; }
    if ((c.hbPulled || 0) !== (P2.hbN ?? -1)) { if (P2.hbN !== undefined && !c.legs && c.kind !== 'rc' && c.kind !== 'bit') sfx.play('handbrake', MIX.hb, 0.95 + Math.random() * 0.1, 0.55); P2.hbN = c.hbPulled || 0; }
    if (active && hitMax2 > 3 && now - (P2.crashAt || 0) > 250) { sfx.play('crash', MIX.wall * Math.min(1, 0.2 + hitMax2 / 10), 0.95 + Math.random() * 0.15, 0.55); P2.crashAt = now; if (P2.link) net.send(1, { t: 'vib', p: Math.min(140, 30 + hitMax2 * 6) }); }
  }
  if (!active) { SND.crash = 0; SND.brk = 0; SND.gear = player.gearLabel; return; }
  if (SND.brk > 0 && now - SND.crashAt > 250) { sfx.play('crash', MIX.railBreak * SND.brk, 0.82 + Math.random() * 0.08); SND.crashAt = now; } // 가드레일 뚫림 (조금 낮고 묵직하게)
  else if (hit > 3 && now - SND.crashAt > 250) { sfx.play('crash', MIX.wall * Math.min(1, 0.2 + hit / 10), 0.95 + Math.random() * 0.15); SND.crashAt = now; } // 벽에 쾅
  else if (SND.crash > 0 && now - SND.crashAt > 250) {
    sfx.play('crash', MIX.crash * Math.min(1, 0.25 + SND.crash / 8), 0.9 + Math.random() * 0.2); SND.crashAt = now;
    if (SND.crash > 7) sfx.play('part-light', MIX.part * 0.4 * Math.min(1, (SND.crash - 6) / 10), 1.15 + Math.random() * 0.15); // (v0.038 세게 부딪히면 부스러기 흩어지는 소리도)
  }
  SND.crash = 0; SND.brk = 0;
  // 부품 떨어짐·유리·엔진 꺼짐 (v0.038): 보는 차에서 멀수록 작게, 왼쪽 차면 왼쪽 귀
  {
    const S = world.wreck.sounds, ch = Math.cos(fc.heading), sh = Math.sin(fc.heading);
    const base = { 'part-metal': MIX.part, 'part-light': MIX.part, 'glass-break': MIX.glass, 'glass-crack': MIX.crack, 'engine-die': MIX.die,
      'exhaust-pop': MIX.pop, stomp: MIX.stomp, explosion: MIX.boom, 'robot-step': MIX.step, splash: MIX.splash, // (v0.086)
      'horse-step': MIX.hoof, 'horse-step-b': MIX.hoof, 'horse-step-soft': MIX.hoof, 'horse-fall': MIX.fall, 'horse-neigh': MIX.neigh, 'horse-snort': MIX.snort, 'rc-zap': MIX.zap, 'bells-up': MIX.bellsUp, ...MIX.bitFx }; // (v0.095 말 · v0.163 8비트)
    // (v0.086) 차마다: 클래식 변신(로봇이 되거나 차로 돌아올 때) · 점프 착지 — 보는 차에서 멀수록 작게
    for (const c of allCars) {
      if (!c || c.gone) continue;
      const e = SND.ev.get(c) || { robot: !!c.robotOn, jumps: c.jumps || 0, down: false, air: false };
      if (c.kind === 'horse') { // (v0.095) 쓰러짐 = 쿵 + 울음, 점프 = 콧김, 내려앉음 = 발굽
        const dn = !!c.down || c.dmg.dead;
        if (dn && !e.down) { S.push({ k: 'horse-fall', x: c.x, y: c.y, gain: 1, rate: 0.95 + Math.random() * 0.1 }); S.push({ k: 'horse-neigh', x: c.x, y: c.y, gain: 0.7, rate: 1.12 + Math.random() * 0.1 }); }
        if (c.air && !e.air && !dn) S.push({ k: 'horse-snort', x: c.x, y: c.y, gain: 1, rate: 0.95 + Math.random() * 0.12 });
        e.down = dn; e.air = !!c.air;
      }
      if (c.kind === 'runner') { // (v0.133) 넘어짐 = 쿵, 올라타기·뛰어내리기 = 휙, 지붕에 닿음 = 텅
        const dn = !!c.down || c.dmg.dead, rd = c.riding, lt = c.ride ? c.ride.t > RUNNER.jump : rd && e.rd;
        if (dn && !e.down) S.push({ k: 'horse-fall', x: c.x, y: c.y, gain: 0.8, rate: 1.35 + Math.random() * 0.15 });
        if (rd !== !!e.rd) S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 1, rate: rd ? 1.15 : 1.3 }); if (lt && !e.lt) S.push({ k: 'part-light', x: c.x, y: c.y, gain: 0.8, rate: 0.75 });
        e.down = dn; e.rd = rd; e.lt = lt;
      }
      if (c.kind === 'bike') { // 넘어짐 = 쿵 + 쇠 긁힘, 발차기·밟고 넘기 = 휙 + 퍽
        const dn = !!c.down || c.dmg.dead;
        if (dn && !e.down) { S.push({ k: 'part-metal', x: c.x, y: c.y, gain: 1, rate: 0.8 }); S.push({ k: 'horse-fall', x: c.x, y: c.y, gain: 0.7, rate: 1.4 }); }
        if ((c.kicks || 0) > (e.kk ?? (c.kicks || 0))) { S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 0.8, rate: 1.4 }); S.push({ k: 'stomp', x: c.x, y: c.y, gain: 0.6, rate: 1.5 }); }
        if (c.air && !e.air && c.wheelie) S.push({ k: 'stomp', x: c.x, y: c.y, gain: 0.5, rate: 1.3 });
        if (c.flip > 0 && !(e.flip > 0)) S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 1, rate: 0.95 }); // (v0.162 공중 회전)
        if ((c.flipTaps || 0) > (e.taps ?? (c.flipTaps || 0))) S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 1, rate: 1.05 + 0.12 * (c.flipG || 2) }); e.taps = c.flipTaps || 0; // (v0.163 한 바퀴 더)
        e.down = dn; e.kk = c.kicks || 0; e.air = !!c.air; e.flip = c.flip || 0;
      }
      { const up = c.sky > 0.02; if (up !== !!e.sky && c.kind === 'sled') { S.push({ k: 'bells-up', x: c.x, y: c.y, gain: up ? 1 : 0.35, rate: up ? 1 : 0.8 }); if (up) S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 0.8, rate: 0.9 }); } e.sky = up; } // (v0.142)
      if (c.big !== !!e.big) { S.push({ k: 'transform', x: c.x, y: c.y, gain: 1, rate: c.big ? 0.8 : 1.35 }); if (c.big) S.push({ k: 'rc-zap', x: c.x, y: c.y, gain: 0.8, rate: 0.6 }); e.big = c.big; } // (v0.135)
      if ((c.ownN || 0) > (e.own ?? (c.ownN || 0)) && c.kind === 'rc') { const p = ownCam(c) ? fc : ownerSpot(track, c.ownS); S.push({ k: 'stomp', x: p.x, y: p.y, gain: 0.8, rate: 1.35 }); S.push({ k: 'horse-fall', x: p.x, y: p.y, gain: 0.8, rate: 1.45 }); S.push({ k: 'part-light', x: p.x, y: p.y, gain: 0.7, rate: 1.1 }); } e.own = c.ownN || 0; // (v0.160 사람이 치임: 퍽 + 쿵 + 조종기 떨어지는 소리)
      if ((c.bashT || 0) > (e.bash || 0) + 0.2) S.push({ k: 'stomp', x: c.x, y: c.y, gain: 0.7, rate: 1.15 }); e.bash = c.bashT || 0;
      { const sw = c.swap ? (c.swap.thief ? 1 : c.swap.come ? 3 : 2) : 0; if (sw !== (e.sw || 0)) { S.push({ k: sw === 3 ? 'pass-by' : 'jump-air', x: c.x, y: c.y, gain: 1, rate: sw === 3 ? 1.05 : sw ? 1.1 : 1.3 }); if (sw === 1 || e.sw === 3) S.push({ k: 'part-metal', x: c.x, y: c.y, gain: 0.6, rate: 1.4 }); } e.sw = sw; } // (v0.150 자리 뺏기: 휙 + 문 덜컹 · v0.176 새 탈것이 오는 소리 + 문)
      if (!!c.robotOn !== e.robot) { S.push({ k: 'transform', x: c.x, y: c.y, gain: 1, rate: c.robotOn ? 1 : 1.12 }); if (c.robotOn && ULTS.on) S.push({ k: 'morph-on', x: c.x, y: c.y, gain: 1, rate: 1 }); }
      { // (v0.245 '로봇 팔': 쏨 · 움켜쥠(잡힌 자리에서) · 손이 돌아와 물림)
        const n = [c.arms || 0, c.grips || 0], w = e.arm || n, o = c.arm && c.arm.o, bk = !!(c.arm && c.arm.r >= 0); e.arm = n; if (n[0] > w[0]) S.push({ k: 'arm-fire', x: c.x, y: c.y, gain: 1, rate: 1 }); if (n[1] > w[1]) { S.push({ k: 'arm-grab', x: c.x, y: c.y, gain: 1, rate: 1 }); if (o) S.push({ k: 'part-metal', x: o.x, y: o.y, gain: 0.8, rate: 0.9 }); }
        if (bk && !e.armB) S.push({ k: 'arm-back', x: c.x, y: c.y, gain: 1, rate: 1 }); e.armB = bk;
      }
      if (ULTS.on) { // (필살기 '던지기': 뛰어오름 · 움켜쥐고 넘김 · 떨어짐)
        const n = [c.throws || 0, c.grabs || 0, c.drops || 0], w = e.thr || n; e.thr = n;
        if (n[0] > w[0]) S.push({ k: 'jump-air', x: c.x, y: c.y, gain: 1, rate: 0.72 });
        if (n[1] > w[1]) { S.push({ k: 'throw-grab', x: c.x, y: c.y, gain: 1, rate: 1 }); S.push({ k: 'throw-swing', x: c.x, y: c.y, gain: 1, rate: c.held && humanCar(c.held.by) ? TOSS_RATE : 1 }); }
        { const h = [c.herds || 0, c.tramples || 0], q = e.hrd || h; e.hrd = h; if (h[0] > q[0] || (c.remote && c.herd && e.hO !== c.herd)) { S.push({ k: 'horse-neigh', x: c.x, y: c.y, gain: 1, rate: 0.92 }); S.push({ k: 'horse-neigh', x: c.x, y: c.y, gain: 0.7, rate: 1.16 }); } e.hO = c.herd; if (h[1] > q[1]) { S.push({ k: 'stomp', x: c.x, y: c.y, gain: 0.9, rate: 1.05 }); if (!c.legs) S.push({ k: 'part-metal', x: c.x, y: c.y, gain: 0.7, rate: 1.05 }); } } // ('말 떼': 울음 · 받힘)
        if (n[2] > w[2]) { S.push({ k: 'throw-land', x: c.x, y: c.y, gain: 1, rate: 0.95 + Math.random() * 0.1 }); S.push({ k: 'part-metal', x: c.x, y: c.y, gain: c.legs ? 0 : 0.8, rate: 0.9 }); }
      }
      if ((c.jumps || 0) > e.jumps) S.push({ k: 'jump-land', x: c.x, y: c.y, gain: 1, rate: 0.95 + Math.random() * 0.1 });
      e.robot = !!c.robotOn; e.jumps = c.jumps || 0; SND.ev.set(c, e);
    }
    base['pass-by'] = MIX.pass; base.transform = MIX.transform; base['jump-land'] = MIX.jumpLand; base['jump-air'] = MIX.jumpAir;
    if (S_men.length) S.push(...S_men.splice(0, 6)); base['snow-poof'] = MIX.poof; base['pad-go'] = MIX.padGo; base['fire-on'] = MIX.fireOn; base['arm-fire'] = MIX.armFire; base['arm-grab'] = MIX.armGrab; base['arm-back'] = MIX.armBack; base['morph-on'] = MIX.moOn; base['throw-grab'] = MIX.thGrab; base['throw-swing'] = MIX.thSwing; base['throw-land'] = MIX.thLand; base['ice-on'] = MIX.iceOn; base['eject-rev'] = MIX.ejRev; base['eject-go'] = MIX.ejGo; base['eject-boom'] = MIX.ejBoom; base['eject-land'] = MIX.ejLand; base['c4-stick'] = MIX.c4Stick; base['c4-beep'] = MIX.c4Beep; base['rush-on'] = MIX.ruOn; base['rush-go'] = MIX.ruGo; base['rush-off'] = MIX.ruOff; base['rush-step'] = MIX.ruStep; base['raid-up'] = MIX.rdUp; base['raid-shot'] = MIX.rdShot; base['raid-lock'] = MIX.rdLock; base['raid-mis'] = MIX.rdMis; base['raid-boom'] = MIX.rdBoom; base['raid-down'] = MIX.rdDown; base['volt-charge'] = MIX.voCharge; base['volt-go'] = MIX.voGo; base['volt-zap'] = MIX.voZap; base['volt-pop'] = MIX.voPop;
    for (const e of S.splice(0, 12)) {
      const dx = e.x - fc.x, dy = e.y - fc.y, d = Math.hypot(dx, dy);
      if (d > (e.far || 80)) continue; // (far·hear: 큰 폭발은 멀리서도 들림)
      const lat = -dx * sh + dy * ch;
      sfx.play(e.k, base[e.k] * e.gain / (1 + (d / (e.hear || MIX.hear)) ** 2), e.rate * cutRate(e.k), d < 2.5 ? 0 : Math.max(-0.8, Math.min(0.8, -lat / 8)), e.k.startsWith('rush-') || e.k === 'eject-boom');
    }
    S.length = 0;
  }
  // 변속 (자동·수동 다)
  if (fc.gearLabel !== SND.gear) { if (SND.gear && SND.startT > 1 && !fc.legs && fc.kind !== 'rc' && fc.kind !== 'bit' && ['race', 'free', 'watch'].includes(screen)) sfx.play('shift', MIX.shift, 0.95 + Math.random() * 0.1); SND.gear = fc.gearLabel; }
  // 옆 차 지나감: 보는 차 기준 앞뒤 거리가 0이 될 때(바로 옆)에 소리가 가장 크게 — 그만큼 미리 틂
  if (!race || dt <= 0) return;
  const ch = Math.cos(fc.heading), sh = Math.sin(fc.heading);
  for (const c of allCars) {
    if (c === fc || c.gone) continue;
    const dx = c.x - fc.x, dy = c.y - fc.y;
    const along = dx * ch + dy * sh, lat = -dx * sh + dy * ch;
    const st = SND.pass.get(c) || { a: along, at: -1e9 };
    const rel = (along - st.a) / dt; // 앞뒤 거리가 바뀌는 빠르기 (m/s)
    st.a = along;
    SND.pass.set(c, st);
    if (c.out || fc.out || Math.abs(lat) > 7 || Math.abs(c.z - fc.z) > 3 || Math.abs(rel) < 4 || Math.abs(rel) > 120 || now - st.at < 3000) continue;
    const tMeet = along / -rel;
    if (tMeet > 0 && tMeet < PASS_PEAK) {
      st.at = now;
      const k = Math.min(1, Math.abs(rel) / 30);
      sfx.play('pass-by', MIX.pass * (0.35 + 0.65 * k) * (1 - Math.abs(lat) / 10), 0.9 + 0.2 * k, lat > 0 ? -0.6 : 0.6); // 왼쪽 차면 왼쪽 귀
    }
  }
}

// 2P 입력 (v0.042): 두 번째 폰 또는 키보드 방향키 (1P가 폰이면 WASD도)
function p2Input(dt) {
  const wasd = p1Phone(), ph = p2Phone();
  const kt2 = (KB2.right || (wasd && KB.d) ? 1 : 0) - (KB2.left || (wasd && KB.a) ? 1 : 0);
  const rate = kt2 !== 0 && kt2 * KB2.steer >= 0 ? KB_STEER.in : KB_STEER.out;
  KB2.steer += Math.max(-rate * dt, Math.min(rate * dt, kt2 - KB2.steer));
  const b2 = ph && BTN2.btn; // (v0.066 2P 핸들 폰 버튼)
  const g2 = PI[1].on ? PI[1] : null; // (v0.240 게임패드)
  if (kt2 !== 0 || KB2.steer !== 0 || (!ph && !g2)) { input2.steer = KB2.steer; }
  else if (g2) input2.steer = steerFeel(g2.steer, p2car ? p2car.kmh : 0, PAD_FEEL);
  else if (b2) { BTN2.st = btnRamp(BTN2.st, BTN2.left, BTN2.right, dt); input2.steer = btnSteer(BTN2, p2car ? p2car.kmh : 0); }
  else { input2.steer = steerFeel(phoneToSteer(P2.angle), p2car ? p2car.kmh : 0); }
  const sp = KB2.sp || (wasd && KB.sp), f = KB2.f || (wasd && KB.f);
  input2.gas = (ph && P2.gas) || KB2.up || sp || f || (wasd && KB.w) || (b2 && (BTN2.boost || BTN2.side)) ? 1 : 0;
  input2.brake = (ph && P2.brake) || KB2.down || sp || (wasd && KB.s) || (b2 && BTN2.side) ? 1 : 0;
  if (g2) { input2.gas = Math.max(input2.gas, g2.sp || g2.f ? 1 : g2.gas); input2.brake = Math.max(input2.brake, g2.sp ? 1 : g2.brake); }
  input2.boost = (BT2.arm || f || (b2 && BTN2.boost) || !!(g2 && g2.f)) && input2.gas > 0.5; // (v0.048 두 번 누름은 신호가 올 때 boostTap으로)
}
const p2Done = () => !!(race && p2car) && race.racer(p2car).done;
const navGone = (c) => { const r = race && race.racer(c); return r ? r.cross > 0 : screen === 'free' && c.trackS < track.length * 0.97; }; // (v0.170 지도에서 달려온 길: 출발선을 넘은 뒤부터)
// 2인용 화면 (v0.042): 왼쪽 1P, 오른쪽 2P — 사람마다 카메라·미니맵을 바꿔 끼우며 차례로 그림
function splitRender(dt, ms, meView) {
  const j = others.indexOf(p2car), v2 = botViews[j], c2 = p2car;
  const live = driving() && !paused;
  world.useRig(0);
  world.update(meView, dt * RW.k, botViews, { kmh: player.kmh, hit: hitMax, driving: live, hb: player.hb, boost: player.boost.on || (player.ultF > 1 && !player.rush), leap: !!(player.th && player.th.ph === 0), gl: player.glitch, rdt: realDt },
    { crash: crashCam(player), jump: jumpCam(player), own: ownCam(player), start: gridCam(), dc: dt });
  const mm1 = !playerDone() && !slomoOn(player) && !jumpOn(player), mm2 = !p2Done() && !slomoOn(c2) && !jumpOn(c2); // (v0.070 3인칭 미니맵, 반쪽마다)
  if (navT <= 0 && mm1) { world.drawNav(player, navOthers2(player), navGone(player)); mmCopy('mmap'); }
  mmShow('mmap', mm1);
  world.splitView(0); world.render(dt * RW.k, ms, false);
  world.useRig(1);
  world.update(v2, dt * RW.k, botViews, { kmh: c2.kmh, hit: hitMax2, driving: live, hb: c2.hb, boost: c2.boost.on || (c2.ultF > 1 && !c2.rush), leap: !!(c2.th && c2.th.ph === 0), gl: c2.glitch, rdt: realDt },
    { split: true, watch: j, me: meView, shared: false, crash: crashCam(c2), jump: jumpCam(c2), own: ownCam(c2), start: gridCam(), dc: dt });
  if (navT <= 0 && mm2) { world.drawNav(c2, navOthers2(c2), navGone(c2)); mmCopy('mmap2'); }
  mmShow('mmap2', mm2);
  world.splitView(1); world.render(dt * RW.k, ms, true);
  world.splitView(-1); world.useRig(0);
  if (navT <= 0) navT = 1 / 20; // (둘이라 조금 덜 자주)
}
const navOthers2 = (fc) => allCars.filter((c) => c !== fc && !c.gone).map((c) => ({ x: c.x, y: c.y, color: uiColor(c.meta.lv) }));

// ---------- 큰 사고 슬로모션 (v0.049 사용자 결정: 혼자·2인용만 — 온라인은 다 같이 시간이 흘러야 해서 뺌) ----------
// (v0.194 사용자 결정 "1": 2인용도 온라인처럼 시간은 그대로 — 부딪힌 사람 화면 반쪽에만 사고 카메라·검은 띠. 1P·2P 따로 (둘이 동시에도) · 느려지지 않으니 '웅' 소리도 온라인처럼 없음)
// 내 차(2인용은 1P·2P)가 초속 hit m 넘게 부딪히거나(가드레일을 세게 뚫는 것도), 시속 rollKmh 넘게 구르기 시작하면(초당 roll rad 넘게 돎)
// (맵 밖으로 나가는 것만으로는 안 함 — 서킷은 탈출로로 달려 나가도 맵 밖 물리라서)
// dur초(진짜 시간) 동안 게임이 scale배로 느려지고 (in초에 걸쳐 느려졌다 끝 out초에 걸쳐 돌아옴) 카메라가 차 옆 앞에서 차를 봄, 화면 위아래 검은 띠. 끝나고 cool초는 다시 안 함
const SLOMO = { hit: 15, roll: 3.0, rollKmh: 45, scale: 0.28, dur: 1.6, in: 0.12, out: 0.4, cool: 7 };
const SMS = [{ t: -1, car: null, side: 1, cool: 0 }, { t: -1, car: null, side: 1, cool: 0 }]; // (v0.194) 0 = 1P(혼자일 때도), 1 = 2P
const slotOf = (c) => (isSplit() && p2car && c === p2car ? 1 : 0);
const noSlow = () => !!(race && race.online) || isSplit(); // (v0.194) 사람이 둘 이상이면 시간은 그대로 (카메라·검은 띠만)
let realDt = 1 / 60; // 이번 프레임 진짜 시간 (번쩍·색 번짐은 슬로모션이어도 진짜 시간으로 사라짐)
function slomoCheck(c, hit) {
  const i = slotOf(c), SM = SMS[i], JC = JCS[i];
  if (SM.t >= 0 || SM.cool > 0 || JC.t >= 0 || (race && race.online) || paused || c.robotOn || c.big || c.sky > 0 || c.bomb || c.rush || c.raid || c.volt) return; // (v0.081 무적 로봇은 밟고 지나가도 사고 연출 없음)
  if (!isSplit() && (SMS[1].t >= 0 || JCS[1].t >= 0)) return;
  const kmh = c.kmh, tb = c.tumble;
  const roll = !c.legs && !!c.out && !c.out.upright && !!tb && Math.hypot(tb.w[0], tb.w[1], tb.w[2]) > SLOMO.roll && kmh > SLOMO.rollKmh;
  if (hit > SLOMO.hit || roll) { SM.t = 0; SM.car = c; SM.side = Math.random() < 0.5 ? 1 : -1; cineSync(); if (!noSlow()) sfx.play('slowmo', MIX.slowmo); } // (v0.086 슬로모션 웅)
}
// 진짜 시간 rdt만큼 지남 → 이번 프레임 게임 시간 배율 (사람마다 따로 셈 · 사람이 둘 이상이면 늘 1)
function slomoScale(rdt) {
  const k0 = slotScale(0, rdt), k1 = slotScale(1, rdt), kc = cutTick(rdt); // (kc: 필살기의 느린 시간 — 사람이 둘 이상이어도 모두 같이)
  cineSync();
  return noSlow() ? kc : Math.min(k0, k1, kc);
}
function slotScale(i, rdt) {
  const SM = SMS[i];
  if (JCS[i].t >= 0) return jumpScale(i, rdt);
  if (SM.t < 0) { SM.cool = Math.max(0, SM.cool - rdt); return 1; }
  if (paused || !driving() || (i === 1 && !isSplit())) { slomoEnd(i); return 1; }
  SM.t += rdt;
  if (SM.t >= SLOMO.dur) { slomoEnd(i); return 1; }
  const k = Math.min(1, SM.t / SLOMO.in, (SLOMO.dur - SM.t) / SLOMO.out);
  return 1 - (1 - SLOMO.scale) * k;
}
function slomoEnd(i) {
  if (i === undefined) { slomoEnd(0); slomoEnd(1); return; }
  const SM = SMS[i]; if (SM.t >= 0) SM.cool = SLOMO.cool; SM.t = -1; SM.car = null; cineSync();
}
// (v0.194) 검은 띠: 혼자·온라인은 화면 전체(body.cine) · 2인용은 그 사람 반쪽만(#cine1 · #cine2)
const ultCine = (c) => ULTS.on && !!c && driving() && screen !== 'score' && ultOn(c); // (필살기를 쓰는 동안 내내 — 사용자 "궁극기 쓰면 좀 래터박스 나오면서")
function cineSync() {
  const sp = isSplit(), u = ultCine(player) || showing(), a = u || SMS[0].t >= 0 || JCS[0].t >= 0 || (driving() && carried(player)), b = SMS[1].t >= 0 || JCS[1].t >= 0 || (sp && !!p2car && (carried(p2car) || ultCine(p2car))); // (필살기: 로봇에게 붙잡혀 날아가는 동안도)
  document.body.classList.toggle('cine', !sp && a); document.body.classList.toggle('cine-u', !sp && u);
  $('cine1')?.classList.toggle('on', sp && a); $('cine2')?.classList.toggle('on', sp && b);
}
const slomoOn = (c) => SMS.some((s) => s.car && s.car === c && s.t >= 0); // (그 차가 사고 연출 중)
// 그 차 화면의 사고 카메라 (슬로모션 동안만): 얼마나 지났나(0~1)·왼쪽/오른쪽
const crashCam = (c) => {
  if (carried(c) && !c.volt) { // (volt: 제 배터리를 터뜨린 RC카는 그 필살기의 카메라로 — js/ult/surge.js _hold)
    const H = c.held, T = c.thrown; return { k: H ? 0.3 * Math.min(1, H.t / RELEASE) : 0.3 + 0.7 * Math.min(1, T.t / T.T), side: (c.grabs || 0) % 2 ? 1 : -1, held: true }; } // (필살기: 로봇에게 던져지는 동안)
  const SM = SMS.find((s) => s.car && s.car === c && s.t >= 0); return SM ? { k: Math.min(1, SM.t / SLOMO.dur), side: SM.side } : null; };

// ---------- (v0.074 해안 맵 점프대) 점프: 옆에서 느리게 + 위아래 검은 띠 ----------
// 사용자 결정: (v0.081 "뛸 때 모든 차들 시간 느려지게" → '뛸 때마다 + 옆 카메라') 내 차가 뛸 때마다, 온라인은 안 느려지고 옆 카메라·검은 띠만
// (v0.194 사용자 결정 "1": 2인용도 온라인처럼 안 느려지고 뛴 사람 반쪽에만 옆 카메라·검은 띠 — 1P·2P 따로, 둘이 같이 뛰어도 둘 다)
// 끊긴 자리까지 pre초(지금 빠르기로) 남으면 시작 (초속 minV m 넘게 코스 방향으로 달릴 때) → in초에 걸쳐 scale배로 느려지고,
// 건너편에 내려앉거나 틈으로 떨어지고 hold초(진짜 시간) 뒤 out초에 걸쳐 돌아옴 (늦어도 dur초). 온라인·2인용은 안 느려지고 online초 동안 카메라만.
// 카메라 자리는 js/scene.js JUMP_CAM (전부 임시값)
// (v0.081 점프대가 커져 나는 시간이 길어짐(시속 130km 약 2.2초): 느리기 0.4배·길게는 9초, again: 같은 차가 이만큼(진짜 초) 안에 또 걸리지 않게,
//  at: 카메라를 끊긴 자리 시작에서 이만큼 앞 (보통 빠르기로 나는 길 가운데쯤),
//  cut: 건너편 도로 위로 내려가다 도로에서 이만큼(m) 남으면 뒤 카메라로 돌아옴 — 내려앉는 곳을 보고 바로 몰 수 있게 (느린 시간·위아래 검은 띠는 내려앉고 나서까지 그대로))
const JCINE = { pre: 0.3, minV: 15, scale: 0.4, in: 0.15, out: 0.45, hold: 0.25, dur: 9, online: 2, again: 8, at: 35, cut: 6 };
const JCS = [{ t: -1, car: null, at: null, j0: 0, hit: -1, end: -1, cam: false }, { t: -1, car: null, at: null, j0: 0, hit: -1, end: -1, cam: false }];
const JDONE = new Map(); // 차마다 마지막으로 뛴 때
function jumpCheck(c) {
  const now = performance.now() / 1000;
  if (!c || !track.gap || c.out || c.bomb || c.rush || c.raid || c.volt || ultBusy(c) || paused || now - (JDONE.get(c) ?? -1e9) < JCINE.again) return;
  const L = track.length, ahead = (((track.gap[0] - c.trackS) % L) + L) % L;
  if (c.vAlong < JCINE.minV || ahead > c.vAlong * JCINE.pre || Math.abs(c.trackD) > track.wallHalf) return;
  if (c.skyT > 0 || c.sky > 0) return; // (썰매 날기 버그: 날아서 건너면 땅에 '내려앉음'이 없어 레터박스·고정 카메라가 9초씩 남았음 — 나는 썰매는 점프 연출 없음)
  JDONE.set(c, now); // (다른 느린 화면 중이라 못 보여 줘도 이번 점프는 지나감)
  const s = slotOf(c), JC = JCS[s];
  if (JC.t >= 0 || SMS[s].t >= 0) return;
  const i = Math.round((track.gap[0] + JCINE.at) / track.seg) % track.count;
  JC.t = 0; JC.car = c; JC.j0 = c.jumps || 0; JC.hit = -1; JC.end = -1; JC.cam = true;
  JC.at = { x: track.x[i], y: track.y[i], z: track.z[i], tx: track.tx[i], ty: track.ty[i] };
  cineSync();
  const fast = noSlow(); // (v0.086 점프 바람 — 느려질 땐 낮게 + 슬로모션 웅)
  sfx.play('jump-air', MIX.jumpAir, fast ? 1 : 0.8);
  if (!fast) sfx.play('slowmo', MIX.slowmo);
}
function jumpScale(s, rdt) {
  const JC = JCS[s];
  if (paused || !driving() || (s === 1 && !isSplit())) { jumpEnd(s); return 1; }
  JC.t += rdt;
  const c = JC.car;
  if (c.skyT > 0 || c.sky > 0 || ultBusy(c)) { JC.cam = false; if (JC.end < 0) JC.end = JC.t + JCINE.out; } // (점프 중에 날아오르면 바로 돌아옴 · v0.235 필살기로 날거나 던져져도 — '내려앉음'이 없어 느린 화면이 9초씩 이어지던 것)
  jumpCut(JC);
  if (noSlow()) { if (JC.t >= JCINE.online || JC.end >= 0) jumpEnd(s); return 1; }
  if (JC.end < 0) {
    if (JC.hit < 0 && ((!c.out && (c.jumps || 0) > JC.j0) || (c.out && c.out.fell))) JC.hit = JC.t; // 내려앉음 / 떨어짐
    if ((JC.hit >= 0 && JC.t - JC.hit >= JCINE.hold) || JC.t >= JCINE.dur - JCINE.out) JC.end = JC.t + JCINE.out;
  }
  if (JC.end >= 0 && JC.t >= JC.end) { jumpEnd(s); return 1; }
  const k = Math.min(1, JC.t / JCINE.in, JC.end >= 0 ? (JC.end - JC.t) / JCINE.out : 1);
  return 1 - (1 - JCINE.scale) * k;
}
function jumpCut(JC) { // (v0.081) 내려앉기 직전 뒤 카메라로 (JCINE.cut) — 틈으로 떨어지는 차는 옆 카메라 그대로
  const c = JC.car;
  if (!JC.cam || !c.tumble || c.tumble.v[2] >= 0 || (c.out && c.out.fell)) return;
  const L = track.length, d = (((c.trackS - track.gap[1]) % L) + L) % L;
  if (d > L / 2) return; // 아직 틈 앞이나 틈 위
  const i = Math.round(c.trackS / track.seg) % track.count;
  if (c.z - track.z[i] < JCINE.cut) JC.cam = false; // (v0.087 사용자 "기본맵 뛰어오르는 거 마지막에 레터박스 나오게": 위아래 검은 띠는 느린 시간이 끝날 때까지 — jumpEnd)
}
function jumpEnd(s) {
  if (s === undefined) { jumpEnd(0); jumpEnd(1); return; }
  const JC = JCS[s]; if (JC.t < 0) return; JC.t = -1; JC.car = null; cineSync();
}
function jumpReset() { jumpEnd(); JDONE.clear(); cutReset(); } // 새 판
const jumpOn = (c) => JCS.some((j) => j.car && j.car === c && j.t >= 0); // (그 차가 점프 연출 중)
const jumpCam = (c) => { const JC = JCS.find((j) => j.car && j.car === c && j.t >= 0 && j.cam); return JC ? JC.at : null; };

// ---------- (v0.075 튜토리얼) 사용자 결정: 직접 달리며 배우기 (v0.093 순서: 가속·조향·브레이크·사이드 드리프트·길게 드리프트·부스트·복귀), 처음 한 번 자동 + 메뉴 '튜토리얼' ----------
// 자유 주행처럼 혼자 달리며 아래 가운데 판의 할 일을 해내면 초록으로 번쩍 → 다음. 건너뛰기·메뉴(Esc·폰 '메뉴')로 언제든 끝.
// 끝나거나 건너뛰면 다시 저절로 나오지 않음 (localStorage). 할 일 문구는 조작 방법(키보드·핸들 폰·이 폰·버튼)마다 (전부 임시값)
const TUTV = { steer: 0.4, driftDeg: 12, driftKmh: 20, driftT: 0.1, steerKmh: 10, longKmh: 80, boostT: 0.3, okT: 0.9, endT: 3.5, giveT: 20, demoT: 5 }; // (v0.122 쉽게: 조향 0.6→0.4, 드리프트 20°→12°·0.15→0.1초, 부스트 0.6→0.3초, giveT초 지나면 저절로 다음)
const TUT = { on: false, i: 0, ok: -1, end: -1, l: false, r: false, vb: 0, acc: 0, best: 0, resets: 0, dev: '',
  hold: false, lamps: 0, lt: 0, lo: 5, outAt: 0, badT: -1 }; // (v0.111 출발 신호 연습) 차를 세워 둠 · 켜진 불 수 · 신호 시작 뒤 초 · 꺼질 때 · 꺼진 시각 · 부정 출발 뒤 초
const K = (k) => `<kbd>${k}</kbd>`;
// (v0.122 사용자 요청 "튜토리얼 좀 짧게, 너무 어려워") 8단계 → 4단계: 달리기(가속+조향) · 드리프트 · 부스트 · 출발 신호.
//   브레이크·길게 드리프트·복귀 단계는 뺌 (복귀는 끝 인사에 한 줄). 기준도 낮춤, 한 단계에서 TUTV.giveT초가 지나면 저절로 다음으로
// (v0.146 사용자 요청 "튜토리얼 좀 쉽게" — 드리프트·출발 신호가 어려움, 사용자 결정 '큰 그림으로 보여 주기') 글은 한 줄, 누르는 법은 움직이는 그림(js/tutpic.js)
const TUT_STEPS = [
  { key: 'drive', title: ko('달리기'), pad: (L) => ko`${K(L.rt)}로 달리면서 왼쪽, 오른쪽 한 번씩`, text: { kb: ko('달리면서 왼쪽, 오른쪽으로 한 번씩 꺾어요'), wheel: ko('달리면서 폰을 핸들처럼 왼쪽, 오른쪽으로 돌려요'), btn: ko('달리면서 왼쪽, 오른쪽 한 번씩') } },
  { key: 'drift', title: ko('드리프트'), pad: (L) => ko`꺾으면서 ${K(L.a)}를 꾹`, text: { kb: ko`꺾으면서 ${K(ko('스페이스'))}를 꾹`, wheel: ko('폰을 돌리면서 두 엄지를 같이 꾹'), solo: ko('폰을 돌리면서 화면 양쪽을 같이 꾹'), btn: ko`꺾으면서 ${K(ko('드리프트'))}를 꾹` } },
  { key: 'boost', title: ko('부스트'), pad: (L) => ko`${K(L.x)}를 꾹`, text: { kb: ko`${K('F')}를 꾹`, wheel: ko('가속을 톡, 그리고 바로 꾹'), solo: ko('화면 오른쪽을 톡, 그리고 바로 꾹'), btn: ko`${K(ko('부스트'))}를 꾹` } },
  // (v0.160 사용자 요청: 배우는 것에 '복귀' 추가) 벽을 보고 멈춘 채 시작 → 깜빡이는 복귀를 누르면 도로로
  { key: 'back', title: ko('복귀'), pad: () => ko`벽에 막히면 ${K(ko('십자키 ↑'))}로 도로에 돌아와요`, text: { kb: ko`벽에 막히면 ${K('R')}로 도로에 돌아와요`, wheel: ko('벽에 막히면 폰에서 깜빡이는 복귀를 눌러요'), solo: ko('벽에 막히면 깜빡이는 복귀를 눌러요'), btn: ko('벽에 막히면 깜빡이는 복귀를 눌러요') } },
  // (v0.111 사용자 요청 "신호등도 튜토리얼에 추가" — 사용자 결정 '맨 마지막') 레이스처럼 출발해 보기
  { key: 'light', title: ko('출발 신호'), pad: (L) => ko`빨간 불이 다 꺼지면 ${K(L.rt)}`, text: { kb: ko`빨간 불이 다 꺼지면 ${K('W')}`, wheel: ko('빨간 불이 다 꺼지면 가속'), solo: ko('빨간 불이 다 꺼지면 화면 오른쪽'), btn: ko`빨간 불이 다 꺼지면 ${K(ko('가속'))}` } },
];
// 조작 방법: kb 키보드 · wheel 핸들 폰(기울이기) · solo 이 폰(기울이기) · btn 버튼 운전 (복귀 문구는 핸들 폰/이 폰으로)
const tutDev = () => (padL() ? 'pad' : SOLO.on ? (soloBtn() ? 'sbtn' : 'solo') : P1.link ? (BTN1.btn ? 'wbtn' : 'wheel') : 'kb');
function tutText(st, dev) {
  if (dev === 'pad') return st.pad(padL() || GPAD.list[0]?.L || padLabels()); // (v0.240)
  const T = st.text, btn = dev === 'sbtn' || dev === 'wbtn', tilt = dev === 'solo' || dev === 'wheel';
  if (btn && T.btn) return T.btn;
  if (tilt && T.tilt) return T.tilt;
  return T[dev === 'sbtn' ? 'solo' : dev === 'wbtn' ? 'wheel' : dev] || T.kb;
}
function tutSeen() { try { return localStorage.getItem('steerfone.tut') === '1'; } catch (e) { return false; } }
function tutStart() {
  TUT.on = true; TUT.end = -1;
  { const d = tutDev(); if (d !== 'kb' && d !== 'pad') ctrlMark(d === 'sbtn' || d === 'wbtn' ? 'btn' : 'tilt'); } // (v0.175 여기서 배우니 조작법 카드는 안 나옴)
  document.body.classList.add('tut');
  $('tip').classList.add('off');
  $('tuDots').innerHTML = TUT_STEPS.map(() => '<i></i>').join('');
  tutStep(0);
}
// 그림과 글 (출발 신호는 demoT초 동안 보여 준 뒤 진짜 신호를 그림에도 똑같이 비춤)
function tutDraw() {
  const st = TUT_STEPS[TUT.i], live = st.key === 'light' && !(TUT.demo > 0), el = $('tuPic');
  $('tuText').innerHTML = tutText(st, TUT.dev);
  el.hidden = false; el._tp = null; el.innerHTML = tutPic(st.key, { dev: TUT.dev, color: menu.color, boost: boostName('sport'), live, pad: padL() || padLabels() });
  $('tut').classList.toggle('demo', st.key === 'light' && !live);
}
function tutStep(i) {
  document.body.dataset.step = TUT_STEPS[i].key; // (v0.170 이 폰 단추로 할 때: 눌러야 할 진짜 단추가 깜빡임)
  TUT.i = i; TUT.ok = -1; TUT.l = TUT.r = false; TUT.vb = 0; TUT.acc = 0; TUT.best = 0; TUT.resets = 0; TUT.dev = tutDev(); TUT.n0 = player.stats && player.stats.rated ? player.stats.rated.n : 0; TUT.t = 0;
  const el = $('tut');
  el.hidden = false; el.classList.remove('ok', 'end', 'in'); void el.offsetWidth; el.classList.add('in');
  $('tuNum').textContent = `${i + 1}/${TUT_STEPS.length}`;
  [...$('tuDots').children].forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'now' : ''; });
  $('tuTitle').textContent = TUT_STEPS[i].title; TUT.demo = TUT_STEPS[i].key === 'light' ? TUTV.demoT : 0;
  tutDraw();
  if (TUT_STEPS[i].key === 'boost') { player.boost.g = 1; } // 게이지를 채워 둠 (가득 알림도 이때 보임)
  TUT.hold = false; TUT.lamps = 0;
  if (tutGo(TUT_STEPS[i].key)) { /* (v0.160 단계마다 그 자리에서) */ }
  else if (TUT_STEPS[i].key === 'long') tutRunUp();
  else if (TUT_STEPS[i].key === 'light') { tutLight(); TUT.lt = -TUTV.demoT - 0.6; TUT.t = -TUTV.demoT; fadeV = 1; } // (보여 주는 동안은 신호를 안 켬)
  else if (TUT_STEPS[i].key === 'boost' && (player.kmh < 30 || player.out)) { player.resetToTrack(track); fadeV = 1; } // (드리프트 끝에 가드레일을 보고 섰으면 도로 가운데에서)
  tutBar(0, '');
}
// (v0.160) 연습 서킷: 단계마다 배울 자리에 놓음 (js/circuit.js TUT_AT — 곧은 길·드리프트 커브·부스트 직선·벽 앞). 출발 신호는 tutLight
function tutGo(key) {
  const A = mapDef.tut && mapDef.tut[key];
  if (!A) return false;
  if (player.dmg.hp < 100) freshCars(); // (앞 단계에서 부딪혔어도 새 차로)
  const s = (A.s * track.length) / mapDef.specLength, i = Math.round(s / track.seg) % track.count;
  player.reset(track.x[i] - track.ty[i] * A.d, track.y[i] + track.tx[i] * A.d, Math.atan2(track.ty[i], track.tx[i]) + A.yaw, track.z[i]);
  player.hint = i; player.trackS = track.s[i]; player.trackD = A.d; player.u = A.v / 3.6; player.gear = A.v > 40 ? 3 : 1; player.teleported = (player.teleported || 0) + 1;
  TUT.redo = 0; TUT.at = s; fadeV = 1; // (잠깐 어두웠다 밝아짐)
  return true;
}
// 배울 자리를 지나쳤거나 길 밖에 서 있으면 그 자리로 다시 (드리프트: 커브를 지나침, 부스트: 직선이 끝남)
const TUT_PAST = { drift: 260, boost: 400 };
function tutAgain(key, rdt) {
  if (!mapDef.tut || !TUT_PAST[key]) return;
  let d = player.trackS - TUT.at; d -= Math.round(d / track.length) * track.length;
  TUT.redo = d > TUT_PAST[key] || d < -60 || (player.out && player.kmh < 5 && TUT.t > 2) ? (TUT.redo || 0) + rdt : 0;
  if (TUT.redo > 0.4) { tutGo(key); if (key === 'boost') player.boost.g = 1; }
}
// 신호등을 배우는 동안 신호등(출발 문)만 빼고 둘레를 살짝 어둡게 (v0.160 사용자 요청) — 불이 꺼지면 도로 밝아짐
const tutSpot = () => TUT.on && TUT.end < 0 && TUT_STEPS[TUT.i].key === 'light' && TUT.ok < 0 && !TUT.outAt;
// (v0.093) '길게 드리프트'는 성공하기 쉬운 커브 앞에서 시작 (시속 75km로 굴러 옴 — 자리는 여러 곳을 물리로 몰아 보고 고름).
//   부딪혀 BAD가 되거나 드리프트하다 멈춰 서면 저절로 다시 그 자리로, 이 단계에선 복귀(R)도 그 자리로
const TUT_RUN = { get s() { return track.open ? 880 : 540; }, kmh: 75, again: 1.1 };
function tutRunUp() {
  const i = Math.round(TUT_RUN.s / track.seg) % track.count;
  player.reset(track.x[i], track.y[i], Math.atan2(track.ty[i], track.tx[i]), track.z[i]);
  player.hint = i; player.u = TUT_RUN.kmh / 3.6; player.gear = 3; player.teleported = (player.teleported || 0) + 1;
  TUT.redo = 0; TUT.tried = false; fadeV = 1; // (잠깐 어두웠다 밝아짐)
}
// (v0.111) 출발 신호 연습: 출발 자리에 세워 두고 레이스와 같은 신호 (1초마다 한 줄, 다 켜지고 0.5~3초 뒤 꺼짐). 가속을 떼고 있어야 시작
function tutLight() {
  const g = gridSpot(track, 0);
  if (player.dmg.hp < 100) freshCars();
  player.reset(g.x, g.y, g.heading, g.z); player.hint = g.hint; player.teleported = (player.teleported || 0) + 1; player.launchT = 0;
  TUT.hold = true; TUT.lamps = 0; TUT.lt = -1; TUT.lo = lightsOutAt(); TUT.outAt = 0; TUT.badT = -1;
}
function tutLightTick(rdt, now) { // 돌려줌: { v 오른쪽 글, done }
  const gas = gasOf(1) > 0.5;
  if (TUT.demo > 0) { TUT.lt += rdt; if ((TUT.demo -= rdt) <= 0) { TUT.demo = 0; tutDraw(); } return { v: ko('먼저 보세요'), done: false }; } // (v0.146)
  tutPicLight($('tuPic'), TUT.outAt || TUT.badT >= 0 ? 0 : TUT.lamps, !!TUT.outAt);
  if (TUT.badT >= 0) { if ((TUT.badT += rdt) > 1.8 && !gas) { reactHide(); tutLight(); } return { v: gas ? ko('가속을 떼세요') : ko('다시 해요'), done: false }; }
  const bad = (r) => { TUT.badT = 0; TUT.hold = true; TUT.lamps = 0; buzz([90, 50, 180]); reactShow(1, r, true); $('react').querySelector('span').textContent = ko('레이스에선 5초 동안 힘이 절반이 돼요'); RX.t[1] = 1.8; return { v: ko('부정 출발'), done: false }; };
  if (TUT.outAt) { // 꺼진 뒤 처음 누른 때 = 반응 시간
    TUT.lt += rdt;
    if (!gas) return { v: ko('지금!'), done: false };
    const r = PRESS[1] >= TUT.outAt - 250 ? (PRESS[1] - TUT.outAt) / 1000 : TUT.lt - TUT.lo;
    if (r < 0) return bad(r);
    player.launchT = launchFor(r); reactShow(1, r, false, player.launchT);
    return { v: ko`${r.toFixed(3)}초`, done: true };
  }
  if (TUT.lt < 0 && gas) return { v: ko('가속을 떼세요'), done: false };
  TUT.lt += rdt;
  if (TUT.lt < 0) return { v: '', done: false };
  if (gas) return bad(TUT.lt - TUT.lo);
  if (TUT.lt >= TUT.lo) { TUT.outAt = now; TUT.lamps = 0; TUT.hold = false; sfx.play('start-go', MIX.go); return { v: ko('지금!'), done: false }; }
  const n = Math.min(5, Math.floor(TUT.lt) + 1);
  if (n > TUT.lamps) { TUT.lamps = n; sfx.play('start-beep', MIX.beep); }
  return { v: ko('기다려요'), done: false };
}
function tutBar(k, v) {
  const w = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`, b = $('tuBar').firstChild;
  if (b.style.width !== w) b.style.width = w;
  if ($('tuVal').textContent !== v) $('tuVal').textContent = v;
}
function tutStop() {
  TUT.on = TUT.hold = false; player.kind = menu.car; world.setPlayerKind(menu.car); // (v0.220 튜토리얼에서만 스포츠카 → 고른 탈것으로)
  $('tut').hidden = true;
  document.body.classList.remove('tut'); delete document.body.dataset.step;
  try { localStorage.setItem('steerfone.tut', '1'); } catch (e) { /* */ }
}
function tutTick(rdt, now) {
  if (screen !== 'free' || paused || SWP.on) return;
  const dev = tutDev(), st = TUT_STEPS[TUT.i];
  if (TUT.end >= 0) { if ((TUT.end -= rdt) <= 0) enterMenu(); return; }
  if (dev !== TUT.dev) { TUT.dev = dev; tutDraw(); } // (조작 방법이 바뀌면 문구·그림도)
  if (TUT.ok >= 0) {
    if ((TUT.ok -= rdt) > 0) return;
    if (TUT.i + 1 < TUT_STEPS.length) { tutStep(TUT.i + 1); return; }
    // 다 했음: 잠깐 '다 배웠어요' 뒤 메뉴로
    TUT.end = TUTV.endT;
    const el = $('tut'); el.classList.remove('ok', 'in'); void el.offsetWidth; el.classList.add('end', 'in');
    [...$('tuDots').children].forEach((d) => { d.className = 'done'; });
    $('tuPic').hidden = true; $('tuTitle').textContent = ko('다 배웠어요!'); $('tuText').innerHTML = ko('이제 레이스에서 달려 보세요');
    tutBar(1, ''); sfx.play('finish', MIX.lap);
    return;
  }
  const c = player, kmh = c.kmh;
  let k = 0, v = '', done = false;
  TUT.t = (TUT.t || 0) + rdt;
  if (st.key === 'drive') {
    if (kmh > TUTV.steerKmh && input.steer < -TUTV.steer) TUT.l = true;
    if (kmh > TUTV.steerKmh && input.steer > TUTV.steer) TUT.r = true;
    k = (TUT.l + TUT.r) / 2; v = TUT.l && !TUT.r ? ko('오른쪽도') : TUT.r && !TUT.l ? ko('왼쪽도') : ''; done = TUT.l && TUT.r;
  } else if (st.key === 'drift') {
    const b = Math.abs(Math.atan2(c.v || 0, Math.abs(c.u || 0))) * 180 / Math.PI;
    if (!c.out && kmh > TUTV.driftKmh) { if (b > TUTV.driftDeg) TUT.acc += rdt; TUT.best = Math.max(TUT.best, b); }
    k = Math.min(TUT.best / TUTV.driftDeg, 1); v = kmh > 5 ? `${Math.round(b)}°` : ''; done = TUT.acc >= TUTV.driftT; // (막대: 이번 단계 가장 큰 각 / 20°)
  } else if (st.key === 'long') {
    const S = c.stats, r = S ? S.rated : null, min = SCORE.drift.rate.min;
    if (r && r.n < TUT.n0) TUT.n0 = 0; // (새로 셈)
    if (r && r.n > TUT.n0) { TUT.n0 = r.n; if (r.rate !== 'BAD') { done = true; TUT.best = min; } else TUT.redo = TUT_RUN.again; }
    const raw = S && S.cur ? S.cur.pts : 0;
    if (raw > 3) TUT.tried = true;
    if (!done && !TUT.redo && TUT.tried && raw === 0 && (kmh < 30 || c.out)) TUT.redo = TUT_RUN.again;
    if (!done && TUT.redo > 0 && (TUT.redo -= rdt) <= 0) tutRunUp();
    k = done ? 1 : Math.min(1, raw / min); v = done ? r.rate : raw > 0 ? `${Math.round(raw)} / ${min}` : `${Math.round(kmh)} km/h`;
  } else if (st.key === 'boost') {
    if (c.boost.on) TUT.acc += rdt;
    k = TUT.acc / TUTV.boostT; v = `${Math.round(c.boost.g * 100)}%`; done = TUT.acc >= TUTV.boostT;
  } else if (st.key === 'back') { done = TUT.resets > 0; k = done ? 1 : 0; }
  else if (st.key === 'light') { ({ v, done } = tutLightTick(rdt, now)); k = done ? 1 : TUT.outAt ? 1 : TUT.lamps / 5; }
  if (!done && TUT.t > TUTV.giveT) { done = true; k = 1; v = ko('괜찮아요, 다음!'); TUT.hold = false; reactHide(); } // (v0.122 어려우면 그냥 넘어감)
  if (!done) tutAgain(st.key, rdt);
  tutBar(k, v);
  if (done) { TUT.ok = TUTV.okT; $('tut').classList.add('ok'); sfx.play('start-go', MIX.go); }
}

// (v0.071 처음 화면) 차 바깥 낮은 카메라 — 차는 화면 왼쪽, 노을은 뒤로 (js/scene.js SHOW)
const LOBBY_CAM = { show: true };
const COV = { on: false }, REST = { n: 0, w: 0, h: 0, was: false };
// (v0.113) 한 번 오류가 나도 게임이 통째로 멈추지 않게: 다음 프레임은 늘 이어짐 (v0.110~0.112에서 '결과 보기'를 누르면 얼어붙던 일)
// (v0.175 사용자 "노트북으로 해봤는데 발열이 심했어") 화면이 1초에 120·144·165·240번 바뀌는 노트북·폰에서는 그만큼 다 그리느라 그래픽이 쉬질 못함
//   → 화면이 바뀌는 박자에 맞춰 두세 번에 한 번만 그려서 1초에 60~82장. 60·75·90·100Hz는 그대로. 설정 '프레임'(그런 화면에서만 나옴)을 최대로 하면 예전처럼 다 그림
function paceSkip(now) {
  const P = PACE, ms = now - P.was; P.was = now;
  if (ms > 2 && ms < 60 && P.d.push(ms) >= 90) { const L = P.d.sort((a, b) => a - b); P.hz = 1000 / L[Math.floor(L.length * 0.2)]; P.d = []; P.n = paceOf(P.hz, menu.fps); }
  if (++P.k < P.n) return true;
  P.k = 0; return false;
}
let gpuQ = null; // (v0.212 그림이 안 쌓이게 — js/env/quality.js GpuQueue)
function gpuSkip(now) { if (!W3.ok) return false; if (!gpuQ) gpuQ = new GpuQueue(world.renderer.getContext(), GpuQueue.wants((probeGL() || {}).gpu)); if (!gpuQ.full(now)) return false; PACE.k = PACE.n; return true; } // (k: 다음 박자에 바로 다시 봄)
function frame(now) { try { if (TEST.manual) tickFrame(now); else if (!paceSkip(now) && !gpuSkip(now)) { tickFrame(now); if (gpuQ) gpuQ.mark(); } } finally { if (!TEST.manual) requestAnimationFrame(frame); } }
const RW = { k: 1 };
const HE = [null, null]; const hushEyes = () => { HE[0] = screen === 'watch' && WATCH.car ? WATCH.car : player; HE[1] = isSplit() ? p2car : null; return HE; }; // (화면이 따라가는 차들)
function tickFrame(now) {
  if (PZ.on && !paused && !pzOnline()) paused = true; // (v0.158 일시정지 판이 열려 있는 동안 — 다른 곳에서 paused를 풀어도)
  const realMs = Math.max(0, now - last); // (첫 프레임 시각이 앞설 때 음수가 되지 않게)
  const rdt = TEST.rdt ?? Math.min(0.1, realMs / 1000);
  realDt = rdt;
  last = now;
  RW.k = ULTS.on ? Math.min(rushWorld(hushEyes()), hushWorld(HE)) : 1; // (필살기 '잔상'과 '오토바이 날리기' 폭발: 세상이 흐르는 빠르기)
  const dt = rdt * slomoScale(rdt); // (v0.049 큰 사고 슬로모션: 게임 시간이 느리게 — 물리·레이스 시간·화면 효과 모두, 소리·글자판 알림은 그대로)
  // 신호가 1.5초 넘게 안 오면 끊긴 걸로 봄 (빠른 채널은 끊김 알림이 늦을 수 있음)
  padTick(now, rdt); // (v0.240)
  if (!paused && !kbMode && !SOLO.on && P1.link && now - P1.link.last > 1500) phoneLost();
  if (P2.link && now - P2.link.last > 2500) p2Lost(); // (v0.042 2P 폰)
  if (!W3.ok || GL_LOST.at || (W3.busy && !world.renderer.warm)) { // (v0.202 아직 세상을 만드는 중: 메뉴와 연결만)
    sfx.voices.forEach((v, i) => sfx.update({ active: false }, i)); // (v0.205 달리다가 맵이 바뀌면 그동안 엔진 소리가 그대로 울리던 것)
    onlineTick(rdt); if (tipTimer > 0 && (tipTimer -= rdt) <= 0) $('tip').classList.add('off'); return;
  }
  if (!world.renderer.warm) curtainTick(now);
  if (USH.want) { if (!PK.on || performance.now() > USH.want) USH.want = 0; else ushGo(USH.what); } if (USH.ph) { ushTick(now, rdt, realMs); return; } // (v0.243 필살기 미리 보기)
  // 키보드 조향: 누르면 서서히 끝까지, 떼면 가운데로 (2인용에서 1P가 폰이면 WASD는 2P 것)
  const p1kb = !isSplit() || !p1Phone();
  const ar = !isSplit(); // (v0.129 사용자 요청 "방향키로도") 2인용에선 방향키가 2P 것
  const kt = p1kb ? (KB.d || (ar && KB2.right) ? 1 : 0) - (KB.a || (ar && KB2.left) ? 1 : 0) : 0;
  const rate = kt !== 0 && kt * KB.steer >= 0 ? KB_STEER.in : KB_STEER.out;
  KB.steer += Math.max(-rate * dt, Math.min(rate * dt, kt - KB.steer));
  const kbSteering = kt !== 0 || KB.steer !== 0, g1 = PI[0].on ? PI[0] : null;
  if (kbSteering) {
    input.steer = KB.steer;
  } else if (g1) { // (v0.240 게임패드)
    input.steer = steerFeel(g1.steer, player.kmh, PAD_FEEL);
  } else if (BTN1.btn && (SOLO.on || P1.link)) { // (v0.066) 버튼 운전: ◀ ▶ 누르는 동안 서서히
    BTN1.st = btnRamp(BTN1.st, BTN1.left, BTN1.right, dt);
    input.steer = btnSteer(BTN1, player.kmh);
  } else if (SOLO.on) {
    input.steer = steerFeel(phoneToSteer(SOLO.angle * ((STEER_MAP.fullLockDeg * sensOf(menu.sens)) / SOLO_FULL_DEG)), player.kmh); // (v0.158 조향 감도도 이 폰에)
  } else {
    input.steer = steerFeel(phoneToSteer(P1.angle), player.kmh);
  }
  const b1 = BTN1.btn && (SOLO.on || P1.link); // (v0.066) 부스트 버튼 = 가속 + 부스트, 사이드 버튼 = 가속 + 브레이크 (W+S 사이드와 같음)
  input.gas = P1.gas || (p1kb && (KB.w || KB.sp || KB.f || (ar && KB2.up))) || SOLO.gas || (b1 && (BTN1.boost || BTN1.side)) ? 1 : 0;
  input.brake = P1.brake || (p1kb && (KB.s || KB.sp || (ar && KB2.down))) || SOLO.brake || (b1 && BTN1.side) ? 1 : 0;
  if (g1) { input.gas = Math.max(input.gas, g1.sp || g1.f ? 1 : g1.gas); input.brake = Math.max(input.brake, g1.sp ? 1 : g1.brake); } // (v0.240 트리거는 누른 만큼)
  input.boost = (BT1.arm || (p1kb && KB.f) || (b1 && BTN1.boost) || !!(g1 && g1.f)) && input.gas > 0.5; // (v0.048 가속 두 번 → 누르고 있는 동안 부스트 — 두 번 누름은 신호가 올 때 boostTap으로)
  if (isSplit()) p2Input(dt);
  cutInput(); // (v0.248 컷신 동안은 알아서 달림)
  // 폰 한 대 모드: 폰을 돌린 만큼 카메라도 같이 돌려서 화면 속 세상은 늘 수평 (운전 중에만)
  world.viewRoll = SOLO.on && !g1 && !soloBtn() && ['grid', 'race', 'free'].includes(screen) && !paused ? -soloViewAngle(now) * (Math.PI / 180) : 0; // (v0.066 버튼이면 안 돌림)

  if (driving() && !paused) {
    acc += dt;
    pressTick(input, rdt); if (isSplit()) pressTick(input2, rdt); // (v0.163)
    while (acc >= STEP) { savePrev(); physics(STEP); acc -= STEP; }
    if (world.winterView) snowmenTick(dt * RW.k, race ? allCars : SOLO_CAR); // (v0.143)
    if (world.cityW) cityTick(dt * RW.k, race ? allCars : SOLO_CAR);
    if (world.blockW) blockTick(dt * RW.k, race ? allCars : SOLO_CAR);
    if (screen === 'grid') {
      if (!TEST.hold && !SWP.on) lightsT += dt;
      const n = Math.min(5, Math.floor(lightsT) + 1);
      if (n > SND.beepN && lightsT < ST.out && !SWP.on) { SND.beepN = n; sfx.play('start-beep', MIX.beep); } // 빨간 불 하나마다 삐
      if (lightsT >= ST.out) lightsOut(now); // (v0.051 다섯째 불 뒤 무작위로 꺼짐)
      else if (lightsT > START.grace) for (const m of ST.me) if (!m.jumped && gasOf(m.k) > 0.5) jumpStart(m, lightsT - ST.out); // 부정 출발
    } else if (screen === 'race' && ST.outAt) startTick();
    if (screen === 'race' && isSplit()) { // (v0.042 2인용) 둘 다 완주하면 잠깐 뒤 결과 (관전 없음)
      const r1 = race.racer(player), r2 = race.racer(p2car);
      if (r1.finish !== null && !SND.fin) { SND.fin = true; sfx.play('finish', MIX.finish); }
      if (r2.finish !== null && !P2.fin) { P2.fin = true; sfx.play('finish', MIX.finish, 1.06); }
      if (r1.done && r2.done) { finishT += dt; if (finishT > AFTER.finish) { show('finish'); drawResults(); } } // (v0.047: 레이스가 끝나면 점수 합산으로)
    } else if (screen === 'race' && race.racer(player).done) {
      if (!SND.fin && race.racer(player).finish !== null) { SND.fin = true; sfx.play('finish', MIX.finish); } // 완주
      if (RFIT.on && !RFIT.done && race.rule !== 'surv') { RFIT.done = true; fitAfter(RFIT.level, race.rankOf(player), race.racers.length); } // (v0.124) 다음 판 AI 실력 맞춤
      finishT += dt;
      if (finishT > AFTER.finish) afterDone(); // 3인칭으로 빠져서 내 차를 보다가 → 관전 (다 끝났으면 결과)
    }
    if (screen === 'watch') watchTick(dt);
    if (race && !race.over && ['race', 'finish', 'watch'].includes(screen)) endTick(dt);
    if (screen === 'score') scoreTick(rdt);
    if (race && ['race', 'finish', 'watch', 'score'].includes(screen)) partyTick(rdt);
    { const back = (c, t) => (['race', 'free'].includes(screen) && c.vAlong < -2 && !c.out ? t + dt : 0); wrongT = back(player, wrongT); wrongT2 = isSplit() && p2car ? back(p2car, wrongT2) : 0; } // 코스 반대 방향 (맵 밖에선 안 셈) (v0.216 2P도 — 1P 쪽에만 '역주행'이 떴음)
    offTick(dt); strayTick();
    stuckTick(0, player, input, dt); if (isSplit() && p2car) stuckTick(1, p2car, input2, dt); // (v0.158)
    if (TUT.on) tutTick(rdt, now); // (v0.075)
    if (['race', 'free'].includes(screen)) {
      jumpCheck(player); if (isSplit() && p2car) jumpCheck(p2car); // (v0.074)
      slomoCheck(player, hitMax); if (isSplit() && p2car) slomoCheck(p2car, hitMax2);
    }
  } else acc = 0;

  onlineTick(dt);
  // 출발 신호 (v0.035: 출발선 위 3D 문): 1초마다 빨간 불 한 줄씩, 다 꺼지면 출발 (숫자는 없음)
  world.spotGantry(tutSpot(), rdt); // (v0.160)
  world.setStartLights(TEST.lights ?? (screen === 'grid' ? Math.max(0, Math.min(5, Math.floor(lightsT) + 1)) : TUT.on ? TUT.lamps : 0));
  const alpha = driving() && !paused ? acc / STEP : 1;
  botViews.length = 0;
  if (race) for (const c of others) botViews.push(jolt(viewOf(c, alpha), c, dt * (c.slowK ?? 1)));
  const meView = jolt(viewOf(player, alpha), player, dt * (player.slowK ?? 1));
  if (race && REC.list && ['grid', 'race', 'finish', 'watch'].includes(screen)) { // (v0.057 리플레이: 신호부터 끝날 때까지, 레이스 시간으로)
    const vs = REC.vs || (REC.vs = []); // (v0.059 매 프레임 새 배열 없이)
    for (let k = 0; k < REC.list.length; k++) { const c = REC.list[k]; vs[k] = c === player ? meView : botViews[others.indexOf(c)] || null; }
    vs.length = REC.list.length;
    REC.sample(screen === 'grid' ? lightsT - ST.out : race.time, vs);
  }
  const rp = replayTick(rdt); overTick(rp ? rdt * rp.speed : driving() && !paused ? dt * RW.k : 0, race ? allCars : SOLO_CAR, rp);
  // 가드레일 뚫고 맵 밖: 복귀 직전 0.6초 어두워지고, 복귀 뒤 0.4초 밝아짐
  { const o = !!ownCam(player); if (o !== OWN.on[0]) { OWN.on[0] = o; if (!isSplit()) fadeV = Math.max(fadeV, 0.85); } } // (v0.160 조종하는 사람에게 갔다 올 때 화면을 잠깐 어둡게)
  fadeV = Math.max(0, fadeV - dt / 0.4, (!isSplit() && player.out && player.out.fade) || 0, /* (v0.191 2인용에선 1P가 떨어져도 2P 반쪽까지 까매지지 않게) */ PK.live ? 1 - Math.min(1, PK.stage.light) : 0); // (v0.170 PK: 탈것을 바꿀 때 잠깐 어둡게) // (v0.038 복귀 때는 차가 구르기를 마친 뒤라 늘 3초가 아님 · v0.160 길 밖에서 시작하는 '복귀' 배우기에서도 걷힘)
  if (fadeV !== fadeShown) { $('fade').style.opacity = fadeV.toFixed(3); fadeShown = fadeV; }
  const offroad = offRoad(player);
  if (player.boost.n !== (VIB.bn ?? player.boost.n)) buzz([35]); // (v0.048) 부스트 켜질 때 폰 진동
  VIB.bn = player.boost.n;
  feel(now, offroad, hitMax);
  phoneHud(now);
  if (!PK.live && !PD.on) sounds(now, rdt, offroad, hitMax);
  // 카메라 (늘 3인칭): 관전 중이면 그 차 뒤, 우승 발표·리플레이면 그 차 둘레, 아니면 내 차 뒤
  const wo = winOrbit(), orb = wo && { orbit: { t: wo.t, cam: wo.cam } }; // (v0.055 점수 발표가 끝나면 우승 차 둘레를 돎)
  const wk = wo ? wo.wk : WATCH.car && ['watch', 'finish'].includes(screen) ? others.indexOf(WATCH.car) : -1;
  const splitNow = isSplit() && driving(); cutWire(UCUT.slot[0] || UCUT.slot[1] ? cutFilm : null); // (v0.248)
  // (v0.175) 일시정지 판이나 끊긴 폰을 기다리는 동안은 움직이는 게 없음 → 몇 장만 그리고 쉼 (창 크기가 바뀌면 다시 그림)
  REST.n = paused && ['grid', 'race', 'free'].includes(screen) && !fadeV && REST.w === window.innerWidth && REST.h === window.innerHeight ? REST.n + 1 : 0; REST.w = window.innerWidth; REST.h = window.innerHeight;
  const rest = REST.n > 12 && !TEST.manual, still = covered() || rest; if (still !== COV.on) { COV.on = still; if (!still && !REST.was) world.post.snap(); } REST.was = rest; // (v0.170 정지 그림이 다 덮는 동안은 3D를 쉼)
  if (still) { /* */ } else if (PK.live) world.update(PK.tick(rdt), rdt, botViews, { kmh: 0, hit: 0, driving: false, rdt }, { pick: PK.stage }); // (v0.098 탈것 고르기 무대)
  else if (PD.on) podiumTick(rdt); // (v0.115 시상대)
  else if (rp && !splitNow) { // (v0.057) 점수 항목 리플레이: 기록한 모습으로 모든 차를 그리고, 그 항목 1등 차 둘레를 천천히 돎
    const ov = others.map((c, i) => rp.views[REC.list.indexOf(c)] || botViews[i]), f = rp.views[rp.k], fk = others.indexOf(REC.list[rp.k]);
    const dash = { kmh: Math.hypot(f.u, f.v) * 3.6, hit: 0, driving: true, hb: f.hb, boost: f.boost, rdt };
    const o = { orbit: { t: rp.ct, cam: rp.cam } };
    if (fk >= 0) world.update(f, rdt * rp.speed, ov, dash, { ...o, watch: fk, me: rp.views[0] });
    else world.update(f, rdt * rp.speed, ov, dash, o);
  } else if (splitNow) { /* (v0.042 2인용: 화면 둘은 아래 그림 단계에서 차례로) */ } else if (wk >= 0) {
    const c = wo ? wo.car : WATCH.car;
    world.update(botViews[wk], dt * RW.k, botViews,
      { kmh: c.kmh, hit: 0, driving: !paused, hb: botViews[wk].hb, boost: botViews[wk].boost }, { watch: wk, me: meView, dc: dt, ...orb }); // (v0.080 관전도 3인칭: 그 차 뒤에서)
  } else {
    world.update(meView, dt * RW.k, botViews, { kmh: player.kmh, hit: hitMax, driving: driving() && !paused, hb: player.hb, boost: player.boost.on || (player.ultF > 1 && !player.rush), leap: !!(player.th && player.th.ph === 0), gl: player.glitch, rdt },
      orb || (screen === 'lobby' ? LOBBY_CAM : { crash: crashCam(player), jump: jumpCam(player), own: ownCam(player), start: gridCam(), ghost: ghostView(meView), dc: dt })); // (v0.080 1인칭 뺌: 메뉴 뒤 배경도 3인칭)
  }
  world.setTime(PK.live ? PK.stage.tod : PD.on ? PD.s.tod : timeOfDay());
  navT -= dt;
  const navOthers = (fc) => (!race && GH.gv ? [{ x: GH.gv.x, y: GH.gv.y, color: '#bfe2ff' }] : race ? allCars.filter((c) => c !== fc && !c.gone).map((c) => ({ x: c.x, y: c.y, color: uiColor(c.meta.lv) })) : []);
  if (splitNow) { if (!rest) splitRender(dt, realMs, meView); }
  else {
    const mm = mmWant(); // (v0.070) 화면 미니맵
    if (navT <= 0 && mm) {
      const fc = focusCar(); // 관전 중이면 보는 차가 화살표
      world.navTop = TOUCH; cornerShow(world.drawNav(fc, navOthers(fc), navGone(fc)));
      mmCopy('mmap');
      navT = 1 / 20;
    }
    if (!mm) cornerShow(null);
    mmShow('mmap', mm); mmShow('mmap2', false);
    if (!still) world.render(dt * RW.k, realMs);
    tagTick(rdt, botViews, !still && !rp && !wo);
  }
  hitMax = 0; hitMax2 = 0;
  hudT -= rdt;
  if (hudT <= 0) { hud(); hudT = 1 / 20; }
  ultHud(rdt);
  if (tipTimer > 0 && (tipTimer -= rdt) <= 0) $('tip').classList.add('off');
  reactTick(rdt); stageTick(rdt); // (v0.051 반응 판)
}

// 부품 알림 (v0.040 사용자 요청 "부서지면 부위에 따라 어디 부서졌다 잠깐 말해주면서 패널티 알려주게"): 내 차만, 3.5초, 많아야 3개
const NOTE = { life: 3.5, max: 3 };
// 중요한 것부터 (한 번에 여러 개가 떨어지면 바퀴·윙 같은 달리기에 큰 것을 보여 주고 나머지는 '그 밖에 N곳'으로)
const NOTE_RANK = { wheel_fl: 9, wheel_fr: 9, wheel_rl: 9, wheel_rr: 9, wing: 8, splitter: 8, diffuser: 6, bumperF: 5, bumperR: 4, hood: 4, door_l: 4, door_r: 4, trunk: 3, skirt_l: 2, skirt_r: 2, mirror_l: 2, mirror_r: 2, head_l: 1, head_r: 1, tail_l: 0, tail_r: 0 };
function noteTick(d = player.dmg, box = $('notes')) {
  const list = d.notes;
  if (!list.length) return;
  const batch = list.splice(0);
  if (!['race', 'free', 'grid'].includes(screen) || paused) return;
  const items = [];
  for (const n of batch) {
    if (n.hp) { items.push({ rank: 7, title: ko`내구도 ${n.hp}% 밑`, what: ko`${d.simple ? ko('힘') : ko('엔진 힘')} −${Math.round((1 - d.power) * 100)}%, 공기 저항 +${Math.round((d.dragK - 1) * 100)}%`, warn: true }); continue; }
    const info = PART_INFO[n.part], what = info && info.what[n.st === DMG_OFF ? 1 : 0];
    if (!what || (d.kind === 'bike' && !BIKE_PART[n.part])) continue;
    items.push({ rank: (NOTE_RANK[n.part] ?? 1) + (n.st === DMG_OFF ? 0.5 : 0), title: `${d.kind === 'bike' ? BIKE_PART[n.part] : info.name} ${n.st !== DMG_OFF ? ko('덜렁거림') : d.kind === 'bike' && info.wheel ? ko('찌그러짐') : ko('떨어짐')}`, what, warn: n.st !== DMG_OFF });
  }
  if (!items.length) return;
  items.sort((a, b) => b.rank - a.rank);
  const shown = items.slice(0, NOTE.max), rest = items.length - shown.length;
  if (rest > 0) shown[shown.length - 1] = { ...shown[shown.length - 1], what: ko`${shown[shown.length - 1].what}, 그 밖에 ${rest}곳` };
  for (const it of shown.reverse()) {
    const el = document.createElement('div');
    el.className = it.warn ? 'note warn' : 'note';
    el.innerHTML = '<b></b><span></span>';
    el.firstChild.textContent = it.title; el.lastChild.textContent = it.what;
    box.appendChild(el);
    while (box.children.length > NOTE.max) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, NOTE.life * 1000);
  }
}

const HUDD = { t: 0, deg: 0, pts: 0 }; // 드리프트 각 표시 (손 떼고도 0.6초 남김) · (v0.047) 지금 드리프트 점수
const Q1 = (sel) => document.querySelector(sel); // 1P 계기 (2인용 2P는 #rb2 안에서 찾음: H2.q)
// 드리프트 판 (v0.039 각 · v0.047 점수 · v0.063 사용자 요청 "UI 더 화려하게" — 드리프트 표시): 지금 드리프트가 받을 평가(점수 + 깔끔함, v0.060)를
//   칩으로 보여 주고, 아래 막대는 다음 단계까지 간 정도 (v0.235 점수 + 미끄러지며 돈 굽이),
//   평가가 올라가면 칩이 튀며 번쩍, 각이 클수록 숫자가 더 빛남, 끝나면 남는 0.6초 동안 받은 평가 (BAD는 빨강)
const DRIFT_RANK = { GOOD: 1, GREAT: 2, PERFECT: 3 };
function drawDrift(q, c, H) {
  const hbOn = c.remote ? (c.inGas || 0) > 0.5 && (c.inBrk || 0) > 0.5 : !!c.hb;
  const sp = Math.hypot(c.u, c.v), beta = sp > 5 && !c.out ? Math.abs(Math.atan2(c.v, Math.abs(c.u))) * 57.3 : 0;
  const showD = (hbOn || (c.driftT || 0) > 0 || (c.remote && beta > 15)) && beta > 8;
  const nowT = performance.now() / 1000, dtH = Math.min(0.2, nowT - (H.at || nowT)); H.at = nowT;
  H.t = showD ? 0.6 : Math.max(0, H.t - dtH);
  if (showD) H.deg = beta;
  const box = q('#drift');
  box.hidden = H.t <= 0;
  q('#hbLamp').hidden = !hbOn || H.t > 0; // (v0.110 누르고 있는데 아직 안 미끄러질 때만 — 미끄러지면 각 판이 대신)
  if (H.t <= 0) { H.pts = H.raw = 0; H.lv = -1; H.rate = null; H.n = c.stats && c.stats.rated ? c.stats.rated.n : 0; return; }
  q('#driftDeg').textContent = `${Math.round(H.deg)}°`;
  const st = (race ? !race.over : screen === 'free') ? c.stats : null, dc = st ? st.cur : null; // (v0.047) 지금 드리프트 점수 · (v0.060) 자유 주행도
  let rate = H.rate;
  if (dc) { H.raw = driftGrow(dc); H.lv = driftLevel(dc); H.pts = Math.min(SCORE.drift.max, Math.round(dc.pts)); rate = driftRate(dc); }
  else if (st && st.rated && st.rated.n !== H.n) { H.n = st.rated.n; rate = st.rated.rate; } // 막 끝남: 받은 평가 (BAD 포함)
  if (rate !== H.rate) {
    if (dc && (DRIFT_RANK[rate] || 0) > (DRIFT_RANK[H.rate] || 0)) { box.classList.remove('tup'); void box.offsetWidth; box.classList.add('tup'); }
    H.rate = rate;
    box.dataset.rate = rate ? rate.toLowerCase() : '';
    q('#driftTier').textContent = rate ? (rate === 'GREAT' || rate === 'PERFECT' ? `${rate} ×${SCORE.drift.rate.mult[rate]}` : rate) : '';
  }
  q('#driftPts').textContent = H.pts > 0 ? `+${H.pts}` : '';
  const x = H.raw || 0, lv = ['', 'good', 'great', 'perfect'][(H.lv ?? -1) + 1]; // (v0.235 막대 = 다음 단계까지: 점수와 돈 굽이 중 모자란 쪽)
  const bar = q('#driftBar');
  bar.firstElementChild.style.width = `${(x * 100).toFixed(1)}%`;
  if (bar.dataset.lv !== lv) bar.dataset.lv = lv;
  box.style.setProperty('--a', Math.min(1, Math.max(0, (H.deg - 8) / 42)).toFixed(2));
}
// 드리프트 평가 (v0.060 사용자 요청 "드리프트 하는 거에 따라 bad·great·perfect 뜨게"): 차의 stats.rated가 바뀌면 띄움 (2인용은 반쪽마다)
//   색은 F1 중계 기록 색 — PERFECT 보라(가장 빠름) · GREAT 초록(개인 최고) · GOOD 노랑 · BAD 빨강
const DR_T = { show: 1.45, perfect: 1.9, bad: 1.25, count: 0.42 }; // 떠 있는 초 · 점수 올라가는 초
const DR = { at: 0, 1: { st: null, n: 0, t: 0, a: 0, r: null }, 2: { st: null, n: 0, t: 0, a: 0, r: null } };
function rateTick(k, c, dt) {
  const el = $(k === 1 ? 'dRate' : 'dRate2'), s = DR[k];
  if (!el) return;
  // (v0.162 오토바이 공중 회전) 다 돌고 내려앉으면 '백플립' + 찬 게이지 (레이스 점수엔 안 들어감)
  //   (v0.163 여러 바퀴) 공중에서 가속을 다시 눌러 한 바퀴 더 돌기로 하면 ×2·×3, 욕심내다 덜 돌고 내리면 BAD
  const bk = c && c.kind === 'bike' && !c.remote, fl = bk ? c.flips || 0 : 0, tp = bk ? c.flipTaps || 0 : 0, ms = bk ? c.flipMiss || 0 : 0;
  if (s.fc !== c) { s.fc = c; s.fl = fl; s.tp = tp; s.ms = ms; } else if (fl > s.fl || tp > s.tp || ms > s.ms) {
    const ok = fl > s.fl, miss = !ok && ms > s.ms, n = ok ? c.flipLast || 1 : c.flipG || 2; s.fl = fl; s.tp = tp; s.ms = ms;
    s.r = null; s.a = 0; s.t = ok ? DR_T.show : miss ? DR_T.bad : 0.7; el.className = miss ? 'drate bad' : `drate great flip${ok ? '' : ' more'}`; el.style.setProperty('--life', `${s.t}s`);
    el.querySelector('b').textContent = ok ? ['BACKFLIP', 'DOUBLE FLIP', 'TRIPLE FLIP'][n - 1] : miss ? 'BAD' : `×${n}`; el.querySelector('em').textContent = ok ? `+${Math.round(BIKE.flip.g[n - 1] * 100)}` : ''; el.querySelector('i').textContent = ok ? ko('게이지') : miss ? ko('덜 돌았어요') : ko('한 바퀴 더');
    el.hidden = false; void el.offsetWidth; el.classList.add('pop'); if (!miss) sfx.play('drift-rate', MIX.rate * (ok ? 1 : 0.6), ok ? 1.0 + 0.12 * n : 1.2 + 0.12 * n, isSplit() ? (k === 1 ? -0.55 : 0.55) : 0);
  }
  const st = c && c.stats, r = st ? st.rated : null;
  if (st !== s.st) { s.st = st; s.n = r ? r.n : 0; if (s.r || s.t <= 0) { s.t = 0; el.hidden = true; } return; } // 새 레이스·다른 차 보기: 지난 건 안 띄움
  if (r && r.n !== s.n) {
    s.n = r.n; s.r = r; s.a = 0;
    s.t = r.rate === 'PERFECT' ? DR_T.perfect : r.rate === 'BAD' ? DR_T.bad : DR_T.show;
    el.className = `drate ${r.rate.toLowerCase()}`;
    el.style.setProperty('--life', `${s.t}s`);
    el.querySelector('b').textContent = r.rate;
    el.querySelector('i').textContent = r.rate === 'BAD' ? ko('부딪힘') : r.rate === 'GOOD' ? '' : `×${SCORE.drift.rate.mult[r.rate]}`;
    el.hidden = false; void el.offsetWidth; el.classList.add('pop');
    if (r.rate !== 'BAD') sfx.play('drift-rate', MIX.rate * (r.rate === 'PERFECT' ? 1.15 : r.rate === 'GREAT' ? 1 : 0.85), r.rate === 'PERFECT' ? 1.18 : r.rate === 'GREAT' ? 1.06 : 0.94, isSplit() ? (k === 1 ? -0.55 : 0.55) : 0); // (v0.086 평가 뜰 때 — 높을수록 높고 밝게)
  }
  if (s.t <= 0) return;
  s.t -= dt; s.a += dt;
  if (!s.r) { if (s.t <= 0) el.hidden = true; return; } // (공중 회전 글)
  const pts = Math.min(SCORE.drift.max, Math.round(s.r.pts)), x = Math.min(1, s.a / DR_T.count);
  el.querySelector('em').textContent = s.r.rate === 'BAD' ? ko('0점') : `+${Math.round(pts * (1 - (1 - x) ** 3))}`;
  if (s.t <= 0) el.hidden = true;
}
function rateHide() { for (const k of [1, 2]) { DR[k].t = 0; const el = $(k === 1 ? 'dRate' : 'dRate2'); if (el && !el.hidden) el.hidden = true; } }
function hud() {
  noteTick();
  const nowR = performance.now() / 1000, dtR = Math.min(0.2, nowR - (DR.at || nowR)); DR.at = nowR;
  if (isSplit() && p2car && $('notes2')) { noteTick(p2car.dmg, $('notes2')); hud2(); rateTick(2, driving() ? p2car : null, dtR); }
  for (const [el, t] of [[$('wrong'), wrongT], [$('wrong2'), wrongT2]]) if (el) { el.hidden = t < 1; el.classList.toggle('small', t >= 2.5); } // (v0.053 사용자 요청 "역주행 한번 크게 뜬 다음에 작게, 화면 덜 가리게": 1.5초 크게 → 위로 작게)
  if (!driving()) { rateHide(); return; }
  rateTick(1, focusCar(), dtR);
  drawDamage();
  const fc = focusCar(); // 관전 중이면 보는 차 계기
  $('speed').textContent = Math.round(fc.kmh * (fc.slowK ?? 1)); // (필살기 '잔상'으로 느려진 동안은 실제로 나아가는 빠르기)
  if (!drawHorse($('meter'), $('gear'), $('hoofs'), fc)) drawGear($('gear'), fc, fc.rpm > fc.p.shiftUpRpm);
  const x = rpmOf(fc);
  $('rpm').firstElementChild.style.width = `${(x * 100).toFixed(1)}%`;
  $('rpm').classList.toggle('red', rpmHot(fc));
  drawBoost($('bst'), fc); // (v0.048)
  rideMiss(player, 0); if (isSplit()) rideMiss(p2car, 1);
  // 사이드 불·드리프트 각 (v0.039): 사이드를 당기면 빨간 불, 드리프트 중 옆으로 8° 넘게 미끄러지면 각도
  drawDrift(Q1, fc, HUDD);
  // 페달 (v0.032 중계 화면처럼 가속·브레이크 막대)
  const gasOn = fc !== player ? fc.inGas || 0 : ['race', 'free'].includes(screen) && !playerDone() ? input.gas : 0;
  const brkOn = fc !== player ? fc.inBrk || 0 : input.brake;
  $('thr').firstElementChild.style.height = `${gasOn * 100}%`;
  $('brk').firstElementChild.style.height = `${brkOn * 100}%`;
  if (race) {
    $('rank').textContent = race.rankOf(player);
    $('rankOf').textContent = `/${race.racers.length}`;
    $('lap').textContent = race.lapOf(player);
    $('lapOf').textContent = `/${race.laps}`;
    { // 마지막 바퀴는 노랗게
      const el = $('lapBox'), last = race.laps > 1 && race.lapOf(player) >= race.laps && !race.racer(player).done;
      if (last !== el.classList.contains('last')) { el.classList.toggle('last', last); $('lapT').textContent = last ? ko('마지막 바퀴') : ko('바퀴'); }
    }
    drawTower(TW, $('tRows'), screen === 'watch' && WATCH.car ? WATCH.car : player);
    if (screen === 'watch') drawWatch();
  } else {
    $('lapNow').textContent = lapClock.on ? fmt2(lapClock.t) : '-';
    $('lapBest').textContent = lapClock.best ? fmt2(lapClock.best) : '-';
  }
  const tNow = performance.now();
  if (SOLO.on && tNow - SV.rt >= 1000) { SV.rate = Math.round((SV.n * 1000) / (tNow - SV.rt)); SV.n = 0; SV.rt = tNow; }
  { // (v0.170) 폰이 늦게 반응할 때만 한 줄 — 전엔 지연·fps·센서까지 늘 적혀 있었음
    const L = paused ? null : [P1.link, P2.link].find((q) => q && q.rtt > 160), el = $('conn'); if (!L) CN.at = 0; else if (!CN.at) CN.at = tNow;
    const bad = !!L && tNow - CN.at > 1500, t = !bad ? '' : L.relay ? ko('폰이 멀리 돌아서 연결됐어요. 폰에서 늦게 반응하는 중을 눌러 보세요') : ko('폰이 늦게 반응하는 중이에요');
    if (el.textContent !== t) { el.textContent = t; el.classList.toggle('bad', bad); }
  }
  if (screen === 'finish') drawResults();
  if (screen === 'finish' || screen === 'watch') sendUiSoon();
  drawEndCd(); drawElim($('elim'), player); drawElim($('elim2'), isSplit() ? p2car : null);
}

// 2P 계기 (v0.042): 1P 속도판·손상 판·알림·부서짐 판을 복사해 오른쪽 반에
const H2 = { dz: { ver: -1, hp: 100, dmg: null }, hd: { t: 0, deg: 0, at: 0 }, q: null };
function p2Hud() {
  if ($('rb2')) return;
  const rb2 = $('rb').cloneNode(true); rb2.id = 'rb2'; $('rb').after(rb2);
  const n2 = $('notes').cloneNode(false); n2.id = 'notes2'; $('notes').after(n2);
  const r2 = $('retire').cloneNode(true); r2.id = 'retire2'; r2.hidden = true; $('retire').after(r2);
  const o2 = $('own').cloneNode(true); o2.id = 'own2'; o2.hidden = true; $('own').after(o2);
  const w2 = $('wrong').cloneNode(true); w2.id = 'wrong2'; w2.hidden = true; $('wrong').after(w2);
  H2.q = (sel) => rb2.querySelector(sel);
  H2.zones = [...rb2.querySelectorAll('.d-z')]; H2.parts = [...rb2.querySelectorAll('[data-p]')];
}
function hud2() {
  const c = p2car, q = H2.q;
  if (!c || !q) return;
  q('#speed').textContent = Math.round(c.kmh * (c.slowK ?? 1));
  if (!drawHorse(q('#meter'), q('#gear'), q('#hoofs'), c)) drawGear(q('#gear'), c, c.rpm > c.p.shiftUpRpm);
  q('#rpm').firstElementChild.style.width = `${(rpmOf(c) * 100).toFixed(1)}%`;
  q('#rpm').classList.toggle('red', rpmHot(c));
  drawBoost(q('#bst'), c);
  drawDrift(q, c, H2.hd); // (v0.063) 1P와 같은 드리프트 판 (점수·평가도)
  const live = ['race', 'grid'].includes(screen) && !p2Done();
  q('#thr').firstElementChild.style.height = `${(live ? input2.gas : 0) * 100}%`;
  q('#brk').firstElementChild.style.height = `${(live ? input2.brake : 0) * 100}%`;
  // 손상 판
  const d = c.dmg, dz = H2.dz;
  $('retire2').hidden = !(d.dead && screen === 'race' && !c.canContinue && !c.volt); // (v0.188 2P 8비트는 컨티뉴인데 '리타이어' 판이 뜨던 것)
  if (d.dead) drawDown($('retire2'), c);
  drawOwn($('own2'), c);
  dmgShape(q('#dmgBox'), q('#dmgSide'), d, c.kind, c);
  if (d !== dz.dmg) { dz.dmg = d; dz.ver = -1; dz.hp = d.hp; }
  if (d.ver !== dz.ver) {
    dz.ver = d.ver;
    const lvl = (z) => (z < 4 ? 0 : z < 12 ? 1 : z < 24 ? 2 : 3);
    for (const el of H2.zones) el.setAttribute('class', `d-z z${lvl(d.zone[+el.dataset.z])}`);
    for (const el of H2.parts) el.classList.toggle('gone', d.parts[PART[el.dataset.p]] === OFF);
    q('#dEngine').setAttribute('class', `d-engine z${d.hp > 75 ? 0 : d.hp > 50 ? 1 : d.hp > 25 ? 2 : 3}${d.dead ? ' dead' : ''}`);
    q('#dmgPct').textContent = d.dead ? 0 : Math.max(1, Math.ceil(d.hp));
    q('#dmgLabel').textContent = d.dead ? (d.simple ? ko('쓰러짐') : c.canContinue ? ko('컨티뉴') : ko('리타이어')) : ko('내구도');
    const box = q('#dmgBox');
    box.classList.toggle('low', d.hp < 30);
    if (dz.hp - d.hp >= 3) { box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit'); }
    dz.hp = d.hp;
  }
  if (race) { drawTower(TW2, $('tRows2'), c); $('p2Rank').textContent = race.rankOf(c); $('p2Of').textContent = `/${race.racers.length}`; $('p2Lap').textContent = race.lapOf(c); $('p2LapOf').textContent = `/${race.laps}`;
    const el = $('p2LapBox'), last = race.laps > 1 && race.lapOf(c) >= race.laps && !race.racer(c).done; if (last !== el.classList.contains('last')) { el.classList.toggle('last', last); el.lastElementChild.textContent = last ? ko('마지막 바퀴') : ko('바퀴'); } } // (v0.221 2P도 마지막 바퀴를 노랗게)
}

// 부스트 게이지 (v0.048): 남은 양 · 쓰는 중 · 새로 켤 만큼 없음 (온라인 남의 차를 관전하면 숨김 — 게이지는 그 기기에만)
// 기어 (v0.062): 바뀌면 숫자가 올림은 아래에서·내림은 위에서 튀어 들어오며 번쩍, 변속점을 넘으면 기어 판이 파랗게 깜빡
const GEAR_N = (g) => (g === 'R' ? -1 : g === 'N' ? 0 : +g || 0);
function drawGear(el, c, lim) {
  const g = c.gearLabel, b = el.firstElementChild;
  el.classList.toggle('lim', lim);
  if (el._car !== c) { el._car = c; el._g = g; b.textContent = g; el.classList.remove('up', 'dn'); return; } // 다른 차를 보게 됨: 튀지 않고 바로
  if (el._g === g) return;
  const up = GEAR_N(g) > GEAR_N(el._g);
  el._g = g; b.textContent = g;
  el.classList.remove('up', 'dn'); void el.offsetWidth; el.classList.add(up ? 'up' : 'dn');
}
// 말 속도판 (v0.096 사용자 결정 "UI도 약간 탈 것이랑 어울리게"): 기어 자리 = 걸음, 회전수 자리 = 땅을 딛는 발굽 넷 (왼앞·오른앞·왼뒤·오른뒤), 게이지 = 점프 세 번
const shifts = () => manual() && !player.legs, gears2 = () => manual() && !(p2car || {}).legs;
const HOOF_AT = ['fl', 'fr', 'hl', 'hr'];
// (v0.133) 마라토너 속도판: 기어 자리 = 걸음, 회전수 줄 = 러너스 하이 (다 차면 파랗게 빛남)
const rpmOf = (c) => (c.kind === 'runner' ? c.high || 0 : Math.min(1, c.rpm / c.p.redline)), rpmHot = (c) => (c.kind === 'runner' ? (c.high || 0) > 0.995 : c.rpm > c.p.shiftUpRpm);
function drawHorse(meter, gear, hoofs, c) {
  const rn = c.kind === 'runner';
  if (meter._rn !== rn) { meter._rn = rn; meter.classList.toggle('runner', rn); gear._car = null; gear._w = ''; gear.classList.remove('lim', 'up', 'dn', 'long'); }
  if (rn) {
    const k = c.kmh, w = c.dmg.dead || c.down ? ko('쓰러짐') : c.swap ? ko('뺏김') : c.riding ? ko('얻어탐') : c.air ? ko('점프') : k < 1.5 ? ko('서기') : k < 9 ? ko('걷기') : (c.high || 0) > 0.995 ? ko('하이!') : k < 60 ? ko('뛰기') : ko('전력');
    if (gear._w !== w) { const was = gear._w; gear._w = w; gear.firstElementChild.textContent = w; gear.classList.toggle('long', w.length > 2); gear.classList.remove('up'); if (was) { void gear.offsetWidth; gear.classList.add('up'); } }
    if (meter._hs) { meter._hs = false; meter.classList.remove('horse'); }
    return true;
  }
  const on = c.kind === 'horse';
  if (meter._hs !== on) { meter._hs = on; meter.classList.toggle('horse', on); gear._car = null; gear._w = ''; gear.classList.remove('lim', 'up', 'dn'); }
  if (!on) return false;
  const k = c.kmh, w = c.dmg.dead || c.down ? ko('쓰러짐') : c.air ? ko('점프') : k < 1.5 ? ko('서기') : k < 9 ? ko('걷기') : k < 36 ? ko('뛰기') : ko('질주');
  if (gear._w !== w) { const was = gear._w; gear._w = w; gear.firstElementChild.textContent = w; gear.classList.toggle('long', w.length > 2); gear.classList.remove('up'); if (was) { void gear.offsetWidth; gear.classList.add('up'); } }
  const g = c === player ? world.meOut : world.opponents[others.indexOf(c)], M = g && g.horse ? g.motion : null;
  HOOF_AT.forEach((n, i) => { const d = !!M && !c.down && !c.air && (M.on[n] || k < 1.5); const el = hoofs.children[i]; if (el._d !== d) { el._d = d; el.classList.toggle('dn', d); } });
  return true;
}
// (v0.081) 폰 한 대 버튼 판의 '부스트' 단추: 클래식이면 '로봇 팔'
function boostLabel() { const t = player.swap && !player.swap.thief ? ko('뺏김') : skillLabel(player); for (const b of document.querySelectorAll('#soloBtnPad [data-b="boost"]')) b.textContent = t; } // (v0.150 자리 뺏기 중 · v0.155 뺏은 동안엔 그 탈것 능력 이름)
function boostName(k) { return k === 'sled' ? ko('날기') : k === 'runner' ? ko('뺏기') : k === 'rc' ? ko('거대화') : k === 'classic' ? ko('로봇 팔') : k === 'horse' ? ko('점프') : k === 'bike' ? ko('윌리') : k === 'bit' ? ko('글리치') : ko('부스트'); } // (v0.095 말은 점프)
// (v0.133) 얻어 탈 차가 없으면 알림 · (v0.150) 뺏을 탈것이 없으면
const JM = { ride: [0, 0] };
function rideMiss(c, k) { if ((c.rideMiss || 0) !== JM.ride[k]) { JM.ride[k] = c.rideMiss || 0; if (c.kind === 'runner' && screen === 'race') showTip(ko`${k ? '2P ' : ''}가까이에 뺏을 탈것이 없어요. 더 붙어서 누르세요`, 1.8); } }
const skillLabel = (c) => (c.kind === 'classic' && c.robotOn ? ko('던지기') : boostName(c.kind)); // (v0.247 클래식은 로봇인 동안 같은 단추로 앞차를 던짐)
function drawBoost(el, c) {
  const B = c.boost, show = !!B && !c.remote;
  if (el.hidden === show) el.hidden = !show;
  if (!show) return;
  const cls = c.kind === 'rc' || c.kind === 'runner', on = B.on || c.big || c.sky > 0.02 || c.glitch || !!(c.arm && c.arm.r < 0); // (cls: 가득 차야 쓰는 능력 · v0.245 클래식은 '로봇 팔' — 절반)
  const nm = skillLabel(c); if (el._nm !== nm) { el._nm = nm; el.querySelector('span').textContent = nm; if (c === player) boostLabel(); }
  if (el._cls !== c.kind) { el._cls = c.kind; el.classList.toggle('robot', c.kind === 'classic'); el.classList.toggle('jump', c.kind === 'horse'); el.classList.toggle('radio', c.kind === 'runner'); el.classList.toggle('big', c.kind === 'rc'); el.classList.toggle('sky', c.kind === 'sled'); el.classList.toggle('ride', c.kind === 'runner'); el.classList.toggle('bit', c.kind === 'bit'); }
  // (v0.061) 10칸: 칸이 찰 때마다 번쩍 · 켜는 순간 번쩍 · 가득이면 빛남 · 쓰는 동안 속도판도
  const S = el._s || (el._s = { car: null, g: 0, on: false, n: -1, kick: 0, fill: el.querySelector('b'), seg: el.querySelector('u'), num: el.querySelector('em'), m: el.parentElement });
  const g = B.g, now = performance.now();
  if (S.car !== c) { S.car = c; S.g = g; S.on = on; S.full = g >= 0.995; } // 다른 차를 보게 됨: 번쩍 없이
  S.fill.style.width = `${(g * 100).toFixed(1)}%`;
  const pct = Math.round(g * 100);
  const cells = c.kind === 'horse' ? Math.round(1 / HORSE.cost) : 10, num = cells < 10 ? Math.floor(g * cells + 1e-6) : pct; // (v0.096 말: 세 칸, 숫자 = 남은 점프)
  if (num !== S.n) { S.n = num; S.num.textContent = num; }
  const k = Math.floor(g * cells + 1e-6);
  if (!on && k > Math.floor(S.g * cells + 1e-6) && k >= 1) { S.seg.style.left = `${((k - 1) * 100) / cells}%`; S.seg.style.width = cells < 10 ? `${100 / cells}%` : ''; S.seg.classList.remove('bs-go'); void S.seg.offsetWidth; S.seg.classList.add('bs-go'); } // ('go'는 단추 이름이라 안 씀)
  if (on && !S.on) { el.classList.remove('kick'); void el.offsetWidth; el.classList.add('kick'); S.kick = now; }
  else if (S.kick && now - S.kick > 380) { el.classList.remove('kick'); S.kick = 0; }
  // (v0.093 사용자 "가속이나 변신 같은 거 꽉 차면 이펙트 같은 걸로 알려주기" → '게이지가 번쩍이며 빛남' + '소리·폰 진동') 가득 차는 순간
  const full = !on && g >= 0.995;
  if (full && !S.full && S.g < 0.995 && S.g > 0 && ['race', 'free'].includes(screen)) {
    el.classList.remove('filled'); S.m.classList.remove('filled'); void el.offsetWidth; el.classList.add('filled'); S.m.classList.add('filled'); S.fillAt = now;
    if (c === player || c === p2car) sfx.play('boost-full', MIX.boostFull, cls ? 0.86 : 1, isSplit() ? (c === player ? -0.55 : 0.55) : 0); // (변신은 조금 낮게)
    if (c === player) buzz([45, 60, 45, 60, 120]);
  } else if (S.fillAt && now - S.fillAt > 1300) { el.classList.remove('filled'); S.m.classList.remove('filled'); S.fillAt = 0; }
  S.full = full;
  S.g = g; S.on = on;
  el.classList.toggle('on', on);
  el.classList.toggle('full', !on && g >= 0.995);
  el.classList.toggle('low', !on && (cls ? g < 0.995 : c.kind === 'horse' ? g < HORSE.cost : c.kind === 'sled' ? g < SLED.start : c.kind === 'bit' ? g < BIT.cost : c.kind === 'classic' ? g < ARM.cost : g <= BOOST.min));
  S.m.classList.toggle('boost', on);
  if (c === player && SOLO.on && !isSplit()) { const p = $('soloBtnPad'), low = el.classList.contains('low'), v = g.toFixed(3); if (p._g !== v) { p._g = v; p.style.setProperty('--bst', v); } p.classList.toggle('low', low); p.classList.toggle('full', !on && g >= 0.995); } // (v0.170 버튼 운전: 부스트 단추 둘레 고리가 게이지)
}

// 차 손상 판 (v0.034): 부위 8곳 색 (멀쩡 → 노랑 → 주황 → 빨강), 떨어진 바퀴·미러·윙은 점선, 엔진(가운데)은 남은 내구도 색 + %
// (v0.162) 자동차(스포츠카·클래식)는 위에서 본 부위별 그림, 나머지는 옆모습(마라토너는 앞모습) 한 덩어리 — 색은 남은 내구도
const SIDE_ART = new Set(['bike', 'horse', 'sled', 'rc', 'runner']);
// (v0.163) 8비트: 실제로 남은 네모 그림 (지금 그려지는 모습에서 바로)
const bitBody = (c) => { const g = c === player ? world.meOut : world.opponents && world.opponents[others.indexOf(c)]; return g && g.bit ? g : null; };
function dmgShape(box, art, d, kind, c) {
  const bt = kind === 'bit' ? bitBody(c) : null; if (box.classList.contains('bit') !== !!bt) box.classList.toggle('bit', !!bt); if (bt) drawBitCar(box.querySelector('canvas'), bt, d.dead);
  const k = SIDE_ART.has(kind) ? kind : '', z = String(d.hp > 75 ? 0 : d.hp > 50 ? 1 : d.hp > 25 ? 2 : 3);
  if (box.dataset.k !== k) {
    box.dataset.k = k; box.classList.toggle('side', !!k); box.classList.toggle('horse', !!d.simple); box.classList.toggle('runner', k === 'runner'); // (horse·runner는 판 색)
    art.setAttribute('viewBox', k === 'runner' ? '28 0 44 70' : '0 0 100 70'); for (const p of art.children) p.style.display = p.dataset.k === k ? '' : 'none';
  }
  if (box.dataset.z !== z) box.dataset.z = z;
  if (box.classList.contains('dead') !== !!d.dead) box.classList.toggle('dead', !!d.dead);
}
const DZ = { ver: -1, hp: 100, zones: [...document.querySelectorAll('#dmgCar .d-z')], parts: [...document.querySelectorAll('#dmgCar [data-p]')] };
function drawDamage() {
  const d = focusCar().dmg; // 관전 중이면 보는 차
  const dead = d.dead && ['race', 'free', 'watch'].includes(screen);
  // (v0.049) 부서짐 판은 폭발이 보이게 1.2초 뒤에 (진짜 시간) · (v0.110) 새 차가 나올 때까지 남은 초
  if (!dead) DZ.deadAt = 0; else if (!DZ.deadAt || DZ.deadDmg !== d) { DZ.deadAt = performance.now(); DZ.deadDmg = d; }
  $('retire').hidden = !(dead && performance.now() - DZ.deadAt > 1200 && !focusCar().canContinue && !focusCar().volt); // (volt: 제 배터리를 터뜨린 RC카는 폭발을 다 본 뒤에)
  if (dead) drawDown($('retire'), focusCar());
  drawOwn($('own'), player);
  dmgShape($('dmgBox'), $('dmgSide'), d, focusCar().kind, focusCar());
  { // (v0.163) 8비트를 타면(보면) 화면도 도트로 · 컨티뉴 판 · 글리치 때 판이 어긋남. 2인용은 둘 다 8비트일 때만
    const f = focusCar(), on = f.kind === 'bit' && ['grid', 'race', 'free', 'finish', 'watch'].includes(screen) && (!isSplit() || (p2car && p2car.kind === 'bit')); bitUi(on);
    const ct = on && !isSplit() && d.dead && f.canContinue && !f.remote && ['race', 'free'].includes(screen), el = $('bitCont'); if (el.hidden === ct) el.hidden = !ct; if (ct) { const n = Math.ceil((f.deadT / BIT.wait) * 5); for (let i = 0; i < 5; i++) el.children[1].children[i].className = i < n ? 'on' : ''; }
    if (on && f.glitch !== !!DZ.gl) { DZ.gl = f.glitch; if (f.glitch) { document.body.classList.remove('bitgl'); void document.body.offsetWidth; document.body.classList.add('bitgl'); DZ.glOff = performance.now() + 420; } } if (DZ.glOff && performance.now() > DZ.glOff) { DZ.glOff = 0; document.body.classList.remove('bitgl'); }
  }
  if (d !== DZ.dmg) { DZ.dmg = d; DZ.ver = -1; DZ.hp = d.hp; } // 다른 차로 바뀜: 처음부터 다시 그림
  if (d.ver === DZ.ver) return;
  DZ.ver = d.ver;
  const lvl = (z) => (z < 4 ? 0 : z < 12 ? 1 : z < 24 ? 2 : 3);
  for (const el of DZ.zones) el.setAttribute('class', `d-z z${lvl(d.zone[+el.dataset.z])}`);
  for (const el of DZ.parts) el.classList.toggle('gone', d.parts[PART[el.dataset.p]] === OFF);
  const e = $('dEngine');
  e.setAttribute('class', `d-engine z${d.hp > 75 ? 0 : d.hp > 50 ? 1 : d.hp > 25 ? 2 : 3}${d.dead ? ' dead' : ''}`);
  $('dmgPct').textContent = d.dead ? 0 : Math.max(1, Math.ceil(d.hp));
  $('dmgLabel').textContent = d.dead ? (d.simple ? ko('쓰러짐') : focusCar().canContinue ? ko('컨티뉴') : ko('리타이어')) : ko('내구도');
  const box = $('dmgBox');
  box.classList.toggle('low', d.hp < 30);
  if (DZ.hp - d.hp >= 3) { box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit'); } // 크게 닳으면 판이 번쩍
  DZ.hp = d.hp;
}

// (v0.160) 조종하는 사람이 치임: 다시 조종할 때까지 남은 초
function drawOwn(el, c) {
  const on = !!ownCam(c); if (el.hidden === on) el.hidden = !on;
  if (!on) return;
  const i = el.querySelector('i'), s = String(Math.max(1, Math.ceil(c.ownT))), b = el.querySelector('b'); if (c.ownBy && b.textContent !== c.ownBy) b.textContent = c.ownBy;
  if (i.textContent !== s) { i.textContent = s; i.classList.remove('tick'); void i.offsetWidth; i.classList.add('tick'); }
}
// (v0.110) 부서짐 판 글: 제목 + 남은 초 (온라인 남의 차를 관전할 땐 남은 초를 모름)
function drawDown(el, c) {
  const n = Math.max(1, Math.ceil(RESPAWN.t - c.deadT)), hs = c.dmg.simple, out = !!race && race.racer(c).out !== null, t = out ? ko('탈락') : hs ? ko('쓰러짐') : ko('리타이어'), s = c.remote || out ? '' : String(n);
  const b = el.querySelector('b'), i = el.querySelector('i'), p = el.querySelector('span');
  if (b.textContent !== t) { b.textContent = t; p.textContent = hs ? ko('초 뒤 다시 일어나요') : ko('초 뒤 새 차로 나와요'); }
  if (i.textContent !== s) { i.textContent = s; i.classList.remove('tick'); void i.offsetWidth; i.classList.add('tick'); }
  p.hidden = !s;
}

const fmt = (t) => clock(t, 1), fmt2 = (t) => clock(t, 2); // (fmt2: 랩 시간 0.01초)
// 차 이름·번호·색 (결과·순위표): 내 차 = LIVERIES 0번, AI = 1번부터
const who = (car) => ({ name: car.meta.name, num: car.meta.lv.number, color: uiColor(car.meta.lv), gone: !!car.gone });

// 앞차와 시간 차 (v0.032 중계 순위표): 차마다 10m 지날 때마다 시각을 적어 두고, 내가 지금 있는 자리를 앞차가 언제 지났는지로 셈
const GAP = { step: 10, log: new Map() };
function gapLog() {
  if (!race) return;
  for (const r of race.racers) {
    let g = GAP.log.get(r);
    if (!g) GAP.log.set(r, (g = { t: new Float64Array(Math.ceil(((race.laps + 1) * track.length + 100) / GAP.step)), last: -1 }));
    const b = Math.floor((race.progress(r) + 60) / GAP.step);
    if (b >= g.t.length) continue;
    while (g.last < b) g.t[++g.last] = race.time;
  }
}
function gapTo(r, ahead) {
  if (r.finish !== null && ahead.finish !== null) return r.finish - ahead.finish;
  const g = GAP.log.get(ahead), b = Math.floor((race.progress(r) + 60) / GAP.step);
  if (!g || b < 0 || b > g.last) return null;
  return Math.max(0, race.time - g.t[b]);
}

// 순위표: 순위·팀 색·이름·번호·앞차와 차이 (선두는 '선두', 완주하면 '완주')
// 달리는 화면 (v0.080부터 늘 3인칭 — 미니맵을 보일 화면 고르기에 씀)
const tpView = () => ['grid', 'race', 'free', 'finish', 'watch', 'score'].includes(screen);
// 3인칭 미니맵 (v0.070 사용자 요청 "3인칭 미니맵 추가" — 사용자 결정: 운전석 내비와 같은 그림, PC 왼쪽 아래 · 폰 오른쪽 위):
//   내 차를 모는 동안만 (관전·사고 슬로모션·리플레이·점수 발표 땐 숨김). 그림은 world.navCanvas를 그대로 베낌
const mmWant = () => tpView() && ['grid', 'race', 'free'].includes(screen) && !playerDone() && !SMS[0].car && !jumpOn(player);
function mmCopy(id) { const c = $(id), g = c._g || (c._g = c.getContext('2d')); g.clearRect(0, 0, c.width, c.height); g.drawImage(world.navCanvas, 0, 0, c.width, c.height); }
// 가운데 위: 다음 커브 방향과 남은 거리 (v0.170 — 예전엔 미니맵 안에 있었음). 급커브는 노랑 · (v0.210) 출발하고 나서 — 신호등을 가렸음
const CO = { on: null, t: '' };
function cornerShow(nc) {
  const el = $('corner'), on = !!nc && ['race', 'free'].includes(screen) && !TUT.on; if (el.hidden === on) el.hidden = !on;
  if (!on) return;
  const far = nc.dist >= 995, t = far ? (nc.dist / 1000).toFixed(1) : String(Math.max(10, Math.round(nc.dist / 10) * 10)), k = `${nc.dir > 0 ? 'l' : 'r'}${nc.hairpin ? ' hp' : ''}`;
  if (CO.t !== t) { CO.t = t; el.children[1].textContent = t; el.children[2].textContent = far ? 'km' : 'm'; }
  if (CO.on !== k) { CO.on = k; el.className = k; }
}
function mmShow(id, on) {
  const el = $(id);
  if (el.hidden === !on) return;
  el.hidden = !on;
  if (id === 'mmap') document.body.classList.toggle('mmOn', on);
}

// ---------- 관전 (v0.036) ----------
const playerDone = () => !!race && race.racer(player).done;
// 볼 수 있는 차: 아직 달리는 차 (완주·나감 빼고), 순위 순
function watchList() {
  if (!race) return [];
  return race.standings().filter((r) => r.car !== player && !r.done && !r.car.gone).map((r) => r.car);
}
// 지금 화면(계기·소리·손상 판)이 따르는 차
// (v0.239 사용자가 고른 6번) 온라인: 사람이 모는 친구 차 위에 이름. 글자만, 가려지거나 멀면 안 보임
const TAGS = new NameTags($('names')), TAGL = [];
function tagTick(dt, V, on) {
  if (!on || !race || !race.online || race.over || !['grid', 'race', 'finish', 'watch'].includes(screen)) { TAGS.clear(); return; }
  const fc = focusCar(), M = world.camera.matrixWorld.elements, L = track.length; TAGL.length = 0; // (카메라는 차에 달려 있어서 position이 아니라 세상 자리 M으로)
  others.forEach((c, k) => { if (!c.remote || c.meta.id[0] !== 'p' || c.gone || c.quit || c === fc || !V[k]) return; const v = V[k]; TAGL.push({ id: c.meta.id, name: c.meta.name, x: v.x, y: v.y, z: v.z, top: tagTop(c), c }); });
  const busy = !$('react').hidden; // (출발 반응 글이 떠 있는 동안 화면 가운데는 비워 둠)
  TAGS.update(TAGL, world.camera, dt, (e, t) => { if (busy && Math.abs(t.x - 50) < 15) return true; let ds = e.c.trackS - fc.trackS; ds -= Math.round(ds / L) * L; return tagHidden(track, M[12], -M[14], M[13], e, Math.abs(ds)); });
}
const focusCar = () => (WATCH.car && ['watch', 'finish'].includes(screen) ? WATCH.car : player);
// 완주하고 3인칭으로 잠깐 본 뒤: 달리는 차가 있으면 관전, 없으면 결과
function afterDone() {
  if (watchList().length) watchStart();
  else watchResults();
}
function watchStart() {
  if (isSplit()) return; // (v0.042 2인용은 관전 없음)
  const list = watchList();
  if (!list.length) return;
  if (!list.includes(WATCH.car)) WATCH.car = list[0]; // 맨 앞에서 달리는 차부터
  WATCH.t = 0;
  show('watch');
  drawWatch();
}
function watchStep(d) {
  const list = watchList();
  if (!list.length) return;
  const i = list.indexOf(WATCH.car);
  WATCH.car = list[(i < 0 ? 0 : i + d + list.length) % list.length];
  WATCH.t = 0;
  drawWatch();
  sendUi();
}
// (v0.113 사용자 "게임 왜 이렇게 끝나? 리플레이도 안 보이고 마지막 순위도 없는데?") 결과 보기 = 바로 점수 발표로 (아직 달리던 AI는 지금 차례 그대로).
//   아직 달리는 사람이 있거나(온라인) 방장이 아니면 기다리는 판
const canEnd = () => !!race && !race.over && !(race.online && onlineNet.role === 'guest') && race.racers.every((r) => !humanCar(r.car) || r.done || r.car.quit);
function watchResults() { if (canEnd()) raceOver(); else { show('finish'); drawResults(); } }
// 보던 차가 끝나면 잠깐 뒤 다음 차로, 다 끝나면 결과
function watchTick(dt) {
  const list = watchList();
  if (!list.length) { WATCH.t += dt; if (WATCH.t > AFTER.next) watchResults(); return; }
  if (list.includes(WATCH.car)) { WATCH.t = 0; return; }
  WATCH.t += dt;
  if (WATCH.t > AFTER.next || !WATCH.car) { WATCH.car = list[0]; WATCH.t = 0; drawWatch(); sendUi(); }
}
function drawWatch() {
  const c = WATCH.car;
  if (!c || !race) return;
  const w = who(c), left = watchList().length;
  $('wName').textContent = w.name;
  $('wName').style.setProperty('--c', w.color);
  $('wPos').textContent = ko`${race.rankOf(c)}위`;
  $('wPrev').disabled = $('wNext').disabled = left < 2;
}
// 결과·관전 화면에선 폰에 자주 알려 줌 (달리는 차 수·순위가 바뀌니) — 0.5초에 한 번
let uiSoonT = 0;
function sendUiSoon() { const t = performance.now(); if (t - uiSoonT > 500) { uiSoonT = t; sendUi(); } }

// 순위표 (v0.065 사용자 요청 "UI 더 화려하게" — 순위표·알림): 줄은 그대로 두고 자리만 미끄러지듯 바뀜 (예전엔 줄을 새로 그림),
//   순위가 오르면 초록 ▲·내리면 빨강 ▼ + 줄이 번쩍 (2.5초), 레이스 전체에서 가장 빠른 바퀴를 새로 세우면 그 줄 시간 칸이 보라 (F1 중계처럼, 3초)
const TW = { rows: new Map(), best: Infinity }, TW2 = { rows: new Map(), best: Infinity }; // TW2: 2인용 오른쪽 반 (v0.215)
const TW_T = { arrow: 2.5, fl: 3 };
function towerReset() { for (const [T, id] of [[TW, 'tRows'], [TW2, 'tRows2']]) { T.rows.clear(); T.best = Infinity; $(id).innerHTML = ''; } }
const twSet = (R, key, el, v) => { if (R.txt[key] !== v) { R.txt[key] = v; el.textContent = v; } };
// (v0.170) 왼쪽 위에는 내 순위 크게, 줄은 넷 다 (v0.214 사용자 결정 "1" — 예전엔 앞뒤 셋만 두려다 넷이 나와서 맨 윗줄이 화면 끝에 붙었음). 차이는 나(관전이면 보는 차)와의 시간
function drawTower(T, ol, fc) {
  const st = race.standings(), now = performance.now() / 1000;
  let mi = Math.max(0, st.findIndex((r) => r.car === fc)); if (st[mi].out !== null) mi = 0; const meR = st[mi]; // (v0.217 2인용 서바이벌에서 탈락한 사람 쪽: 멈춘 내 차가 아니라 1등과의 차이 — '2:21.9'처럼 끝없이 늘었음)
  for (const r of st) if (r.best !== null && r.best < T.best - 1e-6) { T.best = r.best; const R = T.rows.get(r.car); if (R && r.finish === null) { R.flT = now; R.flTime = r.best; } }
  const seen = new Set();
  st.forEach((r, k) => {
    seen.add(r.car);
    let R = T.rows.get(r.car);
    if (!R) {
      const li = document.createElement('li');
      li.className = 'tRow';
      li.innerHTML = '<span class="tPos"></span><span class="tCol"></span><span class="tName"></span><span class="tNum"></span><span class="tGap"></span>';
      ol.appendChild(li);
      const c = li.children;
      R = { li, pos: c[0], col: c[1], name: c[2], num: c[3], gap: c[4], k: -1, arrT: 0, flT: -9, flTime: 0, txt: {} };
      T.rows.set(r.car, R);
    }
    const li = R.li, w = who(r.car), gap = k === mi ? null : k < mi ? gapTo(meR, r) : gapTo(r, meR), ret = (r.car.dmg.dead && r.finish === null && !r.car.canContinue) || r.out !== null, fl = now - R.flT < TW_T.fl; // (v0.110 ret: 부서져서 새 차를 기다리는 중)
    const right = w.gone ? ko('나감') : r.out !== null ? ko('탈락') : ret ? (r.car.legs ? ko('쓰러짐') : ko('리타이어')) : fl ? fmt(R.flTime) : r.finish !== null ? ko('완주') : gap === null ? '' : gap < 60 ? gap.toFixed(1) : fmt(gap);
    twSet(R, 'pos', R.pos, String(k + 1)); twSet(R, 'name', R.name, w.name); twSet(R, 'num', R.num, String(w.num)); twSet(R, 'gap', R.gap, right);
    if (R.txt.c !== w.color) { R.txt.c = w.color; R.col.style.setProperty('--c', w.color); }
    li.classList.toggle('me', r.car === fc); li.classList.toggle('txt', !!(w.gone || r.out !== null || ret || (r.finish !== null && !fl))); // (v0.188 영어일 때도 '완주·탈락' 글은 글 모양으로 — 예전엔 한글만 알아봄)
    li.classList.toggle('ret', ret);
    li.classList.toggle('watched', screen === 'watch' && r.car === WATCH.car);
    li.classList.toggle('fl', fl);
    if (R.k !== k) {
      if (R.k >= 0 && !ret && !w.gone) { li.classList.remove('gain', 'lose'); void li.offsetWidth; li.classList.add(k < R.k ? 'gain' : 'lose'); R.arrT = now; }
      R.k = k; li.style.setProperty('--k', k);
    }
    if (R.arrT && now - R.arrT > TW_T.arrow) { li.classList.remove('gain', 'lose'); R.arrT = 0; }
  });
  for (const [car, R] of T.rows) if (!seen.has(car)) { R.li.remove(); T.rows.delete(car); }
  if (T.n !== st.length) { T.n = st.length; ol.style.setProperty('--n', st.length); }
}

function drawResults() {
  const st = race.standings();
  const rows = st.map((r, k) => {
    const w = who(r.car), me = r.car === player;
    const time = w.gone && r.finish === null ? ko('나감') : r.out !== null ? ko`탈락 ${fmt(r.out)}` : r.finish === null ? ko('달리는 중') : k === 0 ? fmt(r.finish) : `+${(r.finish - st[0].finish).toFixed(1)}`;
    return `<tr class="${me || (isSplit() && r.car === p2car) ? 'me' : ''}"><td class="rPos">${k + 1}</td><td class="rCol"><i style="--c:${w.color}"></i></td><td class="rName">${w.name}<small>${w.num}</small></td><td class="rTime">${time}</td></tr>`;
  });
  $('results').innerHTML = rows.join('');
  // (v0.113) 아직 끝이 아니라는 걸 알려 줌: 몇 초 뒤 발표 · 기다리기 싫으면 '바로 발표 보기'
  const left = race.endAt === null ? null : Math.max(0, Math.ceil(race.endAt - race.time));
  $('finNote').textContent = left === null ? ko('다른 차를 기다리는 중이에요. 다 들어오면 점수를 발표해요') : ko`${left}초 뒤에 점수를 발표해요`;
  $('finGoBtn').hidden = !canEnd();
  if (isSplit()) { // (v0.042 2인용) 둘 다 보여 줌, 관전은 없음
    $('finishTitle').textContent = ko`1P ${race.rankOf(player)}위, 2P ${race.rankOf(p2car)}위`;
    $('finWatchBtn').hidden = true;
    return;
  }
  $('finishTitle').textContent = race.racer(player).out !== null ? ko`${race.rankOf(player)}위로 탈락` : ko`${race.rankOf(player)}위로 완주`;
  $('finWatchBtn').hidden = watchList().length === 0; // 아직 달리는 차가 있으면 다시 관전
}

// ---------- 점수 합산 (v0.047) ----------
// 사용자 결정: 순위가 가장 큰 항목 (v0.207 점수는 반으로) · 맨 처음 차가 들어오면 15초 안에 들어와야 함 · 항목마다 모두 같은 빠르기로 올라가다 낮은 사람부터 멈춤 · 합계 1등이 우승
// 임의로 정한 것: 사람이 다 들어오면 남은 AI도 늦어도 15초 · 다 들어오면 2.5초 뒤 합산 (마지막 차가 들어오는 걸 보게)
// ---------- 리플레이 (v0.057 사용자 요청 "점수 종목에 따라 리플레이 — 드리프트 점수 때 그 사람 드리프트, 빠른 출발 때 빠르게 출발한 것") ----------
// 레이스 동안 모든 차 모습을 적어 두고(REC), 점수 발표 때 항목마다 그 항목 1등 장면을 느리게 다시 보여 줌 (js/replay.js REPLAY), 장면이 짧으면 다시 처음부터
const REC = new Recorder();
const RPL = { on: null, views: [], dm: [], cp: {} };
function replayStart(cat) {
  const R = cat ? replayFor(cat, SC.res, REC, cat.show === 'quick') : null, k = R ? REC.list.findIndex((c) => c.meta && c.meta.id === R.id) : -1;
  RPL.on = R && k >= 0 ? { ...R, k, t: R.a, ct: 0, cam: { look: 0.8, ...clearCam(R, (t) => REC.pose(k, t, RPL.cp), track), shift: boardShift() } } : null;
  RPL.dm = []; // (v0.058 장면이 바뀌면 부서짐도 처음부터)
  const tag = $('rpTag');
  if (tag) tag.hidden = !RPL.on;
}
// (v0.112) 왼쪽 순위판에 안 가리게 리플레이 차를 남은 자리 가운데로: 화면 가운데에서 오른쪽으로 얼마나 (반 화면 = 1)
function boardShift() {
  const el = $('score'), c = el.querySelector('.sc-card');
  return el.classList.contains('rp') && c ? Math.min(0.4, (c.offsetLeft + c.offsetWidth) / Math.max(1, el.offsetWidth)) : 0;
}
// 매 화면 프레임: 리플레이 시각을 넘기고 모든 차 모습을 만듦 → { views, k, ct, cam, speed } 또는 없음
function replayTick(rdt) {
  const R = RPL.on;
  if (!R || screen !== 'score' || SC.done) return null;
  R.t += rdt * R.speed; R.ct += rdt;
  if (R.t > Math.min(R.b + 2.6 * R.speed, REC.to)) R.t = R.a; // (v0.176 장면이 끝나도 다음으로 넘어갈 때까지 이어서 — 예전엔 처음으로 튀었음)
  for (let k = 0; k < REC.list.length; k++) {
    const c = REC.list[k], v = (RPL.views[k] = REC.pose(k, R.t, RPL.views[k] || {}));
    if (!v) return null;
    v.wc = null; v.jR = v.jP = 0; v.ownS = c.ownS; v.dmg = null;
    seen(c, v);
    // (v0.058 사용자 요청 "리플레이 속 차는 그 순간 모습으로") 적어 둔 부서짐을 그 시각까지 다시 해서 그때 모습으로 — 되감기면(장면이 처음으로) 새로
    let s = RPL.dm[k];
    const back = !s || R.t < s.t;
    if (back) s = RPL.dm[k] = { d: new Damage(), i: 0, t: -1e9 };
    const evs = REC.evs[k] || [];
    while (s.i < evs.length && evs[s.i][0] <= R.t) s.d.apply(evs[s.i++][1]);
    if (back) s.d.fx.length = 0; // (지나간 일은 불꽃·조각 없이 — 장면 속에서 생기는 것만)
    s.t = R.t;
  }
  // (v0.221) 부서짐은 탈것을 따라감: 자리를 뺏은 동안은 뺏은 탈것의 것을 (예전엔 리플레이에서만 뺏은 차가 멀쩡해졌음)
  for (let k = 0; k < REC.list.length; k++) { const v = RPL.views[k], o = v.sw > 0 ? Math.round(v.sw) - 1 : k; if (o !== k && RPL.views[o]) { v.dmg = RPL.dm[o].d; RPL.views[o].dmg = RPL.dm[k].d; } }
  for (let k = 0; k < REC.list.length; k++) { const v = RPL.views[k]; v.dmg = v.dmg || RPL.dm[k].d; v.dmg.setHp(v.hp); }
  return { views: RPL.views, k: R.k, ct: R.ct, cam: R.cam, speed: R.speed };
}

// ---------- 축하 (v0.055 사용자 요청 "결승선 폭죽·꽃가루, 우승 차 둘레 카메라, 점수 발표 반짝임" — 세기 '중간') ----------
// 결승선: 마지막 바퀴에서 결승선까지 lead초 남으면 꽃가루·폭죽 (결승선을 지날 때 하늘에 떠 있게) — 첫 차는 크게
// 우승 발표: 곧바로 우승 차 둘레에서 폭죽, orbit초 뒤 점수 카드가 왼쪽 아래로 작아지고 카메라가 우승 차 둘레를 돎, 그동안 ring초마다 폭죽
const PARTY_T = { lead: 1.1, orbit: 2.4, ring: 0.85 };
const CEL = { pre: new Set(), first: false, t: -1, ringT: 0, delay: 2.4 };
// (v0.086) 폭죽 소리 n발 (조금씩 늦게, 크기·높이 조금씩 다르게)
function fireworkSound(n) {
  for (let i = 0; i < n; i++) setTimeout(() => sfx.play('firework', MIX.firework * (0.75 + Math.random() * 0.4), 0.88 + Math.random() * 0.25, Math.random() * 1.2 - 0.6), i * (180 + Math.random() * 260));
}
function partyReset() { CEL.pre.clear(); CEL.first = false; CEL.t = -1; CEL.ringT = 0; $('score').classList.remove('done'); }
function winCar() {
  if (!SC.res || !SC.res.winner) return null;
  return [player, ...others].find((c) => c.meta && c.meta.id === SC.res.winner) || null;
}
function partyTick(dt) {
  const L = track.length * race.laps;
  for (const r of race.racers) {
    if (CEL.pre.has(r) || r.car.gone || r.out !== null) continue;
    const left = L - race.progress(r), v = Math.max(5, (r.car.kmh || 0) / 3.6);
    if (race.rule === 'surv' ? r.finish !== null : (r.finish !== null || (r.cross >= race.laps && left >= 0 && left < v * PARTY_T.lead))) { // (v0.193 서바이벌은 진짜 우승한 차만 — 한 바퀴 앞선 차에 불꽃이 터지던 것)
      CEL.pre.add(r);
      world.celebrate('line', { win: !CEL.first });
      fireworkSound(!CEL.first ? 3 : 1); // (v0.086)
      CEL.first = true;
    }
  }
  if (CEL.t < 0 || screen !== 'score') return;
  CEL.t += dt;
  if (PD.on) { // (v0.115) 시상대 뒤 바다 위로 폭죽
    if ((CEL.ringT -= dt) <= 0) { CEL.ringT = PARTY_T.ring * (0.7 + Math.random() * 0.6); world.celebrate('ring', { v: PD.s.mid, spread: 0.75 }); fireworkSound(1); }
    return;
  }
  const wc = winCar();
  if (!wc) return;
  if (CEL.t >= CEL.delay && !$('score').classList.contains('rp')) $('score').classList.add('done'); // (v0.112 리플레이가 있으면 왼쪽 판 그대로)
  if ((CEL.ringT -= dt) <= 0) { CEL.ringT = PARTY_T.ring * (0.7 + Math.random() * 0.6); const v = wc === player ? viewOf(player, 1) : botViews[others.indexOf(wc)]; if (v) { world.celebrate('ring', { v }); fireworkSound(1); } }
}
// 우승 둘레 카메라를 쓸 때: { car, wk (others 번호, 내 차면 −1), t }
function winOrbit() {
  if (screen !== 'score' || CEL.t < CEL.delay || PD.on) return null;
  const c = winCar();
  if (!c) return null;
  return { car: c, wk: c === player ? -1 : others.indexOf(c), t: CEL.t - CEL.delay, cam: { shift: SC.shift || 0 } };
}

// ---------- 시상대 (v0.115 사용자 결정 '3D 시상대', js/pick/podium.js) ----------
const PD = { s: null, get on() { return !!(this.s && this.s.on); } };
// 왼쪽 순위판을 뺀 빈자리 (화면에 대한 비율)
function podiumFrame() {
  const el = $('score'), c = el.querySelector('.sc-card'), x = (c.offsetLeft + c.offsetWidth) / Math.max(1, el.offsetWidth) + 0.012;
  return { x, y: 0.07, w: Math.max(0.3, 0.985 - x), h: 0.75 }; // (아래는 단추 줄)
}
function podiumOpen() {
  if (!$('score').classList.contains('rp')) return; // (2인용은 화면이 둘이라 없음)
  const cars = [player, ...others], list = SC.res.rows.slice().sort((a, b) => a.rank - b.rank).map((r) => {
    const c = cars.find((o) => o.meta.id === r.id);
    return c && { k: c === player ? -1 : others.indexOf(c), kind: c.kind, lv: c.meta.lv, name: scName(r), title: r.title };
  }).filter(Boolean).slice(0, 3);
  if (!list.length) return;
  if (!PD.s) PD.s = new Podium(world, MAP.id);
  PD.s.open(list, others.length, podiumFrame());
  fadeV = 1; // (장면이 바뀌니 어둠에서 떠오름)
}
addEventListener('resize', () => { if (PD.on) PD.s.frame = podiumFrame(); });
const STILL = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
function podiumTick(rdt) {
  const S = PD.s, f = S.tick(rdt, STILL.matches), me = f.me, rev = me && player.kind === 'sport';
  world.update(f.car, rdt, f.others, { kmh: 0, hit: 0, driving: false, rdt }, { pick: S, watch: f.watch, me });
  const G = { 'boost-start': MIX.boost, transform: MIX.transform, 'horse-neigh': MIX.neigh, 'horse-step': MIX.hoof, 'horse-step-b': MIX.hoof, 'robot-step': MIX.step, 'exhaust-pop': MIX.pop * 0.6, 'rc-on': MIX.rcOn, 'rc-zap': MIX.zap * 0.5, 'bells-up': MIX.bellsUp, 'arm-fire': MIX.armFire, 'arm-grab': MIX.armGrab, 'arm-back': MIX.armBack };
  for (const e of [...S.sounds.splice(0), ...world.wreck.sounds.splice(0)]) { const q = G[e.k] || MIX.bitFx[e.k]; if (q) sfx.play(e.k, q * e.gain * 0.8, e.rate); }
  sfx.update(rev ? { active: true, rpm: me.rpm, redline: 8200, throttle: me.inGas, kmh: 0, slip: 0, scrape: 0, offroad: 0, startT: 99, engineOff: false, boost: me.boost, horse: false } : { active: false });
}

const SC = { res: null, plan: null, i: -1, ph: '', t: 0, cur: {}, rate: 0, done: false, max: 1, order: [], wait: null, doneT: 0, pos: {} };
// (v0.056 사용자 요청 "점수 합산 때 좀 더 멋지게 점수 올라가고 좀 천천히": 예전 intro 0.4·count 1.3·countBig 2.2·settle 0.5·gap 0.35·final 0.9)
// (v0.064 사용자 요청 "너무 빠르게 슥슥 지나가서 보는 맛이 없음" — 사용자 결정 '2배 느리게': 예전 intro 0.75·count 2.3·countBig 3.6·settle 0.85·gap 0.5·final 1.5·ease 0.45, 가장 느린 빠르기 90점/초)
// (v0.069 사용자 요청 "마지막 점수 합산 템포 25%정도만 빠르게": 시간 ×0.8, 가장 느린 빠르기 ×1.25 — 예전 intro 1.2·count 4.6·countBig 7.2·settle 1.5·gap 0.8·final 2.6·ease 0.8·minRate 45·allDone 2.5)
const SC_T = { gap: 0.4, minRate: 56, allDone: 2, statsWait: 2.5,
  // (v0.176 사용자 "시간을 줄이고 없앨건 없애고") 항목마다: intro 이름 나오고 점수가 올라가기까지 · sum 올라가는 초 · settle 멈춘 뒤 · gap 다음 항목까지 · num·count 자막 숫자가 나오고 올라가는 초 · max 적어도 이만큼(또는 장면 한 번)은 봄
  // (v0.179 사용자 "리플레이가 너무 빠르고") 다 조금씩 느리게: 제대로 보는 장면 4.2 → 6초, 짧은 장면 1.5 → 2.5초 (전체 28초 → 50초쯤, v0.175는 90초)
  full: { intro: 1.0, sum: 2.3, settle: 1.3, gap: 0.4, num: 0.4, count: 0.9, max: 6.0 }, quick: { intro: 0.6, sum: 0.9, settle: 0.6, gap: 0.2, num: 0.25, count: 0.5, max: 2.5 },
  rest: { intro: 0.5, sum: 1.1, settle: 0.9, gap: 0.3, num: 0.25, count: 0.5, max: 0 }, big: { intro: 1.1, sum: 2.9, settle: 1.8, gap: 0.4, num: 0.4, count: 0.9, max: 6.5 } };
const scT = (c) => (c && c.big ? SC_T.big : (c && SC_T[c.show]) || SC_T.full);
// 예전 값(v0.175까지): intro .96 · count 3.68 · settle 1.2 · gap .64 — 항목 이름 → 올라감(가장 큰 게 이 초, 처음 ease초는 점점 빨라짐) → 멈춘 뒤 → 다음까지 (순위는 countBig·final)
function scoreReset() {
  SC.res = SC.plan = SC.wait = null; SC.i = -1; SC.ph = ''; SC.done = false; SC.doneT = 0;
  $('score').classList.remove('rp', 'fin'); document.body.classList.remove('rpcine'); callHide(true); $('rpTag').hidden = true; // (v0.064)
  $('scRows').innerHTML = ''; $('scBtns').hidden = true; $('scWait').hidden = true; $('endCd').hidden = true;
}
// (v0.060) 자유 주행: 드리프트 평가만 보려고 기록 (점수 합산은 없음) — 부서져 끝났다가 고쳐지면 새로
const FREE_ST = { t: 0 };
function freeStats(dt) {
  const st = player.stats;
  if (!st || st.done) { player.stats = new CarStats(); FREE_ST.t = 0; }
  player.stats.update(dt, player, (FREE_ST.t += dt), track);
}
// 물리 스텝마다: 이 기기가 모는 차의 기록 (완주하면 마무리)
function statsTick(dt) {
  for (const c of allCars) {
    if (c.remote || !c.stats) continue;
    const r = race.racer(c);
    if (r.done) c.stats.finish();
    else if (screen !== 'grid') c.stats.update(dt, c, race.time, track); // (v0.073 track: 지름길)
  }
}
const humanCar = (c) => c === player || c.p2 || (race && race.online && c.meta && c.meta.id[0] === 'p');
// 끝나는 때: 맨 처음 차가 들어오면 15초 뒤 (사람이 다 끝나면 늦어도 15초 뒤), 다 들어오면 2.5초 뒤
function endTick(dt) {
  const R = race, guest = R.online && onlineNet.role === 'guest';
  if (!guest) {
    let at = R.endAt;
    if (R.rule === 'surv') { SC.doneT = R.allDone() ? SC.doneT + dt : 0; if (SC.doneT > SC_T.allDone) raceOver(); return; } // (서바이벌: 마지막 한 대가 남을 때까지)
    if (at === null && R.racers.some((r) => r.finish !== null)) at = R.time + SCORE.endWait;
    const humansDone = R.racers.every((r) => !humanCar(r.car) || r.finish !== null || r.car.quit);
    if (humansDone && (at === null || at > R.time + SCORE.endWait)) at = R.time + SCORE.endWait;
    if (at !== R.endAt) { R.endAt = at; if (R.online) onlineNet.broadcast({ t: 'endAt', left: at - R.time }); }
    SC.doneT = R.allDone() ? SC.doneT + dt : 0;
    if (SC.doneT > SC_T.allDone || (R.endAt !== null && R.time >= R.endAt)) raceOver();
  } else if (R.rule !== 'surv' && R.endAt === null && R.racers.some((r) => r.finish !== null)) R.endAt = R.time + SCORE.endWait; // (방장 알림 전 잠깐 · 서바이벌은 남은 시간 없음)
}
// 남은 시간 (화면 위 가운데): 맨 처음 차가 들어온 뒤부터
function drawEndCd() {
  const on = !!race && race.endAt !== null && !race.over && ['race', 'finish', 'watch'].includes(screen);
  const el = $('endCd');
  if (el.hidden === on) el.hidden = !on;
  if (!on) return;
  const left = Math.max(0, Math.ceil(race.endAt - race.time));
  $('endCdN').textContent = left;
  const running = !race.racer(player).done || !!(isSplit() && p2car && !race.racer(p2car).done); // (v0.193 2인용: 2P가 아직 달리면 2P도 '들어올 시간'·깜빡임)
  el.classList.toggle('hurry', running && left <= 5);
  $('endCdL').textContent = running ? ko('들어올 시간') : ko('남은 시간');
}
// 레이스 끝: 순위 굳히고 → (온라인이면 기록을 모아) 점수 → 발표. order: 온라인 친구가 방장에게 받은 최종 순위 (차 id)
function raceOver(order = null) {
  if (!race || race.over) return;
  const me = race.racer(player);
  race.over = true;
  race.final = order ? order.map((id) => race.racers.find((r) => r.car.meta.id === id)).filter(Boolean) : race.standings();
  for (const r of race.racers) if (!race.final.includes(r)) race.final.push(r); // (온라인: 방장 목록에 없는 차는 뒤에)
  for (const c of allCars) if (c.stats && !c.remote) c.stats.finish();
  if (!me.done) showTip(ko('시간 끝'), 2);
  if (!me.done && RFIT.on && !RFIT.done && race.rule !== 'surv') { RFIT.done = true; fitAfter(RFIT.level, race.final.indexOf(me) + 1, race.racers.length); } // (v0.193 사용자 "고쳐주고": 시간이 다 돼 완주 못 한 사람도 AI 맞춤 — 예전엔 완주한 사람만)
  WATCH.car = null;
  show('score');
  $('scTitle').textContent = ko('점수 합산');
  $('scHead').classList.remove('flag');
  $('scCat').textContent = ''; $('scDesc').textContent = ''; $('scStep').textContent = '';
  $('scNext').hidden = $('scSkip').hidden = true;
  $('scWait').hidden = false;
  if (!race.online) { startReveal(buildScores()); return; }
  if (onlineNet.role === 'host') {
    SC.wait = { got: {}, t: 0 };
    onlineNet.broadcast({ t: 'over', order: race.final.map((r) => r.car.meta.id) });
    onlineNet.racing = false; // (v0.188 끝나면 새 친구를 받음 — 예전엔 방장이 메뉴로 갈 때까지 '레이스 중이에요'로 막힘)
  } else onlineNet.toHost({ t: 'stats', s: myPack(player) });
}
// 내 기기가 모는 차 기록 + 가장 빠른 바퀴
const myPack = (c) => ({ ...c.stats.pack(), best: race.racer(c).best, bestAt: race.racer(c).bestAt ?? null });
// 점수 계산 (방장·오프라인): got = 온라인 친구들이 보낸 기록 { id: pack }
function buildScores(got = {}) {
  const entries = race.final.map((r, k) => {
    const c = r.car, mine = !c.remote, st = mine ? myPack(c) : got[c.meta.id] || null;
    return { id: c.meta.id, name: c.meta.name, num: c.meta.lv.number, color: uiColor(c.meta.lv), order: k + 1, finished: r.finish !== null,
      best: st ? st.best ?? null : null, stats: st, finT: r.finish, bestAt: st ? st.bestAt ?? r.bestAt ?? null : null };
  });
  const base = scoreRace(entries, race.laps * track.length);
  if (race.rule === 'gp') return gpScores(base, GP.tot);
  if (race.rule === 'surv') {
    const of = (f) => Object.fromEntries(race.racers.map((r) => [r.car.meta.id, f(r)]));
    return survScores(base, of((r) => Math.round(r.out ?? r.finish ?? (r.car.quit ? 0 : race.time))), of((r) => Math.max(0, r.cross - 1)));
  }
  return base;
}
// 방장: 친구 기록이 다 오면 (늦어도 2.5초) 점수를 내서 다들에게
function statsWaitTick(dt) {
  const W = SC.wait;
  if (!W) return;
  W.t += dt;
  const need = race.racers.filter((r) => r.car.remote && r.car.meta.id[0] === 'p' && !r.car.gone).map((r) => r.car.meta.id);
  if (need.every((id) => W.got[id]) || W.t > SC_T.statsWait) {
    SC.wait = null;
    const res = buildScores(W.got);
    onlineNet.broadcast({ t: 'score', res });
    startReveal(res);
  }
}
onlineNet.on('stats', (slot, st) => { if (SC.wait && st) SC.wait.got[`p${slot}`] = st; });
// 이 기기에서 보이는 이름 (나·1P·2P·P2·AI 1)
function scName(row) {
  const c = row.id === player.meta.id ? player : others.find((o) => o.meta.id === row.id);
  return c ? who(c).name : row.name;
}
function startReveal(res) {
  if (isSplit()) { race.split = false; splitMode(false); world.setPlayerKind(player.kind); fadeV = 1; } // (v0.213 사용자 "2P일 때 리플레이 나오게") 2인용은 점수 발표부터 한 화면으로 (예전엔 끝의 시상대만) · 두 화면이 하나로 바뀌니 어둠에서 떠오름
  SC.res = res; SC.plan = showPlan(revealPlan(res), res, REC); SC.i = -1; SC.ph = 'gap'; SC.t = SC_T.gap; SC.done = false; SC.pos = {};
  CEL.t = -1; $('score').classList.remove('done', 'fin');
  // (v0.112 사용자 요청 "리플레이랑 순위 동시에 나오기" — 사용자 결정 '왼쪽에 작게') 리플레이는 화면 가득(위아래 검은 띠), 순위판은 왼쪽에 작게 같이 떠서 점수가 올라감
  const rp = REC.n > 1;
  $('score').classList.toggle('rp', rp); document.body.classList.toggle('rpcine', rp);
  SC.cur = Object.fromEntries(res.rows.map((r) => [r.id, (res.base && res.base[r.id]) || 0]));
  if (race.rule === 'gp') GP.next = Object.fromEntries(res.rows.map((r) => [r.id, r.total]));
  $('scTitle').textContent = race.rule === 'gp' ? ko`그랑프리 ${GP.i + 1}/${GP.maps.length}, ${MAP.name}` : race.rule === 'surv' ? ko('서바이벌') : ko('점수 합산');
  SC.max = Math.max(1, ...res.rows.map((r) => r.total));
  SC.order = res.rows.slice().sort((a, b) => a.order - b.order).map((r) => r.id); // 처음엔 들어온 차례로
  $('scWait').hidden = true;
  $('scNext').hidden = $('scSkip').hidden = false;
  const mine = new Set([player.meta.id, p2car && p2car.meta.id]);
  $('scRows').innerHTML = res.rows.map((r) => `<li class="sc-row${mine.has(r.id) ? ' me' : ''}" data-id="${r.id}" style="--c:${r.color}">`
    + '<span class="sc-rank"></span><span class="sc-col"></span>'
    + `<span class="sc-name">${scName(r)}<small>${r.num}</small></span><span class="sc-bar"><i></i></span>`
    + '<span class="sc-total">0</span><span class="sc-delta"><b></b><small></small></span><span class="sc-ttl"><b></b><small></small></span></li>').join('');
  $('scRows').style.setProperty('--n', res.rows.length);
  scorePlace();
  scoreDraw();
  sendUi();
}
const fmtPts = (v) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('ko-KR')}`;
// 줄 자리 (합계 순으로 미끄러지며 바뀜)
function scorePlace() {
  SC.order.forEach((id, k) => {
    const li = $('scRows').querySelector(`[data-id="${id}"]`);
    if (!li) return;
    li.style.setProperty('--i', k);
    li.querySelector('.sc-rank').textContent = k + 1;
    if (SC.pos[id] !== undefined && k < SC.pos[id]) { li.classList.remove('up'); void li.offsetWidth; li.classList.add('up'); } // (v0.055) 순위가 오르면 줄이 빛남
    SC.pos[id] = k;
  });
}
function scoreDraw() {
  const cat = SC.plan[SC.i];
  for (const r of SC.res.rows) {
    const li = $('scRows').querySelector(`[data-id="${r.id}"]`);
    if (!li) continue;
    const v = SC.cur[r.id];
    li.querySelector('.sc-total').textContent = SC.res.time ? `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}` : fmtPts(v);
    li.querySelector('.sc-bar i').style.width = `${(Math.max(0, v) / SC.max) * 100}%`;
    const d = li.querySelector('.sc-delta');
    if (cat && !SC.done) {
      const p = r.pts[cat.key], run = Math.round(v - (cat.after[r.id] - p)); // (v0.056) 이번 항목 점수도 막대와 같이 올라감
      d.querySelector('b').textContent = SC.res.time ? '' : run === 0 ? (p === 0 ? '0' : '') : `${run > 0 ? '+' : '−'}${Math.abs(run).toLocaleString('ko-KR')}`;
      d.querySelector('small').textContent = r.val[cat.key];
      d.classList.toggle('neg', p < 0);
      d.classList.toggle('zero', p === 0);
    } else if (SC.done) { // (끝: 들어온 차례·완주/못 들어옴)
      d.classList.remove('neg', 'zero'); d.classList.add('zero');
      d.querySelector('b').textContent = r.val.pos; d.querySelector('small').textContent = r.fin;
    } else { d.querySelector('b').textContent = ''; d.querySelector('small').textContent = ''; }
  }
}
// 매 화면 프레임: 항목 이름 → 모두 같은 빠르기로 올라감(낮은 사람부터 멈춤) → 잠깐 → 순서 바꿈 → 다음 항목 … → 우승
function scoreTick(dt) {
  if (SC.wait) statsWaitTick(dt);
  if (!SC.res || SC.done) return;
  SC.t -= dt;
  callTick(dt); // (v0.112 자막 숫자와 순위판이 같이)
  const cat = SC.plan[SC.i];
  if (SC.ph === 'count') {
    let moving = false;
    for (const r of SC.res.rows) {
      const to = cat.after[r.id], v = SC.cur[r.id];
      if (v === to) continue;
      const k = Math.min(1, SC.ct / Math.min(0.64, scT(cat).sum * 0.4)), step = SC.rate * dt * k * k * (3 - 2 * k); // (v0.056 처음엔 점점 빨라짐 — 모두 같은 빠르기)
      const nv = v < to ? Math.min(to, v + step) : Math.max(to, v - step);
      SC.cur[r.id] = nv;
      if (nv === to) { const li = $('scRows').querySelector(`[data-id="${r.id}"]`); li.classList.remove('run'); li.classList.add('stop'); sfx.play('score-hit', MIX.scoreHit * (cat.big ? 1 : 0.7), 0.95 + Math.random() * 0.1); } // (v0.086 멈추면 쾅)
      else moving = true;
    }
    SC.ct += dt;
    if (moving && (SC.tickT = (SC.tickT || 0) - dt) <= 0) { SC.tickT = 0.075; sfx.play('score-tick', MIX.tick, 0.9 + Math.min(0.5, SC.ct * 0.25)); } // (v0.086 올라가는 동안 틱틱 — 점점 높게)
    scoreDraw();
    if (!moving) { SC.ph = 'settle'; SC.t = scT(cat).settle; }
    return;
  }
  if (SC.t > 0) return;
  if (SC.ph === 'intro') { // 올라가기 시작: 이번 항목에서 가장 크게 바뀌는 차가 count초에 다 가게 (모두 같은 빠르기)
    const big = Math.max(1, ...SC.res.rows.map((r) => Math.abs(cat.after[r.id] - SC.cur[r.id])));
    SC.rate = Math.max(SC_T.minRate, big / scT(cat).sum); // (v0.056 작은 항목도 너무 휙 끝나지 않게: 160 → 90점/초 · v0.064 → 45)
    SC.ph = 'count'; SC.ct = 0;
    for (const li of $('scRows').children) { li.classList.remove('stop'); li.classList.toggle('run', cat.after[li.dataset.id] !== SC.cur[li.dataset.id]); }
    return;
  }
  if (SC.ph === 'settle') { // 합계 순으로 다시 줄 세움 (리플레이 장면을 한 번은 다 보고)
    const R = RPL.on;
    if (R && cat.show !== 'rest' && R.ct < Math.min(scT(cat).max, (R.b - R.a) / R.speed)) return;
    scoreSort();
    if (SC.i === SC.plan.length - 1) { scoreFinal(); return; }
    callHide();
    SC.ph = 'gap'; SC.t = scT(cat).gap;
    return;
  }
  if (SC.ph === 'gap') scoreStep();
}
function scoreSort() {
  SC.order = SC.res.rows.slice().sort((a, b) => SC.cur[b.id] - SC.cur[a.id] || a.order - b.order).map((r) => r.id);
  scorePlace();
}
// 다음 항목 시작: 리플레이 + 오른쪽 아래 자막(기록 숫자가 올라가다 쾅) + 왼쪽 순위판(쾅 다음에 점수가 올라감)
function scoreStep() {
  SC.i++;
  const c = SC.plan[SC.i];
  $('scCat').textContent = c.name;
  $('scDesc').textContent = c.desc;
  $('scStep').textContent = `${SC.i + 1} / ${SC.plan.length}`;
  const sc = $('score').querySelector('.sc-cat');
  sc.classList.toggle('big', c.big);
  sc.classList.toggle('minus', c.minus);
  for (const li of $('scRows').children) li.classList.remove('run', 'stop');
  if (c.show !== 'rest' || !RPL.on) replayStart(c.show === 'rest' ? null : c); // (v0.057 · v0.176 '나머지 점수'는 앞 장면을 그대로 두고 점수만)
  SC.ph = 'intro'; SC.t = scT(c).intro;
  if ($('score').classList.contains('rp')) {
    callShow(c, RPL.on);
    if (RC.h && RC.h.text == null && !RC.h.instant) SC.t = RC.T.num + RC.T.count + 0.1;
  } else catIn();
  scoreDraw();
}
// 항목 이름이 튀어나옴 (v0.056)
function catIn() { const sc = $('score').querySelector('.sc-cat'); sc.classList.remove('in'); void sc.offsetWidth; sc.classList.add('in'); }
// (v0.064 사용자 요청 "빠른 시작이면 0.몇몇초에 했다고 나오면서 보는 맛 있게") 리플레이 동안 왼쪽 아래 중계 자막: 항목 · 그 차 · 기록
//   기록 숫자는 스톱워치처럼 0부터 올라가다 멈추면 쾅 (번쩍·빛이 훑음), 한 자리 수(순위·대수·번)·글자는 바로 쾅
// (v0.069 사용자 결정 '리플레이도 25% 짧게' · v0.176 항목마다 다른 길이는 위의 SC_T, 장면 길이는 js/replay.js REPLAY.real · SHOW)
const RC = { t: 0, h: null, hit: false, big: false, tickT: 0, T: SC_T.full };
function heroOf(cat, row) {
  const v = String(row.val[cat.key] ?? ''), num = (s) => (s.split('.')[1] || '').length;
  if (cat.key === 'lap') {
    const m = v.match(/^(\d+):(\d+(?:\.\d+)?)$/);
    if (m) { const d = num(m[2]); return { num: +m[1] * 60 + +m[2], fmt: (x) => clock(x, d) }; }
  }
  if (cat.key === 'drift') {
    const m = v.match(/([\d.]+) ?(?:초|s), (\d+)°/), rate = (v.match(/^(BAD|GOOD|GREAT|PERFECT)/) || [])[1];
    if (m) return { num: +m[2], fmt: (x) => `${Math.round(x)}`, unit: '°', chip: rate || '', extra: ko`${m[1]}초 동안` };
  }
  if (cat.key === 'start' && /^\d/.test(v)) { const r = parseFloat(v); return { num: r, fmt: (x) => x.toFixed(3), pre: ko('반응'), unit: ko('초'), extra: reactWord(r) }; }
  if (cat.key === 'jumpst' && row.ev && row.ev.jumpAt != null) { const e = Math.abs(row.ev.jumpAt); return { num: e, fmt: (x) => x.toFixed(2), pre: ko('불이 꺼지기'), unit: ko('초 전'), extra: ko('엔진 고장') }; }
  const m = v.match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/);
  if (!m) return { text: v };
  const n = parseFloat(m[2]), d = num(m[2]);
  return { num: n, fmt: (x) => x.toFixed(d), pre: m[1].trim(), unit: m[3].trim(), instant: d === 0 && n < 10 };
}
function callShow(cat, R) {
  const el = $('rpCall'), rows = SC.res.rows, p = (r) => Math.abs(r.pts[cat.key]);
  const row = (R && (rows.find((r) => r.id === R.rid) || rows.find((r) => r.id === R.id))) || rows.slice().sort((a, b) => p(b) - p(a) || a.order - b.order)[0]; // (장면이 없는 항목은 점수가 가장 큰 차)
  if (!el || !row) { RC.h = null; return; }
  RC.T = scT(cat); el.classList.toggle('rest', cat.show === 'rest');
  if (cat.show === 'rest') { RC.h = null; el.classList.remove('minus', 'hit', 'out', 'run', 'in'); el.querySelector('.rc-cat b').textContent = cat.name; el.querySelector('.rc-desc').textContent = cat.desc; el.hidden = false; void el.offsetWidth; el.classList.add('in'); return; }
  const h = (RC.h = heroOf(cat, row)), q = (s) => el.querySelector(s);
  el.classList.toggle('minus', !!cat.minus);
  el.style.setProperty('--c', row.color);
  q('.rc-cat b').textContent = cat.name;
  q('.rc-who span').textContent = scName(row);
  q('.rc-who small').textContent = row.num;
  q('.rc-pre').textContent = h.pre || '';
  q('.rc-num').textContent = h.text ?? (h.instant ? h.fmt(h.num) : h.fmt(0));
  q('.rc-unit').textContent = h.unit || '';
  q('.rc-unit').classList.toggle('deg', h.unit === '°');
  q('.rc-chip').textContent = h.chip || ''; q('.rc-chip').dataset.rate = (h.chip || '').toLowerCase();
  q('.rc-extra').textContent = h.extra || '';
  q('.rc-desc').textContent = cat.show === 'quick' ? '' : cat.desc; // (v0.112 작은 순위판엔 설명 자리가 없어서 자막 밑에)
  el.classList.remove('in', 'hit', 'out', 'run'); el.hidden = false; void el.offsetWidth; el.classList.add('in');
  RC.t = 0; RC.hit = false; RC.big = !!cat.big; RC.tickT = 0;
}
function callTick(dt) {
  const h = RC.h, el = $('rpCall');
  if (!h || !el) return;
  RC.t += dt;
  if (RC.hit) return;
  // (v0.090 사용자 결정 "걍 있는 거 써": 점수판과 같은 소리 — 올라가는 동안 째깍(점점 높게), 멈추면 쾅)
  const hit = () => sfx.play('score-hit', MIX.scoreHit * (RC.big ? 1 : 0.7), 0.95 + Math.random() * 0.1);
  if (h.text != null || h.instant) { if (RC.t >= RC.T.num) { RC.hit = true; el.classList.add('hit'); hit(); } return; }
  const x = Math.min(1, Math.max(0, (RC.t - RC.T.num) / RC.T.count));
  el.querySelector('.rc-num').textContent = h.fmt(h.num * (1 - (1 - x) ** 3));
  el.classList.toggle('run', x > 0 && x < 1);
  if (x > 0 && x < 1 && (RC.tickT -= dt) <= 0) { RC.tickT = 0.075; sfx.play('score-tick', MIX.tick, 0.9 + Math.min(0.5, (RC.t - RC.T.num) * 0.25)); }
  if (x >= 1) { RC.hit = true; el.classList.remove('run'); el.classList.add('hit'); hit(); }
}
function callHide(now = false) { const el = $('rpCall'); if (!el) return; RC.h = null; if (now) el.hidden = true; else el.classList.add('out'); }
// 우승 발표: 합계 1등 줄을 밝히고 버튼 · (v0.112) 모든 줄 이름 밑에 별명이 한번에
function scoreFinal() {
  SC.done = true;
  sfx.play('score-win', MIX.win); // (v0.086 우승 발표)
  $('score').classList.add('fin'); document.body.classList.remove('rpcine'); callHide(true); // (v0.064)
  for (const r of SC.res.rows) SC.cur[r.id] = r.total;
  SC.order = SC.res.rows.slice().sort((a, b) => a.rank - b.rank).map((r) => r.id);
  scorePlace();
  scoreDraw();
  const win = SC.res.rows.find((r) => r.id === SC.res.winner);
  for (const li of $('scRows').children) { li.classList.remove('run'); li.classList.add('stop'); li.classList.toggle('win', li.dataset.id === SC.res.winner);
    const t = (SC.res.rows.find((r) => r.id === li.dataset.id) || {}).title || {}, el = li.querySelector('.sc-ttl'); // (v0.112 사용자 요청 "1위나 2위나 밑에 최고의 점프 그런 거 달아주게": js/score.js giveTitles)
    el.querySelector('b').textContent = t.name || ''; el.querySelector('small').textContent = t.val || '';
  }
  const mid = gpMore(); // (v0.141 그랑프리 중간 맵: 아직 우승이 아님)
  const pod = podiumReady(mid); // (v0.186 기본 레이스 2인용·온라인도 시상대)
  $('scTitle').textContent = !win ? ko('점수 합산') : mid ? ko`지금 1위는 ${scName(win)}` : race.rule === 'gp' ? ko`${scName(win)} 그랑프리 우승` : ko`${scName(win)} 우승`;
  $('scHead').classList.add('flag');
  $('scCat').textContent = race.rule === 'gp' ? (mid ? ko('지금까지 합계') : ko('종합 순위')) : ko('합계');
  $('scDesc').textContent = !win ? '' : race.rule === 'gp' ? (mid ? ko`${win.total}점, 다음은 ${MAPS[GP.maps[GP.i + 1]].name}` : ko`맵 ${GP.maps.length}개 합계 ${win.total}점${tieLast(SC.res) ? ko('. 같은 점수라 마지막 맵 등수로 정했어요') : ''}`) : race.rule === 'surv' ? ko('끝까지 살아남았어요') : ko`${fmtPts(win.total)}점, 점수가 가장 높으면 이겨요`;
  $('scStep').textContent = '';
  $('score').querySelector('.sc-cat').classList.remove('big', 'minus');
  $('scNext').hidden = $('scSkip').hidden = true;
  $('scBtns').hidden = false;
  $('scNextMap').hidden = !canNextMap(); $('scNextMap').textContent = ko('다음 맵'); $('scNextMap').title = MAPS[nextMapId(MAP.id)].name; // (v0.156)
  CEL.t = 0; CEL.ringT = 0; // (v0.055) 우승 차 둘레 폭죽 → 카메라
  CEL.delay = $('score').classList.contains('rp') ? 0 : PARTY_T.orbit; // (v0.057 판이 이미 왼쪽이면 둘레 카메라를 곧바로)
  SC.shift = boardShift(); // (v0.112)
  if (pod) podiumOpen(); // (v0.115)
  upNext();
  replayStart(null); // (v0.057 리플레이 끝)
  const guest = race && race.online && onlineNet.role === 'guest';
  $('scAgain').disabled = guest;
  $('scAgain').textContent = guest ? ko('방장 기다리는 중') : mid ? ko`다음 맵: ${MAPS[GP.maps[GP.i + 1]].name}` : ko('다시 하기');
  sendUi();
}
// (v0.186 사용자 "온라인이랑 2P 순위표 마지막에 춤추고 막 그거 있잖아 시상대 그거 나오게좀") 마지막 결과면 방식과 상관없이 시상대:
//   리플레이 판이 없었어도 순위판을 왼쪽 작게 (rp)
function podiumReady(mid) {
  if (mid) return false;
  $('score').classList.add('rp');
  return true;
}
// (v0.157) 그랑프리 합계 1위가 동점이어서 마지막 맵 등수로 갈렸나
const tieLast = (res) => res.rows.filter((r) => r.rank <= 2).length === 2 && new Set(res.rows.filter((r) => r.rank <= 2).map((r) => r.total)).size === 1;
function scoreSkip() { if (SC.res && !SC.done) scoreFinal(); }
// (v0.112 사용자 요청 "다음으로 넘어가는 기능 추가, 하나하나 더 빨리 넘어가는") 이번 항목은 바로 다 더하고 다음 항목으로 (마지막 항목이면 결과로)
function scoreNext() {
  if (!SC.res || SC.done) return;
  const cat = SC.plan[SC.i];
  if (cat) { for (const r of SC.res.rows) SC.cur[r.id] = cat.after[r.id]; scoreSort(); }
  if (SC.i >= SC.plan.length - 1) { scoreFinal(); return; }
  sfx.play('score-hit', MIX.scoreHit * 0.7, 1.05);
  callHide(true);
  scoreStep();
}
// 폰에 보낼 것: 이 차의 합계 순위·점수 (발표가 끝나면)
function scoreUi(c) {
  if (!SC.res || !c || !c.meta) return { done: false };
  const r = SC.res.rows.find((x) => x.id === c.meta.id);
  return { done: SC.done, time: !!SC.res.time, rank: r ? r.rank : 0, of: SC.res.rows.length, total: r ? r.total : 0, win: !!r && r.id === SC.res.winner && !gpMore(), again: gpMore() ? ko('다음 맵') : '', next: canNextMap() ? MAPS[nextMapId(MAP.id)].name : '', title: (r && r.title && r.title.name) || '' }; // (v0.112 별명 · v0.156 next = 다음 맵 이름)
}
for (const id of ['scSkip', 'rpSkip']) $(id).onclick = () => scoreSkip();
for (const id of ['scNext', 'rpNext']) $(id).onclick = () => { $(id).blur(); scoreNext(); }; // (v0.112 · blur: 누른 뒤 스페이스가 단추까지 또 누르지 않게)
$('scAgain').onclick = () => againPress();
$('scNextMap').onclick = () => nextMapPress(); // (v0.156)
$('scMenu').onclick = () => enterMenu();

show('lobby');
requestAnimationFrame(frame);
// 처음 화면이 뜬 뒤에: 세상 → 탈것 모양 → 소리. 처음 하는 사람은 바로 튜토리얼로 가니까 연습 서킷부터
if (!tutSeen() && !pendingJoin) { TUTBACK = MAP.id; MAP = MAPS.circuit; }
SWP.q = (async () => {
  await Promise.race([new Promise((f) => requestAnimationFrame(() => setTimeout(f, 0))), sleep(300)]);
  const G = probeGL(); if (G && (!G.webgl2 || !G.half)) { glFail(G.webgl2 ? GL_MSG.half : GL_MSG.none); await new Promise(() => {}); } // (여기서 멈춤)
  for (const lv of carLevels(pickQuality())) soon('car', lv); // (일꾼이 다른 코어에서 — 세상을 만드는 동안 같이 끝남)
  try { enterMap(await mapJob(MAP.id, true).p); } catch (e) { console.error(e); glFail(GL_MSG.none); await new Promise(() => {}); }
  if (covered()) { world.update(viewOf(player, 1), 0, [], { kmh: 0, hit: 0, driving: false, rdt: 0 }, LOBBY_CAM); world.render(0); world.fresh(); } // (첫 장은 그림 뒤에서 미리 — 그래픽 카드가 처음 그릴 때 더 걸려서)
  await world._loadRider(); await world[`_load${menu.car[0].toUpperCase()}${menu.car.slice(1)}`]?.();
  try { sessionStorage.removeItem('steerfone.again'); } catch (e) { /* */ } // (다 받음 — index.html __again)
  // 자동 테스트용 (게임에는 영향 없음): hold = 출발 신호를 멈춰 둠 (스크린샷)
  window.__sf = { TEST, frame, UCUT, PK, PD, USH, GP, MP, SLOWQ, again: againPress, MADE, TAGS, GPAD, PI, jc: JCS[0], jcs: JCS, tut: TUT, gridSpot, WATCH, car: player, bots, get track() { return track; }, FX, get drivers() { return drivers; }, get online() { return onlineNet; }, get others() { return others; }, P1, KB, SOLO, net, menu, get world() { return world; }, get ready() { return W3.ok && !SWP.on; }, sfx, get race() { return race; }, get mode() { return screen; }, get paused() { return paused; }, get score() { return SC; }, BT1, input, slomo: SMS[0], slomos: SMS, DR, BTN1, BTN2 };
  spareTime();
})();
$('lobby').removeEventListener('click', window.__early); if (window.__press) window.__press.click(); // (코드가 오기 전에 누른 단추)
// 받은 파일을 기기에 저장해 두고 다음부터 바로 엶 (sw.js). 와이파이인 폰이면 아직 안 받은 다른 맵 것도. 자동 테스트는 빼고 (?sw면 함)
function keepFiles() {
  if (!navigator.serviceWorker || (navigator.webdriver && !/[?&]sw\b/.test(location.search))) return;
  const C = navigator.connection, wifi = !!C && C.type === 'wifi' && !C.saveData;
  if (wifi) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'kept') try { localStorage.setItem(KEPT, '1'); } catch (x) { /* */ } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then((r) => {
    const here = new URL('.', location.href).href, got = performance.getEntriesByType('resource').map((x) => x.name).filter((n) => n.startsWith(here) && /[?&]v=/.test(n)); // (저장꾼이 생기기 전에 받은 것들)
    r.active.postMessage([...new Set([location.origin + location.pathname, ...got, ...(wifi ? FILES.map((f) => here + asset(f)) : [])])].filter((n) => !/\/audio\/(?!sfx\/)/.test(n))); // (노래는 조금씩 나눠 받아서 뺌)
  }).catch(() => { /* 저장이 안 되는 브라우저 — 그냥 매번 받음 */ });
}
// 남는 시간에 미리 (처음 화면·메뉴에 있는 동안만): 나머지 탈것 모양과 셰이더 → 효과음 → 다른 맵들
const SPARE = { on: false };
async function spareTime() {
  if (SPARE.on) return; SPARE.on = true; let W = null;
  const kits = async () => { while (W !== world || W.gone) { // (그새 맵이 바뀌면 그 맵에서도)
    await idle(); const w = W = world, rest = async () => { await idle(); if (w.gone) throw STOP; };
    try { await w.loadKits([menu.car, ...fillAI(), menu.car2], rest); await rest(); if (w === world) await prepare(w, () => {}, rest, true); } catch (e) { if (e !== STOP) console.warn('spare', e); }
  } };
  await kits(); sfx.prepare();
  keepFiles(); for (const f of [...PLAY_MAPS.map((id) => `map-${id}`), 'lobby', 'lobby2', 'lobby3']) new Image().src = asset(`img/ui/${f}.webp`); // (덮개 사진 · 다음에 들어올 때 나올 처음 화면 사진)
  if (ROOMY) for (const id of PLAY_MAPS) { await idle(); if (SWP.regear) break; if (TOUCH) many('try'); try { await mapJob(id).p; } catch (e) { if (e !== STOP) console.warn('map', id, e); } await kits(); }
  crewDone(); SPARE.on = false;
}
