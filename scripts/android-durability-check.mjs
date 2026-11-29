import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = '/Users/aayush/Library/Android/sdk/platform-tools/adb';
const PACKAGE = 'com.focushero.app';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' }).trim();

async function attach() {
  let pid;
  try {
    pid = adb('shell', 'pidof', PACKAGE);
  } catch {
    adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
    execFileSync('sleep', ['3']);
    pid = adb('shell', 'pidof', PACKAGE);
  }
  try {
    adb('forward', '--remove', 'tcp:9222');
  } catch {}
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const page = browser.contexts()[0].pages().find((candidate) => candidate.url().includes('localhost'));
  await page.waitForLoadState('domcontentloaded');
  await page.locator('.activity-card, .empty-state').first().waitFor();
  return { browser, page };
}

async function killAndReopen(session) {
  await session.browser.close().catch(() => {});
  adb('shell', 'am', 'force-stop', PACKAGE);
  await new Promise((resolve) => setTimeout(resolve, 500));
  return attach();
}

adb('shell', 'pm', 'clear', PACKAGE);
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
execFileSync('sleep', ['3']);
let session = await attach();

await session.page.getByRole('button', { name: 'Add your first activity' }).click();
const createDialog = session.page.getByRole('dialog', { name: 'Add activity' });
await createDialog.locator('#activity-name').fill('Kill Test');
await createDialog.getByRole('button', { name: 'Add activity' }).click();
await session.page.locator('.activity-card').first().waitFor();
await new Promise((resolve) => setTimeout(resolve, 400));
session = await killAndReopen(session);
let names = await session.page.locator('.card-title').allInnerTexts();
console.log('after 400ms kill following create:', names);
if (!names.includes('Kill Test')) throw new Error('Activity did not survive immediate kill');

const backup = JSON.parse(
  execFileSync('cat', ['/tmp/focushero-android-export.json'], { encoding: 'utf8' }),
);
backup.activities.push({
  id: 'kill-import',
  name: 'Kill Import',
  emoji: '📱',
  color: '#E88C9A',
  sortOrder: 9,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  archivedAt: null,
});
backup.targets.push({
  id: 'kill-import-target',
  activityId: 'kill-import',
  effectiveFromDate: '2026-01-01',
  targetMinutes: 30,
  createdAt: Date.now(),
});
backup.entries.push({
  id: 'kill-import-entry',
  activityId: 'kill-import',
  localDate: '2026-11-29',
  durationSeconds: 600,
  source: 'manual',
  createdAt: Date.now(),
  updatedAt: Date.now(),
});
writeFileSync('/tmp/focushero-kill-import.json', JSON.stringify(backup));

await session.page.getByRole('button', { name: 'Open settings' }).click();
const settings = session.page.getByRole('dialog', { name: 'Settings' });
await settings.waitFor();
await settings.locator('input[type="file"]').setInputFiles('/tmp/focushero-kill-import.json');
await settings.getByText('Ready to import', { exact: false }).waitFor();
await settings.getByRole('button', { name: 'Import this backup' }).click();
await settings.getByText('Imported 2 activities', { exact: false }).waitFor();
await new Promise((resolve) => setTimeout(resolve, 400));
session = await killAndReopen(session);
names = await session.page.locator('.card-title').allInnerTexts();
console.log('after 400ms kill following import:', names);
if (!names.includes('Kill Import') || names.length !== 3) {
  throw new Error('Imported backup did not survive immediate kill');
}
const nativeFiles = adb('shell', 'run-as', PACKAGE, 'ls', 'files');
console.log('native files:', nativeFiles);

writeFileSync(
  '/tmp/focushero-android-durable.png',
  execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 20 * 1024 * 1024 }),
);
console.log('ANDROID DURABILITY PASSED');
await session.browser.close();
