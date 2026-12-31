import { expect, test } from '@playwright/test';

test('트랙터를 타고 지나가면 세 줄을 거두고, 자동 수확기는 떠나 있던 3시간 치를 창고에 넣는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('made')) return;
    sessionStorage.setItem('made', '1');
    const tiles = (n: number) => Array.from({ length: n }, () => ({ crop: 'wheat', plantedAt: 0 }));
    const empty = { land: 3, readyAt: 0, tiles: Array(33).fill(null) };
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 3e6, rod: 0, land: 3, seeds: {}, inventory: {}, tiles: tiles(33), fields: { desert: empty, volcano: empty, polar: empty },
      harvester: Date.now() - 3 * 3600e3 - 5000,
    } }));
  });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const farm = () => page.evaluate(() => { const { money, tractor, barn, inventory } = (window as any).game.farm; return { money, tractor, barn, wheat: inventory.wheat ?? 0 }; });
  const stand = (x: number, z: number) => page.evaluate(([x, z]) => (window as any).game.player.position.set(x, 0, z), [x, z]);
  await expect.poll(async () => (await farm()).barn).toEqual({ wheat: 99 });

  // 상점에서 트랙터를 사고 창고를 비운다
  await stand(-9, -9);
  await expect(page.locator('#hint')).toContainText('상점');
  await page.keyboard.press('KeyE');
  await page.locator('#shop .row', { hasText: '트랙터' }).getByRole('button').click();
  await page.locator('#shop .row', { hasText: '창고 99/500' }).getByRole('button').click();
  await page.getByRole('button', { name: '전부 꺼내기' }).click();
  expect(await farm()).toEqual({ money: 2.5e6, tractor: true, barn: {}, wheat: 99 });
  // 창고를 넓히면 두 배가 들어간다
  await page.locator('#shop .row', { hasText: '창고 넓히기' }).getByRole('button').click(); // 창고 창 안에 있다
  expect((await farm()).money).toBe(2.2e6);
  await page.keyboard.press('KeyE');

  // 바닷가 창고 앞에서도 연다
  await stand(-1, -9);
  await expect(page.locator('#hint')).toContainText('0/1000');
  // 다 자란 밭을 오른쪽으로 한 번 가로지른다
  await page.evaluate(() => { const g = (window as any).game; g.farm.tiles.forEach((t: any) => (t.plantedAt = 0)); g.turn.yaw = -Math.PI / 2; });
  await stand(-9, 3);
  await expect(page.locator('#hint')).toContainText('트랙터');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#hint')).toContainText('내리기');
  await stand(-9, 0);
  await page.keyboard.down('KeyW');
  await expect.poll(() => page.evaluate(() => (window as any).game.player.position.x), { timeout: 20_000 }).toBeGreaterThan(3);
  await page.keyboard.up('KeyW');
  const got = (await farm()).wheat - 99;
  expect(got).toBeGreaterThanOrEqual(12); // 가운데 세 줄
  expect(got).toBeLessThanOrEqual(18);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#hint')).not.toContainText('내리기');
  expect(errors).toEqual([]);
});
