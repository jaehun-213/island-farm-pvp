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

  test('대장간: 총 5가지와 칼, 갑옷을 3등급씩 모두 사고, 산 장비를 입으면 모습이 바뀌고 저장된다', async ({ page }) => {
    test.setTimeout(120_000); // 살 때마다 캐릭터 모습을 새로 만들어 느린 검사 서버에서는 오래 걸린다
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 343_000, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const shop = page.locator('#shop');
    for (const k of ['돌격소총', '기관단총', '산탄총', '저격총', '권총', '칼', '갑옷']) for (const t of [1, 2, 3]) await shop.locator('.arms').getByRole('button', { name: `${k} ${t}등급`, exact: false }).first().tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.money).toBe(0);
    expect(farm.items).toHaveLength(21);
    expect(farm.items.every((i: any) => i.slots.length === 3 && i.slots.every((s: any) => s === null))).toBe(true);
    // 처음 산 주무기·보조무기·갑옷은 바로 갖춘다. 저격총 3등급으로 바꿔 들기
    await expect(shop.locator('.row', { hasText: '착용 중' })).toHaveCount(3);
    await shop.locator('section').first().locator('.row', { hasText: '저격총 3등급' }).getByRole('button', { name: '입기' }).tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.items.find((i: any) => i.id === farm.equip.main)).toMatchObject({ kind: 'sniper', tier: 3 });
    await page.reload();
    await page.waitForFunction(() => (window as any).game?.farm);
    expect(await page.evaluate(() => (window as any).game.farm.equip)).toEqual(farm.equip);
  });

  test('대장간 팔기: 입지 않은 장비만 산 값의 절반에 팔고, 버튼이 화면 안에 있다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
      items: [{ id: 'i1', kind: 'knife', tier: 2, slots: [null, null, null] }, { id: 'i2', kind: 'armor', tier: 1, slots: [null, null, null] }], equip: { armor: 'i2' },
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const mine = page.locator('#shop section').first();
    await expect(mine.locator('.row', { hasText: '갑옷 1등급' }).getByRole('button', { name: /팔기/ })).toBeDisabled(); // 입은 것
    const sell = mine.locator('.row', { hasText: '칼 2등급' }).getByRole('button', { name: '팔기 4,000원' });
    const box = (await sell.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    expect(box.x + box.width).toBeLessThanOrEqual(740);
    // 가방: 대장간에 가지 않아도 갈아입는다. 결투장에서는 무기만 꺼내 바꿔 들고, 갑옷은 못 바꾼다
    await page.getByRole('button', { name: '닫기' }).tap();
    await page.locator('#pack').tap();
    const gear = page.locator('#shop .row', { hasText: '칼 2등급' });
    await gear.getByRole('button', { name: '입기' }).tap();
    expect(await page.evaluate(() => (window as any).game.farm.equip.sub)).toBe('i1');
    await gear.getByRole('button', { name: '벗기' }).tap();
    await page.evaluate(() => (window as any).game.go('normal'));
    await page.keyboard.press('Tab'); // 닫기
    await expect(page.locator('#shop')).toBeHidden();
    await page.keyboard.press('Tab');
    await expect(page.locator('#shop .row', { hasText: '갑옷 1등급' }).getByRole('button')).toBeDisabled();
    await page.keyboard.press('Tab');
    await page.locator('#pack').tap(); // 핸드폰에도 가방 버튼이 있다
    await gear.getByRole('button', { name: '꺼내기' }).tap();
    await expect(page.locator('#shop')).toBeHidden(); // 바로 싸움으로 돌아온다
    expect(await page.evaluate(() => { const g = (window as any).game; return [g.farm.equip.sub, g.fight.me.slot, g.fight.me.arms[1].kind, g.fight.me.arms[1].tier]; })).toEqual(['i1', 1, 'knife', 2]);
    await page.keyboard.press('Tab');
    await expect(gear.getByRole('button')).toBeDisabled(); // 든 것을 벗지는 못한다
    await page.keyboard.press('Tab');
    await page.evaluate(() => (window as any).game.go('lobby'));
    await openAt(page, 'smith', '대장간');
    await mine.locator('.row', { hasText: '칼 2등급' }).getByRole('button', { name: '벗기' }).tap();
    await sell.tap();
    const farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.money).toBe(4000);
    expect(farm.items.map((i: any) => i.id)).toEqual(['i2']);
  });

  test('대장간에서 팔아도 보던 자리가 튀지 않는다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
      items: Array.from({ length: 14 }, (_, i) => ({ id: `i${i + 1}`, kind: ['rifle', 'smg', 'shotgun', 'sniper', 'pistol', 'knife'][i % 6], tier: 1 + (i % 3), slots: [null, null, null] })), equip: { main: 'i1', sub: 'i5' },
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const list = page.locator('#shop section').first(), top = () => list.evaluate((s) => s.scrollTop);
    await list.evaluate((s) => { s.scrollTop = 500; });
    const before = await top();
    // 검사 도구의 누르기는 먼저 목록을 움직이므로, 보이는 자리의 단추를 바로 누른다
    await list.evaluate((s) => {
      const y = s.getBoundingClientRect().top;
      [...s.querySelectorAll('button')].find((b) => /팔기/.test(b.textContent!) && !b.disabled && b.getBoundingClientRect().top > y)!.click();
    });
    expect(await page.evaluate(() => (window as any).game.farm.items.length)).toBe(13);
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
  });

  test('스킨샵: 사면 바로 입고, 갑옷은 결투장에서만 보이고, 모든 버튼을 누를 수 있다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 2_000_000, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
      items: [{ id: 'i2', kind: 'armor', tier: 2, slots: [null, null, null] }], equip: { armor: 'i2' },
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'skin', '스킨샵');
    const shop = page.locator('#shop'), card = (name: string) => shop.locator('.skins > div', { hasText: name });
    for (const b of await shop.locator('.skins button:enabled').all()) await b.tap({ trial: true });
    await card('극지 탐험가').getByRole('button').tap();
    await card('바다 해적').getByRole('button').tap();
    await expect(card('바다 해적').getByRole('button')).toHaveText('착용 중');
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.skin, farm.skins]).toEqual([2_000_000 - 1_500_000 - 30_000, 'pirate', ['polar', 'pirate']]);
    await page.reload(); // 스킨을 입은 저장도 그대로 열린다
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#pack').tap();
    await shop.locator('.row', { hasText: '바다 해적' }).getByRole('button', { name: '벗기' }).tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.skin).toBe(null);
    expect(errors).toEqual([]);
  });

  test('은행 보관함: 장비와 작물을 맡기고 찾는다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: { wheat: 4 }, tiles: Array.from({ length: 9 }, () => null),
      items: [{ id: 'i1', kind: 'rifle', tier: 1, slots: [null, null, null] }], equip: {},
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'bank', '은행');
    const shop = page.locator('#shop');
    const left = shop.locator('section').first(), right = shop.locator('section').nth(1);
    await left.locator('.row', { hasText: '돌격소총 1등급' }).getByRole('button').tap();
    await left.locator('.row', { hasText: '밀 4개' }).getByRole('button').tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.items).toEqual([]);
    expect(farm.storage).toEqual({ items: [{ id: 'i1', kind: 'rifle', tier: 1, slots: [null, null, null] }], goods: { wheat: 4 } });
    const take = right.locator('.row', { hasText: '밀 4개' }).getByRole('button');
    await take.scrollIntoViewIfNeeded();
    const box = (await take.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    await take.tap();
    await right.locator('.row', { hasText: '돌격소총 1등급' }).getByRole('button').tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.inventory).toEqual({ wheat: 4 });
    expect(farm.storage).toEqual({ items: [], goods: {} });
    expect(farm.items).toHaveLength(1);
  });

  test('은행: 맡기고 찾기, 합계는 그대로', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 12_345, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'bank', '은행');
    const shop = page.locator('#shop');
    const left = shop.locator('section').first(), right = shop.locator('section').nth(1);
    const money = (side: typeof left) => side.locator('.row').first();
    await expect(money(right).getByRole('button')).toHaveText(['1,000원', '10,000원', '전부']);
    for (const b of await money(right).getByRole('button').all()) await expect(b).toBeDisabled(); // 맡긴 돈이 없다
    await money(left).getByRole('button', { name: '10,000원' }).tap();
    await expect(money(left).getByRole('button', { name: '10,000원' })).toBeDisabled(); // 2,345원 남음
    await money(left).getByRole('button', { name: '1,000원' }).tap();
    await expect(shop).toContainText('맡긴 돈 11,000원');
    await money(right).getByRole('button', { name: '1,000원' }).tap();
    await money(left).getByRole('button', { name: '전부' }).tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([0, 12_345]);
    await money(right).getByRole('button', { name: '전부' }).tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([12_345, 0]);
  });
});
