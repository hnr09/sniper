// Render 등에 올리는 서버: 정적 파일 + 1:1 방 중계(WebSocket)
// 실행: npm install && npm start  →  http://localhost:3000
// 게임 진행(턴·체력)은 방장 브라우저가 하고, 서버는 두 사람 사이에 메시지를 전달만 한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = ['/index.html', '/style.css', '/js/', '/models/', '/vendor/'];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/') url = '/index.html';
  if (url === '/net-mode') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); res.end('ws'); return; }
  if (!PUBLIC.some((p) => url === p || (p.endsWith('/') && url.startsWith(p)))) { res.writeHead(404); res.end('not found'); return; }
  const file = path.normalize(path.join(ROOT, url));
  if (!file.startsWith(ROOT)) { res.writeHead(404); res.end('not found'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

// 방: { host: ws, guest: ws }
const rooms = new Map();
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', (ws) => {
  let room = null; let code = null;
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !room) {
      code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'MAIN';
      room = rooms.get(code);
      if (!room) { room = { host: ws, guest: null }; rooms.set(code, room); send(ws, { t: 'joined', host: true }); return; }
      if (room.guest) { send(ws, { t: 'full' }); room = null; return; }
      room.guest = ws; send(ws, { t: 'joined', host: false });
      send(room.host, { t: 'peer', st: 'open' }); send(ws, { t: 'peer', st: 'open' });
      return;
    }
    if (!room) return;
    const other = room.host === ws ? room.guest : room.host;
    send(other, m); // 상대에게 그대로 전달
  });
  ws.on('close', () => {
    if (!room) return;
    const other = room.host === ws ? room.guest : room.host;
    send(other, { t: 'peer', st: 'close' });
    // 방장이 나가면 방을 닫는다 (게임 진행을 방장이 하므로)
    if (room.host === ws) { rooms.delete(code); if (other) other.close(); } else room.guest = null;
  });
});
// 끊긴 연결 정리
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 20000);

server.listen(PORT, () => console.log(`barricade sniper: http://localhost:${PORT}`));
