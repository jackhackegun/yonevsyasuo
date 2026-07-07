import { S } from './state.js';
import { ARENA_W, ARENA_H, Q_LEN, TRAVEL_HIT } from './constants.js';
import { clampX, clampY, dist, other, segHit, inRect } from './utils.js';
import { stepToward, dealDamage } from './champion.js';
import { onDashArrive } from './dash.js';
import { returnSoul, castQ, castR, castE, castW } from './skills.js';
import { playSfx } from './audio.js';

// ---------- 챔피언 갱신 ----------
export function updateChampion(c,dt){
  // Q 중첩 소멸
  if(c.qStacks>0 && S.now-c.qLastHit>5000) c.qStacks=0;
  // 야스오 패시브 충전
  if(c.key==='yasuo' && c.passive<1) c.passive=Math.min(1,c.passive+dt/10000);
  // 보호막 지속시간 만료 (야스오 패시브 / 요네 W) — 흡수 못 하면 2초 후 소멸
  if(c.shield>0 && S.now>=c.shieldUntil) c.shield=0;
  // 요네 영혼 자동 복귀
  if(c.key==='yone' && c.soul && S.now>=c.soul.endTime && !c.dash) returnSoul(c);

  // 요네 R 채널(1초 대기 후 돌진 베기) / 야스오 R 검 내리꽂기 연출 — 둘 다 대기 중엔 이동/스킬 불가
  if(c.casting){
    if(S.now>=c.casting.endTime){
      const cc=c.casting; c.casting=null;
      if(cc.type==='yoneR'){
        c.facing=cc.angle;
        const L=440, half=48;
        const tx=clampX(c.x+Math.cos(c.facing)*L), ty=clampY(c.y+Math.sin(c.facing)*L);
        const dur=Math.max(90,Math.min(190,Math.hypot(tx-c.x,ty-c.y)/3.4));
        c.dash={fromX:c.x,fromY:c.y,toX:tx,toY:ty,start:S.now,dur,hitType:'yoneR',hitDone:false,
                rect:{ox:c.x,oy:c.y,angle:c.facing,len:L,half}};
        S.effects.push({type:'rslash',x:c.x,y:c.y,angle:c.facing,len:L,half,start:S.now,dur:420,col:c.color});
      }
      // yasuoR: 연출이 끝나면 그대로 조작 가능 상태로 복귀
    }
    return;
  }

  // 공중에 뜸 → 아무것도 못함 (끌어당김 중이면 이동됨)
  if(S.now<c.airborneUntil){
    c.dash=null;
    if(c.pull){
      const pt=Math.min(1,(S.now-c.pull.start)/(c.pull.end-c.pull.start));
      c.x=clampX(c.pull.fromX+(c.pull.tx-c.pull.fromX)*pt);
      c.y=clampY(c.pull.fromY+(c.pull.ty-c.pull.fromY)*pt);
      if(pt>=1) c.pull=null;
    }
    return;
  }
  c.pull=null;

  // 대쉬 중
  if(c.dash){
    const dd=c.dash, t=Math.min(1,(S.now-dd.start)/dd.dur);
    const oldX=c.x, oldY=c.y;
    c.x=clampX(dd.fromX+(dd.toX-dd.fromX)*t);
    c.y=clampY(dd.fromY+(dd.toY-dd.fromY)*t);
    const e=other(c);
    // 요네 강화Q(3타)의 "바람"만 야스오 바람장벽에 막힘 — 요네 본체 돌진은 그대로 계속됨
    if(dd.hitType==='yoneQ3' && !dd.hitDone){
      for(const w of S.walls){
        if(w.owner!==e || S.now>=w.expireAt) continue;
        const perp=w.angle+Math.PI/2;
        const w1x=w.x+Math.cos(perp)*w.half, w1y=w.y+Math.sin(perp)*w.half;
        const w2x=w.x-Math.cos(perp)*w.half, w2y=w.y-Math.sin(perp)*w.half;
        if(segHit(oldX,oldY,c.x,c.y,w1x,w1y,w2x,w2y)){
          dd.hitDone=true;   // 대미지만 무효화, 이동(돌진)은 계속
          if(w.owner.key==='yasuo') playSfx('yasuo_wblock');
          S.effects.push({type:'block',x:c.x,y:c.y,start:S.now,dur:260,col:w.owner.color});
          break;
        }
      }
    }
    if(!dd.hitDone){
      if(dd.hitType==='yoneR'){
        if(dd.rect && inRect(e.x,e.y,dd.rect)){   // 직사각형 안의 적을 벰
          dd.hitDone=true; dealDamage(e,200,c); e.airborneUntil=Math.max(e.airborneUntil,S.now+1000);
          const rcx=clampX(dd.rect.ox+Math.cos(dd.rect.angle)*dd.rect.len/2);
          const rcy=clampY(dd.rect.oy+Math.sin(dd.rect.angle)*dd.rect.len/2);
          e.pull={fromX:e.x,fromY:e.y,tx:rcx,ty:rcy,start:S.now,end:S.now+260};  // 중앙으로 끌림
          S.effects.push({type:'slam',x:rcx,y:rcy,start:S.now,dur:520,col:c.color});
        }
      } else if(TRAVEL_HIT.includes(dd.hitType) && dist(c,e)<c.radius+e.radius+14){
        dd.hitDone=true;
        if(dd.hitType==='yoneQ3'){ dealDamage(e,90,c); e.airborneUntil=Math.max(e.airborneUntil,S.now+1000);
          playSfx('yone_q3hit');
          S.effects.push({type:'qhit',x:e.x,y:e.y,start:S.now,dur:300,col:c.color}); }
        else if(dd.hitType==='yasuoEdash'){ dealDamage(e,40,c);
          e.eMarkUntil=S.now+4000;
          S.effects.push({type:'qhit',x:e.x,y:e.y,start:S.now,dur:250,col:c.color});
          S.effects.push({type:'ering',target:e,radius:e.radius+16,start:S.now,dur:4000,col:c.color}); }
        else if(dd.hitType==='yoneEdash'){ dealDamage(e,30,c);
          S.effects.push({type:'qhit',x:e.x,y:e.y,start:S.now,dur:250,col:c.color}); }
      }
    }
    if(t>=1){ onDashArrive(c); c.dash=null; }
    return;
  }

  // 이동
  if(c.isAI){
    if(c.attackTarget){
      const e=c.attackTarget;
      c.facing=Math.atan2(e.y-c.y,e.x-c.x);
      const d=dist(c,e);
      const stopDist=c.radius+e.radius+70; // 이 거리보다 가까우면 더 다가가지 않음 (뭉침 방지)
      if(d>stopDist){
        const ang=Math.atan2(e.y-c.y,e.x-c.x);
        const tx=clampX(e.x-Math.cos(ang)*stopDist);
        const ty=clampY(e.y-Math.sin(ang)*stopDist);
        stepToward(c,tx,ty,dt);
      }
    } else if(c.moveTarget){
      c.facing=Math.atan2(c.moveTarget.y-c.y,c.moveTarget.x-c.x);
      if(stepToward(c,c.moveTarget.x,c.moveTarget.y,dt)) c.moveTarget=null;
    }
  } else {
    // 사람: 방향키로 이동하며 그 방향을 바라봄 (원격 플레이어도 c.keys로 동일하게 처리)
    let dx=0,dy=0;
    if(c.keys.has('up'))    dy-=1;
    if(c.keys.has('down'))  dy+=1;
    if(c.keys.has('left'))  dx-=1;
    if(c.keys.has('right')) dx+=1;
    if(dx||dy){
      c.facing=Math.atan2(dy,dx);          // 바라보는 방향 갱신
      const len=Math.hypot(dx,dy);
      const mult=S.now<c.speedBuffUntil?1.55:1;
      const sp=c.speed*mult*dt/1000;
      c.x=clampX(c.x+dx/len*sp); c.y=clampY(c.y+dy/len*sp);
    }
  }
}

// ---------- AI ----------
export function aiThink(c,dt){
  if(S.now<c.airborneUntil || c.dash || c.casting) return;
  const p=other(c), d=dist(c,p);

  if(c.key==='yone' && c.soul){
    if(S.now-c.soul.start>1600 || d<110){ returnSoul(c); }
  }
  c.attackTarget=p; // 항상 추격+평타

  c.aiTimer-=dt;
  if(c.aiTimer>0) return;
  c.aiTimer=340+Math.random()*220;
  c.facing=Math.atan2(p.y-c.y,p.x-c.x);

  if(c.qStacks>=2 && S.now>=c.cds.q){
    const rng=c.key==='yasuo'?440:340;
    if(d<rng){ castQ(c); return; }
  }
  if(c.key==='yasuo' && S.now>=c.cds.r && S.now<p.airborneUntil){ castR(c); return; }
  if(c.key==='yone'  && S.now>=c.cds.r && d<380 && Math.random()<0.55){ castR(c); return; }
  if(c.key==='yasuo' && S.now>=c.cds.e && d<=250 && d>140){ castE(c); return; }
  if(c.key==='yone'  && S.now>=c.cds.w && d<188){ castW(c); return; }
  if(c.key==='yone'  && !c.soul && S.now>=c.cds.e && d>300 && d<540){ castE(c); return; }
  if(S.now>=c.cds.q && d<Q_LEN+30){ castQ(c); return; }
  if(c.key==='yasuo' && S.now>=c.cds.w){
    for(const pr of S.projectiles){
      if(pr.owner===p && dist(pr,c)<250){ castW(c); break; }
    }
  }
}

// ---------- 투사체 ----------
export function updateProjectiles(dt){
  for(const p of S.projectiles){
    const px=p.x, py=p.y;
    const step=p.speed*dt/1000;
    p.x+=Math.cos(p.angle)*step; p.y+=Math.sin(p.angle)*step; p.traveled+=step;
    // 벽 충돌
    for(const w of S.walls){
      if(w.owner===p.owner || S.now>=w.expireAt) continue;
      const perp=w.angle+Math.PI/2;
      const w1x=w.x+Math.cos(perp)*w.half, w1y=w.y+Math.sin(perp)*w.half;
      const w2x=w.x-Math.cos(perp)*w.half, w2y=w.y-Math.sin(perp)*w.half;
      if(segHit(px,py,p.x,p.y,w1x,w1y,w2x,w2y)){ p.dead=true; S.effects.push({type:'block',x:p.x,y:p.y,start:S.now,dur:260,col:w.owner.color}); break; }
    }
    if(p.dead) continue;
    // 적중
    const t=other(p.owner);
    if(dist(p,t)<p.radius+t.radius){
      if(p.type==='tornado'){
        dealDamage(t,90,p.owner);
        t.airborneUntil=Math.max(t.airborneUntil,S.now+1000);
        playSfx('yasuo_q3hit');
        S.effects.push({type:'slam',x:t.x,y:t.y,start:S.now,dur:480,col:p.owner.color});
      }
      p.dead=true; continue;
    }
    if(p.traveled>=p.range || p.x<0||p.x>ARENA_W||p.y<0||p.y>ARENA_H) p.dead=true;
  }
  S.projectiles=S.projectiles.filter(p=>!p.dead);
  S.walls=S.walls.filter(w=>S.now<w.expireAt);
  S.effects=S.effects.filter(e=>S.now-e.start<e.dur);
}

// ---------- 메인 갱신 ----------
export function update(dt){
  updateChampion(S.player,dt);
  if(S.enemy.isAI) aiThink(S.enemy,dt);   // 온라인 대전에선 상대가 사람이라 AI를 돌리지 않음
  updateChampion(S.enemy,dt);
  updateProjectiles(dt);
}
