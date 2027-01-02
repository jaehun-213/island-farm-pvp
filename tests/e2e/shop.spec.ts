import { expect, test } from '@playwright/test';

test('상점: 판매→돈 증가→씨앗·낚싯대 구매가 한 흐름으로 되고 저장된다', async ({ page }) => {
  test.setTimeout(120_000); // 느린 검사 서버에서도 끝나게
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('island-farm')!);
    Object.assign(d.farm, { money: 0, inventory: { wheat: 3, goldfish: 2 } });
    localStorage.setItem('island-farm', JSON.stringify(d));
  });
  await page.reload();

  // 섬 왼쪽 위 구석 가판대로 걸어가서 E
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await expect(page.locator('#status')).toContainText('E: 상점');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyE');
  const shop = page.locator('#shop');
  await expect(shop).toBeVisible();
  await expect(shop.getByRole('button', { name: '당근 씨앗 1개' })).toBeDisabled(); // 0원

  await shop.getByRole('button', { name: '밀 3개 고르기' }).click();
  await shop.getByRole('button', { name: /^밀 3개 팔기/ }).click();
  await expect(shop).toContainText('21원');
  await shop.getByRole('button', { name: /^황금물고기 .*고르기/ }).click();
  await shop.getByRole('button', { name: /^황금물고기 .*팔기/ }).click();
  await expect(shop).toContainText('2,021원');

  await shop.getByRole('button', { name: '당근 씨앗 1개' }).click();
  await expect(shop).toContainText('1,971원');
  await expect(shop.locator('.row', { hasText: '낚싯대 2단계' }).getByRole('button')).toBeDisabled(); // 1,971 < 2,000

  // 남은 씨앗은 산 값의 절반에 판다
  await shop.getByRole('button', { name: '당근 씨앗 8개', exact: false }).first().click();
  await expect(shop).toContainText('1,571원');
  await shop.getByRole('button', { name: '당근 씨앗 9개 고르기' }).click();
  await shop.locator('.many input').fill('8');
  await shop.getByRole('button', { name: /^당근 씨앗 8개 팔기/ }).click();
  await expect(shop).toContainText('1,771원');

  await page.keyboard.press('KeyE');
  await expect(shop).toBeHidden();
  await page.reload();
  const farm = await page.evaluate(() => (window as any).game.farm);
  expect(farm.money).toBe(1771);
  expect(farm.seeds.carrot).toBe(1);
  expect(farm.inventory.wheat).toBe(0);
  expect(farm.rod).toBe(0);
  expect(errors).toEqual([]);
});

test('상점·창고: 작물과 물고기를 한 번에 팔고 넣되, 뱃길에 낼 물건은 팔지 않는다. Esc로 닫는다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const g = (window as any).game;
    Object.assign(g.farm, { money: 0, inventory: { wheat: 3, carp: 2, goldfish: 1 } });
    for (const t of g.farm.tiles) t.plantedAt = Date.now();
    g.farm.fields.desert = { land: 0, readyAt: 1, tiles: [{ crop: 'melon', plantedAt: 0 }, { crop: 'melon', plantedAt: 0 }, ...Array(7).fill(null)] };
    g.go('lobby');
  });
  const open = async (id: string) => {
    await page.evaluate((id) => { const g = (window as any).game, d = g.doors().find((d: any) => d.id === id); g.player.position.set(d.x, 0, d.z); }, id);
    await expect(page.locator('#hint')).toContainText('E:');
    await page.keyboard.press('KeyE');
  };
  const shop = page.locator('#shop'), farm = () => page.evaluate(() => (window as any).game.farm);
  await expect(page.locator('#ripe')).toHaveText('다 자람: 사막 2칸'); // 떠나 있어도 거둘 때를 안다
  await open('shop');
  await shop.getByRole('button', { name: /한 번에 팔기/ }).click();
  expect(await farm()).toMatchObject({ money: 51, inventory: { wheat: 0, carp: 0, goldfish: 1 } }); // 황금물고기는 남극 뱃길에 쓴다
  await page.keyboard.press('Escape');
  await expect(shop).toBeHidden();

  await page.evaluate(() => ((window as any).game.farm.inventory.wheat = 4));
  await open('shop');
  await shop.locator('.row', { hasText: '창고 0/500' }).getByRole('button', { name: '열기' }).click(); // 로비 상점에서도 연다
  await shop.getByRole('button', { name: '전부 넣기' }).click();
  expect((await farm()).barn).toEqual({ wheat: 4, goldfish: 1 });
  await shop.getByRole('button', { name: '전부 꺼내기' }).click();
  expect((await farm()).inventory).toMatchObject({ wheat: 4, goldfish: 1 });
});

test('작물 주문을 다 모으면 맨 위에 보이고, 건네면 그냥 파는 것보다 많이 받는다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => { const g = (window as any).game; g.farm.inventory = { wheat: 30, carrot: 1 }; g.go('lobby'); });
  await page.evaluate(() => { const g = (window as any).game, d = g.doors().find((q: any) => q.id === 'shop'); g.player.position.set(d.x, 0, d.z); });
  await expect(page.locator('#hint')).toContainText('E');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#shop .row').first()).toContainText('주문 밀 30/30개');
  await page.locator('#shop .row').first().getByRole('button').click();
  await expect(page.locator('#shop')).toContainText('1,460원');
  await expect(page.locator('#shop')).toContainText('작물 주문');
  await expect(page.getByRole('button', { name: '건넴' })).toBeDisabled();
});
