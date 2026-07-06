import { ctx } from './dom.js';
import { S } from './state.js';
import { ARENA_W, ARENA_H, CD, ABILS, Q_LEN, Q_HALF, FLASH_CD, YONE_Q3_RANGE, YASUO_E_RANGE } from './constants.js';
import { dist, other } from './utils.js';
import { PORTRAITS } from './assets.js';

// ---------- 렌더 ----------
export function drawArena(){
  ctx.fillStyle='#070a12'; ctx.fillRect(0,0,ARENA_W,ARENA_H);
  ctx.strokeStyle='rgba(60,80,120,.10)'; ctx.lineWidth=1;
  for(let x=0;x<=ARENA_W;x+=45){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,ARENA_H);ctx.stroke();}
  for(let y=0;y<=ARENA_H;y+=45){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(ARENA_W,y);ctx.stroke();}
  // 중앙선
  ctx.strokeStyle='rgba(215,180,106,.18)';ctx.setLineDash([6,10]);
  ctx.beginPath();ctx.moveTo(ARENA_W/2,0);ctx.lineTo(ARENA_W/2,ARENA_H);ctx.stroke();ctx.setLineDash([]);
}

export function drawWall(w){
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
  ctx.restore();
}

export function drawProjectile(p){
  const col=p.owner.color;
  ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.angle);
  ctx.shadowColor=col; ctx.shadowBlur=20; ctx.lineCap='round';
  // 토네이도 (강화 Q)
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

export function drawEffect(e){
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
    // 칼날 본체
    ctx.globalAlpha=0.95;
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.moveTo(18,-5); ctx.lineTo(L-14,-9); ctx.lineTo(L+8,0); ctx.lineTo(L-14,9); ctx.lineTo(18,5);
    ctx.closePath(); ctx.fill();
    // 하이라이트 심
    ctx.strokeStyle='#fff'; ctx.lineWidth=2.5; ctx.globalAlpha=0.9;
    ctx.beginPath(); ctx.moveTo(20,0); ctx.lineTo(L+6,0); ctx.stroke();
    // 찌르기 궤적 잔상
    ctx.globalAlpha=0.35*(1-t);
    ctx.fillStyle=col;
    ctx.fillRect(14,-Q_HALF*0.7, e.len-10, Q_HALF*1.4);
  } else if(e.type==='cone'){
    // 요네 W — 부채꼴 범위를 따라 실제로 검이 휘둘러지는 연출
    const range=e.range||190, half=e.half||Math.PI/4;
    const swingFrac=0.5;                        // 스윙(전반)과 잔상 페이드(후반) 비율
    const st=Math.min(1,t/swingFrac);
    const curAngle=e.angle-half+st*half*2;       // -half → +half 로 스윙
    const fade=t<swingFrac?1:1-(t-swingFrac)/(1-swingFrac);
    ctx.translate(e.x,e.y);
    // 칼날이 지나간 자리에 남는 부채꼴 궤적
    ctx.globalAlpha=0.5*fade; ctx.fillStyle=col;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,range,e.angle-half,curAngle);ctx.closePath();ctx.fill();
    ctx.globalAlpha=0.85*fade; ctx.strokeStyle=col; ctx.lineWidth=4; ctx.stroke();
    // 스윙 중인 칼날 본체
    if(st<1){
      ctx.save();ctx.rotate(curAngle);
      ctx.shadowColor=col; ctx.shadowBlur=20;
      ctx.strokeStyle='#fff'; ctx.lineWidth=6; ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(range*0.95,0);ctx.stroke();
      ctx.globalAlpha=0.55; ctx.strokeStyle=col; ctx.lineWidth=11;
      ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(range*0.88,0);ctx.stroke();
      ctx.restore();
    }
  } else if(e.type==='rslash'){
    // 요네 R 베기 섬광 (직사각형)
    ctx.translate(e.x,e.y);ctx.rotate(e.angle);
    ctx.globalAlpha=0.5*(1-t); ctx.fillStyle=col;
    ctx.fillRect(0,-e.half,e.len,e.half*2);
    ctx.globalAlpha=0.95*(1-t); ctx.strokeStyle=col; ctx.lineWidth=5;
    ctx.strokeRect(0,-e.half,e.len,e.half*2);
  } else if(e.type==='spin'){
    // 야스오 360도 회전베기 — 빠르게 도는 검 한 자루 (심플하고 깔끔한 버전)
    const r=e.r||96;
    ctx.translate(e.x,e.y);
    const rot=t*Math.PI*8;              // 짧은 시간 동안 여러 바퀴 빠르게 회전
    ctx.globalAlpha=(1-t);
    // 잔상 (반 바퀴 전 위치, 옅게)
    ctx.save();ctx.rotate(rot-0.5);
    ctx.strokeStyle=col; ctx.lineWidth=4; ctx.lineCap='round'; ctx.globalAlpha=0.3*(1-t);
    ctx.shadowColor=col; ctx.shadowBlur=10;
    ctx.beginPath(); ctx.moveTo(-r*0.1,0); ctx.lineTo(r*0.95,0); ctx.stroke();
    ctx.restore();
    // 검 본체
    ctx.save();ctx.rotate(rot);
    ctx.globalAlpha=(1-t);
    ctx.shadowColor=col; ctx.shadowBlur=18;
    ctx.strokeStyle=col; ctx.lineWidth=7; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-r*0.15,0); ctx.lineTo(r,0); ctx.stroke();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.moveTo(-r*0.1,0); ctx.lineTo(r*0.9,0); ctx.stroke();
    ctx.restore();
    // 중심 임팩트 링
    ctx.globalAlpha=0.6*(1-t); ctx.strokeStyle=col; ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,r*0.18,0,7);ctx.stroke();
  } else if(e.type==='yasuoRslam'){
    // 야스오 R — 검을 위에서 내리꽂는 연출 (낙하 → 지면 충돌 임팩트)
    ctx.translate(e.x,e.y);
    const fall=0.32;                       // 낙하 구간 비율
    if(t<fall){
      const ft=t/fall;
      const dropY=-260*(1-ft*ft);          // 가속하며 낙하
      const tilt=(1-ft)*0.5;               // 착지 직전 수직으로 정렬
      // 낙하 잔상
      ctx.globalAlpha=0.35;
      ctx.strokeStyle=col; ctx.lineWidth=10; ctx.lineCap='round'; ctx.shadowColor=col; ctx.shadowBlur=16;
      ctx.beginPath(); ctx.moveTo(0,dropY-10); ctx.lineTo(0,dropY-130*(1-ft)); ctx.stroke();
      // 칼날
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
      // 충돌 섬광
      ctx.globalAlpha=Math.max(0,0.9-it*1.4);
      ctx.fillStyle='#ffffff'; ctx.shadowColor='#fff'; ctx.shadowBlur=30;
      ctx.beginPath(); ctx.arc(0,4,26*(1-it*0.5),0,7); ctx.fill();
      // 충격파 링 2겹
      ctx.globalAlpha=Math.max(0,0.9-it); ctx.strokeStyle=col; ctx.lineWidth=6-it*3;
      ctx.shadowColor=col; ctx.shadowBlur=18;
      ctx.beginPath(); ctx.ellipse(0,10,26+150*it,10+46*it,0,0,7); ctx.stroke();
      ctx.globalAlpha=Math.max(0,0.6-it*0.7); ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(0,10,14+90*it,6+26*it,0,0,7); ctx.stroke();
      // 갈라지는 균열선
      ctx.globalAlpha=Math.max(0,0.85-it*0.9); ctx.strokeStyle='#ffffff'; ctx.lineWidth=2.5;
      for(let i=0;i<7;i++){
        const a=i/7*Math.PI*2;
        const len=18+95*it;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a)*6,10+Math.sin(a)*3);
        ctx.lineTo(Math.cos(a)*len,10+Math.sin(a)*len*0.35);
        ctx.stroke();
      }
      // 꽂힌 검이 잠시 남아있다 서서히 사라짐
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
    const a0=-Math.PI/2;                 // 12시 방향에서 시작
    const start=a0 + t*Math.PI*2;        // 사라지는 지점이 시계방향으로 진행
    const end=a0 + Math.PI*2;
    ctx.globalAlpha=0.9;
    ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.shadowBlur=12;
    ctx.beginPath(); ctx.arc(0,0,r,start,end); ctx.stroke();
  } else if(e.type==='gust'){
    // 요네 강화Q 돌진 — 앞으로 나가는 )) 모양 바람 (사거리의 0.4~0.7 구간), 가시성 강화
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
    ctx.globalAlpha=(1-t);
    ctx.fillStyle=e.col||'#fff';ctx.textAlign='center';ctx.font='bold 20px sans-serif';
    ctx.shadowColor='#000';ctx.shadowBlur=5;
    ctx.fillText(Math.round(e.val), e.x, e.y - t*34);
  }
  ctx.restore();
}

export function drawTelegraph(c){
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
export function drawHoldPreview(c){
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
export function drawYasuoRLink(){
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

export function drawChampion(c){
  const airborne=S.now<c.airborneUntil;
  const lift=airborne?Math.sin((S.now%1000)/1000*Math.PI)*22:0;
  const cx=c.x, cy=c.y-lift;

  // 그림자
  ctx.fillStyle='rgba(0,0,0,.4)';
  ctx.beginPath();ctx.ellipse(c.x,c.y+16,c.radius*0.9,c.radius*0.4,0,0,7);ctx.fill();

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
  }

  // 몸체 — 챔피언 초상화 원형 크롭 (로딩 전에는 색 그라데이션으로 대체)
  const img=PORTRAITS[c.key];
  ctx.save();
  ctx.beginPath();ctx.arc(cx,cy,c.radius,0,7);ctx.closePath();ctx.clip();
  if(img && img.complete && img.naturalWidth>0){
    const s=Math.max(c.radius*2/img.naturalWidth, c.radius*2/img.naturalHeight);
    const w=img.naturalWidth*s, h=img.naturalHeight*s;
    ctx.drawImage(img, cx-w/2, cy-h/2, w, h);
  } else {
    const g=ctx.createRadialGradient(cx-6,cy-6,4,cx,cy,c.radius);
    g.addColorStop(0,'#fff');g.addColorStop(.25,c.color);g.addColorStop(1,c.dim);
    ctx.fillStyle=g;
    ctx.fillRect(cx-c.radius,cy-c.radius,c.radius*2,c.radius*2);
  }
  ctx.restore();
  ctx.lineWidth=2;ctx.strokeStyle=c.color;
  ctx.beginPath();ctx.arc(cx,cy,c.radius,0,7);ctx.stroke();

  // 검(방향 표시)
  ctx.save();ctx.translate(cx,cy);ctx.rotate(c.facing);
  ctx.strokeStyle='#e8edf7';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(c.radius-4,0);ctx.lineTo(c.radius+16,0);ctx.stroke();
  ctx.restore();

  // 보호막 링
  if(c.shield>0){
    ctx.strokeStyle='rgba(255,225,140,.9)';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(cx,cy,c.radius+4,0,7);ctx.stroke();
  }

  // 기절 표시
  if(airborne){
    ctx.fillStyle='#ffe08a';ctx.font='14px sans-serif';ctx.textAlign='center';
    ctx.fillText('✦ ✦ ✦', cx, cy-c.radius-14);
  }

  // 이름 + 체력바
  const bw=64, bx=cx-bw/2, by=c.y-c.radius-30;
  ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(bx-1,by-1,bw+2,7);
  ctx.fillStyle=c.color;ctx.fillRect(bx,by,bw*Math.max(0,c.hp/c.maxHp),5);
  if(c.shield>0){
    const sw=bw*Math.min(1,c.shield/c.maxHp);
    ctx.fillStyle='rgba(255,225,140,.9)';ctx.fillRect(bx,by,sw,5);
  }
  ctx.fillStyle='#e8edf7';ctx.font='bold 11px sans-serif';ctx.textAlign='center';
  ctx.fillText(c.name+(c.isAI?' (AI)':''), cx, by-3);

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

export function drawHUD(){
  const c=S.player;
  const abils=ABILS[c.key];
  const boxW=58, gap=8, n=abils.length+1;   // +점멸
  const total=n*boxW+(n-1)*gap;
  let x=(ARENA_W-total)/2, y=ARENA_H-64;
  for(const [key,label,slot] of abils){
    const rem=Math.max(0,c.cds[slot]-S.now);
    const tot=CD[c.key][slot];
    const ready=rem<=0;
    // R 조건(야스오)
    let usable=ready;
    if(c.key==='yasuo' && slot==='r' && S.now>=S.enemy.airborneUntil) usable=false;
    ctx.fillStyle='rgba(10,14,24,.85)';ctx.fillRect(x,y,boxW,boxW);
    ctx.strokeStyle=usable?c.color:'#26324e';ctx.lineWidth=2;ctx.strokeRect(x,y,boxW,boxW);
    if(!ready && tot>200){
      const f=rem/tot;
      ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(x,y,boxW,boxW*f);
      ctx.fillStyle='#fff';ctx.font='bold 15px sans-serif';ctx.textAlign='center';
      ctx.fillText(Math.ceil(rem/1000), x+boxW/2, y+boxW/2+5);
    }
    ctx.fillStyle=usable?c.color:'#5a6a8c';ctx.font='bold 18px sans-serif';ctx.textAlign='left';
    ctx.fillText(key, x+6, y+20);
    ctx.fillStyle='#9fb0d0';ctx.font='9px sans-serif';ctx.textAlign='center';
    ctx.fillText(label, x+boxW/2, y+boxW-6);
    x+=boxW+gap;
  }
  // 점멸 박스
  {
    const rem=Math.max(0,c.cds.flash-S.now);
    const ready=rem<=0;
    ctx.fillStyle='rgba(10,14,24,.85)';ctx.fillRect(x,y,boxW,boxW);
    ctx.strokeStyle=ready?'#ffe14d':'#26324e';ctx.lineWidth=2;ctx.strokeRect(x,y,boxW,boxW);
    if(!ready){
      const f=rem/FLASH_CD;
      ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(x,y,boxW,boxW*f);
      ctx.fillStyle='#fff';ctx.font='bold 15px sans-serif';ctx.textAlign='center';
      ctx.fillText(Math.ceil(rem/1000), x+boxW/2, y+boxW/2+5);
    }
    ctx.fillStyle=ready?'#ffe14d':'#5a6a8c';ctx.font='bold 18px sans-serif';ctx.textAlign='left';
    ctx.fillText(S.flashKey==='KeyF'?'F':'D', x+6, y+20);
    ctx.fillStyle='#9fb0d0';ctx.font='9px sans-serif';ctx.textAlign='center';
    ctx.fillText('점멸', x+boxW/2, y+boxW-6);
  }
  // 패시브/보호막 텍스트
  ctx.textAlign='left';ctx.font='11px sans-serif';
  if(c.key==='yasuo'){
    ctx.fillStyle='#9fb0d0';ctx.fillText('패시브 보호막',14,ARENA_H-40);
    ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(14,ARENA_H-34,120,8);
    ctx.fillStyle=c.passive>=1?'#ffe08a':'#5aa0c0';ctx.fillRect(14,ARENA_H-34,120*c.passive,8);
  } else if(c.shield>0){
    ctx.fillStyle='#ffe08a';ctx.fillText('보호막 '+Math.round(c.shield),14,ARENA_H-36);
  }
}

export function drawTopBars(){
  const w=Math.min(330,(ARENA_W-120)/2), h=18, barY=32, nameY=24, m=18;
  drawBigBar(m, barY, nameY, w, h, S.player, false);
  drawBigBar(ARENA_W-m-w, barY, nameY, w, h, S.enemy, true);
  ctx.fillStyle='rgba(215,180,106,.95)';ctx.font='italic 800 18px sans-serif';ctx.textAlign='center';
  ctx.fillText('VS', ARENA_W/2, barY+15);
}
export function drawBigBar(x,y,nameY,w,h,c,mirror){
  const frac=Math.max(0,c.hp/c.maxHp);
  // 트랙
  ctx.fillStyle='rgba(6,9,16,.92)';ctx.fillRect(x-3,y-3,w+6,h+6);
  ctx.fillStyle='rgba(30,41,66,.95)';ctx.fillRect(x,y,w,h);
  // 체력
  const g=ctx.createLinearGradient(x,y,x,y+h);
  g.addColorStop(0,c.color);g.addColorStop(1,c.dim);
  ctx.fillStyle=g;
  ctx.fillRect(mirror? x+w*(1-frac):x, y, w*frac, h);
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

export function drawSoulBody(c){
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

export function render(){
  ctx.clearRect(0,0,ARENA_W,ARENA_H);
  drawArena();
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
    drawTopBars();
    drawHUD();
  }
}
