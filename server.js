// server.js — 单端口上线服务：静态资源 + 服务端权威 PVP API（零外部依赖）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './01-config/index.js';
import { createRngManager } from './02-core/rng.js';
import { createGateway } from './04-runtime/pvp-gateway.js';
import { createPvpServer } from './04-runtime/pvp-server.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

const rng = createRngManager({ masterSeed: 'yunxu-server-authority', battleId: 'gateway' });
const gateway = createGateway({ cfg: CONFIG, rng });
const pvp = createPvpServer({ cfg: CONFIG, gateway });
setInterval(() => { gateway.poll(100); pvp.tick(100); }, 100).unref();

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (u.pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (u.pathname === '/api/health') { res.end(JSON.stringify({ ok: true, proto: '1.0.0' })); return; }
      if (u.pathname === '/api/pvp/state') { res.end(JSON.stringify({ ok: true, stats: pvp.stats?.() || gateway.stats?.() || {} })); return; }
      if (u.pathname === '/api/pvp/request' && req.method === 'POST') {
        let body = '';
        for await (const chunk of req) { body += chunk; if (body.length > 2e6) throw new Error('请求体过大'); }
        const parsed = JSON.parse(body || '{}');
        const reply = pvp.handleRequest(parsed);
        res.end(JSON.stringify(reply ?? { ok: false, error: '无响应' }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: '未知接口' }));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ ok: false, error: String(e?.message || e) }));
    }
    return;
  }
  let rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname);
  const full = path.resolve(ROOT, '.' + rel);
  if (!full.startsWith(ROOT + path.sep) && full !== path.join(ROOT, 'index.html')) {
    res.statusCode = 403; res.end('Forbidden'); return;
  }
  try {
    const st = fs.statSync(full);
    if (st.isDirectory()) throw new Error('dir');
    res.setHeader('Content-Type', MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(full).pipe(res);
  } catch {
    res.statusCode = 404;
    res.end('Not Found');
  }
});
server.listen(PORT, '0.0.0.0', () => console.log(`云墟仙战·擂台录 运行中: http://0.0.0.0:${PORT}`));
