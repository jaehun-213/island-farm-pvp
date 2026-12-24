import { expect, test } from '@playwright/test';

test('섬 장면이 뜨고 W를 누르면 캐릭터가 앞으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#title')).toHaveText('Island Stakes');
  await expect(page.locator('canvas')).toBeVisible();
  const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
  const before = await z();
  await page.keyboard.down('KeyW');
  await expect.poll(z).toBeLessThan(before - 0.3);
  await page.keyboard.up('KeyW');
  await expect(page.locator('#fps')).toContainText('FPS');
  expect(errors).toEqual([]);
});

test('장소마다 그곳에서 쓰는 조작만 알려 준다', async ({ page }) => {
  await page.goto('/?q=min');
  await expect(page.locator('#help')).toContainText('갈아엎기', { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect(page.locator('#help')).toContainText('막기');
  await expect(page.locator('#help')).not.toContainText('갈아엎기');
});

test('버튼으로 고른 화질은 다시 열어도 그대로다', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await expect(page.locator('#quality')).toHaveText('그래픽: 최저');
  await page.locator('#quality').click();
  await expect(page.locator('#quality')).toHaveText('그래픽: 낮음');
  await page.reload();
  await expect(page.locator('#quality')).toHaveText('그래픽: 낮음');
});
