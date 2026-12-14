import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const REPO_ROOT = resolve(process.cwd());
const OUT_DIR = join(REPO_ROOT, 'dist', '__preview__');
const PORT = 4178;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return undefined;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not respond at ${url} within ${timeoutMs}ms`);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const server = spawn(
    'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { cwd: REPO_ROOT, stdio: 'ignore' },
  );

  const errors = [];
  try {
    await waitForServer(BASE_URL);

    const executablePath = findChromeExecutable();
    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1120, height: 860 } });
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });
      page.on('response', (res) => {
        if (res.status() >= 400 && res.url().startsWith(BASE_URL)) {
          errors.push(`http ${res.status()}: ${res.url()}`);
        }
      });

      // 1. Drills view
      await page.goto(`${BASE_URL}/#drills`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#score svg .abcjs-note', { timeout: 15000 });
      await page.screenshot({ path: join(OUT_DIR, 'preview-drills.png') });

      // 2. Scores view (Compact)
      await page.goto(`${BASE_URL}/#scores`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.tab-staff-svg', { timeout: 15000 });
      await page.waitForTimeout(220);
      await page.screenshot({ path: join(OUT_DIR, 'preview-scores.png') });

      // 3. Scores Drills view (Stage 1: RH Autopilot)
      await page.click('#score-drills-toggle');
      await page.waitForSelector('.drill-step-num', { timeout: 10000 });
      await page.waitForTimeout(220);
      await page.screenshot({ path: join(OUT_DIR, 'preview-scores-drills.png') });

      // 4. Scores Drills Stage 2 (LH Shapes: inline anchor-finger chord strip + escape beats)
      await page.click('#drill-stage-2');
      await page.waitForSelector('.drill-chord-strip', { timeout: 10000 });
      await page.waitForTimeout(220);
      await page.screenshot({
        path: join(OUT_DIR, 'preview-scores-drills-lh.png'),
        fullPage: true,
      });
    } finally {
      await browser.close();
    }
  } finally {
    server.kill('SIGTERM');
  }

  if (errors.length > 0) {
    console.error('Preview capture encountered browser errors:\n' + errors.join('\n'));
    process.exit(1);
  }

  console.log(`Captured PR preview screenshots in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
