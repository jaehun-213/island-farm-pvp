import { expect, test, type Page } from '@playwright/test';
import day from '../../data/day.json' with { type: 'json' };
import places from '../../data/places.json' with { type: 'json' };

const open = async (page: Page, t?: number) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (t !== undefined) await page.addInitScript((zero) => localStorage.setItem('island-clock', String(zero)), Date.now() - t * day.minutes * 60_000);
  await page.goto('/?q=min');
  return { errors, ready: () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 }) };
};

test('게임을 꺼 둔 동안에도 시간이 흘러, 밤에 켜면 밤이다', async ({ page }) => {
  const { errors, ready } = await open(page, 0.83);
  await expect(page.locator('#loading')).toHaveClass(/night/);
  await ready();
  expect(await page.evaluate(() => (window as any).game.daytime.night)).toBe(true);
  expect(errors).toEqual([]);
});

test('하루가 도는 동안 빛이 끊기지 않고 새 셰이더도 생기지 않는다', async ({ page }) => {
  test.setTimeout(120_000); // 시각을 건너뛸 때마다 하늘빛을 새로 구우므로 그래픽카드 없는 검사 서버에서는 오래 걸린다
  const { errors, ready } = await open(page);
  await ready();
  const seen = await page.evaluate(async () => {
    const g = (window as any).game, sun = g.scene.children.find((o: any) => o.isDirectionalLight && o.castShadow !== undefined), frame = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 5; i++) await frame();
    const before = g.renderer.info.programs.length, env = g.scene.environment.uuid, out = [];
    for (let i = 0; i <= 20; i++) {
      g.daytime.stop(i / 20);
      await frame();
      out.push([sun.intensity, ...sun.color.toArray(), ...g.scene.fog.color.toArray(), g.renderer.toneMappingExposure, g.scene.environmentIntensity]);
    }
    return { out, same: g.renderer.info.programs.length === before && g.scene.environment.uuid === env };
  });
  expect(seen.same).toBe(true);
  for (const row of seen.out) for (const v of row) expect(Number.isFinite(v) && v >= 0).toBe(true);
  expect(Math.max(...seen.out.map((r) => r[8]))).toBeGreaterThan(Math.min(...seen.out.map((r) => r[8])));
  expect(errors).toEqual([]);
});

test('밤에서 새벽으로 넘어가는 중에 결투장에 들어가도 그곳은 노을이고, 돌아오면 다시 그 시각이다', async ({ page }) => {
  const { errors, ready } = await open(page);
  await ready();
  const at = () => page.evaluate(async () => {
    const g = (window as any).game;
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    return { fog: g.scene.fog.density, night: g.daytime.night };
  });
  await page.evaluate(() => { const g = (window as any).game; g.daytime.stop(0.83); g.daytime.load(); });
  expect((await at()).night).toBe(true);
  await page.evaluate(() => { const g = (window as any).game; g.daytime.stop(0.955); g.go('hard'); });
  const war = await at();
  expect(war.night).toBe(false);
  expect(war.fog).toBeCloseTo(places.moods.hard.haze, 5);
  await page.evaluate(() => (window as any).game.go('lobby'));
  expect((await at()).night).toBe(true);
  expect(errors).toEqual([]);
});
