// Рисует иконки приложения в PNG через headless Chromium.
// Запуск: node tools/make-icons.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const html = (size, maskable) => `<!DOCTYPE html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;position:relative;overflow:hidden;
  background:radial-gradient(70% 60% at 50% 38%, rgba(255,196,77,.45), transparent 70%), linear-gradient(160deg,#1d4a5e,#081720);
  font-family:'DejaVu Sans',sans-serif;">
  <div style="position:absolute;left:50%;top:50%;width:${size * (maskable ? 0.34 : 0.42)}px;height:${size * (maskable ? 0.48 : 0.59)}px;
    transform:translate(-78%,-50%) rotate(-12deg);border-radius:${size * 0.05}px;
    background:radial-gradient(circle at 50% 50%, #ffc44d 0 8%, rgba(255,196,77,.3) 9% 18%, transparent 19%), linear-gradient(160deg,#2a5c74,#143545);
    border:${size * 0.022}px solid #ece5d6;box-shadow:0 ${size * 0.02}px ${size * 0.05}px rgba(0,0,0,.45)"></div>
  <div style="position:absolute;left:50%;top:50%;width:${size * (maskable ? 0.34 : 0.42)}px;height:${size * (maskable ? 0.48 : 0.59)}px;
    transform:translate(-30%,-48%) rotate(8deg);border-radius:${size * 0.05}px;background:linear-gradient(180deg,#fbf8f1,#e9e2d4);
    box-shadow:0 ${size * 0.03}px ${size * 0.07}px rgba(0,0,0,.5);display:flex;flex-direction:column;align-items:flex-end;justify-content:center;
    padding:0 ${size * (maskable ? 0.05 : 0.065)}px;box-sizing:border-box;color:#1c2631;font-weight:800;font-size:${size * (maskable ? 0.1 : 0.125)}px;line-height:1.1">
    <div>7×8</div>
    <div style="align-self:stretch;height:${size * 0.014}px;background:#1c2631;border-radius:4px;margin:${size * 0.01}px 0"></div>
    <div style="color:#d08400">56</div>
  </div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [size, name, maskable] of [
  [180, 'icon-180.png', false],
  [192, 'icon-192.png', false],
  [512, 'icon-512.png', false],
  [512, 'icon-maskable-512.png', true],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, maskable));
  await page.screenshot({ path: path.join(root, 'icons', name), omitBackground: false });
}
await browser.close();
console.log('Иконки готовы');
