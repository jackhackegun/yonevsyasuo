export const ARENA_W = 900, ARENA_H = 600;

// ---------- 설정 ----------
export const CHAMPS = {
  yasuo: { name:'야스오', color:'#38c9e8', dim:'#155e6e', hp:1250, speed:185 },
  yone:  { name:'요네',  color:'#e14b3c', dim:'#6e211a', hp:1250, speed:185 },
};
export const CD = {
  yasuo:{ q:3000, w:17000, e:100,   r:30000 },
  yone: { q:3000, w:6000,  e:10000, r:80000 },
};
export const ABILS = {
  yasuo:[['Q','찌르기','q'],['W','바람장벽','w'],['E','돌진','e'],['R','최후심판','r']],
  yone: [['Q','찌르기','q'],['W','베기','w'],['E','영혼가르기','e'],['R','운명결단','r']],
};

export const FLASH_CD=90000;      // 점멸 쿨타임(ms)

// ---------- 스킬 상수 ----------
export const Q_LEN=160, Q_HALF=26;               // 찌르기 히트박스
export const TRAVEL_HIT=['yoneQ3','yasuoEdash','yoneEdash'];
export const SPIN_RADIUS = 96; // 야스오 회전베기 판정 반경 (Q_LEN*0.6)
export const Q_CAST_DUR=500;   // 기본 Q 시전 시간 (기존 200 + 0.3초, 사운드와 싱크 맞춤) — 이 동안 이동 불가
export const W_CAST_DUR=400;   // W 시전 시간 — 이 동안 이동 불가

// ---------- 스킬 키 홀드 중 사거리/설치 미리보기 ----------
export const YONE_Q3_RANGE=340*0.4, YASUO_E_RANGE=240;
