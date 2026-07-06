import { canvas } from './dom.js';
import { S, keys } from './state.js';
import { ARENA_W, ARENA_H } from './constants.js';
import { castFlash, castQ, castW, castE, castR, returnSoul } from './skills.js';

// ---------- 좌표 변환 ----------
export function toWorld(clientX,clientY){
  const r=canvas.getBoundingClientRect();
  return { x:(clientX-r.left)*(ARENA_W/r.width), y:(clientY-r.top)*(ARENA_H/r.height) };
}

const MOVE=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
const SKILL={KeyQ:'q',KeyW:'w',KeyE:'e',KeyR:'r'};

export function onKey(e,down){
  // e.code = 물리적 키 위치라 한/영(IME) 상태와 무관하게 동작
  if(MOVE.includes(e.code)){
    e.preventDefault();
    if(down) keys.add(e.code); else keys.delete(e.code);
    return;
  }
  if(e.code===S.flashKey){                 // 점멸
    if(down && S.state==='playing'){ e.preventDefault(); castFlash(S.player); }
    return;
  }
  if(S.state!=='playing') return;
  const slot=SKILL[e.code];
  if(!slot) return;
  e.preventDefault();
  const c=S.player;

  if(down){
    if(e.repeat) return;                          // 키 반복입력(길게 누름) 무시
    if(S.now<c.airborneUntil) return;
    if(c.casting) return;                          // 궁 대기 중엔 입력 무시
    if(slot==='e' && c.key==='yone' && c.soul){ returnSoul(c); return; }  // 영혼 복귀는 즉시
    if(c.dash){
      // 야스오가 E로 돌진하는 도중일 때만 Q를 눌러 즉시 회전베기로 전환
      if(slot==='q' && c.key==='yasuo' && c.dash.hitType==='yasuoEdash') castQ(c);
      return;
    }
    if(slot==='r'){ castR(c); return; }            // R은 조준이 필요없어 즉시 발동
    if(!c.hold) c.hold={slot,start:S.now};           // Q/W/E: 누르고 있는 동안 사거리 표시, 떼면 발동
    return;
  }

  // 키를 뗐을 때 — 충전 중이던 스킬을 실제로 발동
  if(c.hold && c.hold.slot===slot){
    c.hold=null;
    if(S.now<c.airborneUntil || c.casting || c.dash) return;  // 충전 중 상태이상 걸리면 취소
    if(slot==='q') castQ(c);
    else if(slot==='w') castW(c);
    else if(slot==='e') castE(c);
  }
}

// ---------- 입력 초기화 ----------
export function initInput(){
  canvas.tabIndex=0; // 키보드 포커스를 받을 수 있게
  canvas.addEventListener('mousemove',e=>{ const w=toWorld(e.clientX,e.clientY); S.mouse.x=w.x;S.mouse.y=w.y; });
  canvas.addEventListener('pointerdown',()=>canvas.focus()); // 클릭 시 포커스 확보
  canvas.addEventListener('contextmenu',e=>e.preventDefault());

  // window + canvas 양쪽에 걸어 포커스 이슈를 최소화
  window.addEventListener('keydown',e=>onKey(e,true));
  window.addEventListener('keyup',  e=>onKey(e,false));
}
