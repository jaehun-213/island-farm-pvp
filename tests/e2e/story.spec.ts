import { expect, test } from '@playwright/test';

// 항해일지: 처음 켜면 첫 쪽이 저절로 펼쳐지고, 넘기면 놀 수 있고, 일지에서 다시 읽고 끌 수 있다
test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 }, storageState: { cookies: [], origins: [] } });

  test('첫 쪽이 펼쳐지고, 넘기고, 일지에서 다시 읽고, 끌 수 있다', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?q=min');
    const shop = page.locator('#shop');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#title').tap(); // 타이틀을 누르면 시작한다
    await shop.getByRole('button', { name: '시작하기' }).tap(); // 캐릭터를 만들고 나서야 펼쳐진다
    await expect(shop).toContainText('낯선 섬', { timeout: 60_000 });
    const go = shop.getByRole('button', { name: '계속' });
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLImageElement>('#shop .page img')?.naturalWidth)).toBeGreaterThan(0);
    const [b, w] = [(await go.boundingBox())!, (await shop.boundingBox())!];
    expect(b.x + b.width).toBeLessThanOrEqual(568);
    expect(w.y).toBeGreaterThanOrEqual(0);
    expect(w.y + w.height).toBeLessThanOrEqual(320);
    await go.tap();
    await expect(shop).toBeHidden();
    // 처음 거두면 다음 쪽
    await page.evaluate(() => {
      const g = (window as any).game;
      for (const t of g.farm.tiles) t.plantedAt = 0;
      g.player.position.set(0, 0, 0);
    });
    await expect(page.locator('#hint')).toContainText('다 자람');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(shop).toContainText('일지 1쪽');
    await page.waitForTimeout(1000);
    await shop.getByRole('button', { name: '계속' }).tap();
    await expect(shop).toBeHidden();
    await page.locator('#log').tap();
    await expect(shop).toContainText('항해일지 2/21');
    await expect(shop.locator('.row')).toHaveCount(4); // 도감 + 읽은 두 쪽 + 끄기
    // 물고기 도감: 낚은 것만 이름이 보이고, 마지막 칸까지 볼 수 있다
    await page.evaluate(() => { (window as any).game.farm.caught.carp = 2; });
    await shop.locator('.row', { hasText: '물고기 도감' }).getByRole('button').tap();
    await expect(shop).toContainText('물고기 도감 1/21');
    await expect(shop.locator('.unmet')).toHaveCount(20);
    await expect(shop.locator('.dex > div', { hasText: '붕어' })).toContainText('×2');
    await shop.locator('.unmet').last().scrollIntoViewIfNeeded();
    await expect(shop.locator('.unmet').last()).toBeInViewport({ ratio: 1 });
    await shop.getByRole('button', { name: '닫기' }).tap();
    await page.locator('#log').tap();
    await shop.locator('.row', { hasText: '새 이야기를' }).getByRole('button').tap();
    await shop.locator('.row', { hasText: '낯선 섬' }).getByRole('button').tap();
    await expect(shop).toContainText('노을 선장');
    await page.waitForTimeout(1000);
    await shop.locator('.page').tap(); // 글 아무 데나 눌러도 넘어간다
    // 끄면 저절로 펼쳐지지 않고 일지에만 쌓인다
    await page.evaluate(() => (window as any).game.farm.story.deeds.push('fish'));
    await expect.poll(() => page.evaluate(() => (window as any).game.farm.story.seen), { timeout: 30_000 }).toContain('fish');
    await expect(shop).toBeHidden();
    expect(errors).toEqual([]);
  });
});
