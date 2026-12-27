// Serves the built site and the booking API from one small process. No dependencies beyond Node itself.
//   PORT            default 4180
//   ADMIN_PASSWORD  owner's password for /admin.html (otherwise one is generated in data/admin-password.txt)
//   TRUST_PROXY=1   set when running behind a hosting provider's proxy
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompress, constants } from 'node:zlib'; import { promisify } from 'node:util';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { join, normalize, extname, sep, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import cfg from '../site.config.js'; import { openStore, Refused } from './bookings.mjs'; import { isDate, nights } from '../src/dates.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), br = promisify(brotliCompress);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob: data:; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" };

export function createApp({ dataDir = join(ROOT, 'data'), dist = join(ROOT, 'dist'), password = process.env.ADMIN_PASSWORD, proxy = process.env.TRUST_PROXY === '1' } = {}) {
  mkdirSync(dataDir, { recursive: true }); const store = openStore(join(dataDir, 'bookings.db'));
  if (!password) { const f = join(dataDir, 'admin-password.txt'); if (!existsSync(f)) writeFileSync(f, randomBytes(9).toString('base64url') + '\n', { mode: 0o600 }); password = readFileSync(f, 'utf8').trim(); }
  const hash = (v) => createHash('sha256').update(String(v)).digest(), secret = hash(password), sessions = new Map(), hits = new Map(), files = new Map();
  const ip = (q) => (proxy && String(q.headers['x-forwarded-for'] || '').split(',')[0].trim()) || q.socket.remoteAddress;
  const limit = (key, max, mins) => { const now = Date.now(), a = (hits.get(key) || []).filter((t) => now - t < mins * 6e4); if (a.length >= max) throw new Refused(429, 'Too many attempts. Please wait a few minutes and try again.'); a.push(now); hits.set(key, a); if (hits.size > 5000) hits.clear(); };
  const send = (r, code, body, h = {}) => { r.writeHead(code, { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); r.end(JSON.stringify(body)); };
  const json = async (q) => { if (!/^application\/json/.test(q.headers['content-type'] || '')) throw new Refused(415, 'Send JSON.'); let n = 0; const c = []; for await (const d of q) { n += d.length; if (n > 12000) throw new Refused(413, 'That is too much text.'); c.push(d); } try { const v = JSON.parse(Buffer.concat(c)); if (v && typeof v === 'object') return v; } catch { /* fall through */ } throw new Refused(400, 'Could not read that request.'); };
  const authed = (q) => { const t = /(?:^|;\s*)ef=([\w-]+)/.exec(q.headers.cookie || '')?.[1], e = t && sessions.get(t); if (!e || e < Date.now()) { if (t) sessions.delete(t); throw new Refused(401, 'Please sign in.'); } return t; };
  const cookie = (q, v, age) => ({ 'Set-Cookie': `ef=${v}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${age}${proxy && q.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });

  async function api(q, r, url) {
    const k = `${q.method} ${url.pathname}`;
    if (k === 'GET /api/availability') { const p = url.searchParams, stay = p.get('stay'), a = p.get('from'), b = p.get('to'); if (!Object.hasOwn(cfg.stays, stay || '') || !isDate(a) || !isDate(b) || b <= a || nights(a, b) > 430) throw new Refused(400, 'Bad dates.'); return send(r, 200, store.left(stay, a, b)); }
    if (k === 'POST /api/bookings') { limit('b' + ip(q), 12, 10); const i = await json(q); if (i.website) return send(r, 201, { ref: 'EF-000000', status: 'new' }); return send(r, 201, store.create(i)); }
    if (k === 'POST /api/admin/login') { limit('l' + ip(q), 10, 15); const i = await json(q); if (!timingSafeEqual(hash(i.password ?? ''), secret)) throw new Refused(401, 'That password isn’t right.'); const t = randomBytes(24).toString('base64url'); sessions.set(t, Date.now() + 12 * 36e5); return send(r, 200, { ok: true }, cookie(q, t, 43200)); }
    if (url.pathname.startsWith('/api/admin/')) {
      const t = authed(q);
      if (k === 'GET /api/admin/bookings') return send(r, 200, store.list());
      if (k === 'POST /api/admin/logout') { sessions.delete(t); return send(r, 200, { ok: true }, cookie(q, '', 0)); }
      if (k === 'POST /api/admin/block') return send(r, 201, store.create(await json(q), true));
      const m = /^POST \/api\/admin\/bookings\/(\d+)$/.exec(k); if (m) return send(r, 200, store.setStatus(+m[1], (await json(q)).status));
    }
    throw new Refused(404, 'Not found.');
  }
  async function file(q, r, url) {
    let p = decodeURIComponent(url.pathname); if (p === '/admin') p = '/admin.html'; if (p.endsWith('/')) p += 'index.html'; const full = normalize(join(dist, p)); if (!full.startsWith(normalize(dist) + sep)) throw new Refused(404, 'Not found.');
    const st = await stat(full).catch(() => null); if (!st?.isFile()) { r.writeHead(404, { ...SAFE, 'Content-Type': 'text/plain; charset=utf-8' }); return r.end('Page not found'); }
    let f = files.get(full); if (!f || f.m !== st.mtimeMs) { const raw = await readFile(full), ext = extname(full); f = { m: st.mtimeMs, raw, type: TYPES[ext] || 'application/octet-stream', tag: `"${createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"`, br: /html|js|css|svg/.test(ext) ? await br(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : null }; files.set(full, f); }
    const h = { ...SAFE, 'Content-Type': f.type, ETag: f.tag, 'Cache-Control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : /\.html$/.test(p) ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800' };
    if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h); return r.end(); } let body = f.raw; if (f.br) { h.Vary = 'Accept-Encoding'; if (/\bbr\b/.test(q.headers['accept-encoding'] || '')) { body = f.br; h['Content-Encoding'] = 'br'; } }
    if (f.type === 'video/mp4') { // phones ask for a film in pieces and refuse to play it otherwise
      h['Accept-Ranges'] = 'bytes'; const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''), n = body.length;
      if (m && (m[1] || m[2])) { const a = m[1] ? +m[1] : Math.max(0, n - m[2]), b = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (a > b) { r.writeHead(416, { ...SAFE, 'Content-Range': `bytes */${n}` }); return r.end(); } h['Content-Range'] = `bytes ${a}-${b}/${n}`; h['Content-Length'] = b - a + 1; r.writeHead(206, h); return r.end(q.method === 'HEAD' ? undefined : body.subarray(a, b + 1)); }
    }
    h['Content-Length'] = body.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : body);
  }
  const server = http.createServer(async (q, r) => {
    try { const url = new URL(q.url, 'http://x'); if (url.pathname.startsWith('/api/')) return await api(q, r, url); if (q.method !== 'GET' && q.method !== 'HEAD') throw new Refused(405, 'Not allowed.'); await file(q, r, url); }
    catch (e) { if (r.headersSent) return r.end(); if (e instanceof Refused) return send(r, e.code, { error: e.message, fields: e.fields }); if (e instanceof URIError || e instanceof TypeError && /URL/.test(e.message)) return send(r, 400, { error: 'Bad address.' }); console.error(e); send(r, 500, { error: 'Something went wrong on our side. Please try again.' }); }
  });
  server.on('close', () => store.close()); return server;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) { const port = +(process.env.PORT || 4180); createApp().listen(port, () => console.log(`Eastfort Holidays is running at http://localhost:${port}\nBookings: http://localhost:${port}/admin.html (password: ${process.env.ADMIN_PASSWORD ? 'ADMIN_PASSWORD' : 'see data/admin-password.txt'})`)); }
