import { expect, test } from '@playwright/test';

// 로비·PvP 섬은 소품이 많다. 같은 재질의 소품을 합쳐 그려서 한 장면 그리기 횟수가 넘치지 않는지 본다
test('로비와 이지 섬 한 장면의 그리기 횟수가 정해진 만큼 이하고, 밭이 넓어져도 늘지 않는다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min'); // 검사 서버는 그래픽카드가 없어 가벼운 화질로 잰다
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 90_000 });
  const calls = (place: string) => page.evaluate(async (to) => {
    const g = (window as any).game;
    g.go(to);
    // 옮긴 뒤 첫 장면이 그려져야 카메라가 새 자리로 간다. 느린 검사 서버에서는 300ms 안에 한 장면도 못 그려 떠난 자리의 카메라로 셌다(150번이 240~290번)
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => setTimeout(r, 300));
    if (to === 'home') for (const o of g.scene.children) if (o.name === 'moving') o.visible = false; // 갈매기·동물은 날아다녀서 화면에 들 때마다 최대 15번이 오르내린다. 밭만 비교한다
    const r = g.renderer;
    r.info.autoReset = false;
    r.info.reset();
    r.render(g.scene, g.camera);
    r.info.autoReset = true;
    return r.info.render.calls as number;
  }, place);
  expect(await calls('lobby')).toBeLessThan(115); // 2026-12-29 최적화 뒤 92번
  expect(await calls('easy')).toBeLessThan(190); // 2026-12-29 최적화 뒤 143번
  // 같은 작물은 한 번에 그린다: 9칸과 89칸의 차이가 거의 없다(칸마다 그리면 80번 넘게 는다)
  const field = async (n: number) => {
    await page.evaluate((n) => { (window as any).game.farm.tiles = Array.from({ length: n }, (_, i) => ({ crop: ['wheat', 'carrot', 'pumpkin'][i % 3], plantedAt: 0 })); }, n);
    return calls('home');
  };
  const small = await field(9);
  expect(await field(89)).toBeLessThan(small + 15);
});

// 떠난 곳의 모양·그림이 그래픽 메모리에 남으면 오래 할수록 느려지다 화면이 꺼진다
test('결투장을 여러 번 오가도 그래픽 메모리가 쌓이지 않는다', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 90_000 });
  const trip = () => page.evaluate(async () => {
    const g = (window as any).game;
    for (const to of ['easy', 'lobby', 'home']) g.go(to), await new Promise((r) => setTimeout(r, 1000));
    const { geometries, textures } = g.renderer.info.memory;
    return { geometries, textures } as { geometries: number; textures: number };
  });
  await trip();
  const first = await trip();
  await trip();
  const last = await trip();
  expect(last.geometries - first.geometries).toBeLessThan(20); // 치우기 전에는 한 번에 60개씩 쌓였다
  expect(last.textures).toBeLessThanOrEqual(first.textures + 1);
});
