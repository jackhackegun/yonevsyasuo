import { canvas } from './dom.js';
import { S } from './state.js';
import { ARENA_W, ARENA_H } from './constants.js';
import { castFlash, castQ, castW, castE, castR, returnSoul } from './skills.js';
import { NET, netSend } from './net.js';

// ---------- 좌표 변환 ----------
export function toWorld(clientX,clientY){
  const r=canvas.getBoundingClientRect();
  return { x:(clientX-r.left)*(ARENA_W/r.width), y:(clientY-r.top)*(ARENA_H/r.height) };
}

const MOVE_CODE={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
const SKILL_CODE={KeyQ:'q',KeyW:'w',KeyE:'e',KeyR:'r'};
const DIRS=['up','down','left','right'];

// 챔피언 하나에 대한 의미 단위 키 처리.
// 호스트는 게스트가 보낸 입력도 이 함수로 S.enemy에 적용한다.
export function handleKey(c,k,down){
  if(!c || S.state!=='playing') return;
  if(DIRS.includes(k)){
    if(down) c.keys.add(k); else c.keys.delete(k);
    return;
  }
  if(k==='flash'){ if(down) castFlash(c); return; }
  if(!['q','w','e','r'].includes(k)) return;

  if(down){
    if(S.now<c.airborneUntil) return;
    if(c.casting) return;                          // 궁 대기 중엔 입력 무시
    if(k==='e' && c.key==='yone' && c.soul){ returnSoul(c); return; }  // 영혼 복귀는 즉시
    if(c.dash){
      // 야스오가 E로 돌진하는 도중일 때만 Q를 눌러 즉시 회전베기로 전환
      if(k==='q' && c.key==='yasuo' && c.dash.hitType==='yasuoEdash') castQ(c);
      return;
    }
    if(k==='r'){ castR(c); return; }               // R은 조준이 필요없어 즉시 발동
    if(!c.hold) c.hold={slot:k,start:S.now};       // Q/W/E: 누르고 있는 동안 사거리 표시, 떼면 발동
    return;
  }

  // 키를 뗐을 때 — 충전 중이던 스킬을 실제로 발동
  if(c.hold && c.hold.slot===k){
    c.hold=null;
    if(S.now<c.airborneUntil || c.casting || c.dash) return;  // 충전 중 상태이상 걸리면 취소
    if(k==='q') castQ(c);
    else if(k==='w') castW(c);
    else if(k==='e') castE(c);
  }
}

export function onKey(e,down){
  // 입력창(방 코드 등)에 타이핑 중일 땐 게임 키를 가로채지 않음
  if(e.target && (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')) return;
  const code=e.code;   // 물리적 키 위치라 한/영(IME) 상태와 무관하게 동작
  const k=MOVE_CODE[code]||SKILL_CODE[code]||(code===S.flashKey?'flash':null);
  if(!k) return;
  if(MOVE_CODE[code] || S.state==='playing') e.preventDefault();
  if(down && e.repeat) return;                     // 키 반복입력(길게 누름) 무시
  if(S.state!=='playing') return;

  if(NET.mode==='guest'){
    // 게스트: 입력을 호스트로 전송, 로컬에는 사거리 미리보기용 hold만 유지
    netSend({t:'key',k,down});
    const c=S.player;
    if(c && ['q','w','e'].includes(k)){
      if(down){ if(!c.hold) c.hold={slot:k,start:S.now}; }
      else if(c.hold && c.hold.slot===k) c.hold=null;
    }
    return;
  }
  handleKey(S.player,k,down);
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
