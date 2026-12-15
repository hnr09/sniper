// 캔버스로 그리는 절차적 텍스처 (밝은 만화풍)
import * as THREE from 'three';
import { mulberry32 } from './util.js';

function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

// 나뭇결 판자
export const woodTex = () => once('wood', () => canvasTex(128, 512, (g, w, h) => {
  const r = mulberry32(7);
  g.fillStyle = '#c98f52'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const x = r() * w; const a = 0.06 + r() * 0.12;
    g.strokeStyle = r() < 0.5 ? `rgba(120,70,30,${a})` : `rgba(255,220,170,${a})`;
    g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.02 + i) * 4 + (r() - 0.5) * 2, y);
    g.stroke();
  }
  for (let i = 0; i < 3; i++) { // 옹이
    const x = 20 + r() * (w - 40), y = r() * h;
    for (let k = 6; k > 0; k--) { g.strokeStyle = `rgba(110,60,25,${0.15 + k * 0.04})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, k * 2.4, k * 4.5, 0, 0, Math.PI * 2); g.stroke(); }
  }
  g.fillStyle = 'rgba(90,50,20,0.35)'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
  // 못
  g.fillStyle = '#5b5550'; for (const y of [h * 0.18, h * 0.82]) { g.beginPath(); g.arc(w / 2, y, 4, 0, 7); g.fill(); }
}));

// 나무 상자
export const crateTex = () => once('crate', () => canvasTex(256, 256, (g, w, h) => {
  const r = mulberry32(3);
  g.fillStyle = '#d59b5b'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#cf9454' : '#dba465'; g.fillRect(0, i * 64, w, 64); g.fillStyle = 'rgba(100,60,25,0.4)'; g.fillRect(0, i * 64, w, 2); }
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(120,70,30,${0.05 + r() * 0.1})`; g.lineWidth = 1; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 6); g.stroke(); }
  g.fillStyle = '#a8703a'; const b = 26;
  g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b); g.fillRect(0, 0, b, h); g.fillRect(w - b, 0, b, h);
  g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-b / 2, -h * 0.66, b, h * 1.32); g.restore();
  g.strokeStyle = 'rgba(80,45,15,0.5)'; g.lineWidth = 2; g.strokeRect(b, b, w - 2 * b, h - 2 * b); g.strokeRect(1, 1, w - 2, h - 2);
  g.fillStyle = '#6e6862'; for (const [x, y] of [[13, 13], [w - 13, 13], [13, h - 13], [w - 13, h - 13]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
}));

// 포대자루 (삼베)
export const burlapTex = () => once('burlap', () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#d8c393'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(150,120,70,${0.18 + (y % 8 ? 0 : 0.1)})`; g.fillRect(0, y, w, 1.5); }
  for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(150,120,70,0.16)'; g.fillRect(x, 0, 1.5, h); }
  const r = mulberry32(5);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,245,220' : '120,95,50'},${r() * 0.15})`; g.fillRect(r() * w, r() * h, 2, 2); }
}));

// 잔디
export const grassTex = () => once('grass', () => canvasTex(512, 512, (g, w, h) => {
  const r = mulberry32(11);
  g.fillStyle = '#79c25a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, rad = 30 + r() * 80; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, r() < 0.5 ? 'rgba(150,215,95,0.35)' : 'rgba(85,160,60,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * h; g.strokeStyle = `hsla(${90 + r() * 30},${45 + r() * 25}%,${35 + r() * 30}%,0.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 5); g.stroke(); }
}, { repeat: [30, 30] }));

// 흙길
export const dirtTex = () => once('dirt', () => canvasTex(256, 256, (g, w, h) => {
  const r = mulberry32(13);
  g.fillStyle = '#d6b483'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '150,110,70' : '245,225,190'},${r() * 0.3})`; const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s); }
  for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(160,160,155,0.7)'; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); g.fill(); }
}, { repeat: [4, 10] }));

// 빛의 가림막 반짝임용 원형 점
export const dotTex = () => once('dot', () => canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
}));

export const smokeTex = () => once('smoke', () => canvasTex(64, 64, (g, w) => {
  const r = mulberry32(17);
  for (let i = 0; i < 14; i++) { const x = 16 + r() * 32, y = 16 + r() * 32, rad = 8 + r() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }
}));

// 폭탄 드럼통 띠: 노랑·검정 경고 줄무늬 + 글자
export const hazardTex = () => once('hazard', () => canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = '#ffd21f'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1d1d1d';
  for (let x = -h; x < w + h; x += 48) { for (const y0 of [0, h - 22]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + 24, y0); g.lineTo(x + 46, y0 + 22); g.lineTo(x + 22, y0 + 22); g.fill(); } }
  g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const cx of [w * 0.25, w * 0.75]) {
    g.beginPath(); g.moveTo(cx - 118, h / 2 + 22); g.lineTo(cx - 96, h / 2 - 22); g.lineTo(cx - 74, h / 2 + 22); g.closePath(); g.fill();
    g.fillStyle = '#ffd21f'; g.font = 'bold 30px sans-serif'; g.fillText('!', cx - 96, h / 2 + 6);
    g.fillStyle = '#1d1d1d'; g.font = 'bold 50px sans-serif'; g.fillText('폭발물', cx + 20, h / 2 + 2);
  }
}));
