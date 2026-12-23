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

    // 버튼만 보고도 무엇인지 안다: 씨앗은 그림과 개수, E는 지금 할 일, 할 수 없는 것은 흐리게
    const key = (code: string) => page.locator(`#buttons [data-code="${code}"]`);
    await expect(key('Digit3').locator('svg > *').first()).toBeAttached();
    await expect(key('Digit3')).toHaveText('0');
    await expect(key('KeyE')).toHaveText('E상점');
    await expect(key('KeyR')).toHaveClass(/dim/);
    await key('Digit3').tap();
    await expect(key('Digit3')).toHaveClass(/on/);
    await expect(page.locator('#status')).toContainText('씨앗 호박');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(page.locator('#shop')).toBeVisible();
    await expect(page.locator('#pad')).toBeHidden(); // 조작 버튼이 상점을 가리지 않는다
    await page.locator('#shop').getByRole('button', { name: '닫기' }).tap();
    await expect(page.locator('#pad')).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const turned of [false, true]) test(`상점의 모든 물건을 살 수 있다 (${turned ? '세로로 들었을 때' : '가로'})`, async ({ page }) => {
    test.setTimeout(120_000); // 느린 검사 서버에서도 끝나게
    await page.setViewportSize(turned ? { width: 360, height: 740 } : { width: 740, height: 320 });
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 100_000, rod: 0, land: 0, seeds: {},
      inventory: { wheat: 1, carrot: 1, pumpkin: 1, minnow: 1, carp: 1, bass: 1, salmon: 1, goldfish: 1 },
      tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await page.evaluate(() => (window as any).game.player.position.set(-1.6, 0, -1.6));
    await expect(page.locator('#status')).toContainText('E: 상점');
    await page.locator('button[data-code="KeyE"]').tap();
    const shop = page.locator('#shop');
    await expect(shop).toContainText('100,000원'); // 상점을 여는 터치로 물건이 사지지 않는다
    for (const name of ['밀 씨앗', '당근 씨앗', '호박 씨앗', '낚싯대 2단계', '땅 확장 1단계']) await shop.locator('.row', { hasText: name }).getByRole('button', { name: '사기' }).tap();
    for (const name of ['밀 1개', '황금물고기']) await shop.locator('.row', { hasText: name }).getByRole('button').tap();
    const farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.seeds).toEqual({ wheat: 1, carrot: 1, pumpkin: 1 });
    expect([farm.rod, farm.land, farm.inventory.wheat, farm.inventory.goldfish]).toEqual([1, 1, 0, 0]);
  });

  test('손가락으로 톡 누르면 전체 화면이 되고, 버튼으로 끄고 켤 수 있다', async ({ page }) => {
    await page.goto('/');
    const full = () => page.evaluate(() => !!document.fullscreenElement);
    await page.touchscreen.tap(400, 150);
    await expect.poll(full).toBe(true);
    await page.locator('#full').tap();
    await expect.poll(full).toBe(false);
    await page.locator('#full').tap();
    await expect.poll(full).toBe(true);
    await expect(page.locator('#full')).toHaveText('전체 화면 끄기');
  });

  test('앱 안 브라우저처럼 전체 화면이 가짜로 켜지면 끄고 크롬에서 열라고 알려 준다', async ({ page }) => {
    // 주소창이 남아 화면보다 창이 작은 상황을 흉내 낸다
    await page.addInitScript(() => Object.defineProperty(screen, 'width', { get: () => 2000 }));
    await page.goto('/');
    await page.touchscreen.tap(400, 150);
    await expect(page.locator('#status')).toContainText('크롬에서 열어 주세요');
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await expect(page.locator('#full')).toHaveText('전체 화면');
  });
});

test('PC 화면에서는 터치 버튼이 안 보인다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#title')).toHaveText('Island Stakes');
  await expect(page.locator('#pad')).toBeHidden();
  await page.setViewportSize({ width: 500, height: 900 }); // PC에선 창이 세로로 길어도 돌리지 않는다
  await expect(page.locator('html')).not.toHaveClass('turn');
});
