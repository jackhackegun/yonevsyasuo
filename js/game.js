import { canvas, ctx } from './dom.js';
import { S, setOnDeath } from './state.js';
import { ARENA_W, ARENA_H, CHAMPS } from './constants.js';
import { makeChampion } from './champion.js';
import { update } from './update.js';
import { render } from './render.js';
import { playBgm, stopBgm, playSfx, startYoneE, stopYoneE } from './audio.js';
import { NET, netOn, netSend, createRoom, joinRoom, disconnect, netAvailable } from './net.js';
import { buildSnap, applySnap, guestSmooth } from './snapshot.js';
import { handleKey } from './input.js';

const $=id=>document.getElementById(id);

// ---------- 루프 ----------
let lastSnapSent=0;
function tick(ts){
  const guest = NET.mode==='guest' && NET.hasClock;   // 게스트는 호스트 시계 기준으로 렌더링
  if(S.state==='playing' && !guest){
    // 밀린 시간을 최대 50ms 단위로 쪼개 시뮬레이션 —
    // 백그라운드 탭에서 타이머가 1초 간격으로 뜸해져도 게임은 실시간으로 진행된다
    let acc=Math.max(0,Math.min(2000, ts-S.lastTime));
    let now=ts-acc;
    while(acc>0 && S.state==='playing'){
      const step=Math.min(50,acc);
      now+=step; acc-=step;
      S.now=now;
      update(step);
    }
    S.now=ts;
    if(NET.mode==='host' && NET.peerConnected && ts-lastSnapSent>=33){
      lastSnapSent=ts; netSend(buildSnap());
    }
  } else {
    S.now = guest? performance.now()+NET.clockOffset : ts;
    const gdt=Math.min(50, ts-S.lastTime);
    if(S.state==='playing') guestSmooth(gdt);
    // 대기/종료 화면에서도 만료된 이펙트는 계속 정리 (오래된 t값이 남아있는 것 방지)
    S.effects=S.effects.filter(e=>S.now-e.start<e.dur);
    S.walls=S.walls.filter(w=>S.now<w.expireAt);
  }
  const dt=Math.min(50, ts-S.lastTime);
  S.lastTime=ts;
  if(!document.hidden) render(dt);
}
export function loop(ts){
  tick(ts);
  requestAnimationFrame(loop);
}

// ---------- 게임 흐름 ----------
export function startGame(){
  const otherKey=S.playerKey==='yasuo'?'yone':'yasuo';
  const vsHuman = NET.mode==='host' && NET.peerConnected;
  S.player=makeChampion(S.playerKey,180,ARENA_H/2,false);
  S.enemy =makeChampion(otherKey,ARENA_W-180,ARENA_H/2,!vsHuman);
  S.projectiles=[];S.walls=[];S.effects=[];
  S.state='playing'; S.lastTime=performance.now();
  $('menu').classList.add('hidden');
  $('over').classList.add('hidden');
  canvas.focus();   // 키 입력을 바로 받도록 포커스
  playBgm();
  if(vsHuman) netSend({t:'start', hostChamp:S.playerKey});
}

// 게스트: 호스트가 고른 챔피언의 반대편을 받는다. 시뮬레이션은 호스트가 담당.
function startAsGuest(hostChamp){
  S.playerKey = hostChamp==='yasuo'?'yone':'yasuo';
  S.player=makeChampion(S.playerKey,ARENA_W-180,ARENA_H/2,false);
  S.enemy =makeChampion(hostChamp,180,ARENA_H/2,false);
  S.projectiles=[];S.walls=[];S.effects=[];
  S.state='playing'; S.lastTime=performance.now();
  NET.hasClock=false;   // 새 판마다 시계 재동기화
  $('menu').classList.add('hidden');
  $('over').classList.add('hidden');
  canvas.focus();
  playBgm();
}

function showOver(winnerKey){
  S.state='over';
  stopBgm(); stopYoneE();
  const el=$('winName');
  el.textContent=CHAMPS[winnerKey].name;
  el.className='winner '+(winnerKey==='yasuo'?'a':'b');
  $('againBtn').style.display = NET.mode==='guest' ? 'none' : '';
  $('overNote').textContent = NET.mode==='guest' ? '호스트가 "다시 하기"를 누르면 재대결이 시작돼요' : '';
  $('over').classList.remove('hidden');
}

export function endGame(winner){
  showOver(winner.key);
  if(NET.mode==='host' && NET.peerConnected) netSend({t:'over', winnerKey:winner.key});
}

// ---------- 온라인 대전 UI ----------
function setMpStatus(txt,cls){
  const el=$('mpStatus');
  el.textContent=txt;
  el.className='mp-status'+(cls?' '+cls:'');
}
function lockGuestUI(){
  document.querySelectorAll('.card').forEach(c=>c.classList.add('locked'));
  $('startBtn').style.display='none';
  $('hostBtn').disabled=true; $('joinBtn').disabled=true; $('codeInput').disabled=true;
}
function unlockUI(){
  document.querySelectorAll('.card').forEach(c=>c.classList.remove('locked'));
  $('startBtn').style.display='';
  $('hostBtn').disabled=false; $('joinBtn').disabled=false; $('codeInput').disabled=false;
}
function backToMenu(statusTxt){
  S.state='menu';
  stopBgm(); stopYoneE();
  $('over').classList.add('hidden');
  $('menu').classList.remove('hidden');
  unlockUI();
  if(statusTxt) setMpStatus(statusTxt,'warn');
}

function initNet(){
  netOn('created', m=>{
    NET.mode='host'; NET.roomCode=m.code;
    setMpStatus('방 코드: '+m.code+' — 친구가 참가하길 기다리는 중…','ok');
    $('hostBtn').disabled=true; $('joinBtn').disabled=true; $('codeInput').disabled=true;
  });
  netOn('joined', m=>{
    NET.mode='guest'; NET.peerConnected=true;
    setMpStatus('참가 완료! 호스트가 챔피언을 고르고 시작할 거예요…','ok');
    lockGuestUI();
  });
  netOn('peer', m=>{
    if(m.joined){
      NET.peerConnected=true;
      setMpStatus('친구 참가 완료! 챔피언을 고르고 결투를 시작하세요 (친구는 자동으로 반대 챔피언)','ok');
    } else {
      disconnect();
      backToMenu('상대와의 연결이 끊어졌어요. 다시 방을 만들어 주세요.');
    }
  });
  netOn('err', m=>{ disconnect(); setMpStatus(m.msg,'warn'); });
  netOn('start', m=>{ if(NET.mode==='guest') startAsGuest(m.hostChamp); });
  netOn('key', m=>{ if(NET.mode==='host') handleKey(S.enemy, m.k, m.down); });
  netOn('over', m=>{ if(NET.mode==='guest') showOver(m.winnerKey); });
  netOn('snap', m=>{
    if(NET.mode!=='guest' || S.state!=='playing') return;
    applySnap(m);
    for(const s of m.sfx||[]){
      if(s==='yoneE_start') startYoneE();
      else if(s==='yoneE_stop') stopYoneE();
      else playSfx(s);
    }
  });
  netOn('_close', ()=>{
    if(NET.mode==='local') return;
    disconnect();
    backToMenu('서버와의 연결이 끊어졌어요.');
  });
  netOn('_error', ()=>{ setMpStatus('서버에 연결할 수 없어요. 서버가 켜져 있는지 확인해 주세요.','warn'); });

  $('hostBtn').addEventListener('click',()=>{
    if(!netAvailable()){ setMpStatus('온라인 대결은 서버로 접속해야 해요 — 터미널에서 npm start 후 http://localhost:3000 으로 열어 주세요.','warn'); return; }
    setMpStatus('방을 만드는 중…');
    createRoom();
  });
  $('joinBtn').addEventListener('click',()=>{
    if(!netAvailable()){ setMpStatus('온라인 대결은 서버로 접속해야 해요 — 터미널에서 npm start 후 http://localhost:3000 으로 열어 주세요.','warn'); return; }
    const code=$('codeInput').value.trim().toUpperCase();
    if(code.length!==4){ setMpStatus('4글자 방 코드를 입력해 주세요.','warn'); return; }
    setMpStatus('방에 참가하는 중…');
    joinRoom(code);
  });
  $('codeInput').addEventListener('input',e=>{ e.target.value=e.target.value.toUpperCase(); });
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
      if(NET.mode==='guest') return;   // 게스트는 호스트의 선택에 따라 자동 배정
      document.querySelectorAll('.card').forEach(c=>c.classList.remove('sel'));
      card.classList.add('sel');
      S.playerKey=card.dataset.champ;
    });
  });
  $('startBtn').addEventListener('click',startGame);
  document.querySelectorAll('.fbtn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      document.querySelectorAll('.fbtn').forEach(b=>b.classList.remove('sel'));
      btn.classList.add('sel');
      S.flashKey=btn.dataset.flash;
    });
  });
  $('againBtn').addEventListener('click',startGame);
  $('menuBtn').addEventListener('click',()=>{
    const wasOnline=NET.mode!=='local';
    if(wasOnline) disconnect();   // 온라인 세션 종료 후 메뉴로
    backToMenu(wasOnline?'온라인 세션을 종료했어요. 다시 방을 만들거나 참가할 수 있어요.':null);
  });

  initNet();
  fit(); window.addEventListener('resize',fit);
  requestAnimationFrame(loop);
  // 탭이 백그라운드로 가면 requestAnimationFrame이 멈추므로,
  // 인터벌 폴백으로 시뮬레이션을 계속 돌린다 (온라인 대전 중 호스트가 탭을 내려도 게임이 안 멈추게)
  setInterval(()=>{
    const now=performance.now();
    if(now-S.lastTime>80) tick(now);
  },40);
}
