import { expect, test } from '@playwright/test';

test('땅 확장: 상점에서 500원에 사면 8칸이 늘고 새 칸에 심을 수 있다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('island-farm')!);
    Object.assign(d.farm, { money: 500, seeds: { wheat: 1 }, story: { seen: [], deeds: ['harvest'] } });
    localStorage.setItem('island-farm', JSON.stringify(d));
  });
  await page.reload();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await expect(page.locator('#status')).toContainText('E: 상점');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyE');
  const shop = page.locator('#shop');
  await expect(page.locator('#goal')).toContainText('내 섬 땅 넓히기 1단계 · 상점에서'); // 목표와 상점이 같은 말을 쓴다
  await page.evaluate(() => { // 느린 검사 서버에선 클릭이 끝나기 전에 장면이 지나갈 수 있어, 상점이 숨었던 일을 기록해 둔다
    const w = window as any;
    const step = () => { if (document.body.classList.contains('growing')) w.shown++, requestAnimationFrame(step); };
    new MutationObserver(() => {
      if (w.shown !== undefined || !document.body.classList.contains('growing')) return;
      w.shown = 0;
      w.before = w.game.coords().length;
      step();
    }).observe(document.body, { attributes: true });
  });
  await shop.locator('.row', { hasText: '내 섬 땅 넓히기 1단계' }).getByRole('button').click();
  await expect(shop).toContainText('땅 넓히기 2단계');
  await expect.poll(() => page.evaluate(() => (window as any).before)).toBe(9); // 상점이 먼저 사라지고(섬은 아직 그대로)
  await expect(shop).toBeVisible({ timeout: 15_000 }); // 섬이 커진 뒤 상점으로 돌아온다
  expect(await page.evaluate(() => (window as any).shown)).toBeGreaterThanOrEqual(16); // 느린 기기에서도 장면을 건너뛰지 않는다
  await expect(shop.locator('.row', { hasText: '땅 넓히기 2단계' }).getByRole('button')).toBeDisabled(); // 0원
  await page.keyboard.press('KeyE');

  let farm = await page.evaluate(() => (window as any).game.farm);
  expect(farm.money).toBe(0);
  expect(farm.tiles).toHaveLength(17);

  // 새로 생긴 위쪽 줄 가운데 칸(0, -2)으로 옮겨 밀 심기
  await page.evaluate(() => (window as any).game.player.position.set(0, 0, -2));
  await expect(page.locator('#status')).toContainText('E: 심기');
  await page.keyboard.press('KeyE');
  await page.reload();
  farm = await page.evaluate(() => (window as any).game.farm);
  expect(farm.tiles).toHaveLength(17);
  expect(farm.tiles[11].crop).toBe('wheat');
  expect(errors).toEqual([]);
});
