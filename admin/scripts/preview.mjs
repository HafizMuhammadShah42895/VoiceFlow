// A separate loopback-only server with synthetic fixtures. Never deployed.
// It does not load .env files, Worker secrets, settings or live provider data.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dateRange, daysInRange } from '../src/data.mjs';
import { securityHeaders } from '../src/worker.mjs';

const port = Number(process.env.VOICEFLOW_PREVIEW_PORT || 8788);
const allowed = new Set(['index.html', 'dashboard.css', 'dashboard.js', 'model.js', 'voiceflow-icon.svg']);
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' };
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      if (url.pathname === '/api/session') { res.end(JSON.stringify({ email: 'hafiz.muhammad.dev1@gmail.com', preview: true })); return; }
      let range;
      try { range = dateRange(url.searchParams); } catch (error) { res.writeHead(400); res.end(JSON.stringify({ error: error.message })); return; }
      const days = daysInRange(range);
      if (url.pathname === '/api/analytics') {
        const daily = days.map((date, i) => ({ date, visits: [13, 21, 18, 34, 26, 47, 39][i % 7], pageViews: [28, 40, 32, 61, 52, 88, 73][i % 7] }));
        res.end(JSON.stringify({ range, data: { visits: daily.reduce((n, row) => n + row.visits, 0), pageViews: daily.reduce((n, row) => n + row.pageViews, 0), daily, pages: [{ label: '/VoiceFlow/', count: 241 }, { label: '/VoiceFlow/help.html', count: 83 }], referrers: [{ label: 'linkedin.com', count: 112 }, { label: 'Direct / unknown', count: 76 }, { label: 'youtube.com', count: 42 }] } })); return;
      }
      if (url.pathname === '/api/submissions') {
        const rows = days.flatMap((date, i) => Array.from({ length: i % 4 + 1 }, (_, j) => ({ id: `sample-${date}-${j}`, email: `sample.${i + 1}.${j + 1}@example.invalid`, platform: ['Windows', 'Linux', 'macOS'][(i + j) % 3], submittedAt: `${date}T00:00:00.000Z` }))).filter(row => row.submittedAt <= range.end);
        res.end(JSON.stringify({ range, rows, nextPage: null, hasMore: false })); return;
      }
      res.writeHead(404); res.end(JSON.stringify({ error: 'Not found.' })); return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!allowed.has(file)) { res.writeHead(404); res.end('Not found'); return; }
    const content = await readFile(new URL(`../public/${file}`, import.meta.url));
    res.setHeader('Content-Type', `${types[file.split('.').pop()]}; charset=utf-8`); res.end(content);
  } catch { res.writeHead(500); res.end('Preview could not load.'); }
}).listen(port, '127.0.0.1', () => console.log(`Sample dashboard: http://127.0.0.1:${port} (synthetic data only)`));
