// 1:1 접속. 방 코드를 먼저 만든 사람이 방장(호스트)이 된다.
// - 서버(Render 등, server.js)가 있으면 WebSocket 중계
// - 없으면 PeerJS(WebRTC) P2P
import { SERVER_URL } from './config.js';
const PREFIX = 'barricade-sniper-hnr09-';
const qs = new URLSearchParams(location.search);
const OPTS = qs.get('peerhost')
  ? { host: qs.get('peerhost'), port: Number(qs.get('peerport') || 9000), path: qs.get('peerpath') || '/', secure: location.protocol === 'https:', debug: 0 }
  : { debug: 0 };

async function detectMode() {
  if (qs.get('p2p')) return 'p2p';
  if (qs.get('server')) return 'remote';
  // 이 페이지를 준 곳이 우리 Node 서버면 그대로 쓴다
  if (!location.hostname.endsWith('github.io') && location.protocol.startsWith('http')) {
    try { const r = await fetch('net-mode', { cache: 'no-store' }); if (r.ok && (await r.text()).trim() === 'ws') return 'ws'; } catch { /* 서버 없음 */ }
  }
  return SERVER_URL ? 'remote' : 'p2p';
}

// 무료 서버는 잠들어 있다가 첫 요청에 깨어난다 → HTTP로 먼저 깨운다
async function wake(wsUrl, onStatus) {
  const httpUrl = wsUrl.replace(/^ws/, 'http').replace(/\/$/, '') + '/net-mode';
  const t0 = Date.now();
  while (Date.now() - t0 < 75000) {
    onStatus(`서버 깨우는 중… ${Math.round((Date.now() - t0) / 1000)}초 (처음엔 30초쯤 걸려요)`);
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(httpUrl, { cache: 'no-store', signal: ctl.signal }); clearTimeout(tm);
      if (r.ok) return true;
    } catch { /* 아직 자는 중 */ }
    await new Promise((res) => setTimeout(res, 2000));
  }
  return false;
}

// onMessage(msg), onPeer(open|close), onStatus(text)
export async function connect(room, handlers) {
  const mode = await detectMode();
  if (mode === 'remote') {
    const url = qs.get('server') || SERVER_URL;
    if (await wake(url, handlers.onStatus)) { try { return await connectWs(room, handlers, url); } catch { /* 아래 P2P로 */ } }
    handlers.onStatus('서버에 연결하지 못해 P2P로 접속합니다…');
  }
  if (mode === 'ws') return connectWs(room, handlers);
  return connectP2P(room, handlers);
}

function connectWs(room, { onMessage, onPeer, onStatus }, url) {
  const target = url || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  return new Promise((resolve, reject) => {
    onStatus('서버에 접속하는 중…');
    const ws = new WebSocket(target);
    const api = { host: false, conn: null, mode: 'ws', send: (m) => { if (api.conn && ws.readyState === 1) ws.send(JSON.stringify(m)); }, close: () => ws.close() };
    let ok = false;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'joined') { ok = true; api.host = m.host; if (m.host) onStatus('상대를 기다리는 중…'); resolve(api); return; }
      if (m.t === 'full') { reject(new Error('방이 가득 찼습니다 (2명)')); return; }
      if (m.t === 'peer') { api.conn = m.st === 'open' ? true : null; onPeer(m.st); return; }
      onMessage(m);
    };
    ws.onerror = () => { if (!ok) reject(new Error('게임 서버에 연결하지 못했습니다')); };
    ws.onclose = () => { if (ok) { api.conn = null; onPeer('close'); } };
  });
}

function connectP2P(room, { onMessage, onPeer, onStatus }) {
  const Peer = window.Peer;
  if (!Peer) return Promise.reject(new Error('PeerJS를 불러오지 못했습니다'));
  const hostId = PREFIX + room;
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (api) => { if (!done) { done = true; resolve(api); } };
    const wire = (conn, api) => {
      conn.on('data', (m) => onMessage(m));
      conn.on('close', () => { api.conn = null; onPeer('close'); });
      conn.on('error', () => { api.conn = null; onPeer('close'); });
    };
    const tryGuest = () => {
      onStatus('방을 찾는 중…');
      const peer = new Peer(OPTS); let gave = false;
      peer.on('open', () => {
        const conn = peer.connect(hostId, { reliable: true, serialization: 'json' });
        const timer = setTimeout(() => { if (!conn.open) { gave = true; peer.destroy(); becomeHost(); } }, 6000);
        conn.on('open', () => {
          clearTimeout(timer);
          const api = { host: false, conn, send: (m) => { if (api.conn?.open) api.conn.send(m); }, close: () => peer.destroy() };
          wire(conn, api); finish(api); onPeer('open');
        });
      });
      peer.on('error', (e) => {
        if (gave) return;
        if (e.type === 'peer-unavailable') { gave = true; peer.destroy(); becomeHost(); }
        else if (!done) reject(new Error('접속 실패: ' + e.type));
      });
    };
    const becomeHost = () => {
      onStatus('방을 만드는 중…');
      const peer = new Peer(hostId, OPTS);
      const api = { host: true, conn: null, send: (m) => { if (api.conn?.open) api.conn.send(m); }, close: () => peer.destroy() };
      peer.on('open', () => { onStatus('상대를 기다리는 중…'); finish(api); });
      peer.on('connection', (c) => {
        if (api.conn?.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
        c.on('open', () => { api.conn = c; wire(c, api); onPeer('open'); });
      });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && !done) { peer.destroy(); setTimeout(tryGuest, 300 + Math.random() * 600); }
        else if (!done) reject(new Error('방 만들기 실패: ' + e.type));
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* */ } });
    };
    tryGuest();
  });
}
