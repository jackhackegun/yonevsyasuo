import { S } from './state.js';
import { clampX, clampY, dist, other } from './utils.js';
import { SPIN_RADIUS } from './constants.js';
import { dealDamage } from './champion.js';
import { playSfx } from './audio.js';

export function startDashTo(c,tx,ty,hitType,speedMult=1){
  tx=clampX(tx);ty=clampY(ty);
  const d=Math.hypot(tx-c.x,ty-c.y);
  const dur=Math.max(120,Math.min(380,d/1.6))/speedMult;   // speedMult<1 → 더 느리게(더 오래 걸림)
  c.dash={fromX:c.x,fromY:c.y,toX:tx,toY:ty,start:S.now,dur,hitType,hitDone:false};
}
export function startDashForward(c,distpx,hitType,speedMult=1){
  startDashTo(c, c.x+Math.cos(c.facing)*distpx, c.y+Math.sin(c.facing)*distpx, hitType, speedMult);
}
export function onDashArrive(c){
  const ht=c.dash.hitType, e=other(c);
  if(ht==='yasuoSpin' || ht==='yasuoSpinKnock'){
    S.effects.push({type:'spin',x:c.x,y:c.y,start:S.now,dur:550,col:c.color,r:SPIN_RADIUS});
    if(dist(c,e)<SPIN_RADIUS){
      if(ht==='yasuoSpinKnock'){
        dealDamage(e,90,c);
        e.airborneUntil=Math.max(e.airborneUntil,S.now+1000);
        S.effects.push({type:'slam',x:e.x,y:e.y,start:S.now,dur:650,col:c.color});
      } else {
        dealDamage(e,80,c);
        if(c.qStacks===1) playSfx('yasuo_q3ready');   // 2타 적중 → 3타 강화 Q 준비
        c.qStacks=Math.min(2,c.qStacks+1); c.qLastHit=S.now;
      }
      S.effects.push({type:'qhit',x:e.x,y:e.y,start:S.now,dur:280,col:c.color});
    }
  }
}
