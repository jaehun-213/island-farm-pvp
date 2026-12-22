import { expect, test } from '@playwright/test';

// 마우스가 고정된 동안의 움직임(테스트 브라우저는 고정 중 움직인 양을 보내지 않아 직접 만든다)
const moveLocked = (page: import('@playwright/test').Page, x: number) =>
  page.evaluate((x) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, bubbles: true })), x);

test('마우스를 움직이면 시점이 돌고, W는 보는 쪽으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const state = () => page.evaluate(() => {
    const { turn, player } = (window as any).game;
    return { yaw: turn.yaw as number, x: player.position.x as number, z: player.position.z as number };
  });
  expect((await state()).yaw).toBeCloseTo(0);
  // 마우스를 오른쪽으로 523px * 0.003 = 약 90도
  await page.mouse.click(400, 300);
  await moveLocked(page, 523);
  expect((await state()).yaw).toBeCloseTo(-1.57, 1);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => Math.abs((await state()).x)).toBeGreaterThan(0.5);
  await page.keyboard.up('KeyW');
  expect(Math.abs((await state()).z)).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});

test('PC: 화면을 한 번 클릭하면 마우스가 고정되어 누르지 않고 움직여도 시점이 돈다', async ({ page }) => {
  await page.goto('/');
  const yaw = () => page.evaluate(() => (window as any).game.turn.yaw as number);
  const locked = () => page.evaluate(() => document.pointerLockElement === document.querySelector('canvas'));
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 }); // 느린 검사 서버에서 화면이 뜨기 전에 누르면 클릭 처리기가 아직 없다
  await page.mouse.click(400, 300);
  await expect.poll(locked).toBe(true);
  await moveLocked(page, 200); // 버튼을 누르지 않고 움직이기
  await expect.poll(yaw).toBeLessThan(-0.3);
  await page.evaluate(() => (window as any).game.player.position.set(-1.6, 0, -1.6)); // 가판대 옆에서 상점을 열면 마우스가 풀린다
  await page.keyboard.press('KeyE');
  await expect(page.locator('#shop')).toBeVisible();
  await expect.poll(locked).toBe(false);
});

test('오두막 옆 구석에서 뒤가 막혀도 카메라가 캐릭터 얼굴 앞까지 붙지 않는다', async ({ page }) => {
  await page.goto('/?q=min');
  // 오른쪽 위 구석에 서서 오두막 쪽을 등진다
  await page.evaluate(() => {
    const g = (window as any).game;
    g.turn.yaw = Math.PI * 0.75;
    g.player.position.set(2.2, 0, -2.2);
  });
  const gap = () => page.evaluate(() => {
    const { camera, player } = (window as any).game;
    return Math.hypot(camera.position.x - player.position.x, camera.position.y - 1.7, camera.position.z - player.position.z);
  });
  await expect.poll(gap, { timeout: 20000 }).toBeGreaterThan(2.5);
});
