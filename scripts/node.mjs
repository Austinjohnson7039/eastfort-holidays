// Runs a script with a Node.js new enough for the built-in database (22.13+).
// An older copy of Node elsewhere on the computer can shadow the installed one when npm runs a command; this picks the right one.
import { spawn, execFileSync } from 'node:child_process';
const ok = (v) => { const [a, b] = v.split('.').map(Number); return a > 22 || (a === 22 && b >= 13); };
let exe = process.execPath;
if (!ok(process.versions.node)) {
  const alt = process.env.npm_node_execpath; let v = '';
  try { v = execFileSync(alt, ['-p', 'process.versions.node']).toString().trim(); } catch { /* not found */ }
  if (!ok(v || '0.0')) { console.error(`This site needs Node.js 22.13 or newer (found ${process.versions.node}). Install the current version from https://nodejs.org and try again.`); process.exit(1); }
  exe = alt;
}
const child = spawn(exe, ['--no-warnings', ...process.argv.slice(2)], { stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));
child.on('exit', (c) => process.exit(c ?? 0));
