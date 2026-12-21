import { devices, expect, test } from '@playwright/test';

test.describe('핸드폰', () => {
  const { defaultBrowserType, ...pixel } = devices['Pixel 7 landscape'];
  test.use(pixel);

  test('세로로 들면 안내 없이 화면을 가로로 돌려 보여 주고, 조이스틱도 돌린 방향대로', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 839 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass('turn');
    const canvas = await page.evaluate(() => [document.querySelector('canvas')!.clientWidth, document.querySelector('canvas')!.clientHeight]);
    expect(canvas).toEqual([839, 412]); // 게임 화면은 가로로 길다
    // 돌린 화면에선 조이스틱이 오른쪽 아래가 아니라 왼쪽 아래(화면 기준)에 있다. 화면 오른쪽으로 끌면 = 돌린 화면의 위쪽 → 앞으로 이동
    const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
    const pad = (await page.locator('#pad').boundingBox())!;
    const [cx, cy] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + pad.width / 2, cy);
    await expect.poll(z).toBeLessThan(-0.5);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true); // 첫 터치에 전체 화면
    await page.evaluate(() => document.exitFullscreen());
    await page.setViewportSize({ width: 839, height: 412 }); // 실제로 돌리면 원래대로
    await expect(page.locator('html')).not.toHaveClass('turn');
  });

  test('조이스틱으로 걷고 화면 버튼으로 씨앗 고르기·상점 열기', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('#pad')).toBeVisible();
    const z = () => page.evaluate(() => (window as any).game.player.position.z as number);

    // 조이스틱 가운데를 누르고 위로 끌기 → 앞(위쪽)으로 이동
    const pad = (await page.locator('#pad').boundingBox())!;
    const [cx, cy] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - pad.height / 2);
    await expect.poll(z).toBeLessThan(-0.5);
    // 왼쪽 위 가판대까지
    await page.mouse.move(cx - pad.width / 2, cy - pad.height / 2);
    await expect(page.locator('#status')).toContainText('E: 상점');
    await page.mouse.up();
    const stopped = await z();
    await page.waitForTimeout(300);
    expect(await z()).toBe(stopped); // 손을 떼면 멈춘다

    await page.locator('button[data-code="Digit3"]').tap();
    await expect(page.locator('#status')).toContainText('씨앗 호박');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(page.locator('#shop')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('PC 화면에서는 터치 버튼이 안 보인다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#title')).toHaveText('Island Stakes');
  await expect(page.locator('#pad')).toBeHidden();
  await page.setViewportSize({ width: 500, height: 900 }); // PC에선 창이 세로로 길어도 돌리지 않는다
  await expect(page.locator('html')).not.toHaveClass('turn');
});
