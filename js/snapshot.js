// ---------- 게임 상태 직렬화/역직렬화 (호스트 → 게스트 스냅샷) ----------
import { S } from './state.js';
import { NET } from './net.js';

function serChamp(c){
  return {
    key:c.key, x:Math.round(c.x*10)/10, y:Math.round(c.y*10)/10,
    hp:c.hp, maxHp:c.maxHp, shield:c.shield, shieldUntil:c.shieldUntil,
    facing:Math.round(c.facing*1000)/1000, qStacks:c.qStacks,
    airborneUntil:c.airborneUntil, speedBuffUntil:c.speedBuffUntil,
    eMarkUntil:c.eMarkUntil, passive:c.passive, cds:c.cds,
    dash:!!c.dash,
    soul: c.soul? { returnX:c.soul.returnX, returnY:c.soul.returnY,
                    endTime:c.soul.endTime, start:c.soul.start,
                    markKey:c.soul.markTarget? c.soul.markTarget.key : null } : null,
    casting: c.casting? { type:c.casting.type, start:c.casting.start,
                          endTime:c.casting.endTime, angle:c.casting.angle } : null,
  };
}

export function buildSnap(){
  return {
    t:'snap', now:S.now,
    champs:[serChamp(S.player), serChamp(S.enemy)],
    projectiles:S.projectiles.map(p=>({type:p.type,x:p.x,y:p.y,angle:p.angle,radius:p.radius,ownerKey:p.owner.key})),
    walls:S.walls.map(w=>({x:w.x,y:w.y,angle:w.angle,half:w.half,expireAt:w.expireAt,ownerKey:w.owner.key})),
    effects:S.effects.map(e=>{
      const o={};
      for(const k in e){ if(k==='target'||k==='owner') continue; o[k]=e[k]; }
      if(e.id===undefined){ e.id=++S._eid; o.id=e.id; }   // 파티클 트리거용 고유 id
      if(e.target) o.targetKey=e.target.key;
      return o;
    }),
    sfx:NET.sfx.splice(0),
  };
}

function champByKey(key){
  if(!S.player||!S.enemy) return null;
  return S.player.key===key ? S.player : S.enemy;
}

export function applySnap(m){
  if(!S.player||!S.enemy) return;
  // 시계 동기화 — 호스트의 절대시간을 그대로 쓰고, 오프셋은 지수평균으로 흔들림 완화
  const off=m.now-performance.now();
  NET.clockOffset = NET.hasClock ? NET.clockOffset*0.9+off*0.1 : off;
  NET.hasClock=true;

  for(const d of m.champs){
    const c=champByKey(d.key); if(!c) continue;
    if(c._netInit){ c._nx=d.x; c._ny=d.y; }
    else { c.x=d.x; c.y=d.y; c._nx=d.x; c._ny=d.y; c._netInit=true; }
    c.hp=d.hp; c.maxHp=d.maxHp; c.shield=d.shield; c.shieldUntil=d.shieldUntil;
    c.facing=d.facing; c.qStacks=d.qStacks;
    c.airborneUntil=d.airborneUntil; c.speedBuffUntil=d.speedBuffUntil;
    c.eMarkUntil=d.eMarkUntil; c.passive=d.passive; c.cds=d.cds;
    c.dash = d.dash ? (c.dash||{net:true}) : null;
    c.soul = d.soul ? { returnX:d.soul.returnX, returnY:d.soul.returnY,
                        endTime:d.soul.endTime, start:d.soul.start, accum:0,
                        markTarget:d.soul.markKey? champByKey(d.soul.markKey) : null } : null;
    c.casting = d.casting || null;
  }
  S.projectiles=m.projectiles.map(p=>({...p, owner:champByKey(p.ownerKey)}));
  S.walls=m.walls.map(w=>({...w, owner:champByKey(w.ownerKey)}));
  S.effects=m.effects.map(e=>({...e, target:e.targetKey? champByKey(e.targetKey) : undefined}));
}

// 게스트: 스냅샷 사이 위치를 부드럽게 따라감
export function guestSmooth(dt){
  for(const c of [S.player,S.enemy]){
    if(!c || c._nx===undefined) continue;
    const dx=c._nx-c.x, dy=c._ny-c.y;
    if(Math.hypot(dx,dy)>140){ c.x=c._nx; c.y=c._ny; continue; }  // 점멸 등 순간이동은 즉시 반영
    const k=1-Math.exp(-dt/45);
    c.x+=dx*k; c.y+=dy*k;
  }
}
