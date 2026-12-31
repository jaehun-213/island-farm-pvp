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

// 대장간 위쪽의 갈래(사기·내 장비·인챈트)
const tab = (page: import('@playwright/test').Page, name: string) => page.locator('#shop nav').getByRole('button', { name }).tap();

test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 320 } });

  test('대장간: 총 5가지와 칼, 갑옷 상의·하의를 3등급씩 모두 사고, 산 장비를 입으면 모습이 바뀌고 저장된다', async ({ page }) => {
    test.setTimeout(120_000); // 살 때마다 캐릭터 모습을 새로 만들어 느린 검사 서버에서는 오래 걸린다
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 343_000, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const shop = page.locator('#shop');
    for (const k of ['돌격소총', '기관단총', '산탄총', '저격총', '권총', '칼', '갑옷 상의', '갑옷 하의']) for (const t of [1, 2, 3]) await shop.locator('.arms').getByRole('button', { name: `${k} ${t}등급`, exact: false }).first().tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.money).toBe(0);
    expect(farm.items).toHaveLength(24);
    expect(farm.items.every((i: any) => i.slots.length === 3 && i.slots.every((s: any) => s === null))).toBe(true);
    // 처음 산 주무기·보조무기·상의·하의는 바로 갖춘다. 저격총 3등급으로 바꿔 들기
    await tab(page, '내 장비');
    await expect(shop.getByRole('button', { name: /착용 중$/ })).toHaveCount(4);
    await shop.getByRole('button', { name: '저격총 3등급' }).tap();
    await shop.getByRole('button', { name: '입기' }).tap();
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
    const shop = page.locator('#shop'), sell = shop.getByRole('button', { name: '팔기 4,000원' });
    await tab(page, '내 장비');
    await shop.getByRole('button', { name: '갑옷 상의 1등급 착용 중' }).tap(); // 상하의로 나누기 전의 갑옷은 같은 등급 한 벌이 된다
    await expect(shop.getByRole('button', { name: /^팔기/ })).toBeDisabled(); // 입은 것
    await shop.getByRole('button', { name: '칼 2등급' }).tap();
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
    await expect(page.locator('#shop .row', { hasText: '갑옷 상의 1등급' }).getByRole('button')).toBeDisabled();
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
    await shop.getByRole('button', { name: '칼 2등급' }).tap(); // 보던 갈래로 다시 열린다
    await shop.getByRole('button', { name: '벗기' }).tap();
    await sell.tap();
    const farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.money).toBe(4000);
    expect(farm.items.map((i: any) => i.id)).toEqual(['i2', 'i3']); // 예전 갑옷 한 벌이 나뉜 상의와 하의
  });

  test('인챈트: 칸 → 효과 → 단계를 골라 붙이고, 올리고, 떼고, 모든 버튼이 화면 안에서 눌린다', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 1e7, rod: 0, land: 0, seeds: {}, inventory: { shard: 500, date: 600, pepper: 600, berry: 600 }, tiles: Array.from({ length: 9 }, () => null),
      items: [{ id: 'i1', kind: 'rifle', tier: 3, slots: [null, null, null] }, { id: 'i2', kind: 'knife', tier: 1, slots: [null, null, null] }, { id: 'i3', kind: 'top', tier: 3, slots: [null, null, null] }, { id: 'i4', kind: 'pants', tier: 3, slots: [null, null, null] }], equip: { main: 'i1', sub: 'i2', top: 'i3', pants: 'i4' },
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const shop = page.locator('#shop'), [mine, side] = [shop.locator('section').first(), shop.locator('section').last()];
    const item = (i: number) => page.evaluate((i) => (window as any).game.farm.items[i].slots, i);
    // 지금 보이는 모든 버튼이 (목록을 굴리면) 화면 안에 다 들어오고 다른 것에 가려지지 않는다
    const reachable = () => expect.poll(() => shop.locator('button').evaluateAll((all) => all.filter((b) => {
      b.scrollIntoView({ block: 'nearest' });
      const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return r.top < 0 || r.left < 0 || r.bottom > 320 || r.right > 740 || r.width < 36 || r.height < 36 || !(b.contains(hit) || hit === b);
    }).map((b) => b.textContent || b.getAttribute('aria-label')))).toEqual([]);
    await reachable();
    await tab(page, '내 장비');
    await shop.getByRole('button', { name: '돌격소총 3등급' }).tap();
    await reachable();
    await shop.locator('.detail').getByRole('button', { name: '인챈트', exact: true }).tap();
    await reachable();
    // 갖가지 효과를 하나씩 끝까지: 네 장비의 모든 효과를 고르고 세 단계로 올린 뒤 뗀다
    for (const [i, name, n] of [[0, '돌격소총 3등급', 6], [1, '칼 1등급', 3], [2, '갑옷 상의 3등급', 3], [3, '갑옷 하의 3등급', 3]] as const) {
      await mine.getByRole('button', { name: `${name} 1번째 칸` }).tap();
      await expect(side.locator('.row')).toHaveCount(n);
      for (let k = 0; k < n; k++) {
        await side.locator('.row').nth(k).getByRole('button', { name: '고르기' }).tap();
        if (k === 0) {
          await reachable();
          await side.getByRole('button', { name: '뒤로' }).tap();
          await side.locator('.row').nth(k).getByRole('button', { name: '고르기' }).tap();
        }
        await side.getByRole('button', { name: '붙이기' }).first().tap();
        await side.getByRole('button', { name: '올리기' }).last().tap();
        expect((await item(i))[0]).toMatch(/:3$/);
        if (k === 0) await reachable();
        await side.getByRole('button', { name: '떼기' }).tap();
        expect((await item(i))[0]).not.toBeNull(); // 한 번 더 묻는다
        await side.getByRole('button', { name: '정말 떼기' }).tap();
        expect(await item(i)).toEqual([null, null, null]);
      }
    }
    // 잠긴 칸은 못 누르고, 능력치 효과는 하나만, 값은 딱 그만큼
    await expect(mine.getByRole('button', { name: '칼 1등급 2번째 칸' })).toBeDisabled();
    const had = await page.evaluate(() => { const f = (window as any).game.farm; return [f.money, f.inventory.shard]; });
    await mine.getByRole('button', { name: '돌격소총 3등급 1번째 칸' }).tap();
    await side.locator('.row', { hasText: '위력' }).getByRole('button').tap();
    await side.getByRole('button', { name: '붙이기' }).first().tap();
    expect(await page.evaluate(() => { const f = (window as any).game.farm; return [f.money, f.inventory.shard]; })).toEqual([had[0] - 10_000, had[1] - 3]);
    await mine.getByRole('button', { name: '돌격소총 3등급 3번째 칸' }).tap();
    for (const id of ['위력', '급소', '속사']) await expect(side.locator('.row', { hasText: id }).getByRole('button')).toBeDisabled();
    await side.locator('.row', { hasText: '큰 탄창' }).getByRole('button').tap();
    await side.getByRole('button', { name: '붙이기' }).last().tap();
    // 대장간으로 돌아가면 칸과 효과가 보이고, 결투장에서는 그 효과대로이며 붙이는 창을 열 수 없다
    await tab(page, '내 장비');
    await shop.getByRole('button', { name: /^돌격소총 3등급/ }).tap();
    await expect(shop.locator('.detail')).toContainText('피해 2% 세게 · 탄창 12% 크게');
    await expect(shop.locator('.detail .power')).toHaveCount(1);
    await page.getByRole('button', { name: '닫기' }).tap();
    await page.evaluate(() => (window as any).game.go('easy'));
    expect(await page.evaluate(() => { const g = (window as any).game, a = g.fight.me.arms[0]; return [a.boost, a.gun.mag, g.fight.bots().every((b: any) => b.f.arms.every((x: any) => x.boost === 1))]; })).toEqual([1.02, 34, true]);
    await page.keyboard.press('Tab');
    await expect(shop.locator('.row', { hasText: '돌격소총 3등급' })).toContainText('탄창 12% 크게');
    await expect(shop.getByRole('button', { name: '인챈트' })).toHaveCount(0);
  });

  test('대장간에서 팔아도 보던 자리가 튀지 않는다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
      items: Array.from({ length: 19 }, (_, i) => ({ id: `i${i + 1}`, kind: ['rifle', 'smg', 'shotgun', 'sniper', 'pistol', 'knife', 'top'][i % 7], tier: 1 + Math.floor(i / 7), slots: [null, null, null] })), equip: { main: 'i1', sub: 'i5' },
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'smith', '대장간');
    const list = page.locator('#shop section').first(), top = () => list.evaluate((s) => s.scrollTop);
    await tab(page, '내 장비');
    await list.evaluate((s) => { s.scrollTop = 150; });
    const before = await top();
    expect(before).toBeGreaterThan(50);
    // 검사 도구의 누르기는 먼저 목록을 움직이므로, 보이는 자리의 단추를 바로 누른다
    await list.evaluate((s) => { const y = s.getBoundingClientRect().top; [...s.querySelectorAll('button')].find((b) => b.getBoundingClientRect().top > y)!.click(); });
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
    await page.locator('#shop .detail footer button').last().evaluate((b) => (b as HTMLElement).click());
    expect(await page.evaluate(() => (window as any).game.farm.items.length)).toBe(18);
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
  });

  test('스킨샵: 사면 바로 입고, 갑옷 등급마다의 모습을 미리 보고, 모든 버튼을 누를 수 있다', async ({ page }) => {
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
    // 위쪽 갈래에서 갑옷 등급을 고르면 모든 스킨이 그 갑옷을 입은 그림으로 바뀐다
    for (const [t, name] of ['옷만', '1등급 갑옷', '2등급', '3등급'].entries()) {
      await tab(page, name);
      await expect.poll(() => shop.locator('.skins img').evaluateAll((all) => (all as HTMLImageElement[]).map((i) => i.naturalWidth && i.src.match(/(\d?)\.webp$/)![1]))).toEqual(Array(7).fill(t ? String(t) : ''));
    }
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

  test('은행 보관함: 장비와 조각을 맡기고 찾는다. 조각은 개수를 고른다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: { shard: 4, wheat: 2 }, tiles: Array.from({ length: 9 }, () => null),
      items: [{ id: 'i1', kind: 'rifle', tier: 1, slots: [null, null, null] }], equip: {},
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'bank', '은행');
    const shop = page.locator('#shop');
    const left = shop.locator('section').first(), right = shop.locator('section').nth(1);
    await left.getByRole('button', { name: '돌격소총 1등급 맡기기' }).tap();
    await expect(left).toContainText('작물·물고기는 창고에 넣어요');
    await left.getByRole('button', { name: '인챈트 조각 4개 고르기' }).tap();
    await left.getByRole('button', { name: '−1', exact: true }).tap();
    await left.getByRole('button', { name: '인챈트 조각 3개 맡기기' }).tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.items).toEqual([]);
    expect(farm.storage).toEqual({ items: [{ id: 'i1', kind: 'rifle', tier: 1, slots: [null, null, null] }], goods: { shard: 3 } });
    await right.getByRole('button', { name: '인챈트 조각 3개 고르기' }).tap();
    const take = right.getByRole('button', { name: '인챈트 조각 3개 찾기' });
    await take.scrollIntoViewIfNeeded();
    const box = (await take.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    await take.tap();
    await right.getByRole('button', { name: '돌격소총 1등급 찾기' }).tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.inventory).toEqual({ shard: 4, wheat: 2 });
    expect(farm.storage).toEqual({ items: [], goods: {} });
    expect(farm.items).toHaveLength(1);
  });

  test('팔기와 창고: 고른 개수만큼만 팔고 넣고 꺼낸다. 작은 화면에서도 모두 누를 수 있다', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 0, rod: 0, land: 0, seeds: {}, inventory: { wheat: 40, carrot: 5 }, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'shop', '상점');
    const shop = page.locator('#shop'), farm = () => page.evaluate(() => (window as any).game.farm);
    const press = async (name: string) => {
      const b = shop.getByRole('button', { name, exact: true }), box = (await b.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(320);
      await b.tap();
    };
    await shop.getByRole('button', { name: '밀 40개 고르기' }).tap();
    await press('−10');
    await press('−1');
    await press('+10');
    await press('+10');
    await expect(shop.getByRole('button', { name: '+1', exact: true })).toBeDisabled(); // 가진 것보다 많이 고를 수 없다
    await shop.getByRole('slider').fill('12');
    await shop.getByRole('button', { name: /^밀 12개 팔기/ }).tap();
    expect(await farm()).toMatchObject({ money: 84, inventory: { wheat: 28, carrot: 5 } });
    await expect(shop.getByRole('slider')).toHaveCount(0);

    await shop.locator('.row', { hasText: '창고 0/500' }).getByRole('button', { name: '열기' }).tap();
    await shop.getByRole('button', { name: '밀 28개 고르기' }).tap();
    await press('−10');
    await press('밀 18개 넣기');
    expect(await farm()).toMatchObject({ barn: { wheat: 18 }, inventory: { wheat: 10, carrot: 5 } });
    await shop.getByRole('button', { name: '밀 18개 고르기' }).tap();
    await press('−1');
    await press('밀 17개 꺼내기');
    expect(await farm()).toMatchObject({ barn: { wheat: 1 }, inventory: { wheat: 27, carrot: 5 } });
  });

  test('은행: 맡기고 찾기, 합계는 그대로', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 12_345, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await openAt(page, 'bank', '은행');
    const shop = page.locator('#shop');
    const left = shop.locator('section').first(), right = shop.locator('section').nth(1);
    const money = (side: typeof left) => side.locator('.plate');
    await expect(money(right).getByRole('button')).toHaveText(['1천', '1만', '10만', '전부']);
    for (const b of await money(right).getByRole('button').all()) await expect(b).toBeDisabled(); // 맡긴 돈이 없다
    await money(left).getByRole('button', { name: '1만', exact: true }).tap();
    await expect(money(left).getByRole('button', { name: '1만', exact: true })).toBeDisabled(); // 2,345원 남음
    await money(left).getByRole('button', { name: '1천' }).tap();
    await expect(money(right)).toContainText('11,000');
    await money(right).getByRole('button', { name: '1천' }).tap();
    await money(left).getByRole('button', { name: '전부' }).tap();
    let farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([0, 12_345]);
    await money(right).getByRole('button', { name: '전부' }).tap();
    farm = await page.evaluate(() => (window as any).game.farm);
    expect([farm.money, farm.bank]).toEqual([12_345, 0]);
  });
});
