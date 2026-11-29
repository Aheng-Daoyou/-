#!/usr/bin/env node
/**
 * Watches source/data files and automatically rebuilds & deploys to Cloudflare Workers Static Assets.
 * Rapid consecutive edits are debounced and serialized so only the latest clean state deploys.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WATCH_TARGETS = ['src', 'data', 'public', 'index.html', 'vite.config.ts'];
const DEBOUNCE_MS = 2500;

let timer = null;
let deploying = false;
let pendingReason = null;

function runCmd(cmdLine) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmdLine, { cwd: ROOT, shell: true, stdio: 'inherit' });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command exited with code ${code}: ${cmdLine}`));
    });
    child.on('error', reject);
  });
}

async function deployNow(reason) {
  if (deploying) {
    pendingReason = reason;
    return;
  }
  deploying = true;
  const started = new Date().toLocaleTimeString();
  console.log(`\n[DeployWatch ${started}] Change detected (${reason}) -> building & deploying...`);
  try {
    await runCmd('npm run build');
    await runCmd('npx wrangler deploy');
    console.log(`[DeployWatch ${new Date().toLocaleTimeString()}] Live Cloudflare site updated cleanly.`);
  } catch (err) {
    console.error(`[DeployWatch ERROR] ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    deploying = false;
    if (pendingReason) {
      const next = pendingReason;
      pendingReason = null;
      void deployNow(next);
    }
  }
}

function scheduleDeploy(target) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void deployNow(target);
  }, DEBOUNCE_MS);
}

console.log('[DeployWatch] Watching src/, data/, public/, index.html, vite.config.ts for live Cloudflare auto-deploy...');
for (const rel of WATCH_TARGETS) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const isDir = fs.statSync(full).isDirectory();
  fs.watch(full, { recursive: isDir }, (_event, filename) => {
    const label = filename ? path.join(rel, String(filename)) : rel;
    if (label.endsWith('.tmp') || label.includes('node_modules')) return;
    scheduleDeploy(label);
  });
}
