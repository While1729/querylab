import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

function fixturePath(name: string): string {
  return fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
}

async function setSql(page: Page, sql: string): Promise<void> {
  const content = page.getByTestId('sql-editor').locator('.cm-content');
  await content.click();
  await page.keyboard.press(`${MOD}+a`);
  await page.keyboard.insertText(sql);
}

async function runWithShortcut(page: Page): Promise<void> {
  await page.keyboard.press(`${MOD}+Enter`);
}

async function createSqliteFixture(filePath: string): Promise<void> {
  type SqlDatabase = { run(sql: string): void; export(): Uint8Array; close(): void };
  type SqlFactory = (config?: { locateFile?: (file: string) => string }) => Promise<{
    Database: new (data?: Uint8Array) => SqlDatabase;
  }>;
  const initSqlJs = require('sql.js') as SqlFactory;
  const SQL = await initSqlJs({ locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm') });
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE gadgets (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL,
      in_stock BOOLEAN
    );
    INSERT INTO gadgets (id, name, price, in_stock) VALUES
      (1, 'Widget', 19.99, 1),
      (2, 'Mechanical Keyboard', 129.5, 1),
      (3, 'Legacy Cable', 4.25, 0);
  `);
  writeFileSync(filePath, Buffer.from(db.export()));
  db.close();
}

// ---------------------------------------------------------------------------
// 1. Landing + sample dataset + SQL + charts + exports
// ---------------------------------------------------------------------------

test('landing positions the local-only workflow and lists three samples', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Query sensitive data/i })).toBeVisible();
  await expect(page.getByText('Without uploading a byte.', { exact: true })).toBeVisible();
  await expect(page.getByTestId('sample-card-ecommerce')).toBeVisible();
  await expect(page.getByTestId('sample-card-github')).toBeVisible();
  await expect(page.getByTestId('sample-card-scores')).toBeVisible();
  await expect(page.getByTestId('load-sample-ecommerce')).toBeEnabled();
  await expect(page.getByTestId('hero-import-btn')).toBeEnabled();
  await expect(page.getByText('0 bytes uploaded').first()).toBeVisible();
});

test('loads the ecommerce sample, runs SQL presets, switches chart types, and exports CSV/JSON/Markdown', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('load-sample-ecommerce').click();

  await expect(page.getByTestId('workspace-title')).toHaveText('E-commerce Orders');
  await expect(page.getByTestId('table-card-orders')).toBeVisible();
  await expect(page.getByTestId('table-card-products')).toBeVisible();
  await expect(page.getByTestId('table-card-orders')).toContainText('240 rows');
  await expect(page.getByTestId('sidebar')).toContainText('INTEGER');
  await expect(page.getByTestId('sidebar')).toContainText('DATE');

  // Default preset runs automatically: monthly revenue (12 rows).
  const resultCount = page.getByTestId('result-row-count');
  const table = page.getByTestId('result-table');
  await expect(resultCount).toHaveText('12 rows');
  await expect(table.locator('tbody tr')).toHaveCount(12);
  await expect(table).toContainText('month');
  await expect(table).toContainText('revenue');
  await expect(table).toContainText('2025-01');
  await expect(table).toContainText('2025-12');
  await expect(page.getByTestId('query-elapsed')).toContainText('ms');

  // Preset chip: revenue by region.
  await page.getByTestId('preset-chip-orders-region-revenue').click();
  await expect(resultCount).toHaveText('4 rows');
  await expect(table).toContainText('North America');
  await expect(table).toContainText('Europe');
  await expect(table.locator('tbody tr')).toHaveCount(4);

  // Chart view: default bar chart with four bars.
  await page.getByTestId('view-chart').click();
  await expect(page.getByTestId('chart-panel')).toBeVisible();
  const svg = page.getByTestId('chart-svg');
  await expect(svg).toHaveAttribute('data-chart-type', 'bar');
  await expect(svg.locator('.ql-bar')).toHaveCount(4);
  await expect(page.getByTestId('chart-x-select')).toHaveValue('region');
  await expect(page.getByTestId('chart-y-select')).toHaveValue('revenue');

  // Pie chart from region + revenue.
  await page.getByTestId('chart-type-pie').click();
  await expect(svg).toHaveAttribute('data-chart-type', 'pie');
  await expect(svg.locator('.ql-mark')).toHaveCount(4);

  // Line chart with month + revenue.
  await page.getByTestId('chart-type-line').click();
  await page.getByTestId('chart-x-select').selectOption('region');
  await page.getByTestId('chart-y-select').selectOption('orders');
  await expect(svg).toHaveAttribute('data-chart-type', 'line');
  await expect(svg.locator('path').first()).toBeVisible();

  // Scatter chart with free X/Y selection.
  await page.getByTestId('chart-type-scatter').click();
  await expect(svg).toHaveAttribute('data-chart-type', 'scatter');
  await expect(svg.locator('circle').first()).toBeVisible();
  await page.getByTestId('chart-x-select').selectOption('region');
  await page.getByTestId('chart-y-select').selectOption('revenue');
  await expect(page.getByTestId('chart-notes')).toContainText('row index');

  // Back to table view for exports.
  await page.getByTestId('view-table').click();
  await expect(page.getByTestId('result-table')).toContainText('North America');

  // CSV export (BOM + RFC 4180 header).
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-csv').click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/^querylab-result-\d{8}-\d{6}\.csv$/);
  const csvPath = await csvDownload.path();
  const csvText = readFileSync(csvPath!, 'utf8');
  expect(csvText.charCodeAt(0)).toBe(0xfeff);
  expect(csvText).toContain('region,revenue,orders');
  expect(csvText).toContain('North America');
  expect(csvText.trim().split('\r\n')).toHaveLength(5);

  // JSON export.
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-json').click(),
  ]);
  expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);
  const jsonPath = await jsonDownload.path();
  const parsed = JSON.parse(readFileSync(jsonPath!, 'utf8')) as Array<Record<string, unknown>>;
  expect(parsed).toHaveLength(4);
  expect(parsed[0]).toHaveProperty('region');
  expect(parsed[0]).toHaveProperty('revenue');
  expect(parsed.map((row) => row.region)).toContain('North America');

  // Markdown report export.
  const [mdDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-markdown').click(),
  ]);
  expect(mdDownload.suggestedFilename()).toMatch(/\.md$/);
  const mdPath = await mdDownload.path();
  const markdown = readFileSync(mdPath!, 'utf8');
  expect(markdown).toContain('# QueryLab Query Report');
  expect(markdown).toContain('## SQL');
  expect(markdown).toContain('| region | revenue | orders |');
  expect(markdown).toContain('North America');
  expect(markdown).toContain('Execution time:');
});

// ---------------------------------------------------------------------------
// 2. SQL editor: multi-statement, Ctrl+Enter, error line, history, favorites
// ---------------------------------------------------------------------------

test('supports multi-statement runs, Ctrl+Enter, error line highlighting, history and favorites', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('load-sample-ecommerce').click();
  await expect(page.getByTestId('result-row-count')).toHaveText('12 rows');

  const table = page.getByTestId('result-table');
  const resultCount = page.getByTestId('result-row-count');

  // Multi-statement script via Ctrl+Enter.
  await setSql(
    page,
    'SELECT region, COUNT(*) AS orders\nFROM orders\nGROUP BY region\nORDER BY orders DESC;\n\nSELECT COUNT(*) AS total_rows FROM orders;',
  );
  await runWithShortcut(page);
  await expect(resultCount).toHaveText('1 row');
  await expect(page.getByTestId('result-tab-0')).toContainText('4 rows');
  await expect(page.getByTestId('result-tab-1')).toContainText('1 row');
  await expect(page.getByTestId('result-tab-1')).toHaveAttribute('aria-selected', 'true');
  await expect(table).toContainText('total_rows');
  await expect(table).toContainText('240');

  // First result tab is selectable.
  await page.getByTestId('result-tab-0').click();
  await expect(table).toContainText('North America');
  await expect(table.locator('tbody tr')).toHaveCount(4);

  // Error on line 2 of a second statement is located precisely.
  await setSql(page, 'SELECT 1 AS ok;\nSELECT * FORM orders;');
  await page.getByTestId('run-query-btn').click();
  const errorBanner = page.getByTestId('sql-error');
  await expect(errorBanner).toBeVisible();
  await expect(page.getByTestId('sql-error-line')).toContainText('Line 2');
  await expect(errorBanner).toContainText('syntax error');
  await expect(page.getByTestId('sql-editor').locator('.cm-errorLine')).toHaveCount(1);
  // Previous successful result stays on screen while the error is shown.
  await expect(table).toContainText('North America');

  // Editing clears the error banner and the inline line highlight.
  await setSql(page, 'SELECT 1 AS ok;\nSELECT * FORM orders');
  await expect(errorBanner).toBeHidden();
  await expect(page.getByTestId('sql-editor').locator('.cm-errorLine')).toHaveCount(0);

  // Clear + simple successful query + favorite.
  await page.getByTestId('clear-editor-btn').click();
  await setSql(page, 'SELECT 42 AS answer;');
  await runWithShortcut(page);
  await expect(resultCount).toHaveText('1 row');
  await expect(table).toContainText('answer');
  await expect(table).toContainText('42');

  const favoriteToggle = page.getByTestId('favorite-toggle');
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'false');
  await favoriteToggle.click();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(favoriteToggle).toContainText('Saved');

  // History drawer shows newest first, including the failed query.
  await page.getByTestId('open-history').click();
  const drawer = page.getByTestId('history-drawer');
  await expect(drawer).toBeVisible();
  const historyItems = page.getByTestId('history-list').locator('li');
  await expect(historyItems).toHaveCount(4);
  await expect(historyItems.nth(0)).toContainText('SELECT 42 AS answer;');
  await expect(historyItems.nth(1)).toContainText('Error');
  await expect(historyItems.nth(1)).toContainText('Line 2');
  await expect(page.getByTestId('history-star-0')).toHaveAttribute('aria-pressed', 'true');

  // Saved tab lists the favorited query.
  await page.getByTestId('history-tab-favorites').click();
  await expect(page.getByTestId('favorites-empty')).toBeHidden();
  const favoriteItem = page.getByTestId('favorite-load-0');
  await expect(favoriteItem).toContainText('SELECT 42 AS answer;');
  await page.getByTestId('history-close').click();
  await expect(drawer).toBeHidden();

  // Loading a history entry puts SQL back into the editor without auto-running, and clears old errors.
  await page.getByTestId('clear-editor-btn').click();
  await page.getByTestId('open-history').click();
  await page.getByTestId('history-load-1').click();
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId('sql-editor').locator('.cm-content')).toContainText('FORM orders');
  await expect(page.getByTestId('sql-error')).toBeHidden();

  // Clearing history empties the list but keeps favorites.
  await page.getByTestId('open-history').click();
  await expect(page.getByTestId('history-tab-history')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('clear-history-btn').click();
  await expect(page.getByTestId('history-empty')).toBeVisible();
  await page.getByTestId('history-tab-favorites').click();
  await expect(page.getByTestId('favorite-load-0')).toBeVisible();
  await page.getByTestId('history-close').click();
});

// ---------------------------------------------------------------------------
// 3. Local file imports: CSV + JSON, type inference, pagination, SQLite
// ---------------------------------------------------------------------------

test('imports CSV and JSON files, infers types, handles quoted/NULL cells and paginates 240 rows', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('load-sample-ecommerce')).toBeEnabled();

  await page.getByTestId('file-input').setInputFiles([fixturePath('employees.csv'), fixturePath('releases.json')]);
  await expect(page.getByTestId('workspace-title')).toHaveText('releases.json +1 more');
  await expect(page.getByTestId('table-card-employees')).toBeVisible();
  await expect(page.getByTestId('table-card-releases')).toBeVisible();

  // Type inference on the CSV table (auto-expanded as the first table).
  const employeesCard = page.getByTestId('table-card-employees');
  await expect(employeesCard).toContainText('8 rows');
  await expect(employeesCard).toContainText('7 cols');
  await expect(employeesCard).toContainText('INTEGER');
  await expect(employeesCard).toContainText('TEXT');
  await expect(employeesCard).toContainText('BOOLEAN');
  await expect(employeesCard).toContainText('DATE');
  await expect(employeesCard).toContainText('joined_on');

  // The first imported table (employees) is previewed automatically.
  await expect(page.getByTestId('result-row-count')).toHaveText('8 rows');
  const table = page.getByTestId('result-table');
  await expect(table).toContainText('Alice Chen');
  await expect(table).toContainText('Sales, EMEA');

  // Expand JSON table: keys become columns with inferred types.
  const releasesCard = page.getByTestId('table-card-releases');
  await releasesCard.locator('button').first().click();
  await expect(releasesCard).toContainText('stars');
  await expect(releasesCard).toContainText('archived');
  await expect(releasesCard).toContainText('BOOLEAN');

  // Quoted CSV cell with comma and escaped quotes.
  await setSql(page, "SELECT name, department, salary, remote, notes FROM employees WHERE id = 2;");
  await runWithShortcut(page);
  await expect(page.getByTestId('result-row-count')).toHaveText('1 row');
  await expect(table).toContainText('Sales, EMEA');
  await expect(table).toContainText('95000');
  await expect(table).toContainText('Quoted "comma" note');
  await expect(table).toContainText('0');

  // Empty CSV cell becomes NULL, and DATE/BOOLEAN values render as stored.
  await setSql(page, 'SELECT remote, joined_on, notes FROM employees WHERE id = 3;');
  await runWithShortcut(page);
  await expect(table).toContainText('NULL');
  await expect(table).toContainText('2021-06-01');
  await expect(table).toContainText('1');

  // Query across the imported JSON table.
  await setSql(page, 'SELECT name, stars FROM releases ORDER BY stars DESC;');
  await runWithShortcut(page);
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table.locator('tbody tr').first()).toContainText('sql.js');
  await expect(table.locator('tbody tr').first()).toContainText('13300');

  // Pagination over a 240-row result.
  await setSql(
    page,
    'WITH RECURSIVE seq(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM seq WHERE x < 240)\nSELECT x, x * 2 AS double_x FROM seq;',
  );
  await runWithShortcut(page);
  const info = page.getByTestId('pagination-info');
  await expect(page.getByTestId('result-row-count')).toHaveText('240 rows');
  await expect(info).toHaveText('Rows 1–100 of 240');
  await expect(table.locator('tbody tr')).toHaveCount(100);
  const firstRowCells = table.locator('tbody tr').first().locator('td');
  await expect(firstRowCells.nth(0)).toHaveText('1');
  await expect(firstRowCells.nth(1)).toHaveText('1');
  await expect(firstRowCells.nth(2)).toHaveText('2');
  const row100Cells = table.locator('tbody tr').nth(99).locator('td');
  await expect(row100Cells.nth(0)).toHaveText('100');
  await expect(row100Cells.nth(1)).toHaveText('100');
  await expect(row100Cells.nth(2)).toHaveText('200');

  await page.getByTestId('pagination-next').click();
  await expect(info).toHaveText('Rows 101–200 of 240');
  await expect(table.locator('tbody tr')).toHaveCount(100);

  await page.getByTestId('pagination-next').click();
  await expect(info).toHaveText('Rows 201–240 of 240');
  await expect(table.locator('tbody tr')).toHaveCount(40);
  await expect(page.getByTestId('pagination-next')).toBeDisabled();

  await page.getByTestId('pagination-prev').click();
  await expect(info).toHaveText('Rows 101–200 of 240');

  await page.getByTestId('page-size-select').selectOption('50');
  await expect(info).toHaveText('Rows 1–50 of 240');
  await expect(table.locator('tbody tr')).toHaveCount(50);
});

test('imports a SQLite database file with tables, columns and rows intact', async ({ page }, testInfo) => {
  const sqlitePath = testInfo.outputPath('inventory.sqlite');
  await createSqliteFixture(sqlitePath);

  await page.goto('/');
  await expect(page.getByTestId('load-sample-ecommerce')).toBeEnabled();
  await page.getByTestId('file-input').setInputFiles(sqlitePath);

  await expect(page.getByTestId('workspace-title')).toHaveText('inventory.sqlite');
  const card = page.getByTestId('table-card-gadgets');
  await expect(card).toBeVisible();
  await expect(card).toContainText('3 rows');
  await expect(card).toContainText('in_stock');
  await expect(card).toContainText('BOOLEAN');
  await expect(card).toContainText('REAL');

  await expect(page.getByTestId('result-row-count')).toHaveText('3 rows');
  const table = page.getByTestId('result-table');
  await expect(table).toContainText('Widget');
  await expect(table).toContainText('Mechanical Keyboard');

  await setSql(page, 'SELECT name, price FROM gadgets WHERE in_stock = 1 ORDER BY price DESC;');
  await runWithShortcut(page);
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table.locator('tbody tr').first()).toContainText('Mechanical Keyboard');
  await expect(table.locator('tbody tr').first()).toContainText('129.5');
});

test('clicking a sample replaces the previous sample workspace cleanly', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('load-sample-ecommerce').click();
  await expect(page.getByTestId('table-card-orders')).toBeVisible();

  // The mobile drawer is closed on desktop, so the sidebar is directly clickable.
  await page.getByTestId('sidebar-sample-scores').click();
  await expect(page.getByTestId('workspace-title')).toHaveText('Student Scores');
  await expect(page.getByTestId('table-card-students')).toBeVisible();
  await expect(page.getByTestId('table-card-scores')).toBeVisible();
  await expect(page.getByTestId('table-card-orders')).toHaveCount(0);
  await expect(page.getByTestId('result-row-count')).toHaveText('5 rows');

  // Default chart for the scatter preset is a scatter plot.
  await page.getByTestId('preset-chip-scores-study-scatter').click();
  await expect(page.getByTestId('result-row-count')).toHaveText('48 rows');
  await page.getByTestId('view-chart').click();
  await expect(page.getByTestId('chart-svg')).toHaveAttribute('data-chart-type', 'scatter');
  await expect(page.getByTestId('chart-x-select')).toHaveValue('study_hours_per_week');
  await expect(page.getByTestId('chart-y-select')).toHaveValue('avg_score');
});

// ---------------------------------------------------------------------------
// 4. Drag and drop + mobile drawer + GitHub Pages subpath deployment
// ---------------------------------------------------------------------------

test('drag and drop onto the window loads a CSV locally with an overlay', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('load-sample-ecommerce')).toBeEnabled();
  const csv = readFileSync(fixturePath('employees.csv'), 'utf8');

  await page.evaluate((content) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([content], 'dropped.csv', { type: 'text/csv' }));
    window.dispatchEvent(
      new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer }),
    );
  }, csv);
  await expect(page.getByTestId('drop-overlay')).toBeVisible();

  await page.evaluate((content) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([content], 'dropped.csv', { type: 'text/csv' }));
    window.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  }, csv);

  await expect(page.getByTestId('drop-overlay')).toBeHidden();
  await expect(page.getByTestId('workspace-title')).toHaveText('dropped.csv');
  await expect(page.getByTestId('table-card-dropped')).toBeVisible();
  await expect(page.getByTestId('result-row-count')).toHaveText('8 rows');
});

test('mobile viewport keeps the landing usable and opens the schema sidebar as a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Query sensitive data/i })).toBeVisible();
  await page.getByTestId('hero-sample-btn').click();
  await expect(page.getByTestId('workspace-title')).toHaveText('E-commerce Orders');
  await expect(page.getByTestId('result-row-count')).toHaveText('12 rows');

  await expect(page.getByTestId('sidebar')).not.toBeInViewport();
  await page.getByRole('button', { name: 'Open sidebar' }).click();
  await expect(page.getByTestId('sidebar')).toBeInViewport();
  await expect(page.getByTestId('table-card-orders')).toBeVisible();
  await page.getByTestId('sidebar').getByRole('button', { name: 'Close sidebar' }).click();
  await expect(page.getByTestId('sidebar')).not.toBeInViewport();
});

test('production bundle boots and runs SQL when hosted under a GitHub Pages style subpath', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174/querylab/');
  await expect(page.getByRole('heading', { name: /Query sensitive data/i })).toBeVisible();
  await expect(page.getByTestId('load-sample-scores')).toBeEnabled();

  await page.getByTestId('load-sample-scores').click();
  await expect(page.getByTestId('workspace-title')).toHaveText('Student Scores');
  await expect(page.getByTestId('result-row-count')).toHaveText('5 rows');
  await expect(page.getByTestId('result-table')).toContainText('Computer Science');
});