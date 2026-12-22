import { expect, test } from '@playwright/test';

// 로비 건물 문 앞에서 화면 E 버튼으로 창을 연다
const openAt = async (page: import('@playwright/test').Page, id: string, text: string) => {
  await page.evaluate((id) => {
    const g = (window as any).game;
    if (g.place() !== 'lobby') g.go('lobby');
    const d = g.doors().find((d: any) => d.id === id);
    g.player.position.set(d.x, 0, d.z);
  }, id);
  await expect(page.locator('#hint')).toHaveText(`E: ${text}`);
  await page.locator('button[data-code="KeyE"]').tap();
  await expect(page.locator('#shop')).toContainText(text);
};

test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 320 } });

  test('대장간: 9가지 장비를 모두 사고, 산 장비를 입으면 모습이 바뀌고 저장된다', async ({ page }) => {
    test.setTimeout(120_000); // 살 때마다 캐릭터 모습을 새로 만들어 느린 검사 서버에서는 오래 걸린다
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 147_000, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const shop = page.locator('#shop');
    for (const k of ['검', '활', '갑옷']) for (const t of [1, 2, 3]) await shop.locator('section').nth(1).locator('.row', { hasText: `${k} ${t}등급` }).getByRole('button').tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.money).toBe(0);
    expect(farm.items).toHaveLength(9);
    expect(farm.items.every((i: any) => i.slots.length === 3 && i.slots.every((s: any) => s === null))).toBe(true);
    // 처음 산 검과 갑옷은 바로 입는다. 활 3등급으로 바꿔 입기
    await expect(shop.locator('.row', { hasText: '착용 중' })).toHaveCount(2);
    await shop.locator('section').first().locator('.row', { hasText: '활 3등급' }).getByRole('button').tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.items.find((i: any) => i.id === farm.equip.weapon)).toMatchObject({ kind: 'bow', tier: 3 });
    await page.reload();
    await page.waitForFunction(() => (window as any).game?.farm);
    expect(await page.evaluate(() => (window as any).game.farm.equip)).toEqual(farm.equip);
  });

  test('은행: 맡기고 찾기, 합계는 그대로', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 12_345, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'bank', '은행');
    const shop = page.locator('#shop');
    const left = shop.locator('section').first(), right = shop.locator('section').nth(1);
    await left.locator('.row', { hasText: '10,000원 맡기기' }).getByRole('button').tap();
    await left.locator('.row', { hasText: '100원 맡기기' }).first().getByRole('button').tap();
    await expect(shop).toContainText('맡긴 돈 10,100원');
    await right.locator('.row', { hasText: '1,000원 찾기' }).first().getByRole('button').tap();
    await left.locator('.row', { hasText: '전부 맡기기' }).getByRole('button').tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([0, 12_345]);
    await right.locator('.row', { hasText: '전부 찾기' }).getByRole('button').tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([12_345, 0]);
  });
});
