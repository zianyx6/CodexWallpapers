import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Collector } from './collector.mjs';
import { createLiveQuota } from './live-quota.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = 47831;
const localHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
const allowedOrigins = new Set(['null', ...Array.from(localHosts, host => `http://${host}`)]);
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ...['background.png', 'background-cute-v2.png', 'background-soft-v3.png'].map(name =>
    [`/assets/${name}`, [`assets/${name}`, 'image/png']]),
]);

// Wallpaper Engine requests /snapshot when opened, then every five seconds.
// No filesystem discovery or log reads run between requests.
export function demandReader(makeCollector = () => new Collector(), now = Date.now, account = createLiveQuota()) {
  let collector;
  let snapshot;
  let nextReadAt = 0;
  return {
    read() {
      const at = now();
      const live = account.read();
      if (!snapshot || at >= nextReadAt) {
        collector ??= makeCollector();
        nextReadAt = at + 4500;
        try {
          snapshot = collector.collect();
        } catch {
          if (!snapshot) throw new Error('Local snapshot unavailable');
          snapshot = { ...snapshot, collectorError: true };
        }
      }
      // Keep a whole account pool together. A Pro plan may have only a weekly window.
      const logs = snapshot.quota;
      const useAccount = live && (at - live.observedAt < 60000 || live.observedAt >= (logs?.observedAt ?? 0));
      const reading = useAccount ? live : logs;
      if (!reading) return snapshot;
      const quota = { ...reading };
      for (const window of ['fiveHour', 'weekly']) {
        if (!quota[window]) continue;
        const windowMs = (window === 'fiveHour' ? 300 : 10080) * 60000;
        const expiresAt = quota[window].resetsAt ?? (quota.observedAt + windowMs);
        if (expiresAt <= at) quota[window] = null;
      }
      return { ...snapshot, quota, quotaSource: useAccount ? 'account' : 'log',
        source: useAccount ? 'Codex 账户额度' : '本地 Codex 会话日志' };
    },
    idle() {
      account.idle();
      collector = undefined;
      snapshot = undefined;
      nextReadAt = 0;
    },
  };
}

export function createCompanionServer(snapshots = demandReader()) {
  let releaseTimer;
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (!localHosts.has(req.headers.host) || (origin && !allowedOrigins.has(origin))) {
      res.writeHead(403).end(); return;
    }
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, OPTIONS' }).end(); return;
    }
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    const pathname = (req.url || '/').split('?')[0];
    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ app: 'dragon-desk', protocol: 2 }));
      return;
    }
    if (pathname === '/snapshot') {
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => snapshots.idle(), 60_000).unref();
      try {
        const body = JSON.stringify(snapshots.read());
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
      } catch {
        res.writeHead(503).end();
      }
      return;
    }
    const item = files.get(pathname);
    if (!item) { res.writeHead(404).end(); return; }
    const stream = fs.createReadStream(path.join(root, item[0]));
    stream.on('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); });
    stream.on('open', () => { res.writeHead(200, { 'Content-Type': item[1] }); stream.pipe(res); });
  });
  server.on('close', () => { clearTimeout(releaseTimer); snapshots.idle(); });
  return server;
}

if (process.argv[1] && path.relative(process.argv[1], fileURLToPath(import.meta.url)) === '') {
  const server = createCompanionServer();
  server.on('error', error => { console.error(error.code); process.exitCode = 1; });
  server.listen(port, '127.0.0.1');
}
