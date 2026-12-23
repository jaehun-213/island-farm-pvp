import { expect, test } from '@playwright/test';

// 로비·PvP 섬은 소품이 많다. 같은 재질의 소품을 합쳐 그려서 한 장면 그리기 횟수가 넘치지 않는지 본다
test('로비와 이지 섬 한 장면의 그리기 횟수가 정해진 만큼 이하고, 밭이 넓어져도 늘지 않는다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min'); // 검사 서버는 그래픽카드가 없어 가벼운 화질로 잰다
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 90_000 });
  const calls = (place: string) => page.evaluate(async (to) => {
    const g = (window as any).game;
    g.go(to);
    await new Promise((r) => setTimeout(r, 300));
    const r = g.renderer;
    r.info.autoReset = false;
    r.info.reset();
    r.render(g.scene, g.camera);
    r.info.autoReset = true;
    return r.info.render.calls as number;
  }, place);
  expect(await calls('lobby')).toBeLessThan(125); // 합치기 전에는 145번
  expect(await calls('easy')).toBeLessThan(285); // 합치기 전에는 299번
  // 같은 작물은 한 번에 그린다: 9칸과 89칸의 차이가 거의 없다(칸마다 그리면 80번 넘게 는다)
  const field = async (n: number) => {
    await page.evaluate((n) => { (window as any).game.farm.tiles = Array.from({ length: n }, (_, i) => ({ crop: ['wheat', 'carrot', 'pumpkin'][i % 3], plantedAt: 0 })); }, n);
    return calls('home');
  };
  const small = await field(9);
  expect(await field(89)).toBeLessThan(small + 15);
});
