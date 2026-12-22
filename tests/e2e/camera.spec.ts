import { expect, test } from '@playwright/test';

test('화면을 끌면 시점이 돌고, W는 보는 쪽으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const state = () => page.evaluate(() => {
    const { turn, player } = (window as any).game;
    return { yaw: turn.yaw as number, x: player.position.x as number, z: player.position.z as number };
  });
  expect((await state()).yaw).toBeCloseTo(0);
  // 오른쪽으로 끌면 왼쪽을 본다: 314px * 0.005 = 약 90도
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(714, 300);
  await page.mouse.up();
  expect((await state()).yaw).toBeCloseTo(-1.57, 1);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => Math.abs((await state()).x)).toBeGreaterThan(0.5);
  await page.keyboard.up('KeyW');
  expect(Math.abs((await state()).z)).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});
