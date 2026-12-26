// Gera os PNGs do aplicativo a partir de public/icon.svg. Uso: npm run icons
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const rounded = await readFile(`${publicDir}icon.svg`, 'utf8');
// iOS e Android recortam o ícone por conta própria: o fundo precisa ir até a borda.
const fullBleed = rounded.replace('rx="112"', 'rx="0"');
// A área segura do "maskable" é o círculo central com 80% da largura.
const maskable = fullBleed.replace(
  'viewBox="0 0 512 512"',
  'viewBox="-32 -32 576 576" style="background:#111"',
);

const targets = [
  ['icon-192.png', 192, rounded],
  ['icon-512.png', 512, rounded],
  ['icon-maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, fullBleed],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, svg] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({ path: publicDir + name, omitBackground: true });
}
await browser.close();
