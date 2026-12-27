import { expect, test } from '@playwright/test';

test('물가에서 F → 기다림 → 초록 칸에서 F로 물고기를 잡아 가방에 넣는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#status')).not.toContainText('F: 낚시'); // 밭 가운데는 물가가 아님
  // 느린 PC에선 프레임당 이동이 줄어드니 안내가 뜰 때까지 걷는다
  await page.keyboard.down('KeyS');
  await expect(page.locator('#status')).toContainText('F: 낚시', { timeout: 20000 }); // 그래픽카드 없는 CI는 아주 느리다
  await page.keyboard.up('KeyS');

  await page.keyboard.press('KeyF');
  await expect(page.locator('#status')).toContainText('입질 기다리는 중');
  const wait = await page.evaluate(() => (window as any).game.fishing().wait);
  expect(wait).toBeGreaterThan(4);
  expect(wait).toBeLessThanOrEqual(15);
  // 시점이 바다 쪽(남쪽)으로 돌아 찌가 보인다
  await expect.poll(() => page.evaluate(() => Math.cos((window as any).game.turn.yaw)), { timeout: 20000 }).toBeLessThan(-0.7);
  // 5~15초 대기는 단위 테스트로 확인했으니 여기선 바로 입질로 넘긴다. 2%로 인챈트 조각이 물면 글이 달라 물고기로 정해 둔다
  await page.evaluate(() => Object.assign((window as any).game.fishing(), { wait: 0, id: 'minnow' }));
  await expect(page.locator('#slots')).toBeHidden(); // 낚시하는 동안 씨앗 칸이 찌를 가리지 않는다
  await expect(page.locator('#bar')).toBeVisible();

  // 막대를 초록 칸 안의 정한 자리에 두고 바로 F를 누른다. 한가운데 금빛 줄이면 두 마리, 그 밖은 한 마리
  const hit = (at: number) => page.evaluate((at) => {
    const f = (window as any).game.fishing();
    f.pos = f.zone + at;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
  }, at);
  const count = () => page.evaluate(() => Object.values((window as any).game.farm.inventory as Record<string, number>).reduce((a, b) => a + b, 0));
  await hit(0.1);
  await expect(page.locator('#status')).toContainText(/새 물고기.*2마리/);
  await expect(page.locator('#bar')).toBeHidden();
  expect(await count()).toBe(2);
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => (window as any).game.fishing()?.wait > 0);
  await page.evaluate(() => ((window as any).game.fishing().wait = 0));
  await expect(page.locator('#bar')).toBeVisible();
  await hit(0.03);
  await expect(page.locator('#bar')).toBeHidden();
  expect(await count()).toBe(3);
  expect(errors).toEqual([]);
});

test('시험용: 버전 글자를 다섯 번 누르면 10분 동안만 조각만 낚이고, 껐다 켜도 남은 시간은 그대로다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T15:00:00+09:00') });
  await page.goto('/?q=min');
  const ready = () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await ready();
  // 물가에서 여러 번 던져 무엇이 물기로 정해졌는지 모은다
  const cast = () => page.evaluate(async () => {
    const g = (window as any).game, got = new Set<string>();
    const next = () => new Promise((r) => requestAnimationFrame(r));
    const key = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    const random = Math.random;
    for (let i = 0; i < 8; i++) {
      g.player.position.set(0, 0, 2.4);
      await next(); await next();
      Math.random = () => 0.1; // 평소라면 피라미
      key();
      Math.random = random;
      got.add(g.fishing()?.id);
      g.player.position.set(0, 0, 2.2);
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
      while (g.fishing()) await next();
      dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    }
    return [...got];
  });
  expect(await cast()).toEqual(['minnow']);
  await page.locator('#set').click();
  const version = page.locator('#shop .empty').last();
  for (let i = 0; i < 4; i++) await version.click();
  await expect(version).toContainText('버전');
  await version.click();
  await expect(version).toContainText('조각만');
  await page.keyboard.press('Escape');
  await expect(page.locator('#goal')).toContainText('조각만 낚임 9:');
  expect(await cast()).toEqual(['shard']);
  await page.reload();
  await ready();
  expect(await cast()).toEqual(['shard']);
  await page.clock.fastForward('10:00');
  await expect(page.locator('#goal')).toContainText('다음:');
  expect(await cast()).toEqual(['minnow']);
  // 정한 날이 지나면 켜지지 않는다
  await page.clock.setSystemTime(new Date('2026-12-29T00:00:01+09:00'));
  await page.locator('#set').click();
  for (let i = 0; i < 6; i++) await version.click();
  await expect(version).toContainText('버전');
});

test('초록 칸 밖에서 누르면 놓친다', async ({ page }) => {
  await page.goto('/');
  // 느린 PC에선 프레임당 이동이 줄어드니 안내가 뜰 때까지 걷는다
  await page.keyboard.down('KeyS');
  await expect(page.locator('#status')).toContainText('F: 낚시', { timeout: 20000 }); // 그래픽카드 없는 CI는 아주 느리다
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyF');
  await expect(page.locator('#status')).toContainText('입질 기다리는 중'); // F가 처리된 다음 프레임까지 기다린다
  await page.evaluate(() => ((window as any).game.fishing().wait = 0));
  await expect(page.locator('#bar')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const check = () => {
      const f = (window as any).game.fishing();
      if (f.pos < f.zone - 0.05 || f.pos > f.zone + 0.25) {
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
        return done();
      }
      requestAnimationFrame(check);
    };
    check();
  }));
  await expect(page.locator('#status')).toContainText('놓쳤다');
  expect(await page.evaluate(() => (window as any).game.farm.inventory)).toEqual({});
});

test('탐험선 옆에서 낚시하면 찌를 가리는 표지판이 비쳐 보인다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const g = (window as any).game;
    g.farm.fields.desert = { land: 1, readyAt: 1, tiles: Array(17).fill(null) };
    g.go('desert');
    g.player.position.set(9, 0, 0);
  });
  // 오른쪽 가장자리에 선 뒤 던진다
  await expect(page.locator('#status')).toContainText('F: 낚시', { timeout: 20000 });
  const clearest = () => page.evaluate(() => {
    const at: number[] = [];
    (window as any).game.scene.traverse((o: any) => o.name === 'sign' && o.traverse((m: any) => m.isMesh && at.push(m.material.opacity)));
    return Math.min(...at);
  });
  expect(await clearest()).toBe(1);
  await page.keyboard.press('KeyF');
  await expect.poll(clearest, { timeout: 20000 }).toBeLessThan(0.6);
});
