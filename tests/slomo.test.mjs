import fs from 'node:fs';
// (v0.194) 슬로모션: 혼자는 다 같이 느려짐 · 2인용은 시간 그대로, 그 사람 반쪽에만 카메라·검은 띠 (1P·2P 따로, 동시에도) · 온라인 사고 연출 없음 · (v0.248) 필살기의 느린 시간은 온라인·2인용에서도 모두에게
const src = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8').split('\n');
const s = src.findIndex((l) => l.startsWith('// ---------- 큰 사고 슬로모션'));
const e = src.findIndex((l) => l.startsWith('const jumpCam = (c) =>'));
const code = src.slice(s, e + 1).join('\n');
const cls = () => { const set = new Set(); return { toggle(c, on) { on ? set.add(c) : set.delete(c); }, contains: (c) => set.has(c), add: (c) => set.add(c), remove: (c) => set.delete(c) }; };
const els = { cine1: { classList: cls() }, cine2: { classList: cls() } };
const env = { split: false, online: false, p2car: null, sounds: [], player: {}, cut: 1, resets: 0 };
const f = new Function('env', 'els', `
  const document = { body: { classList: (${cls.toString()})() } };
  const $ = (id) => els[id];
  const isSplit = () => env.split; let p2car; let race = null; let paused = false;
  const RELEASE = 0.8, carried = (c) => !!(c && (c.held || c.thrown)), ultBusy = (c) => !!(c && (c.held || c.thrown || c.busy)), player = env.player; // (필살기 js/ult/classic.js)
  const ULTS = { on: true }, screen = 'race', ultOn = (c) => !!(c.ult && c.ult.t > 0), showing = () => false; // (필살기 js/ult/ult.js · 미리 보기 중인지)
  const cutTick = () => env.cut, cutReset = () => { env.resets++; }; // (필살기 컷신 js/ult/cut.js)
  const driving = () => true; const sfx = { play: (k) => env.sounds.push(k) }; const MIX = {};
  const track = { gap: [100, 140], length: 1000, wallHalf: 10, seg: 1, count: 1000, x: new Array(1000).fill(0), y: new Array(1000).fill(0), z: new Array(1000).fill(0), tx: new Array(1000).fill(1), ty: new Array(1000).fill(0) };
  ${code}
  return { set(o) { if ('p2car' in o) p2car = o.p2car; if ('online' in o) race = o.online ? { online: true } : null; }, slomoCheck, slomoScale, crashCam, jumpCheck, jumpCam, slomoEnd, jumpReset, body: document.body, SMS, JCS };
`);
const G = f(env, els);
const car = (n) => ({ n, kmh: 100, trackS: 99, vAlong: 40, trackD: 0, jumps: 0 });
let ok = true; const check = (name, v) => { console.log((v ? 'ok  ' : 'FAIL') + ' ' + name); if (!v) ok = false; };
const run = (sec) => { let k = 1; for (let t = 0; t < sec; t += 1 / 60) k = Math.min(k, G.slomoScale(1 / 60)); return k; };

// 1 혼자: 사고 → 느려짐 + 전체 검은 띠
const p1 = car(1), p2 = car(2);
G.slomoCheck(p1, 20); check('solo crash slows', G.slomoScale(0.2) < 0.5); check('solo full letterbox', G.body.classList.contains('cine'));
run(2); check('solo ends', !G.body.classList.contains('cine') && G.slomoScale(1 / 60) === 1);
G.slomoEnd(); G.SMS[0].cool = 0;
// 1-2 필살기를 쓰는 동안 내내 검은 띠 (시간은 그대로)
env.player.ult = { t: 3 }; check('ult letterbox', G.slomoScale(1 / 60) === 1 && G.body.classList.contains('cine') && G.body.classList.contains('cine-u'));
env.split = true; G.slomoScale(1 / 60); check('ult split: own half', !G.body.classList.contains('cine') && els.cine1.classList.contains('on') && !els.cine2.classList.contains('on')); env.split = false;
env.player.ult.t = 0; G.slomoScale(1 / 60); check('ult letterbox ends', !G.body.classList.contains('cine') && !G.body.classList.contains('cine-u'));
// 2 2인용: 1P 사고 → 시간 그대로, 1P 반쪽만
env.split = true; G.set({ p2car: p2 }); env.sounds.length = 0;
G.slomoCheck(p1, 20); check('split crash no slowdown', G.slomoScale(0.2) === 1);
check('split left half only', els.cine1.classList.contains('on') && !els.cine2.classList.contains('on') && !G.body.classList.contains('cine'));
check('split crash cam P1', !!G.crashCam(p1) && !G.crashCam(p2));
G.slomoCheck(p2, 20); G.slomoScale(0.1); check('split P2 at same time', els.cine2.classList.contains('on') && !!G.crashCam(p2));
check('split no slowmo sound', !env.sounds.includes('slowmo'));
run(2); check('split both end', !els.cine1.classList.contains('on') && !els.cine2.classList.contains('on'));
// 3 2인용 점프: 2P만, 시간 그대로, 2초쯤 뒤 끝
G.jumpCheck(p2); check('split jump P2 cam', !!G.jumpCam(p2) && !G.jumpCam(p1) && els.cine2.classList.contains('on') && !els.cine1.classList.contains('on'));
check('split jump no slowdown', G.slomoScale(0.5) === 1);
run(1.6); check('split jump ends', !els.cine2.classList.contains('on'));
// 4 혼자 점프: 느려짐
env.split = false; G.set({ p2car: null }); G.jumpReset(); p1.jumps = 0;
G.jumpCheck(p1); check('solo jump slows', G.slomoScale(0.3) < 0.6 && G.body.classList.contains('cine'));
G.jumpReset(); G.slomoScale(0.01);
// 5 온라인: 사고 연출 없음
G.set({ online: true }); G.SMS[0].cool = 0; G.slomoCheck(p1, 30); check('online crash none', G.SMS[0].t < 0 && G.slomoScale(0.1) === 1);
// 5-2 (v0.248) 필살기의 느린 시간: 온라인·2인용에서도 그대로 모두에게, 혼자서는 사고 느린 화면과 겹치면 더 느린 쪽. 새 판이면 컷신도 지움
env.cut = 0.3; check('online ult slows everyone', G.slomoScale(0.1) === 0.3); G.set({ online: false }); env.split = true; check('split ult slows both', G.slomoScale(0.1) === 0.3); env.split = false; check('solo ult slows', G.slomoScale(0.1) === 0.3);
G.SMS[0].cool = 0; G.slomoCheck(p1, 30); check('solo ult + crash: slower one', G.slomoScale(0.2) <= 0.3); env.cut = 1; { const n = env.resets; G.jumpReset(); check('new race clears cut', env.resets > n); }
G.slomoEnd(); G.slomoScale(0.01);
// 6 필살기: 로봇에게 던져지는 동안 옆 카메라 + 검은 띠, 시간은 그대로 (2인용은 그 사람 반쪽만)
env.player.held = { t: 0.4 }; check('thrown solo: bars, side cam, no slowdown', G.slomoScale(0.1) === 1 && G.body.classList.contains('cine') && G.crashCam(env.player).held);
env.player.held = null; env.player.thrown = { t: 0.5, T: 1.5 }; const k1 = G.crashCam(env.player).k; env.player.thrown.t = 1; check('thrown cam turns on', G.crashCam(env.player).k > k1); env.player.thrown = null; G.slomoScale(0.1); check('thrown ends', !G.body.classList.contains('cine') && !G.crashCam(env.player));
env.split = true; const q2 = car(3); q2.thrown = { t: 0.2, T: 1.5 }; G.set({ p2car: q2 }); G.slomoScale(0.1); check('thrown split: that half only', els.cine2.classList.contains('on') && !els.cine1.classList.contains('on'));
if (!ok) process.exit(1); console.log('slomo ok');
