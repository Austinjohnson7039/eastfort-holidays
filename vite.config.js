import { defineConfig } from 'vite'; import { statSync, writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const bytes = () => { try { return statSync('public/scene/resort.bin').size; } catch { return 1; } };
// Goes on the end of every picture and scene address, so a browser never mixes files kept from an older version with new code.
const version = () => { const h = createHash('sha256'); for (const d of ['scene', 'tex', 'posters']) for (const f of readdirSync(`public/${d}`).sort()) h.update(f).update(readFileSync(`public/${d}/${f}`)); return h.digest('hex').slice(0, 10); };
export default defineConfig(({ mode }) => ({
  base: './', define: { __SCENE_BYTES__: bytes(), __V__: JSON.stringify('?v=' + version()) }, worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: mode === 'pages' ? { main: 'index.html' } : { main: 'index.html', admin: 'admin.html' } } },
  server: { proxy: { '/api': 'http://localhost:4180' } },
  plugins: [{ name: 'save-shots', apply: 'serve', configureServer(s) { s.middlewares.use('/__shot', (q, r) => { const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => { const n = new URL(q.url, 'http://x').searchParams.get('n').replace(/[^\w-]/g, ''); const w = q.url.includes('poster=1'), dir = w ? 'public/posters' : 'shots'; mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${n}.${w ? 'webp' : 'jpg'}`, Buffer.concat(c)); r.end('ok'); }); }); } }],
}));
