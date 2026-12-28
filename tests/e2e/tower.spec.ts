import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 }, storageState: { cookies: [], origins: [] } });
test('등대: 가장 작은 핸드폰에서도 마지막 층을 쌓을 수 있고, 다 쌓으면 작물이 그만큼 빨리 자라며 일지가 펼쳐진다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('island-title', 'off');
    const empty = { land: 3, readyAt: 0, tiles: Array(33).fill(null) };
    // 막 심은 밀(120초짜리)
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 13e6, rod: 0, land: 3, tower: 9, seeds: {}, inventory: { pumpkin: 400, melon: 300, dragon: 250, iceflower: 121 }, tiles: Array(33).fill({ crop: 'wheat', plantedAt: Date.now() - 1000 }),
      fields: { desert: empty, volcano: empty, polar: empty }, story: { seen: ['wake', 'harvest', 'ship'], deeds: [] },
    } }));
  });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.player.position.set(1.9, 0, -4.3));
  await expect(page.locator('#hint')).toContainText('등대 9/10층');
  await page.keyboard.press('KeyE');
  const shop = page.locator('#shop'), up = shop.getByRole('button', { name: '10층 쌓기' });
  await expect(shop).toContainText('27% 빨리');
  const box = (await up.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(320);
  await up.click();
  await expect(shop).toBeHidden();
  expect(await page.evaluate(() => { const { tower, money, inventory } = (window as any).game.farm; return { tower, money, left: inventory.iceflower }; })).toEqual({ tower: 10, money: 0, left: 1 });
  await expect(shop).toContainText('돌아오는 불빛', { timeout: 30_000 });
  await shop.getByRole('button', { name: '계속' }).click();
  await page.evaluate(() => { const g = (window as any).game; g.farm.tiles.forEach((t: any) => (t.plantedAt = Date.now() - 90_000)); g.player.position.set(0, 0, 0); });
  await expect(page.locator('#hint')).toContainText('밀 다 자람');
  expect(errors).toEqual([]);
});
