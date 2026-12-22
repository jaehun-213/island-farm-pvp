// 게임 화면을 네 방향으로 찍어 shots/에 저장한다. 사용: node tools/shot.mjs [high|mid|low|min]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const quality = process.argv[2] ?? 'high';
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('오류:', e.message));
// 다 자란 작물 9칸으로 시작
await page.addInitScript(() => {
  const crops = ['wheat', 'pumpkin', 'carrot'];
  const tiles = Array.from({ length: 9 }, (_, i) => ({ crop: crops[i % 3], plantedAt: 1 }));
  localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 500, rod: 0, land: 0, seeds: {}, inventory: {}, tiles } }));
});
await page.goto(`http://localhost:4173/?q=${quality}`);
await page.waitForFunction(() => window.game?.ready(), null, { timeout: 300_000, polling: 500 });
for (const [name, yaw] of [['north', 0], ['west', 1.57], ['south', 3.14], ['east', -1.57]]) {
  await page.evaluate((y) => (window.game.turn.yaw = y), yaw);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `shots/${name}.png`, timeout: 120_000 });
}
await browser.close();
