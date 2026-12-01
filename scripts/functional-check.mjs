import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE_URL = 'http://localhost:4173';
const errors = [];

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
await context.addInitScript(() => {
  // Headless Chrome has no permission prompt; emulate an explicit denial.
  class FakeNotification {
    static permission = 'default';
    static async requestPermission() {
      FakeNotification.permission = 'denied';
      return 'denied';
    }
    constructor() {}
    close() {}
  }
  Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true });
});
const page = await context.newPage();
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

try {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // --- empty state ---------------------------------------------------------
  await page.getByRole('heading', { name: 'Nothing tracked yet' }).waitFor();
  assert((await page.locator('.activity-card').count()) === 0, 'dashboard starts empty');
  await page.getByRole('button', { name: 'Add your first activity' }).click();

  // --- create activity with target ----------------------------------------
  const createDialog = page.getByRole('dialog', { name: 'Add activity' });
  await createDialog.waitFor();
  await createDialog.locator('#activity-name').fill('Coding');
  await createDialog.getByRole('button', { name: 'Set a target' }).click();
  await createDialog.locator('#target-duration-hours').fill('0');
  await createDialog.locator('#target-duration-minutes').fill('45');
  await createDialog.getByRole('button', { name: 'Add activity' }).click();
  await createDialog.waitFor({ state: 'detached' });

  const card = page.locator('.activity-card').first();
  await card.waitFor();
  assert((await page.locator('.activity-card').count()) === 1, 'one activity card appears');
  assert((await card.locator('.card-title').innerText()) === 'Coding', 'card shows the activity name');
  assert((await card.locator('.card-meta').innerText()).includes('Today 0m / 45m'), 'card shows today’s target');
  assert((await card.locator('.streak-inline').innerText()).includes('0'), 'streak starts at zero');

  // --- manual logging + corrections --------------------------------------
  await card.getByRole('button', { name: 'Today' }).click();
  const dayDialog = page.getByRole('dialog', { name: /Coding/ });
  await dayDialog.waitFor();
  await dayDialog.getByRole('button', { name: '+30m' }).click();
  assert((await dayDialog.locator('.stat-value').first().innerText()) === '30m', 'manual +30m updates total');

  await dayDialog.getByRole('button', { name: 'Subtract', exact: true }).click();
  await dayDialog.getByRole('button', { name: '−15m' }).click();
  assert((await dayDialog.locator('.stat-value').first().innerText()) === '15m', 'subtract updates total');

  await dayDialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dayDialog.getByRole('button', { name: '+1h' }).click();
  assert((await dayDialog.locator('.stat-value').first().innerText()) === '1h 15m', 'quick adds combine');

  const entryRows = dayDialog.locator('.entry-row');
  assert((await entryRows.count()) === 3, 'three entries are listed');
  await entryRows.first().getByRole('button', { name: 'Edit entry' }).click();
  const editBox = dayDialog.locator('.entry-edit');
  await editBox.locator('input[type="number"]').nth(1).fill('20');
  await editBox.getByRole('button', { name: 'Save entry' }).click();
  assert((await dayDialog.locator('.stat-value').first().innerText()) === '1h 5m', 'editing an entry recalculates the day');
  await dayDialog.getByRole('button', { name: 'Done' }).click();

  // --- timer ---------------------------------------------------------------
  await card.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1300);
  assert(await card.locator('.timer-strip').isVisible(), 'timer strip appears');
  await card.getByRole('button', { name: 'Pause' }).click();
  assert((await card.locator('.timer-state').innerText()).toLowerCase() === 'paused', 'pause state is visible');
  await page.waitForTimeout(600);
  await card.getByRole('button', { name: 'Resume' }).click();
  await page.waitForTimeout(1300);
  await card.getByRole('button', { name: 'Stop & Save' }).click();
  await page.locator('.toast').waitFor();
  assert((await page.locator('.toast').innerText()).startsWith('Saved'), 'stop & save reports success');
  await card.locator('.timer-strip').waitFor({ state: 'detached' });

  // --- persistence across reload ------------------------------------------
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.activity-card').first().waitFor();
  assert((await page.locator('.activity-card').count()) === 1, 'activity survives reload');
  const codingCard = page.locator('.activity-card').first();
  assert((await codingCard.locator('.card-meta').innerText()).includes('Today'), 'today total survives reload');

  await codingCard.getByRole('button', { name: 'Today' }).click();
  const reopenedDay = page.getByRole('dialog', { name: /Coding/ });
  await reopenedDay.waitFor();
  assert((await reopenedDay.locator('.entry-row').count()) === 4, 'timer entry was saved once alongside manual entries');
  await reopenedDay.getByRole('button', { name: 'Done' }).click();

  // Heatmap square opens the same day detail.
  await codingCard.locator('.heat-cell.today').click();
  await page.getByRole('dialog', { name: /Coding/ }).waitFor();
  await page.getByRole('dialog', { name: /Coding/ }).getByRole('button', { name: 'Done' }).click();

  // --- settings, export, import ------------------------------------------
  await page.getByRole('button', { name: 'Open settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.waitFor();
  assert(await settings.locator('#timezone-select').isVisible(), 'timezone selector exists');

  const reminderSwitch = settings.locator('.switch');
  assert(!(await reminderSwitch.isChecked()), 'reminder defaults off until opted in');
  await reminderSwitch.click();
  await settings.getByText('Blocked by system settings', { exact: false }).waitFor();
  assert(await reminderSwitch.isChecked(), 'enabling reminders opts in even when the system blocks notifications');
  await reminderSwitch.click();
  await page.waitForTimeout(200);
  assert(!(await reminderSwitch.isChecked()), 'reminders can be turned off');

  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: 'Export JSON' }).click(),
  ]);
  const jsonPath = await jsonDownload.path();
  const backupText = readFileSync(jsonPath, 'utf8');
  const backup = JSON.parse(backupText);
  assert(backup.activities.length === 1, 'JSON backup contains the activity');
  assert(backup.entries.length === 4, 'JSON backup contains all entries');
  assert(!('notificationPermission' in backup.settings), 'backup excludes permission tokens');

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  const csv = readFileSync(await csvDownload.path(), 'utf8');
  assert(csv.startsWith('activity,date,duration_minutes,source,note'), 'CSV has a header');
  assert(csv.includes('Coding,'), 'CSV includes the activity');

  const fileInput = settings.locator('input[type="file"]');
  await fileInput.setInputFiles(jsonPath);
  await settings.getByText('Nothing new to import', { exact: false }).waitFor();

  const imported = structuredClone(backup);
  imported.activities.push({
    id: 'imported-activity',
    name: 'Imported',
    emoji: '📚',
    color: '#E88C9A',
    sortOrder: 2,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    archivedAt: null,
  });
  imported.targets.push({
    id: 'imported-target',
    activityId: 'imported-activity',
    effectiveFromDate: '2026-01-01',
    targetMinutes: 60,
    createdAt: Date.now(),
  });
  imported.entries.push({
    id: 'imported-entry',
    activityId: 'imported-activity',
    localDate: '2026-01-02',
    durationSeconds: 3600,
    source: 'manual',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  const importPath = '/tmp/focushero-import.json';
  writeFileSync(importPath, JSON.stringify(imported));
  await fileInput.setInputFiles(importPath);
  await settings.getByText('Ready to import', { exact: false }).waitFor();
  await settings.getByRole('button', { name: 'Import this backup' }).click();
  await settings.getByText('Imported 1 activities', { exact: false }).waitFor();
  await settings.getByRole('button', { name: 'Done' }).click();

  assert((await page.locator('.activity-card').count()) === 2, 'imported activity appears on the dashboard');
  await page.reload({ waitUntil: 'networkidle' });
  assert((await page.locator('.activity-card').count()) === 2, 'imported activity persists after reload');

  // --- edit + target change ------------------------------------------------
  const codingAfterImport = page.locator('.activity-card', { hasText: 'Coding' }).first();
  await codingAfterImport.getByRole('button', { name: 'Options for Coding' }).click();
  await page.getByRole('menuitem', { name: 'Edit activity' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit activity' });
  await editDialog.waitFor();
  await editDialog.locator('#activity-name').fill('Coding Deep Work');
  await editDialog.locator('#target-duration-hours').fill('1');
  await editDialog.locator('#target-duration-minutes').fill('0');
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await editDialog.waitFor({ state: 'detached' });
  const renamed = page.locator('.activity-card', { hasText: 'Coding Deep Work' });
  await renamed.waitFor();
  assert((await renamed.locator('.card-title').innerText()) === 'Coding Deep Work', 'activity rename persists');
  assert((await renamed.locator('.card-meta').innerText()).includes('/ 1h'), 'new target appears');

  // --- archive + restore ---------------------------------------------------
  await renamed.getByRole('button', { name: 'Options for Coding Deep Work' }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  const archiveDialog = page.getByRole('dialog', { name: 'Archive this activity?' });
  await archiveDialog.getByRole('button', { name: 'Archive', exact: true }).click();
  assert((await page.locator('.activity-card').count()) === 1, 'archiving hides the activity');

  await page.getByRole('button', { name: 'Open settings' }).click();
  const settingsAgain = page.getByRole('dialog', { name: 'Settings' });
  await settingsAgain.waitFor();
  await settingsAgain.locator('.archived-row', { hasText: 'Coding Deep Work' }).getByRole('button', { name: 'Restore' }).click();
  await settingsAgain.getByRole('button', { name: 'Done' }).click();
  assert((await page.locator('.activity-card').count()) === 2, 'restored activity returns');

  // --- delete with confirmation -------------------------------------------
  const importedCard = page.locator('.activity-card', { hasText: 'Imported' });
  await importedCard.getByRole('button', { name: 'Options for Imported' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete permanently?' });
  await deleteDialog.getByRole('button', { name: 'Delete activity' }).click();
  assert((await page.locator('.activity-card').count()) === 1, 'confirmed deletion removes the activity');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('focushero.data.v1')));
  assert(stored.activities.length === 1, 'local storage reflects the final state');
  assert(stored.entries.every((entry) => entry.activityId !== 'imported-activity'), 'deleted activity entries are removed');

  // --- mobile layout -------------------------------------------------------
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', (error) => errors.push(`mobile pageerror: ${error.message}`));
  await mobilePage.addInitScript((seed) => {
    localStorage.setItem('focushero.data.v1', JSON.stringify(seed));
  }, stored);
  await mobilePage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await mobilePage.locator('.activity-card').first().waitFor();
  const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, 'page itself does not scroll horizontally on mobile');
  assert(await mobilePage.locator('.heatmap-scroll').first().evaluate((el) => el.scrollWidth > el.clientWidth), 'heatmap area scrolls horizontally on mobile');
  await mobilePage.locator('.activity-card').first().getByRole('button', { name: 'Today' }).click();
  const mobileDialog = mobilePage.getByRole('dialog', { name: /Coding/ });
  await mobileDialog.waitFor();
  const box = await mobileDialog.boundingBox();
  assert(box && box.width >= 380, 'day detail uses a full-width mobile sheet');
  assert(box && box.height <= 790, 'day detail fits the phone viewport');
  await mobilePage.screenshot({ path: '/tmp/focushero-mobile-day.png' });
  await mobileDialog.getByRole('button', { name: 'Done' }).click();

  await page.screenshot({ path: '/tmp/focushero-after-flows.png', fullPage: true });

  console.log('FUNCTIONAL CHECKS PASSED');
  console.log('console/page errors:', errors.length ? errors : 'none');
} catch (error) {
  await page.screenshot({ path: '/tmp/focushero-functional-failure.png', fullPage: true }).catch(() => {});
  console.error(error);
  console.error('console/page errors:', errors.length ? errors : 'none');
  process.exitCode = 1;
} finally {
  await browser.close();
}
