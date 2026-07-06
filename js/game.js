import { canvas, ctx } from './dom.js';
import { S, keys, setOnDeath } from './state.js';
import { ARENA_W, ARENA_H } from './constants.js';
import { makeChampion } from './champion.js';
import { update } from './update.js';
import { render } from './render.js';
import { playBgm, stopBgm } from './audio.js';

// ---------- 루프 ----------
export function loop(ts){
  S.now=ts;
  const dt=Math.min(50, ts-S.lastTime); S.lastTime=ts;
  if(S.state==='playing') update(dt);
  else{ // 대기/종료 화면에서도 만료된 이펙트는 계속 정리 (오래된 t값이 남아있는 것 방지)
    S.effects=S.effects.filter(e=>S.now-e.start<e.dur);
    S.walls=S.walls.filter(w=>S.now<w.expireAt);
  }
  render();
  requestAnimationFrame(loop);
}

// ---------- 게임 흐름 ----------
export function startGame(){
  const otherKey=S.playerKey==='yasuo'?'yone':'yasuo';
  S.player=makeChampion(S.playerKey,180,ARENA_H/2,false);
  S.enemy =makeChampion(otherKey,ARENA_W-180,ARENA_H/2,true);
  S.projectiles=[];S.walls=[];S.effects=[];
  keys.clear();
  S.state='playing'; S.lastTime=performance.now();
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('over').classList.add('hidden');
  canvas.focus();   // 키 입력을 바로 받도록 포커스
  playBgm();
}
export function endGame(winner){
  S.state='over';
  stopBgm();
  const el=document.getElementById('winName');
  el.textContent=winner.name;
  el.className='winner '+(winner.key==='yasuo'?'a':'b');
  document.getElementById('over').classList.remove('hidden');
}

// ---------- 해상도 ----------
export function fit(){
  const dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=ARENA_W*dpr; canvas.height=ARENA_H*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
}

// ---------- 초기화 / 이벤트 바인딩 wiring ----------
export function initGame(){
  setOnDeath(endGame);

  // 챔피언 선택
  document.querySelectorAll('.card').forEach(card=>{
    card.addEventListener('click',()=>{
      document.querySelectorAll('.card').forEach(c=>c.classList.remove('sel'));
      card.classList.add('sel');
      S.playerKey=card.dataset.champ;
    });
  });
  document.getElementById('startBtn').addEventListener('click',startGame);
  document.querySelectorAll('.fbtn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      document.querySelectorAll('.fbtn').forEach(b=>b.classList.remove('sel'));
      btn.classList.add('sel');
      S.flashKey=btn.dataset.flash;
    });
  });  document.getElementById('againBtn').addEventListener('click',startGame);
  document.getElementById('menuBtn').addEventListener('click',()=>{
    S.state='menu';
    stopBgm();
    document.getElementById('over').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
  });

  fit(); window.addEventListener('resize',fit);
  requestAnimationFrame(loop);
}
