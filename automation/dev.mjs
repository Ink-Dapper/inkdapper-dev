#!/usr/bin/env node
/**
 * Start the Autopilot server (:4100) and dashboard (:5175) together for local dev.
 *   cd automation && npm run dev
 * Installs dependencies on first run. Ctrl+C stops both (including child processes on Windows).
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const isWin = process.platform === 'win32';

// One command string + shell avoids the DEP0190 warning and resolves npm.cmd on Windows.
const run = (cmd, cwd, opts = {}) => spawn(cmd, { cwd, shell: true, env: process.env, ...opts });

const parts = [
  { name: 'server', dir: path.join(root, 'server'), cmd: 'npm run dev', color: '\x1b[33m' },
  { name: 'client', dir: path.join(root, 'client'), cmd: 'npm run dev -- --port 5175 --strictPort', color: '\x1b[36m' },
];

for (const p of parts) {
  if (!fs.existsSync(path.join(p.dir, 'node_modules'))) {
    console.log(`[${p.name}] installing dependencies…`);
    const r = spawnSync('npm install --no-audit --no-fund', { cwd: p.dir, stdio: 'inherit', shell: true });
    if (r.status !== 0) process.exit(r.status || 1);
  }
}

const children = parts.map((p) => {
  const child = run(p.cmd, p.dir, { detached: !isWin });
  const prefix = `${p.color}[${p.name}]\x1b[0m `;
  const pipe = (stream, out) =>
    stream.on('data', (d) => String(d).split(/\r?\n/).filter(Boolean).forEach((line) => out.write(prefix + line + '\n')));
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    console.log(`${prefix}exited (${code})`);
    shutdown();
  });
  return child;
});

console.log('\nAutopilot dev: API http://localhost:4100 · dashboard http://localhost:5175');
console.log('Open it from the admin panel: http://localhost:5174 → Marketing → AI Autopilot\n');

/** Kill the whole process tree (npm → node → vite), not just the shell. */
const killTree = (child) => {
  if (child.exitCode !== null) return;
  try {
    if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
};

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  children.forEach(killTree);
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
if (isWin) process.on('SIGBREAK', shutdown);
process.on('exit', () => children.forEach(killTree));
