import { ctx } from './dom.js';
import { S } from './state.js';
import { ARENA_W, ARENA_H, CD, ABILS, Q_LEN, Q_HALF, FLASH_CD, YONE_Q3_RANGE, YASUO_E_RANGE } from './constants.js';
import { dist, other, angDiff } from './utils.js';
import { PORTRAITS } from './assets.js';

let frameDt=16;   // render()가 받은 이번 프레임 경과시간 (챔피언 보간용)

// ---------- 유틸 ----------
function rr(g,x,y,w,h,r){   // 둥근 사각형 path
  g.beginPath();
  g.moveTo(x+r,y);
  g.arcTo(x+w,y,x+w,y+h,r);
  g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);
  g.arcTo(x,y,x+w,y,r);
  g.closePath();
}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

// ---------- 배경 (한 번만 오프스크린에 그려두는 돌바닥 아레나) ----------
let bg=null;
function buildBackground(){
  const sc=2;
  bg=document.createElement('canvas');
  bg.width=ARENA_W*sc; bg.height=ARENA_H*sc;
  const g=bg.getContext('2d');
  g.scale(sc,sc);
  const rnd=mulberry32(7);
  g.fillStyle='#0a0d16'; g.fillRect(0,0,ARENA_W,ARENA_H);
  // 돌 타일 — 타일마다 밝기 편차 + 얕은 입체감 + 잔금
  const T=50;
  for(let y=0;y<ARENA_H;y+=T){
    for(let x=0;x<ARENA_W;x+=T){
      const l=6.5+rnd()*3.5;
      g.fillStyle=`hsl(${222+rnd()*12},${24+rnd()*10}%,${l}%)`;
      g.fillRect(x+1,y+1,T-2,T-2);
      g.fillStyle='rgba(255,255,255,0.03)';
      g.fillRect(x+1,y+1,T-2,2);
      g.fillStyle='rgba(0,0,0,0.28)';
      g.fillRect(x+1,y+T-3,T-2,2);
      if(rnd()<0.15){
        g.strokeStyle='rgba(0,0,0,.32)'; g.lineWidth=1;
        g.beginPath();
        let cx=x+8+rnd()*(T-16), cy=y+6+rnd()*(T-12);
        g.moveTo(cx,cy);
        for(let i=0;i<3;i++){ cx+=rnd()*14-7; cy+=6+rnd()*8; g.lineTo(cx,cy); }
        g.stroke();
      }
    }
  }
  // 중앙 결투 문양 — 금테 원 + 양 진영 반원 + 다이아
  const mx=ARENA_W/2, my=ARENA_H/2;
  g.save(); g.translate(mx,my);
  g.strokeStyle='rgba(215,180,106,.32)'; g.lineWidth=3;
  g.beginPath(); g.arc(0,0,150,0,Math.PI*2); g.stroke();
  g.strokeStyle='rgba(215,180,106,.15)'; g.lineWidth=1.5;
  g.beginPath(); g.arc(0,0,162,0,Math.PI*2); g.stroke();
  g.beginPath(); g.arc(0,0,120,0,Math.PI*2); g.stroke();
  g.lineWidth=10;
  g.strokeStyle='rgba(56,201,232,.10)';
  g.beginPath(); g.arc(0,0,136,Math.PI*0.55,Math.PI*1.45); g.stroke();
  g.strokeStyle='rgba(225,75,60,.10)';
  g.beginPath(); g.arc(0,0,136,-Math.PI*0.45,Math.PI*0.45); g.stroke();
  g.fillStyle='rgba(215,180,106,.22)';
  g.beginPath(); g.moveTo(0,-14); g.lineTo(10,0); g.lineTo(0,14); g.lineTo(-10,0); g.closePath(); g.fill();
  g.restore();
  // 중앙선
  g.strokeStyle='rgba(215,180,106,.13)'; g.setLineDash([6,12]); g.lineWidth=1.5;
  g.beginPath(); g.moveTo(mx,0); g.lineTo(mx,ARENA_H); g.stroke(); g.setLineDash([]);
  // 중앙 조명
  const light=g.createRadialGradient(mx,my-40,60,mx,my,560);
  light.addColorStop(0,'rgba(255,230,180,.05)');
  light.addColorStop(.5,'rgba(120,150,220,.03)');
  light.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=light; g.fillRect(0,0,ARENA_W,ARENA_H);
  // 비네트
  const vg=g.createRadialGradient(mx,my,220,mx,my,640);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,.55)');
  g.fillStyle=vg; g.fillRect(0,0,ARENA_W,ARENA_H);
  // 외곽 금테
  g.strokeStyle='rgba(215,180,106,.25)'; g.lineWidth=2;
  g.strokeRect(6,6,ARENA_W-12,ARENA_H-12);
}

// ---------- 벚꽃잎 (배경 분위기) ----------
const petals=[];
function newPetal(anywhere){
  return {
    x:Math.random()*ARENA_W,
    y:anywhere? Math.random()*ARENA_H : -12,
    vx:14+Math.random()*26, vy:12+Math.random()*20,   // 바람에 실려 오른쪽 아래로
    rot:Math.random()*7, vr:(Math.random()-0.5)*3,
    size:2.5+Math.random()*3, sway:Math.random()*7,
    a:0.22+Math.random()*0.3,
  };
}
for(let i=0;i<26;i++) petals.push(newPetal(true));
function drawPetals(dt){
  const t=dt/1000;
  for(const p of petals){
    p.x+=p.vx*t; p.y+=p.vy*t+Math.sin(S.now/700+p.sway)*0.25;
    p.rot+=p.vr*t;
    if(p.y>ARENA_H+12 || p.x>ARENA_W+12){
      Object.assign(p,newPetal(false));
      if(Math.random()<0.5){ p.x=-10; p.y=Math.random()*ARENA_H; }
    }
    ctx.save();
    ctx.translate(p.x,p.y); ctx.rotate(p.rot);
    ctx.globalAlpha=p.a;
    ctx.fillStyle='#ffb7c5';
    ctx.beginPath(); ctx.ellipse(0,0,p.size,p.size*0.55,0,0,7); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha=1;
}

// ---------- 바람 결 (은은한 흐름선) ----------
const winds=[];
for(let i=0;i<4;i++) winds.push({x:Math.random()*ARENA_W,y:60+Math.random()*(ARENA_H-120),len:120+Math.random()*160,sp:60+Math.random()*80,a:0.05+Math.random()*0.05});
function drawWinds(dt){
  const t=dt/1000;
  for(const w of winds){
    w.x+=w.sp*t;
    if(w.x-w.len>ARENA_W){ w.x=-20; w.y=40+Math.random()*(ARENA_H-100); }
    const grad=ctx.createLinearGradient(w.x-w.len,w.y,w.x,w.y);
    grad.addColorStop(0,'rgba(200,220,255,0)');
    grad.addColorStop(1,'rgba(200,220,255,'+w.a+')');
    ctx.strokeStyle=grad; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(w.x-w.len,w.y+6);
    ctx.quadraticCurveTo(w.x-w.len/2,w.y-4,w.x,w.y+2);
    ctx.stroke();
  }
}

// ---------- 파티클 ----------
const parts=[];
function spawn(x,y,{n=10,col='#fff',sp=140,size=2.5,life=500,grav=0}={}){
  for(let i=0;i<n;i++){
    const a=Math.random()*Math.PI*2;
    const v=sp*(0.3+Math.random()*0.9);
    parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:size*(0.6+Math.random()*0.8),col,life:life*(0.7+Math.random()*0.6),age:0,grav});
  }
  if(parts.length>420) parts.splice(0,parts.length-420);
}
function drawParticles(dt){
  const t=dt/1000;
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    p.age+=dt;
    if(p.age>=p.life){ parts.splice(i,1); continue; }
    p.x+=p.vx*t; p.y+=p.vy*t; p.vy+=p.grav*t;
    const damp=Math.pow(0.35,t);
    p.vx*=damp; p.vy*=damp;
    const k=1-p.age/p.life;
    ctx.globalAlpha=k*0.9;
    ctx.fillStyle=p.col;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.size*k+0.4,0,7); ctx.fill();
  }
  ctx.restore(); ctx.globalAlpha=1;
}

// ---------- 화면 흔들림 ----------
let shakeMag=0;
function addShake(m){ shakeMag=Math.min(14,Math.max(shakeMag,m)); }

// ---------- 이펙트 최초 등장 감지 → 파티클/흔들림 트리거 (호스트/게스트 공용) ----------
let seenFx=new Set();
function scanEffects(){
  const now=new Set();
  for(const e of S.effects){
    if(e.id===undefined) e.id=++S._eid;
    now.add(e.id);
    if(!seenFx.has(e.id)) triggerFx(e);
  }
  seenFx=now;
}
function triggerFx(e){
  const c=e.col||'#fff';
  switch(e.type){
    case 'qhit':       spawn(e.x,e.y,{n:12,col:c,sp:190,life:380}); spawn(e.x,e.y,{n:5,col:'#ffffff',sp:230,life:260,size:1.8}); addShake(3); break;
    case 'slam':       spawn(e.x,e.y,{n:18,col:c,sp:240,life:520}); spawn(e.x,e.y,{n:10,col:'#cfd6e4',sp:120,life:600,size:3,grav:60}); addShake(7); break;
    case 'yasuoRslam': spawn(e.x,e.y,{n:26,col:'#ffffff',sp:300,life:500}); spawn(e.x,e.y,{n:16,col:c,sp:180,life:700,size:3,grav:80}); addShake(12); break;
    case 'markpop':    spawn(e.x,e.y,{n:20,col:'#ff5040',sp:230,life:520}); addShake(6); break;
    case 'flash':      spawn(e.x,e.y,{n:14,col:'#ffe14d',sp:200,life:350}); break;
    case 'block':      spawn(e.x,e.y,{n:10,col:'#bff3ff',sp:160,life:320}); break;
    case 'shieldpop':  spawn(e.x,e.y,{n:12,col:'#ffe08a',sp:150,life:400}); break;
    case 'rslash':     addShake(6); break;
    case 'return':     spawn(e.x,e.y,{n:10,col:c,sp:120,life:380}); break;
    case 'spin':       spawn(e.x,e.y,{n:8,col:c,sp:170,life:340}); break;
  }
}

// ---------- 아레나 ----------
function drawArena(){
  if(!bg) buildBackground();
  ctx.drawImage(bg,0,0,ARENA_W,ARENA_H);
  // 중앙 문양이 은은하게 숨쉬는 빛
  const pulse=0.045+Math.sin(S.now/1400)*0.02;
  ctx.strokeStyle='rgba(215,180,106,'+pulse+')'; ctx.lineWidth=8;
  ctx.beginPath(); ctx.arc(ARENA_W/2,ARENA_H/2,150,0,7); ctx.stroke();
}

function drawWall(w){
  const perp=w.angle+Math.PI/2;
  const x1=w.x+Math.cos(perp)*w.half, y1=w.y+Math.sin(perp)*w.half;
  const x2=w.x-Math.cos(perp)*w.half, y2=w.y-Math.sin(perp)*w.half;
  const life=(w.expireAt-S.now)/4000;
  ctx.save();
  ctx.shadowColor='#7fe6ff'; ctx.shadowBlur=16;
  const g=ctx.createLinearGradient(x1,y1,x2,y2);
  g.addColorStop(0,'rgba(56,201,232,0)');g.addColorStop(.5,'rgba(56,201,232,'+(0.7*life)+')');g.addColorStop(1,'rgba(56,201,232,0)');
  ctx.strokeStyle=g; ctx.lineWidth=14; ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  for(let i=0;i<5;i++){
    const t=i/4, sx=x1+(x2-x1)*t, sy=y1+(y2-y1)*t;
    const off=Math.sin(S.now/120+i)*5;
    ctx.strokeStyle='rgba(180,245,255,'+(0.6*life)+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(sx-off,sy);ctx.lineTo(sx+off,sy);ctx.stroke();
  }
  // 벽을 타고 흐르는 바람 입자
  if(Math.random()<0.35){
    const t=Math.random();
    spawn(x1+(x2-x1)*t, y1+(y2-y1)*t, {n:1,col:'#aef0ff',sp:26,life:420,size:1.8});
  }
  ctx.restore();
}

function drawProjectile(p){
  const col=p.owner.color;
  // 지나간 자리에 바람 입자
  if(Math.random()<0.55) spawn(p.x,p.y,{n:1,col,sp:36,life:320,size:2});
  ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.angle);
  ctx.shadowColor=col; ctx.shadowBlur=20; ctx.lineCap='round';
  const rot=S.now/50;
  ctx.strokeStyle=col;
  for(let i=0;i<3;i++){
    ctx.rotate(rot+i*2.1);
    ctx.globalAlpha=0.9-i*0.22; ctx.lineWidth=7-i*1.5;
    ctx.beginPath();ctx.arc(0,0,p.radius+8-i*7,0,Math.PI*1.5);ctx.stroke();
  }
  ctx.globalAlpha=1; ctx.fillStyle='#fff';
  ctx.beginPath();ctx.arc(0,0,7,0,7);ctx.fill();
  ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,0,11,0,7);ctx.globalAlpha=.5;ctx.fill();
  ctx.restore();
}

function drawEffect(e){
  const t=Math.max(0,Math.min(1,(S.now-e.start)/e.dur));   // 항상 0~1로 고정 (음수 반지름 등 방지)
  const col=e.col||'#ffffff';
  ctx.save();
  ctx.shadowColor=col; ctx.shadowBlur=14; ctx.lineCap='round';
  if(e.type==='flash'){
    // 점멸 — 노란 섬광
    ctx.translate(e.x,e.y);
    ctx.shadowColor='#ffe14d';ctx.shadowBlur=22;ctx.globalAlpha=(1-t);
    ctx.strokeStyle='#ffe14d';ctx.lineWidth=4;ctx.lineCap='round';
    ctx.beginPath();ctx.arc(0,0,10+42*t,0,7);ctx.stroke();
    ctx.lineWidth=2.5;
    for(let i=0;i<8;i++){const a=i/8*7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*(8+22*t),Math.sin(a)*(8+22*t));
      ctx.lineTo(Math.cos(a)*(18+38*t),Math.sin(a)*(18+38*t));
      ctx.stroke();
    }
  } else if(e.type==='thrust'){
    // 검 찌르기 — 앞으로 쭉 뻗었다 들어가는 칼날
    ctx.translate(e.x,e.y);ctx.rotate(e.angle);
    const ext=t<0.45? t/0.45 : 1-(t-0.45)/0.55;   // 뻗기→회수
    const L=e.len*Math.max(0.15,ext);
    ctx.shadowBlur=18;
    ctx.globalAlpha=0.95;
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.moveTo(18,-5); ctx.lineTo(L-14,-9); ctx.lineTo(L+8,0); ctx.lineTo(L-14,9); ctx.lineTo(18,5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2.5; ctx.globalAlpha=0.9;
    ctx.beginPath(); ctx.moveTo(20,0); ctx.lineTo(L+6,0); ctx.stroke();
    ctx.globalAlpha=0.35*(1-t);
    ctx.fillStyle=col;
    ctx.fillRect(14,-Q_HALF*0.7, e.len-10, Q_HALF*1.4);
  } else if(e.type==='cone'){
    // 요네 W — 부채꼴 범위를 따라 실제로 검이 휘둘러지는 연출
    const range=e.range||190, half=e.half||Math.PI/4;
    const swingFrac=0.5;
    const st=Math.min(1,t/swingFrac);
    const curAngle=e.angle-half+st*half*2;
    const fade=t<swingFrac?1:1-(t-swingFrac)/(1-swingFrac);
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=0.5*fade; ctx.fillStyle=col;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,range,e.angle-half,curAngle);ctx.closePath();ctx.fill();
    ctx.globalAlpha=0.85*fade; ctx.strokeStyle=col; ctx.lineWidth=4; ctx.stroke();
    if(st<1){
      ctx.save();ctx.rotate(curAngle);
      ctx.shadowColor=col; ctx.shadowBlur=20;
      ctx.strokeStyle='#fff'; ctx.lineWidth=6; ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(range*0.95,0);ctx.stroke();
      ctx.globalAlpha=0.55; ctx.strokeStyle=col; ctx.lineWidth=11;
      ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(range*0.88,0);ctx.stroke();
      ctx.restore();
      // 칼끝 스파크
      if(Math.random()<0.6) spawn(e.x+Math.cos(curAngle)*range*0.9, e.y+Math.sin(curAngle)*range*0.9,{n:1,col,sp:60,life:260,size:2});
    }
  } else if(e.type==='rslash'){
    // 요네 R 베기 섬광 (직사각형)
    ctx.translate(e.x,e.y);ctx.rotate(e.angle);
    ctx.globalAlpha=0.5*(1-t); ctx.fillStyle=col;
    ctx.fillRect(0,-e.half,e.len,e.half*2);
    ctx.globalAlpha=0.95*(1-t); ctx.strokeStyle=col; ctx.lineWidth=5;
    ctx.strokeRect(0,-e.half,e.len,e.half*2);
  } else if(e.type==='spin'){
    // 야스오 360도 회전베기 — 빠르게 도는 검 한 자루
    const r=e.r||96;
    ctx.translate(e.x,e.y);
    const rot=t*Math.PI*8;
    ctx.globalAlpha=(1-t);
    ctx.save();ctx.rotate(rot-0.5);
    ctx.strokeStyle=col; ctx.lineWidth=4; ctx.lineCap='round'; ctx.globalAlpha=0.3*(1-t);
    ctx.shadowColor=col; ctx.shadowBlur=10;
    ctx.beginPath(); ctx.moveTo(-r*0.1,0); ctx.lineTo(r*0.95,0); ctx.stroke();
    ctx.restore();
    ctx.save();ctx.rotate(rot);
    ctx.globalAlpha=(1-t);
    ctx.shadowColor=col; ctx.shadowBlur=18;
    ctx.strokeStyle=col; ctx.lineWidth=7; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-r*0.15,0); ctx.lineTo(r,0); ctx.stroke();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.moveTo(-r*0.1,0); ctx.lineTo(r*0.9,0); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha=0.6*(1-t); ctx.strokeStyle=col; ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,r*0.18,0,7);ctx.stroke();
  } else if(e.type==='yasuoRslam'){
    // 야스오 R — 검을 위에서 내리꽂는 연출 (낙하 → 지면 충돌 임팩트)
    ctx.translate(e.x,e.y);
    const fall=0.32;
    if(t<fall){
      const ft=t/fall;
      const dropY=-260*(1-ft*ft);
      const tilt=(1-ft)*0.5;
      ctx.globalAlpha=0.35;
      ctx.strokeStyle=col; ctx.lineWidth=10; ctx.lineCap='round'; ctx.shadowColor=col; ctx.shadowBlur=16;
      ctx.beginPath(); ctx.moveTo(0,dropY-10); ctx.lineTo(0,dropY-130*(1-ft)); ctx.stroke();
      ctx.save();
      ctx.translate(0,dropY); ctx.rotate(tilt);
      ctx.globalAlpha=1; ctx.shadowColor=col; ctx.shadowBlur=20;
      ctx.fillStyle=col;
      ctx.beginPath();
      ctx.moveTo(-8,-72); ctx.lineTo(8,-72); ctx.lineTo(6,48); ctx.lineTo(0,60); ctx.lineTo(-6,48);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.globalAlpha=0.85;
      ctx.beginPath(); ctx.moveTo(0,-66); ctx.lineTo(0,46); ctx.stroke();
      ctx.fillStyle='#3a3226'; ctx.fillRect(-13,58,26,10);
      ctx.restore();
    } else {
      const it=Math.min(1,(t-fall)/(1-fall));
      ctx.globalAlpha=Math.max(0,0.9-it*1.4);
      ctx.fillStyle='#ffffff'; ctx.shadowColor='#fff'; ctx.shadowBlur=30;
      ctx.beginPath(); ctx.arc(0,4,26*(1-it*0.5),0,7); ctx.fill();
      ctx.globalAlpha=Math.max(0,0.9-it); ctx.strokeStyle=col; ctx.lineWidth=6-it*3;
      ctx.shadowColor=col; ctx.shadowBlur=18;
      ctx.beginPath(); ctx.ellipse(0,10,26+150*it,10+46*it,0,0,7); ctx.stroke();
      ctx.globalAlpha=Math.max(0,0.6-it*0.7); ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(0,10,14+90*it,6+26*it,0,0,7); ctx.stroke();
      ctx.globalAlpha=Math.max(0,0.85-it*0.9); ctx.strokeStyle='#ffffff'; ctx.lineWidth=2.5;
      for(let i=0;i<7;i++){
        const a=i/7*Math.PI*2;
        const len=18+95*it;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a)*6,10+Math.sin(a)*3);
        ctx.lineTo(Math.cos(a)*len,10+Math.sin(a)*len*0.35);
        ctx.stroke();
      }
      if(it<0.55){
        ctx.save();
        ctx.globalAlpha=1-it/0.55;
        ctx.shadowColor=col; ctx.shadowBlur=16;
        ctx.fillStyle=col;
        ctx.beginPath();
        ctx.moveTo(-7,-40); ctx.lineTo(7,-40); ctx.lineTo(5,18); ctx.lineTo(0,26); ctx.lineTo(-5,18);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle='#fff'; ctx.lineWidth=1.8; ctx.globalAlpha*=0.85;
        ctx.beginPath(); ctx.moveTo(0,-36); ctx.lineTo(0,16); ctx.stroke();
        ctx.fillStyle='#3a3226'; ctx.fillRect(-11,16,22,8);
        ctx.restore();
      }
    }
  } else if(e.type==='slam'){
    ctx.translate(e.x,e.y);
    for(let i=0;i<2;i++){
      ctx.globalAlpha=0.85*(1-t); ctx.strokeStyle=col; ctx.lineWidth=6;
      ctx.beginPath();ctx.arc(0,0,20+(60+i*28)*t,0,7);ctx.stroke();
    }
  } else if(e.type==='qhit'){
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=0.95*(1-t); ctx.strokeStyle=col; ctx.lineWidth=4;
    for(let i=0;i<7;i++){const a=i/7*7;ctx.beginPath();ctx.moveTo(Math.cos(a)*12,Math.sin(a)*12);ctx.lineTo(Math.cos(a)*(22+22*t),Math.sin(a)*(22+22*t));ctx.stroke();}
  } else if(e.type==='block'){
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=(1-t); ctx.strokeStyle=col; ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,10+18*t,0,7);ctx.stroke();
  } else if(e.type==='return'){
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=(1-t); ctx.strokeStyle=col; ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(0,0,48*(1-t),0,7);ctx.stroke();
  } else if(e.type==='shieldpop'){
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=(1-t); ctx.strokeStyle='#ffe08a'; ctx.lineWidth=5; ctx.shadowColor='#ffe08a';
    ctx.beginPath();ctx.arc(0,0,26+18*t,0,7);ctx.stroke();
  } else if(e.type==='markpop'){
    ctx.translate(e.x,e.y);
    ctx.globalAlpha=(1-t);
    ctx.strokeStyle='#ff3b30';ctx.lineWidth=4;ctx.shadowColor='#ff2a2a';ctx.shadowBlur=16;
    ctx.beginPath();ctx.arc(0,0,20+40*t,0,7);ctx.stroke();
    ctx.fillStyle='#ff3b30';ctx.textAlign='center';ctx.font='bold '+(30+t*20)+'px serif';
    ctx.fillText('殺', 0, -8-t*24);
  } else if(e.type==='ering'){
    // 야스오 E 적중 표식 — 대상 주위 원이 시계방향으로 사라짐 (4초)
    const tgt=e.target;
    const tx=tgt?tgt.x:e.x, ty=tgt?tgt.y:e.y;
    const r=e.radius||34;
    ctx.translate(tx,ty);
    const a0=-Math.PI/2;
    const start=a0 + t*Math.PI*2;
    const end=a0 + Math.PI*2;
    ctx.globalAlpha=0.9;
    ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.shadowBlur=12;
    ctx.beginPath(); ctx.arc(0,0,r,start,end); ctx.stroke();
  } else if(e.type==='gust'){
    // 요네 강화Q 돌진 — 앞으로 나가는 )) 모양 바람
    ctx.translate(e.x,e.y);ctx.rotate(e.angle);
    const from=e.range*0.4, to=e.range*0.7;
    const curX=from+(to-from)*t;
    ctx.globalAlpha=0.95*(1-t*0.15);
    ctx.shadowColor=col; ctx.shadowBlur=24; ctx.lineCap='round';
    for(let i=0;i<3;i++){
      const rx=curX-i*20;
      const rad=36-i*5;
      ctx.strokeStyle= i===0 ? '#ffffff' : col;
      ctx.lineWidth = i===0 ? 6.5 : 5-i*0.8;
      ctx.beginPath();
      ctx.arc(rx,0,rad,-Math.PI*0.42,Math.PI*0.42);
      ctx.stroke();
    }
  } else if(e.type==='dmgnum'){
    // 대미지 숫자 — 커졌다 작아지며 떠오르는 팝 애니메이션
    const pop=t<0.18? 0.6+t/0.18*0.55 : 1.15-Math.min(1,(t-0.18)/0.82)*0.15;
    ctx.globalAlpha=t<0.75?1:(1-t)/0.25;
    ctx.fillStyle=e.col||'#fff';ctx.textAlign='center';
    ctx.font='bold '+Math.round(20*pop)+'px sans-serif';
    ctx.shadowColor='#000';ctx.shadowBlur=5;
    ctx.fillText(Math.round(e.val), e.x, e.y - t*38);
  }
  ctx.restore();
}

function drawTelegraph(c){
  if(!c.casting || c.casting.type!=='yoneR') return;
  const cc=c.casting, L=440, half=48;
  const t=Math.min(1,(S.now-cc.start)/(cc.endTime-cc.start));
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(cc.angle);
  ctx.fillStyle='rgba(225,55,45,0.15)';ctx.fillRect(0,-half,L,half*2);
  ctx.fillStyle='rgba(225,55,45,0.5)';ctx.fillRect(0,-half,L*t,half*2);   // 채워지며 발동 예고
  ctx.strokeStyle='rgba(255,70,55,0.95)';ctx.lineWidth=3;ctx.setLineDash([12,7]);
  ctx.strokeRect(0,-half,L,half*2);ctx.setLineDash([]);
  ctx.restore();
}

// ---------- 스킬 키 홀드 중 사거리/설치 미리보기 ----------
function drawHoldPreview(c){
  if(!c.hold) return;
  const slot=c.hold.slot;
  ctx.save();
  if(c.key==='yasuo'){
    if(slot==='q'){
      ctx.translate(c.x,c.y);ctx.rotate(c.facing);
      ctx.setLineDash([6,5]);ctx.strokeStyle=c.color;ctx.lineWidth=2;
      if(c.qStacks>=2){
        ctx.fillStyle='rgba(56,201,232,.18)';ctx.fillRect(0,-30,450,60);
        ctx.strokeRect(0,-30,450,60);
      } else {
        ctx.fillStyle='rgba(56,201,232,.22)';ctx.fillRect(0,-Q_HALF,Q_LEN,Q_HALF*2);
        ctx.strokeRect(0,-Q_HALF,Q_LEN,Q_HALF*2);
      }
      ctx.setLineDash([]);
    } else if(slot==='w'){
      const wx=c.x+Math.cos(c.facing)*58, wy=c.y+Math.sin(c.facing)*58;
      ctx.translate(wx,wy);ctx.rotate(c.facing+Math.PI/2);
      ctx.setLineDash([6,5]);ctx.strokeStyle=c.color;ctx.lineWidth=2;
      ctx.fillStyle='rgba(56,201,232,.28)';ctx.fillRect(-7,-78,14,156);
      ctx.strokeRect(-7,-78,14,156);ctx.setLineDash([]);
    } else if(slot==='e'){
      const e=other(c), inRange=dist(c,e)<=YASUO_E_RANGE;
      ctx.translate(c.x,c.y);
      ctx.setLineDash([5,6]);ctx.lineWidth=2.5;
      ctx.strokeStyle= inRange? '#7cffb2' : 'rgba(56,201,232,.7)';
      ctx.beginPath();ctx.arc(0,0,YASUO_E_RANGE,0,7);ctx.stroke();
      ctx.setLineDash([]);
    }
  } else { // 요네
    if(slot==='q'){
      ctx.translate(c.x,c.y);ctx.rotate(c.facing);
      ctx.setLineDash([6,5]);ctx.strokeStyle=c.color;ctx.lineWidth=2;
      if(c.qStacks>=2){
        ctx.fillStyle='rgba(225,75,60,.22)';ctx.fillRect(0,-22,YONE_Q3_RANGE,44);
        ctx.strokeRect(0,-22,YONE_Q3_RANGE,44);
      } else {
        ctx.fillStyle='rgba(225,75,60,.22)';ctx.fillRect(0,-Q_HALF,Q_LEN,Q_HALF*2);
        ctx.strokeRect(0,-Q_HALF,Q_LEN,Q_HALF*2);
      }
      ctx.setLineDash([]);
    } else if(slot==='w'){
      ctx.translate(c.x,c.y);
      ctx.fillStyle='rgba(225,75,60,.22)';
      ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,190,c.facing-Math.PI/4,c.facing+Math.PI/4);ctx.closePath();ctx.fill();
      ctx.strokeStyle=c.color;ctx.lineWidth=2;ctx.stroke();
    }
    // 요네 E는 사거리 미리보기를 표시하지 않음 (충전만 진행)
  }
  ctx.restore();
}

// 야스오 R: 상대가 공중에 뜬 동안 야스오↔상대 사이 점선 표시
function drawYasuoRLink(){
  const yc = S.player.key==='yasuo'? S.player : (S.enemy.key==='yasuo'? S.enemy : null);
  if(!yc) return;
  const tgt = other(yc);
  if(S.now>=tgt.airborneUntil) return;
  ctx.save();
  ctx.strokeStyle='rgba(255,90,70,.9)';ctx.lineWidth=2.5;ctx.setLineDash([6,6]);
  ctx.shadowColor='#ff5a46';ctx.shadowBlur=10;
  ctx.beginPath();ctx.moveTo(yc.x,yc.y);ctx.lineTo(tgt.x,tgt.y);ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawChampion(c){
  const airborne=S.now<c.airborneUntil;
  const lift=airborne?Math.sin((S.now%1000)/1000*Math.PI)*22:0;

  // ---- 프레임 간 상태 (부드러운 연출용) ----
  if(c._px===undefined){ c._px=c.x; c._py=c.y; c._fShow=c.facing; c._bob=0; c._dispHp=c.hp; c._lastHp=c.hp; c._hitUntil=0; c._trail=[]; }
  const moved=Math.hypot(c.x-c._px,c.y-c._py);
  c._px=c.x; c._py=c.y;
  // 방향 전환을 부드럽게 (즉시 홱 돌지 않게)
  c._fShow += angDiff(c.facing,c._fShow)*Math.min(1,frameDt/40);
  // 걷기 바운스 위상
  if(moved>0.3) c._bob += moved*0.16;
  const bob = moved>0.3 ? Math.sin(c._bob) : 0;
  // 피격 감지 → 잠깐 하얗게 번쩍
  if(c.hp<c._lastHp) c._hitUntil=S.now+140;
  c._lastHp=c.hp;
  // 체력바가 서서히 따라 내려오는 값
  if(c._dispHp>c.hp) c._dispHp=Math.max(c.hp, c._dispHp - c.maxHp*frameDt/900);
  else c._dispHp=c.hp;

  const cx=c.x, cy=c.y-lift;

  // 대시/점멸 잔상 (빠르게 움직일 때만)
  if(moved>4.2) c._trail.push({x:c.x,y:c.y,t:S.now});
  while(c._trail.length && S.now-c._trail[0].t>240) c._trail.shift();
  if(c._trail.length){
    for(const p of c._trail){
      const a=1-(S.now-p.t)/240;
      ctx.globalAlpha=a*0.16; ctx.fillStyle=c.color;
      ctx.beginPath();ctx.arc(p.x,p.y,c.radius*(0.45+a*0.55),0,7);ctx.fill();
    }
    ctx.globalAlpha=1;
  }

  // 그림자 (부드러운 그라데이션, 공중에 뜨면 작아짐)
  {
    const sk=1-lift/60;
    const sg=ctx.createRadialGradient(c.x,c.y+16,2,c.x,c.y+16,c.radius*1.1*sk);
    sg.addColorStop(0,'rgba(0,0,0,.45)'); sg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=sg;
    ctx.beginPath();ctx.ellipse(c.x,c.y+16,c.radius*1.1*sk,c.radius*0.45*sk,0,0,7);ctx.fill();
  }

  // Q 강화 대기 (중첩 2) — 크고 잘 보이게
  if(c.qStacks>=2){
    ctx.save();ctx.translate(cx,cy);
    ctx.shadowColor=c.color;ctx.shadowBlur=22;
    const pulse=6+Math.sin(S.now/140)*4;
    for(let i=0;i<3;i++){
      ctx.save();ctx.rotate(S.now/150+i*2.1);
      ctx.strokeStyle=c.color;ctx.globalAlpha=.9;ctx.lineWidth=6-i*1.2;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,0,c.radius+12+i*6,0,Math.PI*1.5);ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha=.55;ctx.strokeStyle=c.color;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,c.radius+18+pulse,0,7);ctx.stroke();
    ctx.globalAlpha=.95;ctx.fillStyle='#fff';
    for(let i=0;i<6;i++){
      const a=S.now/300+i*(Math.PI/3);
      const r=c.radius+16+Math.sin(S.now/200+i)*4;
      ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r,2.6,0,7);ctx.fill();
    }
    ctx.restore();
  }
  // 속도(영혼) 오라
  if(S.now<c.speedBuffUntil){
    ctx.strokeStyle='rgba(225,75,60,.5)';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(cx,cy,c.radius+5,0,7);ctx.stroke();
    if(Math.random()<0.4) spawn(cx,cy+c.radius*0.6,{n:1,col:'#ff8a7a',sp:30,life:340,size:1.8});
  }

  // 몸체 — 챔피언 초상화 원형 크롭 + 걷기 바운스 스쿼시
  const rx=c.radius*(1-bob*0.03), ry=c.radius*(1+bob*0.045);
  const img=PORTRAITS[c.key];
  ctx.save();
  ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,7);ctx.closePath();ctx.clip();
  if(img && img.complete && img.naturalWidth>0){
    const s=Math.max(c.radius*2/img.naturalWidth, c.radius*2/img.naturalHeight)*1.04;
    const w=img.naturalWidth*s, h=img.naturalHeight*s;
    ctx.drawImage(img, cx-w/2, cy-h/2, w, h);
  } else {
    const g=ctx.createRadialGradient(cx-6,cy-6,4,cx,cy,c.radius);
    g.addColorStop(0,'#fff');g.addColorStop(.25,c.color);g.addColorStop(1,c.dim);
    ctx.fillStyle=g;
    ctx.fillRect(cx-c.radius,cy-c.radius,c.radius*2,c.radius*2);
  }
  // 초상화 안쪽 림 셰이딩 (입체감)
  const rim=ctx.createRadialGradient(cx,cy,c.radius*0.55,cx,cy,c.radius);
  rim.addColorStop(0,'rgba(0,0,0,0)'); rim.addColorStop(1,'rgba(0,0,0,.4)');
  ctx.fillStyle=rim;
  ctx.fillRect(cx-c.radius,cy-c.radius,c.radius*2,c.radius*2);
  // 피격 플래시
  if(S.now<c._hitUntil){
    ctx.fillStyle='rgba(255,255,255,'+(0.55*(c._hitUntil-S.now)/140)+')';
    ctx.fillRect(cx-c.radius,cy-c.radius,c.radius*2,c.radius*2);
  }
  ctx.restore();
  // 이중 테두리 — 챔피언 색 + 금색 장식 링
  ctx.lineWidth=2.5;ctx.strokeStyle=c.color;
  ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,7);ctx.stroke();
  ctx.lineWidth=1;ctx.strokeStyle='rgba(215,180,106,.55)';
  ctx.beginPath();ctx.ellipse(cx,cy,rx+2.5,ry+2.5,0,0,7);ctx.stroke();

  // 카타나 (바라보는 방향, 부드럽게 회전 + 미세한 손맛 흔들림)
  {
    const sway=(c.casting||c.dash)?0:Math.sin(S.now/420+(c.key==='yone'?2:0))*0.06;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(c._fShow+sway);
    const bx=c.radius-3;
    // 손잡이
    ctx.strokeStyle='#4a3826';ctx.lineWidth=4;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(bx-9,0);ctx.lineTo(bx+2,0);ctx.stroke();
    // 코등이(가드)
    ctx.strokeStyle='#c9a55a';ctx.lineWidth=2.2;
    ctx.beginPath();ctx.moveTo(bx+3,-4.2);ctx.lineTo(bx+3,4.2);ctx.stroke();
    // 칼날 (금속 그라데이션 + 은은한 검기)
    ctx.shadowColor=c.color; ctx.shadowBlur=6;
    const bl=ctx.createLinearGradient(bx+4,0,bx+31,0);
    bl.addColorStop(0,'#f4f8ff');bl.addColorStop(1,'#9fb2c8');
    ctx.fillStyle=bl;
    ctx.beginPath();
    ctx.moveTo(bx+4,-2.5);ctx.lineTo(bx+26,-1.7);ctx.lineTo(bx+31,0);ctx.lineTo(bx+26,1.7);ctx.lineTo(bx+4,2.5);
    ctx.closePath();ctx.fill();
    ctx.restore();
  }

  // 보호막 링
  if(c.shield>0){
    ctx.save();
    ctx.shadowColor='#ffe08a';ctx.shadowBlur=10;
    ctx.strokeStyle='rgba(255,225,140,.9)';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(cx,cy,c.radius+4,0,7);ctx.stroke();
    ctx.restore();
  }

  // 기절 표시 (별이 머리 위를 도는 애니메이션)
  if(airborne){
    ctx.save();
    ctx.fillStyle='#ffe08a';ctx.font='13px sans-serif';ctx.textAlign='center';
    for(let i=0;i<3;i++){
      const a=S.now/260+i*(Math.PI*2/3);
      ctx.globalAlpha=0.6+Math.sin(a)*0.4;
      ctx.fillText('✦', cx+Math.cos(a)*16, cy-c.radius-12+Math.sin(a)*4);
    }
    ctx.restore();
  }

  // 이름 + 체력바 (둥근 트랙 + 깎인 체력이 하얗게 따라 내려오는 연출)
  const bw=64, bx2=cx-bw/2, by=c.y-c.radius-30;
  ctx.fillStyle='rgba(0,0,0,.65)';
  rr(ctx,bx2-1.5,by-1.5,bw+3,8,3);ctx.fill();
  const frac=Math.max(0,c.hp/c.maxHp), dfrac=Math.max(0,c._dispHp/c.maxHp);
  if(dfrac>frac){
    ctx.fillStyle='rgba(255,235,235,.85)';
    ctx.fillRect(bx2,by,bw*dfrac,5);
  }
  ctx.fillStyle=c.color;ctx.fillRect(bx2,by,bw*frac,5);
  if(c.shield>0){
    const sw=bw*Math.min(1,c.shield/c.maxHp);
    ctx.fillStyle='rgba(255,225,140,.9)';ctx.fillRect(bx2,by,sw,5);
  }
  ctx.fillStyle='#e8edf7';ctx.font='bold 11px sans-serif';ctx.textAlign='center';
  ctx.shadowColor='#000';ctx.shadowBlur=4;
  ctx.fillText(c.name+(c.isAI?' (AI)':''), cx, by-3);
  ctx.shadowBlur=0;

  // Q 중첩 핍 (다이아몬드 0~2개)
  if(c.qStacks>0){
    ctx.save();
    ctx.shadowColor=c.color;ctx.shadowBlur=8;
    for(let i=0;i<c.qStacks;i++){
      const px=cx-8+i*16, py=by+12;
      ctx.fillStyle=c.color;
      ctx.beginPath();ctx.moveTo(px,py-5);ctx.lineTo(px+5,py);ctx.lineTo(px,py+5);ctx.lineTo(px-5,py);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke();
    }
    ctx.restore();
  }

  // 표식(殺) — 상대 영혼이 이 챔프에 표식을 남겼을 때
  const opp=other(c);
  if(opp && opp.soul && opp.soul.markTarget===c){
    const pulse=Math.sin(S.now/180)*2;
    ctx.save();
    ctx.shadowColor='#ff2a2a';ctx.shadowBlur=12;
    ctx.fillStyle='#ff3b30';ctx.textAlign='center';
    ctx.font='bold '+(26+pulse)+'px serif';
    ctx.fillText('殺', cx, by-16);
    ctx.restore();
  }
}

function drawHUD(){
  const c=S.player;
  const abils=ABILS[c.key];
  const boxW=58, gap=8, n=abils.length+1;   // +점멸
  const total=n*boxW+(n-1)*gap;
  let x=(ARENA_W-total)/2, y=ARENA_H-64;
  const drawBox=(usable,ready,rem,tot,keyLabel,label,accent)=>{
    // 트랙
    const bgG=ctx.createLinearGradient(x,y,x,y+boxW);
    bgG.addColorStop(0,'rgba(16,22,36,.92)');bgG.addColorStop(1,'rgba(8,11,20,.92)');
    ctx.fillStyle=bgG;
    rr(ctx,x,y,boxW,boxW,8);ctx.fill();
    if(usable){ ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=10;
      ctx.strokeStyle=accent;ctx.lineWidth=2; rr(ctx,x,y,boxW,boxW,8);ctx.stroke(); ctx.restore();
    } else {
      ctx.strokeStyle='#26324e';ctx.lineWidth=2; rr(ctx,x,y,boxW,boxW,8);ctx.stroke();
    }
    if(!ready && tot>200){
      const f=rem/tot;
      ctx.save(); rr(ctx,x,y,boxW,boxW,8);ctx.clip();
      ctx.fillStyle='rgba(0,0,0,.68)';ctx.fillRect(x,y,boxW,boxW*f);
      ctx.restore();
      ctx.fillStyle='#fff';ctx.font='bold 15px sans-serif';ctx.textAlign='center';
      ctx.fillText(Math.ceil(rem/1000), x+boxW/2, y+boxW/2+5);
    }
    ctx.fillStyle=usable?accent:'#5a6a8c';ctx.font='bold 18px sans-serif';ctx.textAlign='left';
    ctx.fillText(keyLabel, x+7, y+20);
    ctx.fillStyle='#9fb0d0';ctx.font='9px sans-serif';ctx.textAlign='center';
    ctx.fillText(label, x+boxW/2, y+boxW-6);
    x+=boxW+gap;
  };
  for(const [key,label,slot] of abils){
    const rem=Math.max(0,c.cds[slot]-S.now);
    const tot=CD[c.key][slot];
    const ready=rem<=0;
    let usable=ready;
    if(c.key==='yasuo' && slot==='r' && S.now>=S.enemy.airborneUntil) usable=false;   // R 조건(야스오)
    drawBox(usable,ready,rem,tot,key,label,c.color);
  }
  { // 점멸 박스
    const rem=Math.max(0,c.cds.flash-S.now);
    const ready=rem<=0;
    drawBox(ready,ready,rem,FLASH_CD,S.flashKey==='KeyF'?'F':'D','점멸','#ffe14d');
  }
  // 패시브/보호막 텍스트
  ctx.textAlign='left';ctx.font='11px sans-serif';
  if(c.key==='yasuo'){
    ctx.fillStyle='#9fb0d0';ctx.fillText('패시브 보호막',14,ARENA_H-40);
    ctx.fillStyle='rgba(0,0,0,.6)';
    rr(ctx,14,ARENA_H-34,120,8,4);ctx.fill();
    ctx.save(); rr(ctx,14,ARENA_H-34,120,8,4);ctx.clip();
    ctx.fillStyle=c.passive>=1?'#ffe08a':'#5aa0c0';ctx.fillRect(14,ARENA_H-34,120*c.passive,8);
    ctx.restore();
  } else if(c.shield>0){
    ctx.fillStyle='#ffe08a';ctx.fillText('보호막 '+Math.round(c.shield),14,ARENA_H-36);
  }
}

function drawTopBars(){
  const w=Math.min(330,(ARENA_W-120)/2), h=18, barY=32, nameY=24, m=18;
  drawBigBar(m, barY, nameY, w, h, S.player, false);
  drawBigBar(ARENA_W-m-w, barY, nameY, w, h, S.enemy, true);
  ctx.save();
  ctx.shadowColor='rgba(215,180,106,.7)';ctx.shadowBlur=8;
  ctx.fillStyle='rgba(215,180,106,.95)';ctx.font='italic 800 18px sans-serif';ctx.textAlign='center';
  ctx.fillText('VS', ARENA_W/2, barY+15);
  ctx.restore();
}
function drawBigBar(x,y,nameY,w,h,c,mirror){
  const frac=Math.max(0,c.hp/c.maxHp);
  const dfrac=Math.max(0,(c._dispHp!==undefined?c._dispHp:c.hp)/c.maxHp);
  // 트랙
  ctx.fillStyle='rgba(6,9,16,.92)';
  rr(ctx,x-3,y-3,w+6,h+6,5);ctx.fill();
  ctx.fillStyle='rgba(30,41,66,.95)';ctx.fillRect(x,y,w,h);
  // 깎인 체력이 하얗게 따라오는 연출
  if(dfrac>frac){
    ctx.fillStyle='rgba(255,240,240,.7)';
    ctx.fillRect(mirror? x+w*(1-dfrac):x, y, w*dfrac, h);
  }
  // 체력
  const g=ctx.createLinearGradient(x,y,x,y+h);
  g.addColorStop(0,c.color);g.addColorStop(1,c.dim);
  ctx.fillStyle=g;
  ctx.fillRect(mirror? x+w*(1-frac):x, y, w*frac, h);
  // 체력바 윗면 하이라이트
  ctx.fillStyle='rgba(255,255,255,.18)';
  ctx.fillRect(mirror? x+w*(1-frac):x, y, w*frac, 3);
  // 보호막
  if(c.shield>0){
    const sf=Math.min(1-frac, c.shield/c.maxHp);
    ctx.fillStyle='rgba(255,225,140,.92)';
    ctx.fillRect(mirror? x+w*(1-frac)-w*sf : x+w*frac, y, w*sf, h);
  }
  // 눈금(4등분)
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=1;
  for(let i=1;i<4;i++){const gx=x+w*i/4;ctx.beginPath();ctx.moveTo(gx,y);ctx.lineTo(gx,y+h);ctx.stroke();}
  // 테두리
  ctx.strokeStyle=c.color;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
  // 이름 + 수치
  const hpTxt=Math.ceil(c.hp)+(c.shield>0?' (+'+Math.round(c.shield)+')':'')+' / '+c.maxHp;
  ctx.fillStyle='#e8edf7';ctx.font='800 15px sans-serif';
  if(!mirror){
    ctx.textAlign='left'; ctx.fillText(c.name+(c.isAI?' (AI)':''), x, nameY);
    ctx.textAlign='right';ctx.font='12px sans-serif';ctx.fillStyle='#b9c6e2';ctx.fillText(hpTxt, x+w, nameY);
  } else {
    ctx.textAlign='right';ctx.fillText(c.name+(c.isAI?' (AI)':''), x+w, nameY);
    ctx.textAlign='left'; ctx.font='12px sans-serif';ctx.fillStyle='#b9c6e2';ctx.fillText(hpTxt, x, nameY);
  }
}

function drawSoulBody(c){
  if(!c.soul) return;
  const x=c.soul.returnX, y=c.soul.returnY;
  ctx.save();
  // 영혼 ↔ 몸 연결선 (흐르는 애니메이션)
  const off=(S.now/50)%13;
  ctx.strokeStyle=c.color;ctx.globalAlpha=0.85;ctx.lineWidth=3;
  ctx.shadowColor=c.color;ctx.shadowBlur=10;
  ctx.setLineDash([8,5]);ctx.lineDashOffset=-off;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(c.x,c.y);ctx.stroke();
  ctx.setLineDash([]);ctx.lineDashOffset=0;ctx.globalAlpha=1;ctx.shadowBlur=0;
  // 원래 몸 (반투명)
  ctx.globalAlpha=0.35;
  const g=ctx.createRadialGradient(x-6,y-6,4,x,y,c.radius);
  g.addColorStop(0,'#fff');g.addColorStop(.3,c.color);g.addColorStop(1,c.dim);
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,c.radius,0,7);ctx.fill();
  ctx.globalAlpha=0.75;ctx.strokeStyle=c.color;ctx.lineWidth=2;ctx.stroke();
  // 남은 시간 링
  const rem=Math.max(0,(c.soul.endTime-S.now)/5000);
  ctx.globalAlpha=1;ctx.strokeStyle='rgba(255,225,140,.9)';ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(x,y,c.radius+6,-Math.PI/2,-Math.PI/2+rem*Math.PI*2);ctx.stroke();
  ctx.restore();
}

export function render(dt=16){
  frameDt=dt;
  ctx.clearRect(0,0,ARENA_W,ARENA_H);
  scanEffects();

  ctx.save();
  // 화면 흔들림 (전장에만 적용, 상단 UI는 고정)
  if(shakeMag>0.15){
    ctx.translate((Math.random()-.5)*2*shakeMag,(Math.random()-.5)*2*shakeMag);
    shakeMag*=Math.exp(-dt/80);
  } else shakeMag=0;

  drawArena();
  drawWinds(dt);
  for(const w of S.walls) drawWall(w);
  for(const p of S.projectiles) drawProjectile(p);
  for(const e of S.effects) drawEffect(e);
  if(S.state!=='menu' && S.player && S.enemy){
    drawSoulBody(S.enemy);
    drawSoulBody(S.player);
    drawYasuoRLink();
    drawHoldPreview(S.player);
    drawTelegraph(S.enemy);
    drawTelegraph(S.player);
    drawChampion(S.enemy);
    drawChampion(S.player);
    // 바라보는 방향 표시선
    if(!S.player.dash && S.now>=S.player.airborneUntil){
      ctx.strokeStyle='rgba(215,180,106,.5)';ctx.lineWidth=2;ctx.setLineDash([5,6]);
      ctx.beginPath();ctx.moveTo(S.player.x,S.player.y);
      ctx.lineTo(S.player.x+Math.cos(S.player.facing)*75, S.player.y+Math.sin(S.player.facing)*75);
      ctx.stroke();ctx.setLineDash([]);
    }
  }
  drawParticles(dt);
  drawPetals(dt);
  ctx.restore();

  if(S.state!=='menu' && S.player && S.enemy){
    drawTopBars();
    drawHUD();
  }
}
