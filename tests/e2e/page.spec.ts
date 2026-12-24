import { expect, test } from '@playwright/test';

test('섬 장면이 뜨고 W를 누르면 캐릭터가 앞으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#title')).toHaveText('Island Stakes');
  await expect(page.locator('canvas')).toBeVisible();
  const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
  const before = await z();
  await page.keyboard.down('KeyW');
  await expect.poll(z).toBeLessThan(before - 0.3);
  await page.keyboard.up('KeyW');
  await expect(page.locator('#fps')).toContainText('FPS');
  expect(errors).toEqual([]);
});

test('장소마다 그곳에서 쓰는 조작만 알려 준다', async ({ page }) => {
  await page.goto('/?q=min');
  await expect(page.locator('#help')).toContainText('갈아엎기', { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect(page.locator('#help')).toContainText('막기');
  await expect(page.locator('#help')).not.toContainText('갈아엎기');
});

test('버튼으로 고른 화질은 다시 열어도 그대로다', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await expect(page.locator('#quality')).toHaveText('그래픽: 최저');
  await page.locator('#quality').click();
  await expect(page.locator('#quality')).toHaveText('그래픽: 낮음');
  await page.reload();
  await expect(page.locator('#quality')).toHaveText('그래픽: 낮음');
});

// 홈 화면 앱과 크롬 탭은 같은 저장을 쓴다. 먼저 열어 둔 쪽이 옛 진행으로 새 진행을 덮으면 안 된다
test('게임을 두 창에 열어도, 돌아온 창이 다른 창의 새 진행을 이어받는다', async ({ page, context }) => {
  test.setTimeout(150_000);
  const open = async (p: typeof page) => { await p.goto('/?q=min'); await p.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 }); };
  await open(page);
  const other = await context.newPage();
  await open(other);
  // 다른 창에서 밀을 거둔다(거두면 저장된다)
  await other.evaluate(() => { const f = (window as any).game.farm; for (const t of f.tiles) if (t) t.plantedAt = 0; });
  await other.keyboard.press('KeyE');
  await expect.poll(() => other.evaluate(() => (window as any).game.farm.inventory.wheat ?? 0), { timeout: 30_000 }).toBe(1);
  // 먼저 열어 둔 창으로 돌아온다
  await page.bringToFront();
  await page.evaluate(() => { dispatchEvent(new Event('focus')); });
  await expect.poll(() => page.evaluate(() => (window as any).game?.farm.inventory.wheat ?? 0).catch(() => 0), { timeout: 60_000 }).toBe(1);
});
