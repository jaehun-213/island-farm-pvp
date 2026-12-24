import { expect, test } from '@playwright/test';

const game = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const g = (window as any).game;
  return { place: g.place(), sailing: !!g.voyage(), money: g.farm.money, tiles: g.farm.tiles.length };
});
// 부두 앞에 서서 E를 누르고 도착할 때까지 기다린다
const sail = async (page: import('@playwright/test').Page, to: string) => {
  await page.evaluate((to) => {
    const g = (window as any).game, d = g.docks().find((d: any) => d.to === to);
    g.player.position.set(d.x, 0, d.z);
  }, to);
  await expect(page.locator('#hint')).toContainText('배 타기');
  await page.keyboard.press('KeyE');
  if (to === 'lobby') { // 가는 동안 E를 한 번 더 누르면 빨리 간다
    await expect(page.locator('#hint')).toContainText('빨리 가기');
    await page.keyboard.press('KeyE');
    expect(await page.evaluate(() => (window as any).game.voyage()?.fast ?? true)).toBe(true);
    await expect(page.locator('#hint')).not.toContainText('빨리 가기');
  }
  // 이 테스트는 배 여행만 본다: PvP 섬에 닿자마자 봇은 멀리 세워 둔다
  await expect.poll(() => page.evaluate(() => {
    const g = (window as any).game;
    for (const b of g.fight.bots()) Object.assign(b.f, { x: -30, z: -30 }), (b.brain.next = 1e9);
    return g.place();
  }), { timeout: 60_000, intervals: [100] }).toBe(to);
  await expect.poll(() => game(page), { timeout: 60_000 }).toMatchObject({ place: to, sailing: false });
};

test('배 여행: 내 섬 → 로비 → PvP 이지·노멀·하드 → 로비 → 내 섬, 돈과 밭은 그대로', async ({ page }) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => ((window as any).game.farm.money = 20_000)); // 하드는 2만 원 이상이어야 들어간다
  const before = await game(page);
  await expect(page.locator('#slots')).toBeVisible();
  await sail(page, 'lobby');
  await expect(page.locator('#fade')).toHaveText('로비 섬'); // 어두워질 때 도착할 곳 이름이 뜬다
  await expect(page.locator('body')).not.toHaveClass(/sailing/); // 내리면 숨긴 단추가 돌아온다
  await expect(page.locator('#slots')).toBeHidden(); // 섬 밖에서는 씨앗 칸을 숨긴다
  for (const mode of ['easy', 'normal', 'hard']) {
    await sail(page, mode);
    await expect(page.locator('#shield')).toContainText('보호'); // 내린 직후 잠깐은 다치지 않는다
    await sail(page, 'lobby');
  }
  await sail(page, 'home');
  expect(await game(page)).toEqual(before);
  await expect(page.locator('#slots')).toBeVisible();
  expect(errors).toEqual([]);
});

test('로비: 건물을 뚫고 지나가지 못하고, 상점 문 앞 E로 상점이 열린다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const label = page.locator('.tag.go', { hasText: '대장간' });
  await expect(label).toBeHidden(); // 이름표는 로비에서만
  await page.evaluate(() => (window as any).game.go('lobby'));
  await expect(label).toBeVisible();
  // 상점 건물 한가운데로 옮겨 놓아도 밖으로 밀려난다
  await page.evaluate(() => (window as any).game.player.position.set(-7.5, 0, -7));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyW');
  const p = await page.evaluate(() => (window as any).game.player.position);
  expect(Math.abs(p.x + 7.5) > 2.6 || Math.abs(p.z + 7) > 2).toBe(true);
  // 문 앞
  await page.evaluate(() => { const g = (window as any).game, d = g.doors().find((d: any) => d.id === 'shop'); g.player.position.set(d.x, 0, d.z); });
  await expect(page.locator('#hint')).toHaveText('E: 상점');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#shop')).toBeVisible();
  await page.keyboard.press('KeyE');
  await page.evaluate(() => { const g = (window as any).game, d = g.doors().find((d: any) => d.id === 'skin'); g.player.position.set(d.x, 0, d.z); });
  await page.keyboard.press('KeyE');
  await expect(page.locator('#hint')).toHaveText('스킨샵 준비 중');
});
