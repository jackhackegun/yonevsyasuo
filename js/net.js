// ---------- 온라인 대전 네트워킹 (WebSocket 클라이언트) ----------
export const NET = {
  mode: 'local',        // 'local' | 'host' | 'guest'
  ws: null,
  roomCode: null,
  peerConnected: false,
  sfx: [],              // 호스트: 스냅샷에 실어 보낼 사운드 이벤트 큐
  clockOffset: 0,       // 게스트: 호스트 시계 - 내 performance.now()
  hasClock: false,
  handlers: {},         // 메시지 타입 → 핸들러
};

export function netOn(type, fn){ NET.handlers[type]=fn; }

export function netSend(obj){
  if(NET.ws && NET.ws.readyState===1) NET.ws.send(JSON.stringify(obj));
}

export function netAvailable(){
  return location.protocol==='http:' || location.protocol==='https:';
}

function connect(onOpen){
  // 이전 세션 소켓이 남아있으면 조용히 정리 — 스테일 소켓의 메시지(peer left 등)가
  // 새 세션 상태를 망가뜨리지 않게 핸들러부터 떼어낸다
  if(NET.ws){ const old=NET.ws; NET.ws=null; old.onclose=null; old.onmessage=null; old.onerror=null; try{ old.close(); }catch(e){} }
  const url=(location.protocol==='https:'?'wss://':'ws://')+location.host;
  const ws=new WebSocket(url);
  NET.ws=ws;
  ws.onopen=onOpen;
  ws.onmessage=ev=>{
    if(NET.ws!==ws) return;   // 교체된 옛 소켓이면 무시
    let m; try{ m=JSON.parse(ev.data); }catch(e){ return; }
    const h=NET.handlers[m.t]; if(h) h(m);
  };
  ws.onclose=()=>{ if(NET.ws!==ws) return; const h=NET.handlers['_close']; if(h) h(); };
  ws.onerror=()=>{ if(NET.ws!==ws) return; const h=NET.handlers['_error']; if(h) h(); };
}

export function createRoom(){ connect(()=>netSend({t:'create'})); }
export function joinRoom(code){ connect(()=>netSend({t:'join', code})); }

export function disconnect(){
  if(NET.ws){ const w=NET.ws; NET.ws=null; try{ w.onclose=null; w.close(); }catch(e){} }
  NET.ws=null; NET.mode='local'; NET.roomCode=null;
  NET.peerConnected=false; NET.hasClock=false; NET.sfx.length=0;
}

// 호스트에서 재생된 효과음을 게스트에게도 들려주기 위한 큐
export function queueSfx(name){
  if(NET.mode==='host' && NET.peerConnected) NET.sfx.push(name);
}
