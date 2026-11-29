import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SOURCE = 'public/icons/icon-1024.png';
const SOURCE_DATA = `data:image/png;base64,${readFileSync(SOURCE).toString('base64')}`;
const res = 'android/app/src/main/res';
const sizes = {
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
};
const foregroundSizes = {
  mdpi: 108,
  hdpi: 162,
  xhdpi: 216,
  xxhdpi: 324,
  xxxhdpi: 432,
};

for (const [density, size] of Object.entries(sizes)) {
  execFileSync('sips', ['-z', String(size), String(size), SOURCE, '--out', `${res}/mipmap-${density}/ic_launcher.png`]);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function renderPng({ size, artSize, rounded, transparent, output }) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const style = rounded ? 'border-radius:50%;overflow:hidden;' : '';
  await page.setContent(`
    <style>
      html, body { margin:0; width:${size}px; height:${size}px; background:${transparent ? 'transparent' : '#141114'}; }
      .wrap { width:${size}px; height:${size}px; display:flex; align-items:center; justify-content:center; }
      .art { width:${artSize}px; height:${artSize}px; ${style} display:block; }
    </style>
    <div class="wrap"><img class="art" src="${SOURCE_DATA}" /></div>
  `);
  await page.locator('img').waitFor();
  await page.screenshot({ path: output, omitBackground: transparent });
  await page.close();
}

for (const [density, size] of Object.entries(sizes)) {
  await renderPng({
    size,
    artSize: size,
    rounded: true,
    transparent: true,
    output: `${res}/mipmap-${density}/ic_launcher_round.png`,
  });
}

for (const [density, size] of Object.entries(foregroundSizes)) {
  await renderPng({
    size,
    artSize: Math.round(size * 0.62),
    rounded: false,
    transparent: true,
    output: `${res}/mipmap-${density}/ic_launcher_foreground.png`,
  });
}

await browser.close();
console.log('Android launcher icons generated.');
