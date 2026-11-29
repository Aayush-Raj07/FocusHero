import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE_URL = 'http://localhost:4173';

function d(y, m, day) {
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const activities = [
  { id: 'a-coding', name: 'Coding', emoji: '💻', color: '#62A9E8', target: 180, p: 0.9 },
  { id: 'a-piano', name: 'Piano', emoji: '🎹', color: '#78C99B', target: 60, p: 0.72 },
  { id: 'a-japanese', name: 'Japanese', emoji: '🇯🇵', color: '#B59AE8', target: 45, p: 0.5 },
  { id: 'a-drawing', name: 'Drawing', emoji: '🎨', color: '#E6BD7A', target: 60, p: 0.34 },
  { id: 'a-running', name: 'Running', emoji: '🏃', color: '#68C9CC', target: 30, p: 0.24 },
];

const data = {
  version: 1,
  activities: activities.map((activity, index) => ({
    id: activity.id,
    name: activity.name,
    emoji: activity.emoji,
    color: activity.color,
    sortOrder: index,
    createdAt: Date.parse('2026-01-01T04:00:00Z'),
    updatedAt: Date.parse('2026-01-01T04:00:00Z'),
    archivedAt: null,
  })),
  targets: activities.map((activity) => ({
    id: `t-${activity.id}`,
    activityId: activity.id,
    effectiveFromDate: '2026-01-01',
    targetMinutes: activity.target,
    createdAt: Date.parse('2026-01-01T04:00:00Z'),
  })),
  entries: [],
  timers: [],
  reviews: [],
  settings: {
    timezone: 'Asia/Kolkata',
    reminderEnabled: true,
    reminderTime: '22:00',
    notificationPermission: null,
    lastNotifiedDate: null,
  },
};

let seed = 42;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

for (const activity of activities) {
  for (let month = 0; month < 12; month += 1) {
    const days = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= days; day += 1) {
      const key = d(2026, month + 1, day);
      if (key > '2026-11-30') continue;
      const seasonal = month < 2 ? 0.35 : month < 4 ? 0.75 : 1;
      if (random() > activity.p * seasonal) continue;
      const intensity = 0.2 + random() * 1.1;
      const seconds = Math.round((activity.target * 60 * intensity) / 60) * 60;
      data.entries.push({
        id: `e-${activity.id}-${key}`,
        activityId: activity.id,
        localDate: key,
        durationSeconds: Math.max(300, seconds),
        source: random() > 0.5 ? 'timer' : 'manual',
        createdAt: Date.parse(`${key}T12:00:00Z`),
        updatedAt: Date.parse(`${key}T12:00:00Z`),
      });
    }
  }
}

// Guarantee a few visible current streaks.
for (const key of ['2026-11-30', '2026-11-29', '2026-11-28', '2026-11-27']) {
  const activity = activities[Math.floor(random() * activities.length)];
  if (!data.entries.some((entry) => entry.activityId === activity.id && entry.localDate === key)) {
    data.entries.push({
      id: `streak-${activity.id}-${key}`,
      activityId: activity.id,
      localDate: key,
      durationSeconds: 1800,
      source: 'manual',
      createdAt: Date.parse(`${key}T12:00:00Z`),
      updatedAt: Date.parse(`${key}T12:00:00Z`),
    });
  }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

async function newPage(viewport) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript((seedData) => {
    localStorage.setItem('focushero.data.v1', JSON.stringify(seedData));
  }, data);
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  return { context, page };
}

{
  const { context, page } = await newPage({ width: 1200, height: 1500, deviceScaleFactor: 1 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/focushero-desktop.png', fullPage: true });
  console.log('desktop title:', await page.title());
  console.log('activity cards:', await page.locator('.activity-card').count());
  console.log('heatmap cells on first card:', await page.locator('.activity-card').first().locator('.heat-cell:not(.blank)').count());
  await context.close();
}

{
  const { context, page } = await newPage({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/tmp/focushero-mobile.png', fullPage: true });
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  console.log('mobile page scrollWidth:', scrollWidth);
  await context.close();
}

writeFileSync('/tmp/focushero-visual-errors.txt', errors.join('\n'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
