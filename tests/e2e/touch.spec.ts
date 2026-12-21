import { devices, expect, test } from '@playwright/test';

test.describe('핸드폰', () => {
  const { defaultBrowserType, ...pixel } = devices['Pixel 7 landscape'];
  test.use(pixel);

  test('세로로 들면 "가로로 돌려 주세요" 화면이 게임을 막는다', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 839 });
    await page.goto('/');
    await expect(page.locator('#rotate')).toBeVisible();
    await expect(page.locator('#rotate')).toContainText('가로로 돌려 주세요');
    await page.setViewportSize({ width: 839, height: 412 }); // 돌리면 사라진다
    await expect(page.locator('#rotate')).toBeHidden();
  });

  test('조이스틱으로 걷고 화면 버튼으로 씨앗 고르기·상점 열기', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('#pad')).toBeVisible();
    await expect(page.locator('#rotate')).toBeHidden();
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
  await page.setViewportSize({ width: 500, height: 900 }); // PC에선 창이 세로로 길어도 막지 않는다
  await expect(page.locator('#rotate')).toBeHidden();
});
