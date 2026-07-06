import { ARENA_W, ARENA_H } from './constants.js';
import { S } from './state.js';

// ---------- 유틸 ----------
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const clampX=x=>Math.max(24,Math.min(ARENA_W-24,x));
export const clampY=y=>Math.max(24,Math.min(ARENA_H-24,y));
export const other=c=>c===S.player?S.enemy:S.player;
export function angDiff(a,b){let d=a-b;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d;}

// ---------- 대쉬 ----------
export function inRect(px,py,r){
  const dx=px-r.ox, dy=py-r.oy;
  const along= dx*Math.cos(r.angle)+dy*Math.sin(r.angle);
  const perp = -dx*Math.sin(r.angle)+dy*Math.cos(r.angle);
  return along>=-14 && along<=r.len && Math.abs(perp)<=r.half;
}

// ---------- 투사체 ----------
export function segHit(ax,ay,bx,by,cx,cy,dx,dy){
  const d1x=bx-ax,d1y=by-ay,d2x=dx-cx,d2y=dy-cy;
  const den=d1x*d2y-d1y*d2x; if(Math.abs(den)<1e-6) return false;
  const t=((cx-ax)*d2y-(cy-ay)*d2x)/den;
  const u=((cx-ax)*d1y-(cy-ay)*d1x)/den;
  return t>=0&&t<=1&&u>=0&&u<=1;
}
