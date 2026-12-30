/**
 * Captures product screenshots for the README into docs/screenshots/.
 * Usage: npm run build && node scripts/capture-screenshots.mjs
 * Expects a preview server at http://127.0.0.1:4173 (or starts one itself).
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const outputDir = fileURLToPath(new URL('../docs/screenshots', import.meta.url));
const baseUrl = process.env.SCREENSHOT_BASE_URL ?? 'http://127.0.0.1:4173';

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
}

let server = null;
if (!(await waitForServer(baseUrl, 1_200))) {
  server = spawn(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4173', '--strictPort'],
    { cwd: projectRoot, stdio: 'ignore', shell: process.platform === 'win32' },
  );
  if (!(await waitForServer(baseUrl, 30_000))) {
    server.kill();
    throw new Error(`Preview server did not start at ${baseUrl}`);
  }
}

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch();

async function dismissToasts(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const closeButtons = page.locator('[data-testid="toast"] button');
    const count = await closeButtons.count();
    if (count === 0) break;
    for (let index = count - 1; index >= 0; index -= 1) {
      await closeButtons.nth(index).click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(150);
  }
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1.5 });
  const page = await desktop.newPage();
  await page.goto(baseUrl);
  await page.getByTestId('load-sample-ecommerce').waitFor({ state: 'visible' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${outputDir}/landing.png`, animations: 'disabled' });

  await page.getByTestId('load-sample-ecommerce').click();
  await page.getByTestId('result-row-count').waitFor({ state: 'visible' });
  await dismissToasts(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outputDir}/workbench-table.png`, animations: 'disabled' });

  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.getByTestId('preset-chip-orders-region-revenue').click();
  await page.getByTestId('result-row-count').filter({ hasText: '4 rows' }).waitFor({ state: 'visible' });
  await page.getByTestId('view-chart').click();
  await page.getByTestId('chart-svg').waitFor({ state: 'visible' });
  await dismissToasts(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${outputDir}/workbench-chart.png`, animations: 'disabled' });

  await page.getByTestId('open-history').click();
  await page.getByTestId('history-drawer').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outputDir}/history-drawer.png`, animations: 'disabled' });
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(baseUrl);
  await mobilePage.getByTestId('load-sample-ecommerce').waitFor({ state: 'visible' });
  await mobilePage.waitForTimeout(800);
  await mobilePage.screenshot({ path: `${outputDir}/landing-mobile.png`, animations: 'disabled' });

  await mobilePage.getByTestId('hero-sample-btn').click();
  await mobilePage.getByTestId('result-row-count').waitFor({ state: 'visible' });
  await dismissToasts(mobilePage);
  await mobilePage.waitForTimeout(500);
  await mobilePage.screenshot({ path: `${outputDir}/workbench-mobile.png`, animations: 'disabled' });
  await mobile.close();

  console.log(`[screenshots] captured into ${outputDir}`);
} finally {
  await browser.close();
  if (server) server.kill();
}