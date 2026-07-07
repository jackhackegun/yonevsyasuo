// ---------- 사운드 (Web Audio API로 미리 디코딩해둬서 재생 지연을 없앰) ----------
import { queueSfx } from './net.js';

const SFX_FILES = {
  yasuo_e: 'audio/yasuo_e.mp3',
  yasuo_eq: 'audio/yasuo_eq.mp3',
  yasuo_eq3: 'audio/yasuo_eq3.mp3',
  yasuo_p: 'audio/yasuo_p.mp3',
  yasuo_q: 'audio/yasuo_q.mp3',
  yasuo_q3hit: 'audio/yasuo_q3hit.mp3',
  yasuo_q3ready: 'audio/yasuo_q3ready.mp3',
  yasuo_r: 'audio/yasuo_r.mp3',
  yasuo_w: 'audio/yasuo_w.mp3',
  yasuo_wblock: 'audio/yasuo_wblock.mp3',
  yone_q: 'audio/yone_q.mp3',
  yone_qhit: 'audio/yone_qhit.mp3',
  yone_q3ready: 'audio/yone_q3ready.mp3',
  yone_q3hit: 'audio/yone_q3hit.mp3',
  yone_e: 'audio/yone_e.mp3',
  yone_efinish: 'audio/yone_efinish.mp3',
  yone_w: 'audio/yone_w.mp3',
  yone_whit: 'audio/yone_whit.mp3',
  yone_r: 'audio/yone_r.mp3',
};

let audioCtx=null;
function getCtx(){
  if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended') audioCtx.resume();
  return audioCtx;
}

// 페이지 로드 즉시(메뉴 화면 단계에서) 전부 fetch + 디코딩해서 재생 시점의 지연을 없앤다
const buffers={};
for(const [name,src] of Object.entries(SFX_FILES)){
  fetch(src)
    .then(res=>res.arrayBuffer())
    .then(ab=>getCtx().decodeAudioData(ab))
    .then(buf=>{ buffers[name]=buf; })
    .catch(()=>{});
}

const FAST_RATE=1.25;   // 요네 R을 제외한 모든 음원을 살짝 빠르게 재생 (재생 지연은 이미 사전 디코딩으로 해결됨)

function playBuffer(buf,volume,rate=1){
  const ctx=getCtx();
  const src=ctx.createBufferSource();
  src.buffer=buf;
  src.playbackRate.value=rate;
  const gain=ctx.createGain();
  gain.gain.value=volume;
  src.connect(gain).connect(ctx.destination);
  src.start();
  return src;
}

export function playSfx(name){
  queueSfx(name);    // 호스트일 땐 게스트에게도 전달 (게스트/로컬에선 no-op)
  const buf=buffers[name];
  if(!buf) return;   // 아주 드물게 최초 디코딩이 안 끝난 시점이면 그냥 스킵
  playBuffer(buf,0.5, name==='yone_r'?1:FAST_RATE);
}

// 요네 E(영혼 분리) 지속음 — 몸으로 복귀하기 전까지 재생, 복귀 시 도중에 멈춰야 함
let yoneESource=null;
export function startYoneE(){
  stopYoneE();
  queueSfx('yoneE_start');
  const buf=buffers['yone_e'];
  if(!buf) return;
  yoneESource=playBuffer(buf,0.5,FAST_RATE);
}
export function stopYoneE(){
  if(yoneESource){ queueSfx('yoneE_stop'); try{ yoneESource.stop(); }catch(e){} yoneESource=null; }
}

const bgm=new Audio('audio/lol_bgm.mp3');
bgm.preload='auto';
bgm.loop=true;
bgm.volume=0.18;

export function playBgm(){
  getCtx();   // 사용자 제스처 시점에 오디오 컨텍스트를 활성화
  bgm.currentTime=0;
  bgm.play().catch(()=>{});
}
export function stopBgm(){
  bgm.pause();
  bgm.currentTime=0;
}
