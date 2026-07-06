// ---------- 챔피언 초상화 이미지 ----------
const FILES = { yasuo: 'img/yasuo.jpg', yone: 'img/yone.jpeg' };

export const PORTRAITS = {};
for (const key of Object.keys(FILES)) {
  const img = new Image();
  img.src = FILES[key];
  PORTRAITS[key] = img;
}
