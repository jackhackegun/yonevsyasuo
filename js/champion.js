import { CHAMPS } from './constants.js';
import { S, onDeath } from './state.js';
import { clampX, clampY, other } from './utils.js';
import { playSfx } from './audio.js';

export function makeChampion(key,x,y,isAI){
  const b=CHAMPS[key];
  return {
    key, name:b.name, color:b.color, dim:b.dim, isAI,
    x, y, maxHp:b.hp, hp:b.hp, speed:b.speed, radius:22, facing: isAI?Math.PI:0,
    moveTarget:null, attackTarget:null,
    keys:new Set(),            // 이 챔피언을 조종하는 방향키 상태 (로컬/원격 공용)
    cds:{q:0,w:0,e:0,r:0,auto:0,flash:0},
    qStacks:0, qLastHit:0,
    shield:0, shieldUntil:0,    // 보호막 지속시간(2초) — 흡수 못 하고 시간 지나면 사라짐
    airborneUntil:0,
    dash:null,
    passive:0,                 // 야스오 전용 (0~1)
    soul:null,                 // 요네 전용
    casting:null,              // 요네 R 채널(제자리 대기)
    pull:null,                 // 끌어당김 (요네 R)
    speedBuffUntil:0,
    eMarkUntil:0,               // 야스오 E에 적중당한 표식 (이 동안 다시 E 맞지 않음)
    hold:null,                  // 사람 플레이어가 누르고 있는 스킬 (떼면 발동)
    aiTimer:0,
  };
}

// ---------- 이동 ----------
export function stepToward(c,tx,ty,dt){
  const dx=tx-c.x, dy=ty-c.y, d=Math.hypot(dx,dy);
  let mult = S.now<c.speedBuffUntil?1.55:1;
  const sp=c.speed*mult*dt/1000;
  if(d<=sp){c.x=clampX(tx);c.y=clampY(ty);return true;}
  c.x=clampX(c.x+dx/d*sp); c.y=clampY(c.y+dy/d*sp);
  return false;
}

// ---------- 대미지 ----------
export function dealDamage(target, amount, source){
  if(amount<=0 || target.hp<=0) return;
  // 야스오 패시브: 게이지 가득 찬 상태로 피해 → 보호막
  if(target.key==='yasuo' && target.passive>=1){
    target.shield += 190; target.passive=0; target.shieldUntil=S.now+2000;
    playSfx('yasuo_p');
    S.effects.push({type:'shieldpop',x:target.x,y:target.y,start:S.now,dur:450});
  }
  let dmg=amount;
  if(target.shield>0){const a=Math.min(target.shield,dmg);target.shield-=a;dmg-=a;}
  target.hp -= dmg;
  // 대미지 숫자 (시전자 색)
  S.effects.push({type:'dmgnum',x:target.x+(Math.random()*16-8),y:target.y-target.radius-6,
    val:amount,start:S.now,dur:800,col:source?source.color:'#fff'});
  // 요네 영혼: 준 피해 누적 + 표식
  if(source && source.soul){ source.soul.accum += amount; source.soul.markTarget=target; }
  if(target.hp<=0){ target.hp=0; if(onDeath) onDeath(other(target)); }
}

// ---------- 조준 ----------
export function aimAngle(c){
  if(c.isAI){const t=other(c);return Math.atan2(t.y-c.y,t.x-c.x);}
  return c.facing; // 사람: 바라보는(이동) 방향으로 발동
}
