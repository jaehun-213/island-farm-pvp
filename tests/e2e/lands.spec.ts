import { expect, test } from '@playwright/test';

// 다른 땅: 오른쪽 탐험선 E → 땅 목록 창 → 사막 열기(돈) → 가기 → 텅 빈 밭 → 돈 내고 우물 파기 → 심고 거두기
test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 320 } });

  test('탐험선으로 사막을 열고 가서, 개간이 끝나면 사막 작물을 거둔다', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 31_000, rod: 0, land: 3, seeds: {}, inventory: {}, tiles: Array.from({ length: 33 }, () => ({ crop: 'pumpkin', plantedAt: 0 })),
    } })));
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => {
      const g = (window as any).game, d = g.explorer();
      g.player.position.set(d.x, 0, d.z);
    });
    await expect(page.locator('#hint')).toContainText('탐험선');
    await page.locator('button[data-code="KeyE"]').tap();
    const shop = page.locator('#shop');
    await expect(shop).toContainText('다른 땅');
    await expect(shop).toContainText('다 자람 33/33칸'); // 어느 땅에 거둘 것이 있는지 보인다
    // 화산섬·남극은 아직 조건이 안 돼 못 연다. 사막 열기 버튼은 가장 작은 화면 안에 있다
    await expect(shop.locator('.row', { hasText: /^화산섬 ·/ }).getByRole('button')).toBeDisabled();
    const open = shop.locator('.row', { hasText: /^사막 ·/ }).getByRole('button', { name: '열기' });
    const box = (await open.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    expect(box.x + box.width).toBeLessThanOrEqual(740);
    await open.tap();
    expect(await page.evaluate(() => (window as any).game.farm.money)).toBe(11_000);
    await shop.locator('.row', { hasText: /^사막 ·/ }).getByRole('button', { name: '가기' }).tap();
    await expect(shop).toBeHidden();
    await expect.poll(() => page.evaluate(() => (window as any).game.place() + !!(window as any).game.voyage()), { timeout: 90_000, intervals: [200] }).toBe('desertfalse');
    // 씨앗 칸은 사막 작물로 바뀐다
    await expect(page.locator('.slot').first()).toHaveAttribute('aria-label', '대추야자 씨앗');
    // 밭은 텅 비어 있고, 우물을 파야 심을 수 있다고 알려 준다
    expect(await page.evaluate(() => (window as any).game.farm.fields.desert.tiles)).toEqual(Array(9).fill(null));
    // 넓은 무인도 바깥 칸에 서 있던 작물이 작은 사막에 따라오지 않는다
    await expect.poll(() => page.evaluate(() => (window as any).game.cropModels.filter((c: any) => c.crop).length)).toBe(0);
    await page.evaluate(() => (window as any).game.player.position.set(0, 0, 0));
    await expect(page.locator('#hint')).toContainText('우물을 파세요');
    // 섬 오른쪽 위 구석에서 돈을 내고 판다
    await page.evaluate(() => (window as any).game.player.position.set(1.9, 0, -1.9));
    await expect(page.locator('#hint')).toContainText('우물 파기 10,000');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(page.locator('#hint')).toContainText('우물 파는 중');
    expect(await page.evaluate(() => (window as any).game.farm.money)).toBe(1000);
    // 다 팠다고 치면 그 자리에서 심을 수 있게 되고, 심은 것을 거둔다
    await page.evaluate(() => {
      const g = (window as any).game;
      g.farm.fields.desert.readyAt = 0;
      g.farm.seeds.date = 1;
      g.player.position.set(0, 0, 0);
    });
    await expect(page.locator('#hint')).toContainText('심기');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect.poll(() => page.evaluate(() => (window as any).game.farm.fields.desert.tiles.filter(Boolean).length)).toBe(1);
    await page.evaluate(() => (window as any).game.farm.fields.desert.tiles.forEach((t: any) => t && (t.plantedAt = 0)));
    await expect(page.locator('#hint')).toContainText('대추야자 다 자람');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect.poll(() => page.evaluate(() => (window as any).game.farm.inventory.date)).toBe(1);
    // 저장되어 다시 열어도 사막 밭이 있다
    await page.reload();
    await page.waitForFunction(() => (window as any).game?.farm);
    const fd = await page.evaluate(() => (window as any).game.farm.fields.desert);
    expect(fd.tiles).toHaveLength(9);
    expect(errors).toEqual([]);
  });
});
