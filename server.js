// OBS 원격 제어 서버: 정적 페이지 제공 + (선택) /relay 웹소켓 중계
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = process.env.PORT || 3000;
// 중계를 허용할 OBS 호스트 목록(쉼표 구분). 비워두면 전체 허용 → 공개 배포 시 반드시 설정하세요.
const ALLOWED = (process.env.ALLOWED_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean);
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname !== '/relay') return socket.destroy();
  let target;
  try { target = new URL(u.searchParams.get('target')); } catch { return socket.destroy(); }
  if (!['ws:', 'wss:'].includes(target.protocol)) return socket.destroy();
  if (ALLOWED.length && !ALLOWED.includes(target.hostname)) return socket.destroy();

  wss.handleUpgrade(req, socket, head, client => {
    const up = new WebSocket(target.href, 'obswebsocket.json');
    const queue = [];
    const close = () => { try { client.close(); } catch {} try { up.close(); } catch {} };
    up.on('open', () => { queue.forEach(m => up.send(m.d, { binary: m.b })); queue.length = 0; });
    client.on('message', (d, b) => (up.readyState === 1 ? up.send(d, { binary: b }) : queue.push({ d, b })));
    up.on('message', (d, b) => client.readyState === 1 && client.send(d, { binary: b }));
    up.on('close', close); up.on('error', close);
    client.on('close', close); client.on('error', close);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`OBS 원격 제어 서버: http://localhost:${PORT}`));
