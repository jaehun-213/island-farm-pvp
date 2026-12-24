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
  // 5~15초 대기는 단위 테스트로 확인했으니 여기선 바로 입질로 넘긴다
  await page.evaluate(() => ((window as any).game.fishing().wait = 0));
  await expect(page.locator('#bar')).toBeVisible();

  // 막대가 초록 칸 가운데 들어왔을 때 페이지 안에서 바로 F를 누른다
  await page.evaluate(() => new Promise<void>((done) => {
    const check = () => {
      const f = (window as any).game.fishing();
      if (f.pos > f.zone + 0.05 && f.pos < f.zone + 0.15) {
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
        return done();
      }
      requestAnimationFrame(check);
    };
    check();
  }));
  await expect(page.locator('#status')).toContainText(/잡았다|드문 물고기/);
  await expect(page.locator('#bar')).toBeHidden();
  expect(Object.keys(await page.evaluate(() => (window as any).game.farm.inventory))).toHaveLength(1);
  // 소리 버튼: 켜짐 → 음악 끔 → 꺼짐, 새로 열어도 그대로
  await expect(page.locator('#sound')).toHaveText('소리: 켜짐');
  await page.locator('#sound').click();
  await expect(page.locator('#sound')).toHaveText('소리: 음악 끔');
  await page.reload();
  await expect(page.locator('#sound')).toHaveText('소리: 음악 끔', { timeout: 30_000 });
  await page.locator('#sound').click();
  await expect(page.locator('#sound')).toHaveText('소리: 꺼짐');
  expect(errors).toEqual([]);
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
