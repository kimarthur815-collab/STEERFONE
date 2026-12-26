// 필살기 그림 모음 (js/scene.js가 매 프레임 부름). 게임에 켜져 있을 때만 만듦 (ULT_VIEW.on — js/main.js)
import { FireView } from './fire.js';
import { ThrowView } from './throw.js';
import { HerdView } from './herd.js';
import { IceView } from './ice.js';
import { EjectView } from './eject.js';
import { NeonView } from './neon.js';
import { ShipView } from './ship.js';
import { SurgeView } from './surge.js';
import { MorphView } from './morph.js';

export const ULT_VIEW = { on: false };
export class UltView {
  constructor(scene, Q) { this.fire = new FireView(scene, Q.name); this.throw = new ThrowView(scene, Q.name); this.herd = new HerdView(scene, Q.name); this.ice = new IceView(scene, Q.name); this.eject = new EjectView(scene, Q.name); this.neon = new NeonView(scene, Q.name); this.ship = new ShipView(scene, Q.name); this.surge = new SurgeView(scene, Q.name, this.eject); this.morph = new MorphView(Q.name, this.throw); this.dc = 0; this.ready = Promise.all([this.fire.ready, this.ice.ready, this.eject.ready]); }
  // list: [[그림, 보기]] · W: js/env/wreck.js (불티·연기·소리) · expo: 지금 화면 노출
  update(list, dt, W, expo) { this.fire.update(list, dt, W, expo); this.throw.update(list, dt, W, expo); this.morph.update(list, dt, W); this.herd.update(list, dt, W); this.ice.update(list, dt, W, expo); this.eject.update(list, dt, W, expo); this.neon.dc = this.dc; this.neon.update(list, dt, W, expo); this.ship.expo = expo; this.ship.update(list, dt, W); this.surge.update(list, dt, W, expo); } // (dc: 마라토너의 시간 — '잔상' 동안 dt는 느려진 세상의 시간)
  // 한 화면의 1인칭 카메라 (오토바이 '날리기')
  eye(world, g, v, dt) { return this.eject.eye(world, g, v, dt); }
  // 한 화면의 위에서 보는 카메라 (8비트 '슈팅 모드'). 돌려줌: 올라온 정도 0~1
  sky(world, g, v, dt) { return this.ship.sky(world, g, v, dt); }
  // 한 화면의 폭주 카메라 (RC카 '배터리 과충전'). 돌려줌: 앞에서 보는 중 1
  volt(world, g, v, dt) { return this.surge.cam(world, g, v, dt); }
  // 땅울림 0~1 (화면이 흔들리는 정도 · 소리)
  get shake() { return Math.max(this.herd.shake, this.ice.kick, this.eject.kick, this.neon.kick, this.ship.kick, this.surge.shake, this.morph.kick); }
  warm(n = 4) { this.fire.warm = this.throw.warm = this.herd.warm = this.ice.warm = this.eject.warm = this.neon.warm = this.ship.warm = this.surge.warm = n; }
  clear() { this.fire.clear(); this.throw.clear(); this.herd.clear(); this.ice.clear(); this.eject.clear(); this.neon.clear(); this.ship.clear(); this.surge.clear(); this.morph.clear(); }
}
