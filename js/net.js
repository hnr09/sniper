// 1:1 P2P 접속 (PeerJS / WebRTC). 방 코드를 먼저 만든 사람이 방장(호스트)이 된다.
const PREFIX = 'barricade-sniper-hnr09-';
const qs = new URLSearchParams(location.search);
const OPTS = qs.get('peerhost')
  ? { host: qs.get('peerhost'), port: Number(qs.get('peerport') || 9000), path: qs.get('peerpath') || '/', secure: location.protocol === 'https:', debug: 0 }
  : { debug: 0 };

// onMessage(msg), onPeer(open|close), onStatus(text)
export function connect(room, { onMessage, onPeer, onStatus }) {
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
