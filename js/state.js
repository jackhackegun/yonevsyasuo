import { ARENA_W, ARENA_H } from './constants.js';

// ---------- 상태 ----------
export const S = {
  state:'menu',
  player:null, enemy:null,
  projectiles:[], walls:[], effects:[],
  now:0, lastTime:0,
  mouse:{x:ARENA_W/2, y:ARENA_H/2},
  playerKey:'yasuo',
  flashKey:'KeyF',       // 점멸 키 (KeyF / KeyD)
  _eid:0,                // 이펙트 고유 id 카운터 (파티클 트리거/네트워크 동기화용)
};

// endGame을 등록해서 champion.js(dealDamage)가 game.js와 순환 import 없이 호출할 수 있게 함
export let onDeath = null;
export function setOnDeath(fn){ onDeath = fn; }
