import { expect, test, type Page } from '@playwright/test';

const game = (page: Page) => page.evaluate(() => {
  const g = (window as any).game;
  return { farm: g.farm, stage: g.stageOf(g.farm.tiles[4], Date.now()) };
});

test('닫아 둔 시간만큼 자라 있고, 수확→새싹→갈아엎기→씨앗으로 당근 심기가 저장된다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  // 3분 전에 심은 밀 9칸이 저장된 상태로 다시 연다
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('island-farm')!);
    d.farm.tiles.forEach((t: any) => (t.plantedAt = Date.now() - 180_000));
    localStorage.setItem('island-farm', JSON.stringify(d));
  });
  await page.reload();
  expect((await game(page)).stage).toBe(2);
  await expect(page.locator('#status')).toContainText('밀 다 자람 · E: 수확');

  await page.keyboard.press('KeyE'); // 캐릭터는 가운데 칸 위에서 시작
  let g = await game(page);
  expect(g.farm.inventory.wheat).toBe(1);
  expect(g.stage).toBe(0);
  expect(g.farm.tiles[4].crop).toBe('wheat');
  // 새싹이어도 무슨 작물인지, 얼마나 남았는지 보인다(밀 2분)
  await expect(page.locator('#status')).toContainText(/밀 새싹 · [12]:\d\d 남음 · R: 갈아엎기/);

  await page.keyboard.press('KeyR');
  await page.keyboard.press('Digit2');
  await page.keyboard.press('KeyE');
  expect((await game(page)).farm.tiles[4]).toBeNull(); // 씨앗이 없으면 못 심는다
  await page.evaluate(() => ((window as any).game.farm.seeds.carrot = 1));
  await page.keyboard.press('KeyE');
  g = await game(page);
  expect(g.farm.tiles[4].crop).toBe('carrot');
  expect(g.farm.seeds.carrot).toBe(0);

  await page.reload();
  g = await game(page);
  expect(g.farm.tiles[4].crop).toBe('carrot');
  expect(g.farm.inventory.wheat).toBe(1);
  expect(errors).toEqual([]);
});
