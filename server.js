// ---------- 야스오 vs 요네 — 정적 파일 + 온라인 대전 릴레이 서버 ----------
// 실행: npm install && npm start  →  http://localhost:3000
// 다른 와이파이의 친구와도 하려면: npm run share  (cloudflared로 임시 공개 주소 생성)
const http=require('http');
const fs=require('fs');
const path=require('path');
const { spawn }=require('child_process');
const { WebSocketServer }=require('ws');

const PORT=process.env.PORT||3000;
const ROOT=__dirname;
const MIME={
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.mp3':'audio/mpeg', '.json':'application/json',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.ico':'image/x-icon',
};

const server=http.createServer((req,res)=>{
  console.log('접속:', req.socket.remoteAddress, req.url);
  let urlPath;
  try{ urlPath=decodeURIComponent(req.url.split('?')[0]); }
  catch(e){ res.writeHead(400); res.end(); return; }
  if(urlPath==='/') urlPath='/yasuo_vs_yone.html';
  const filePath=path.normalize(path.join(ROOT,urlPath));
  if(!filePath.startsWith(ROOT)){ res.writeHead(403); res.end(); return; }
  fs.readFile(filePath,(err,data)=>{
    if(err){ res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200,{
      'Content-Type':MIME[path.extname(filePath).toLowerCase()]||'application/octet-stream',
      'Cache-Control':'no-cache',   // 코드 수정 후 브라우저가 옛 모듈을 캐시해서 쓰는 일 방지
    });
    res.end(data);
  });
});

// ---------- 방(룸) 관리: 4글자 코드로 호스트/게스트 1:1 연결 후 메시지 릴레이 ----------
const wss=new WebSocketServer({server});
const rooms=new Map();   // code → { host, guest }
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 헷갈리는 글자(I,L,O,0,1) 제외
function makeCode(){
  let c='';
  for(let i=0;i<4;i++) c+=CODE_CHARS[Math.floor(Math.random()*CODE_CHARS.length)];
  return rooms.has(c)? makeCode() : c;
}

wss.on('connection',ws=>{
  ws.on('message',raw=>{
    let m; try{ m=JSON.parse(raw); }catch(e){ return; }

    if(m.t==='create'){
      const code=makeCode();
      rooms.set(code,{host:ws,guest:null});
      ws.room=code; ws.role='host';
      ws.send(JSON.stringify({t:'created',code}));
      console.log('방 생성:',code);
      return;
    }
    if(m.t==='join'){
      const code=(m.code||'').trim().toUpperCase();
      const room=rooms.get(code);
      if(!room){ ws.send(JSON.stringify({t:'err',msg:'방을 찾을 수 없어요. 코드를 확인해 주세요.'})); return; }
      if(room.guest){ ws.send(JSON.stringify({t:'err',msg:'이미 두 명이 들어간 방이에요.'})); return; }
      room.guest=ws; ws.room=code; ws.role='guest';
      ws.send(JSON.stringify({t:'joined',code}));
      console.log('방 참가:',code);
      if(room.host && room.host.readyState===1) room.host.send(JSON.stringify({t:'peer',joined:true}));
      return;
    }

    // 그 외 메시지(start/key/snap/over 등)는 같은 방의 상대에게 그대로 전달
    const room=rooms.get(ws.room); if(!room) return;
    const peer= ws.role==='host'? room.guest : room.host;
    if(peer && peer.readyState===1) peer.send(raw.toString());
  });

  ws.on('close',()=>{
    const room=rooms.get(ws.room); if(!room) return;
    console.log('방 종료:',ws.room);
    const peer= ws.role==='host'? room.guest : room.host;
    if(peer && peer.readyState===1) peer.send(JSON.stringify({t:'peer',joined:false}));
    rooms.delete(ws.room);
  });
});

server.listen(PORT,'0.0.0.0',()=>{
  console.log('야스오 vs 요네 서버 실행 중 → http://localhost:'+PORT);
  console.log('같은 와이파이의 친구는 http://<내 IP 주소>:'+PORT+' 로 접속하면 돼요.');
});

// ---------- --tunnel 옵션: cloudflared로 임시 공개 주소를 만들어 다른 와이파이 친구도 접속 가능하게 ----------
if(process.argv.includes('--tunnel')){
  const cf=spawn('cloudflared',['tunnel','--url','http://localhost:'+PORT]);
  const urlRe=/https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
  let found=false;
  const onData=chunk=>{
    const text=chunk.toString();
    if(!found){
      const m=text.match(urlRe);
      if(m){
        found=true;
        console.log('\n다른 와이파이의 친구는 이 주소로 접속하면 돼요 (서버를 끄면 주소가 사라져요):');
        console.log('  '+m[0]+'\n');
      }
    }
  };
  cf.stdout.on('data',onData);
  cf.stderr.on('data',onData);
  cf.on('error',()=>{
    console.log('cloudflared 실행에 실패했어요. "brew install cloudflared" 로 설치되어 있는지 확인해 주세요.');
  });
  cf.on('exit',code=>{
    if(code!==0 && code!==null) console.log('cloudflared 터널이 종료됐어요 (code '+code+').');
  });
  process.on('exit',()=>{ try{ cf.kill(); }catch(e){} });
}
