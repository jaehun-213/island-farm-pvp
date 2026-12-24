import { expect, test } from '@playwright/test';

test('가판대와 우물 속으로 걸어 들어가지 않고, 그 옆에서 상점은 열린다', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
    money: 0, rod: 0, land: 3, seeds: {}, inventory: {}, tiles: Array.from({ length: 33 }, () => null),
    fields: { desert: { land: 0, readyAt: 0, tiles: Array.from({ length: 9 }, () => null) } },
  } })));
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.go('desert'));
  await page.waitForFunction(() => (window as any).game.place() === 'desert');
  // 그 자리에 세워도 바깥으로 밀려난다
  const away = async (x: number, z: number) => {
    await page.evaluate(([x, z]) => (window as any).game.player.position.set(x, 0, z), [x, z]);
    return () => page.evaluate(([x, z]) => { const p = (window as any).game.player.position; return Math.hypot(p.x - x, p.z - z); }, [x, z]);
  };
  await expect.poll(await away(2, -2)).toBeGreaterThan(0.65);
  await expect.poll(await away(-2, -2)).toBeGreaterThan(0.65);
  await expect(page.locator('#hint')).toContainText('상점');
});
