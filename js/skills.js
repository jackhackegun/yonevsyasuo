import { S } from './state.js';
import { CD, Q_LEN, Q_HALF, FLASH_CD, Q_CAST_DUR, W_CAST_DUR, YASUO_E_RANGE } from './constants.js';
import { clampX, clampY, dist, other, angDiff, inRect } from './utils.js';
import { dealDamage, aimAngle } from './champion.js';
import { startDashTo, startDashForward } from './dash.js';
import { playSfx, startYoneE, stopYoneE } from './audio.js';

// ---------- 스킬 ----------
export function castQ(c){
  // 야스오 E 돌진 도중 Q가 준비되면 즉시 360도 회전베기로 전환 (플레이어가 직접 눌러야만 전환됨)
  if(c.key==='yasuo' && c.dash && c.dash.hitType==='yasuoEdash' && S.now>=c.cds.q && !c.casting){
    c.cds.q=S.now+CD.yasuo.q;
    if(c.qStacks>=2){                 // Q 3타가 모여있던 상태 → 도착지점에서 회전베기 + 공중띄움
      c.qStacks=0;
      c.dash.hitType='yasuoSpinKnock';
      playSfx('yasuo_eq3');
    } else {
      c.dash.hitType='yasuoSpin';
      playSfx('yasuo_eq');
    }
    return;
  }
  if(S.now<c.cds.q || c.dash || c.casting) return;
  c.facing=aimAngle(c);
  if(c.key==='yasuo') playSfx('yasuo_q');
  if(c.qStacks>=2){                       // 강화 Q (3타)
    c.cds.q=S.now+CD[c.key].q; c.qStacks=0;
    if(c.key==='yasuo'){                  // 소용돌이는 진짜 투사체 (바람벽에 막힘)
      S.projectiles.push({type:'tornado',owner:c,angle:c.facing,
        x:c.x+Math.cos(c.facing)*c.radius, y:c.y+Math.sin(c.facing)*c.radius,
        speed:640*0.7,range:450*0.7,traveled:0,radius:26});
      c.casting={type:'q', start:S.now, endTime:S.now+Q_CAST_DUR};   // 시전 끝날 때까지 이동 불가
    } else {
      const q3Range=340*0.5;              // 사거리 0.5배로 축소
      startDashForward(c,q3Range,'yoneQ3',0.6);   // 속도 0.6배
      S.effects.push({type:'gust',x:c.x,y:c.y,angle:c.facing,range:q3Range,
        start:S.now,dur:(c.dash?c.dash.dur:300),col:c.color});
    }
  } else {                                // 기본 Q — 즉발 검 찌르기
    c.cds.q=S.now+CD[c.key].q;
    c.casting={type:'q', start:S.now, endTime:S.now+Q_CAST_DUR};   // 시전 끝날 때까지 이동 불가
    S.effects.push({type:'thrust',x:c.x,y:c.y,angle:c.facing,start:S.now,dur:Q_CAST_DUR,col:c.color,len:Q_LEN});
    const e=other(c);
    const hit=inRect(e.x,e.y,{ox:c.x,oy:c.y,angle:c.facing,len:Q_LEN+e.radius,half:Q_HALF+e.radius*0.5});
    if(hit){
      dealDamage(e,55,c);
      if(c.qStacks===1) playSfx(c.key==='yasuo'?'yasuo_q3ready':'yone_q3ready');   // 2타 적중 → 3타 강화 Q 준비
      c.qStacks=Math.min(2,c.qStacks+1); c.qLastHit=S.now;
      S.effects.push({type:'qhit',x:e.x,y:e.y,start:S.now,dur:280,col:c.color});
      if(c.key==='yone') playSfx('yone_qhit');
    } else if(c.key==='yone'){
      playSfx('yone_q');
    }
  }
}

export function castFlash(c){
  if(S.now<c.cds.flash || c.dash || c.casting || S.now<c.airborneUntil) return;
  c.cds.flash=S.now+FLASH_CD;
  const d=Q_LEN*2/3;                       // Q 사거리의 2/3
  const fromX=c.x, fromY=c.y;
  c.x=clampX(c.x+Math.cos(c.facing)*d);
  c.y=clampY(c.y+Math.sin(c.facing)*d);
  S.effects.push({type:'flash',x:fromX,y:fromY,start:S.now,dur:340});
  S.effects.push({type:'flash',x:c.x,y:c.y,start:S.now,dur:340});
}

export function castW(c){
  if(S.now<c.cds.w || c.dash || c.casting) return;
  c.facing=aimAngle(c);
  c.casting={type:'w', start:S.now, endTime:S.now+W_CAST_DUR};   // 시전 끝날 때까지 이동 불가
  if(c.key==='yasuo'){                     // 바람 장벽
    c.cds.w=S.now+CD.yasuo.w;
    playSfx('yasuo_w');
    S.walls.push({owner:c, x:c.x+Math.cos(c.facing)*58, y:c.y+Math.sin(c.facing)*58,
      angle:c.facing, half:78, start:S.now, expireAt:S.now+4000});
  } else {                                 // 부채꼴 베기
    c.cds.w=S.now+CD.yone.w;
    playSfx('yone_w');
    const e=other(c), range=190, half=Math.PI/4;
    const d=dist(c,e);
    let hit=false;
    if(d<range){
      const a=Math.atan2(e.y-c.y,e.x-c.x);
      if(Math.abs(angDiff(a,c.facing))<half) hit=true;
    }
    if(hit){ dealDamage(e,55,c); c.shield=Math.min(c.shield+120,200); c.shieldUntil=S.now+2000; playSfx('yone_whit'); }
    S.effects.push({type:'cone',x:c.x,y:c.y,angle:c.facing,range,half,start:S.now,dur:400,col:c.color});
  }
}

export function castE(c){
  if(c.casting) return;
  if(c.key==='yasuo'){
    if(S.now<c.cds.e || c.dash) return;
    const e=other(c), d=dist(c,e);
    if(S.now<e.eMarkUntil) return;           // 원이 사라질 때까지 같은 상대에게 다시 못 씀
    if(d>YASUO_E_RANGE) return;             // 사거리 내 적 없음
    c.cds.e=S.now+CD.yasuo.e;
    playSfx('yasuo_e');
    const ang=Math.atan2(e.y-c.y,e.x-c.x);
    const lx=e.x+Math.cos(ang)*(c.radius+e.radius);   // 상대 앞이 아니라 상대를 지나 바로 뒤까지 이동
    const ly=e.y+Math.sin(ang)*(c.radius+e.radius);
    startDashTo(c,lx,ly,'yasuoEdash',0.8);  // 속도 0.8배로 감속, 회전베기는 도중에 Q를 눌러야만 전환
  } else {                                 // 요네 영혼
    if(c.soul){ returnSoul(c); return; }   // 다시 눌러 복귀
    if(S.now<c.cds.e || c.dash) return;
    c.cds.e=S.now+CD.yone.e;
    c.facing=aimAngle(c);
    c.soul={returnX:c.x,returnY:c.y,endTime:S.now+5000,accum:0,markTarget:null,start:S.now};
    c.speedBuffUntil=S.now+5000;
    startYoneE();
    startDashForward(c,290*0.5,'yoneEdash');
  }
}

export function returnSoul(c){
  const s=c.soul; if(!s) return;
  c.soul=null;
  c.speedBuffUntil=S.now;
  stopYoneE();
  playSfx('yone_efinish');
  startDashTo(c,s.returnX,s.returnY,'soulReturn');
  if(s.markTarget && s.markTarget.hp>0){
    const dmg=25+0.25*s.accum;             // 준 피해 대비 고정 대미지
    S.effects.push({type:'return',x:s.markTarget.x,y:s.markTarget.y,start:S.now,dur:450,col:c.color});
    S.effects.push({type:'markpop',x:s.markTarget.x,y:s.markTarget.y,start:S.now,dur:600});
    dealDamage(s.markTarget,dmg,c);   // 고정 대미지 → 이후 표식 제거(soul=null)
  }
}

export function castR(c){
  if(S.now<c.cds.r || c.dash || c.casting) return;
  const e=other(c);
  if(c.key==='yasuo'){                      // 최후의 심판 — 공중 상태에서만
    if(S.now>=e.airborneUntil) return;
    c.cds.r=S.now+CD.yasuo.r;
    const ang=Math.atan2(c.y-e.y,c.x-e.x);
    c.x=clampX(e.x+Math.cos(ang)*(c.radius+e.radius));
    c.y=clampY(e.y+Math.sin(ang)*(c.radius+e.radius));
    e.airborneUntil=S.now+1000;
    dealDamage(e,200,c);
    c.passive=1;                            // 패시브 즉시 충전
    playSfx('yasuo_r');
    const rDur=560;
    c.casting={type:'yasuoR', start:S.now, endTime:S.now+rDur};  // 검 내리꽂는 연출 동안 이동/스킬 불가
    S.effects.push({type:'yasuoRslam',x:e.x,y:e.y,start:S.now,dur:rDur,col:c.color});
  } else {                                  // 운명 결단 — 1초 대기 후 직사각형 돌진 베기
    c.cds.r=S.now+CD.yone.r;
    c.facing=aimAngle(c);
    playSfx('yone_r');
    c.casting={type:'yoneR', start:S.now, endTime:S.now+700, angle:c.facing};
  }
}
