import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const ADB = '/Users/aayush/Library/Android/sdk/platform-tools/adb';
const PACKAGE = 'com.focushero.app';

function adb(...args) {
  return execFileSync(ADB, args, { encoding: 'utf8' }).trim();
}

function launchApp() {
  adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
  execFileSync('sleep', ['3']);
}

function forwardDebugger() {
  let pid;
  try {
    pid = adb('shell', 'pidof', PACKAGE);
  } catch {
    launchApp();
    pid = adb('shell', 'pidof', PACKAGE);
  }
  try {
    adb('forward', '--remove', 'tcp:9222');
  } catch {}
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  return pid;
}

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function attach() {
  forwardDebugger();
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find((candidate) => candidate.url().includes('localhost')) ?? context.pages()[0];
  await page.waitForLoadState('domcontentloaded');
  return { browser, page };
}

function phoneTime() {
  return adb('shell', 'date', '+%H:%M');
}

async function waitForNotification(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const dump = (() => {
      try {
        return adb('shell', 'dumpsys', 'notification', '--noredact');
      } catch {
        return '';
      }
    })();
    if (dump.includes('How was your day?')) return true;
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  return false;
}

const results = [];
function pass(message) {
  results.push(message);
  console.log(`PASS: ${message}`);
}

let session;
try {
  adb('shell', 'pm', 'clear', PACKAGE);
  launchApp();
  adb('shell', 'pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS');
  try {
    adb('shell', 'appops', 'set', PACKAGE, 'SCHEDULE_EXACT_ALARM', 'allow');
  } catch {}

  session = await attach();
  let page = session.page;
  await page.getByRole('heading', { name: 'Nothing tracked yet' }).waitFor();

  // Create an activity and log time.
  await page.getByRole('button', { name: 'Add your first activity' }).click();
  const form = page.getByRole('dialog', { name: 'Add activity' });
  await form.locator('#activity-name').fill('Coding');
  await form.getByRole('button', { name: 'Set a target' }).click();
  await form.locator('#target-duration-hours').fill('0');
  await form.locator('#target-duration-minutes').fill('45');
  await form.getByRole('button', { name: 'Add activity' }).click();
  await form.waitFor({ state: 'detached' });
  const card = page.locator('.activity-card').first();
  await card.waitFor();
  pass('Activity created on Android');

  await card.getByRole('button', { name: 'Today' }).click();
  let day = page.getByRole('dialog', { name: /Coding/ });
  await day.getByRole('button', { name: '+30m' }).click();
  assert((await day.locator('.stat-value').first().innerText()) === '30m', 'manual +30m on Android');
  await day.getByRole('button', { name: 'Done' }).click();
  pass('Manual time logged on Android');

  // Back button should close a dialog, not the app.
  await card.getByRole('button', { name: 'Today' }).click();
  day = page.getByRole('dialog', { name: /Coding/ });
  await day.waitFor();
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await day.waitFor({ state: 'detached' });
  assert((await page.locator('.activity-card').count()) === 1, 'back button returns to dashboard');
  pass('Android back button closes dialogs');

  // Background timing: 4s before home + 6s in background.
  await card.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(4000);
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await page.waitForTimeout(6000);
  adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
  await page.waitForTimeout(1200);
  const clockAfterBackground = await card.locator('.timer-clock').innerText();
  const secondsAfterBackground = Number(clockAfterBackground.split(':').pop());
  assert(secondsAfterBackground >= 9, `timer should include background time, got ${clockAfterBackground}`);
  pass(`Timer stayed accurate while minimized (${clockAfterBackground})`);

  // Process death with a live timer should recover from local storage.
  const pidBefore = adb('shell', 'pidof', PACKAGE);
  adb('shell', 'am', 'force-stop', PACKAGE);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
  await new Promise((resolve) => setTimeout(resolve, 2500));
  await session.browser.close().catch(() => {});
  session = await attach();
  page = session.page;
  const recoveredCard = page.locator('.activity-card').first();
  await recoveredCard.waitFor();
  assert(await recoveredCard.locator('.timer-strip').isVisible(), 'running timer recovers after process death');
  assert(adb('shell', 'pidof', PACKAGE) !== pidBefore, 'app process was actually restarted');
  pass('Timer survived Android process death');
  await recoveredCard.getByRole('button', { name: 'Stop & Save' }).click();
  await page.locator('.toast').waitFor();
  pass('Recovered timer saved on Android');

  // Scheduled reminder delivery while the app is closed.
  await page.getByRole('button', { name: 'Open settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.waitFor();
  const current = phoneTime();
  const [hour, minute] = current.split(':').map(Number);
  const due = new Date(2026, 0, 1, hour, minute + 2, 0);
  const dueTime = `${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`;
  await settings.locator('#reminder-time').fill(dueTime);
  await page.waitForTimeout(400);
  await settings.locator('.switch').click();
  await page.waitForTimeout(1500);
  assert(await settings.locator('.switch').isChecked(), 'reminder enabled on Android');

  const pending = await page.evaluate(async () => {
    const plugins = window.Capacitor?.Plugins;
    if (!plugins?.LocalNotifications) return { error: 'plugin unavailable' };
    const result = await plugins.LocalNotifications.getPending();
    return {
      count: result.notifications.length,
      first: result.notifications[0],
      exact: await plugins.LocalNotifications.checkExactNotificationSetting().catch(() => null),
    };
  });
  assert(pending.error === undefined, `LocalNotifications plugin available (${pending.error ?? ''})`);
  assert(pending.count > 30, `expected a batch of upcoming reminders, got ${pending.count}`);
  pass(`Android scheduled ${pending.count} future reminders; exact alarm: ${pending.exact?.exact_alarm}`);

  await settings.getByRole('button', { name: 'Done' }).click();
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  console.log(`Waiting for the ${dueTime} reminder while the app is in the background…`);
  const delivered = await waitForNotification(150000);
  assert(delivered, 'scheduled notification should be delivered while app is closed');
  pass('Nightly local notification delivered with app closed');
  writeFileSync(
    '/tmp/focushero-android-notification.png',
    execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 20 * 1024 * 1024 }),
  );

  console.log('ANDROID CHECKS PASSED');
  console.log(results.join('\n'));
} catch (error) {
  console.error(error);
  try {
    writeFileSync(
      '/tmp/focushero-android-failure.png',
      execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 20 * 1024 * 1024 }),
    );
  } catch {}
  process.exitCode = 1;
} finally {
  await session?.browser.close().catch(() => {});
}
