import { expect, test, type Page } from '@playwright/test';

const game = (page: Page) => page.evaluate(() => {
  const g = (window as any).game;
  return { farm: g.farm, stage: g.stageOf(g.farm.tiles[4], Date.now()) };
});

test('처음 시작하면 다 자란 밀이 있고, 목표와 팻말이 거두기 → 땅 넓히기 → 낚시 → 심기 순서로 이끈다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const goal = page.locator('#goal'), sign = page.locator('#lost');
  await expect(goal).toContainText('다 자란 밀 거두기');
  await expect(sign).toContainText('다 자란 밀');
  await page.keyboard.down('KeyW');
  await expect(page.locator('#hint')).toContainText('E: 수확');
  await page.keyboard.up('KeyW');
  await expect(sign).toBeHidden(); // 그 위에 서면 단추 안내만 남는다
  await page.keyboard.press('KeyE');
  await expect(goal).toContainText('땅 넓히기 1단계 · 상점에서');
  await expect(sign).toContainText('땅 넓히기');
  // 넓힌 뒤
  await page.evaluate(() => { const f = (window as any).game.farm; f.land = 1; f.tiles.push(...Array(8).fill(null)); });
  await expect(goal).toContainText('물고기 낚기 · 물가에서');
  await expect(sign).toContainText('여기서 낚시');
  await page.evaluate(() => (window as any).game.farm.story.deeds.push('fish'));
  await expect(goal).toContainText('새 흙칸에 씨앗 심기');
  await expect(sign).toContainText('씨앗 사기');
  await page.evaluate(() => { (window as any).game.farm.tiles = (window as any).game.farm.tiles.map((t: any) => t ?? { crop: 'wheat', plantedAt: Date.now() }); });
  await expect(goal).toContainText('땅 넓히기 2단계');
  await expect(sign).toBeHidden(); // 돈을 모으는 동안은 가리키지 않는다
});

test('닫아 둔 시간만큼 자라 있고, 수확→새싹→갈아엎기→씨앗으로 당근 심기가 저장된다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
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

  await page.keyboard.press('KeyR'); // 한 번은 묻기만 한다
  await expect(page.locator('#status')).toContainText('씨앗이 돌아와요. 한 번 더 R');
  expect((await game(page)).farm.tiles[4].crop).toBe('wheat');
  await expect(async () => { // 느린 검사 서버에서는 4초가 지나 다시 묻기도 한다
    await page.keyboard.press('KeyR');
    expect((await game(page)).farm.seeds.wheat).toBe(1); // 새싹이라 씨앗이 돌아온다
  }).toPass();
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

// 넓은 밭: E를 누른 채 걸으면 지나는 칸마다 거두고, 빈 칸에는 심는다
const ripe = (page: Page) => page.addInitScript(() => {
  localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
    money: 0, rod: 0, land: 0, seeds: { wheat: 1 }, inventory: {}, tiles: Array.from({ length: 9 }, (_, i) => (i === 7 ? null : { crop: 'wheat', plantedAt: 0 })),
  } }));
});
const at = (page: Page, i: number) => page.evaluate((i) => { const g = (window as any).game, [x, z] = g.coords()[i]; g.player.position.set(x, 0, z); }, i);
const held = (page: Page) => page.evaluate(() => { const f = (window as any).game.farm; return [f.inventory.wheat ?? 0, f.seeds.wheat]; });

test('E를 누른 채 다른 칸으로 가면 이어서 거두고 심고, 떼면 멈춘다', async ({ page }) => {
  await ripe(page);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.keyboard.down('KeyE');
  await expect.poll(() => held(page)).toEqual([1, 1]);
  await at(page, 1);
  await expect.poll(() => held(page)).toEqual([2, 1]);
  await at(page, 7); // 빈 칸
  await expect.poll(() => held(page)).toEqual([2, 0]);
  await page.keyboard.up('KeyE');
  await at(page, 2);
  await expect(page.locator('#status')).toContainText('밀 다 자람 · E: 수확');
  expect(await held(page)).toEqual([2, 0]);
});

test.describe('핸드폰', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 320 } });
  test('E 버튼을 톡 눌러 상점을 열고 닫은 뒤에는 밭을 걸어도 저절로 거두지 않는다', async ({ page }) => {
    await ripe(page);
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => (window as any).game.player.position.set(-1.95, 0, -1.95));
    await expect(page.locator('#hint')).toContainText('상점');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(page.locator('#shop')).toBeVisible();
    await page.locator('#shop header button').tap();
    await expect(page.locator('#shop')).toBeHidden();
    await at(page, 2);
    await expect(page.locator('#hint')).toContainText('밀 다 자람');
    expect(await held(page)).toEqual([0, 1]);
  });
});
