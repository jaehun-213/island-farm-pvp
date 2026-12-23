import { expect, test } from '@playwright/test';

// 다른 땅: 오른쪽 탐험선 E → 땅 목록 창 → 사막 열기(돈) → 가기 → 우물 파는 동안 밭을 못 쓰고, 끝나면 대추야자를 거둔다
test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 320 } });

  test('탐험선으로 사막을 열고 가서, 개간이 끝나면 사막 작물을 거둔다', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.getItem('island-farm') || localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 31_000, rod: 0, land: 3, seeds: {}, inventory: {}, tiles: Array.from({ length: 33 }, () => null),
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
    // 화산섬·남극은 아직 조건이 안 돼 못 연다. 사막 열기 버튼은 가장 작은 화면 안에 있다
    await expect(shop.locator('.row', { hasText: /^화산섬 ·/ }).getByRole('button')).toBeDisabled();
    const open = shop.locator('.row', { hasText: /^사막 ·/ }).getByRole('button', { name: '열기' });
    const box = (await open.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(320);
    expect(box.x + box.width).toBeLessThanOrEqual(740);
    await open.tap();
    expect(await page.evaluate(() => (window as any).game.farm.money)).toBe(1000);
    await shop.locator('.row', { hasText: /^사막 ·/ }).getByRole('button', { name: '가기' }).tap();
    await expect(shop).toBeHidden();
    await expect.poll(() => page.evaluate(() => (window as any).game.place() + !!(window as any).game.voyage()), { timeout: 90_000, intervals: [200] }).toBe('desertfalse');
    // 씨앗 칸은 사막 작물로 바뀐다
    await expect(page.locator('.slot').first()).toHaveAttribute('aria-label', '대추야자 씨앗');
    // 밭 가운데에 서면 우물 파는 중 남은 시간이 보이고, E를 눌러도 거둘 수 없다
    await page.evaluate(() => (window as any).game.player.position.set(0, 0, 0));
    await expect(page.locator('#hint')).toContainText('우물 파는 중');
    // 개간이 끝나고 다 자란 뒤라고 치고 거둔다
    await page.evaluate(() => {
      const f = (window as any).game.farm.fields.desert;
      f.readyAt = 0;
      for (const t of f.tiles) t.plantedAt = 0;
    });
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
