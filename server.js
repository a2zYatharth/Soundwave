/**
 * SoundWave Local Server (Zero Dependencies — Node 18+/24+)
 *
 * - Serves the SoundWave web app on http://localhost:8080
 * - Provides POST /api/stage to bypass browser CORS when staging an image
 *   to a free auto-expiring public URL (Litterbox -> tmpfiles.org -> 0x0.st).
 *   That lets Google Lens, Bing, Yandex, TinEye, Sogou, SauceNAO, IQDB,
 *   trace.moe, KarmaDecay & Wayback open STRAIGHT to search results.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const VALID_EXPIRY = new Set(['1h', '12h', '24h', '72h']);

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);

    // Health check endpoint so the frontend knows the local proxy is available
    if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'soundwave-local-server' });
    }

    // Server-side temp image staging (no browser CORS!)
    if (req.method === 'POST' && reqUrl.pathname === '/api/stage') {
      return await handleStageUpload(req, res);
    }

    // Static file serving
    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req, res, reqUrl.pathname);
    }

    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[server error]', err);
    sendJson(res, 500, { ok: false, error: 'Internal server error' });
  }
});

async function handleStageUpload(req, res) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_UPLOAD_BYTES) {
      return sendJson(res, 413, { ok: false, error: 'Image exceeds 25 MB limit' });
    }
    chunks.push(chunk);
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
  }

  const { dataUrl, name = 'image.png', mimeType = 'image/png', expiry = '1h' } = body || {};
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return sendJson(res, 400, { ok: false, error: 'Expected a valid image dataUrl' });
  }

  const safeExpiry = VALID_EXPIRY.has(expiry) ? expiry : '1h';
  const safeName = String(name).replace(/[^a-zA-Z0-9._-]/g, '_') || 'image.png';
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return sendJson(res, 400, { ok: false, error: 'Malformed dataUrl' });
  }
  const header = dataUrl.slice(0, commaIdx);
  const detectedMime = (header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/) || [])[1] || mimeType;
  const buffer = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
  const blob = new Blob([buffer], { type: detectedMime });

  const errors = [];

  // 1. freeimage.host — verified fast, direct image/* CDN URL (https://iili.io/...)
  try {
    const base64Data = buffer.toString('base64');
    const up = await fetch('https://freeimage.host/api/1/upload', {
      method: 'POST',
      body: new URLSearchParams({
        key: '6d207e02198a847aa98d0a2a901485a5',
        action: 'upload',
        source: base64Data,
        format: 'json',
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!up.ok) throw new Error(`HTTP ${up.status}`);
    const json = await up.json();
    const url = json?.image?.url;
    if (!url || !/^https?:\/\//i.test(url)) {
      throw new Error(json?.error?.message || 'No direct image URL returned');
    }
    return sendJson(res, 200, {
      ok: true,
      url,
      provider: 'freeimage.host (iili.io)',
      expiry: 'direct CDN',
    });
  } catch (err) {
    errors.push(`freeimage.host: ${err.message}`);
  }

  // 2. Fallback: Litterbox (catbox.moe) — verified direct image URL with auto-expiry
  try {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('time', safeExpiry);
    form.append('fileToUpload', blob, safeName);

    const up = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(12000),
    });
    if (!up.ok) throw new Error(`HTTP ${up.status}`);
    const url = (await up.text()).trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('Unexpected response');
    if (!(await isDirectImageUrl(url))) throw new Error('Returned URL is not a direct image');
    return sendJson(res, 200, { ok: true, url, provider: 'Litterbox', expiry: safeExpiry });
  } catch (err) {
    errors.push(`Litterbox: ${err.message}`);
  }

  // 3. Fallback: 0x0.st — anonymous direct file host
  try {
    const form = new FormData();
    form.append('file', blob, safeName);
    form.append('expires', safeExpiry === '72h' ? '72' : safeExpiry === '24h' ? '24' : '1');

    const up = await fetch('https://0x0.st', {
      method: 'POST',
      body: form,
      headers: { 'User-Agent': 'SoundWave-OSINT/1.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (!up.ok) throw new Error(`HTTP ${up.status}`);
    const url = (await up.text()).trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('Unexpected response');
    if (!(await isDirectImageUrl(url))) throw new Error('Returned URL is not a direct image');
    return sendJson(res, 200, { ok: true, url, provider: '0x0.st', expiry: safeExpiry });
  } catch (err) {
    errors.push(`0x0.st: ${err.message}`);
  }

  return sendJson(res, 502, {
    ok: false,
    error: `All direct image hosts failed (${errors.join(' · ')})`,
  });
}

async function isDirectImageUrl(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(6000) });
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    return r.ok && ct.startsWith('image/');
  } catch {
    return false;
  }
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
  const fullPath = path.resolve(ROOT, '.' + rel);

  // Prevent directory traversal outside ROOT
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(fullPath).pipe(res);
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`\n  SoundWave is running at: http://localhost:${PORT} (listening on ${HOST})`);
  console.log('  Local /api/stage proxy active (no CORS blocks for temp uploads)\n');
});
