import { expect, test } from '@playwright/test';

test('땅 확장: 상점에서 500원에 사면 8칸이 늘고 새 칸에 심을 수 있다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('island-farm')!);
    Object.assign(d.farm, { money: 500, seeds: { wheat: 1 } });
    localStorage.setItem('island-farm', JSON.stringify(d));
  });
  await page.reload();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await expect(page.locator('#status')).toContainText('E: 상점');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyE');
  const shop = page.locator('#shop');
  await shop.locator('.row', { hasText: '땅 확장 1단계' }).getByRole('button').click();
  await expect(shop).toContainText('땅 확장 2단계');
  await expect(shop).toBeHidden(); // 섬이 커지는 장면을 보여 주고
  await expect(shop).toBeVisible({ timeout: 10_000 }); // 상점으로 돌아온다
  await expect(shop.locator('.row', { hasText: '땅 확장 2단계' }).getByRole('button')).toBeDisabled(); // 0원
  await page.keyboard.press('KeyE');

  let farm = await page.evaluate(() => (window as any).game.farm);
  expect(farm.money).toBe(0);
  expect(farm.tiles).toHaveLength(17);

  // 새로 생긴 위쪽 줄 가운데 칸(0, -2)으로 옮겨 밀 심기
  await page.evaluate(() => (window as any).game.player.position.set(0, 0, -2));
  await expect(page.locator('#status')).toContainText('E: 심기');
  await page.keyboard.press('KeyE');
  await page.reload();
  farm = await page.evaluate(() => (window as any).game.farm);
  expect(farm.tiles).toHaveLength(17);
  expect(farm.tiles[11].crop).toBe('wheat');
  expect(errors).toEqual([]);
});
