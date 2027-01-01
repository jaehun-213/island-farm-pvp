import { expect, test } from '@playwright/test';

const start = async (page: import('@playwright/test').Page, q: string) => {
  await page.goto(`/?q=${q}`);
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 100_000 });
};

test('밭 칸 어디에 서도 E가 배나 상점을 열지 않고, 배는 모든 땅에서 물 위에 떠 있다', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'min');
  for (const land of ['home', 'desert', 'volcano', 'polar', 'storm']) {
    await page.evaluate((land) => {
      const g = (window as any).game;
      g.farm.fields = { [land]: { land: 0, tiles: Array(9).fill(null), readyAt: 0 } };
      g.go(land);
    }, land);
    // 예전에 배 안내가 뜨던 맨 왼쪽 칸 끝, 탐험선 쪽 칸 끝, 가판대 쪽 모서리
    for (const [x, z] of [[-1.45, -0.2], [1.45, 1.4], [-1.45, -1.45]]) {
      await page.evaluate(([x, z]) => (window as any).game.player.position.set(x, 0, z), [x, z]);
      await expect(page.locator('#hint')).toContainText(/씨앗|심기|수확|R/);
      await page.keyboard.press('KeyE');
      expect(await page.evaluate(() => [!!(window as any).game.voyage(), (document.getElementById('shop') as HTMLElement).hidden])).toEqual([false, true]);
    }
    // 밭 밖 가장자리에서는 그대로 배를 탄다
    await page.evaluate(() => { const g = (window as any).game, d = g.docks()[0]; g.player.position.set(d.x, 0, d.z); });
    await expect(page.locator('#hint')).toContainText('배 타기');
  }
});

test('깨진 값(NaN) 화소가 생겨도 화면 전체가 검게 되지 않는다', async ({ page }) => {
  test.setTimeout(200_000);
  await page.setViewportSize({ width: 400, height: 190 });
  await start(page, 'mid');
  await page.evaluate(() => {
    const g = (window as any).game, c = g.player.position;
    let base: any;
    g.scene.traverse((o: any) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.type === 'PlaneGeometry') base ??= o; });
    const bad = base.clone();
    bad.geometry = base.geometry.clone();
    bad.geometry.setIndex([0, 1, 2]);
    [[0, 0], [0.25, 0], [0, 0.25]].forEach(([x, y], i) => bad.geometry.attributes.position.setXYZ(i, c.x + x, 2.2 + y, c.z));
    bad.material = base.material.clone();
    bad.material.side = 2;
    bad.material.onBeforeCompile = (s: any) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = vec3(sqrt(-1.0 - abs(vViewPosition.x)));'); };
    bad.material.customProgramCacheKey = () => 'nan';
    bad.frustumCulled = false;
    bad.position.set(0, 0, 0);
    g.scene.add(bad);
  });
  await page.waitForTimeout(3000);
  const png = (await page.screenshot()).toString('base64');
  const light = await page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const x = Object.assign(document.createElement('canvas'), { width: 40, height: 19 }).getContext('2d')!;
    x.drawImage(img, 0, 0, 40, 19);
    return x.getImageData(0, 0, 40, 19).data.reduce((s, v, i) => (i % 4 < 3 ? s + v : s), 0) / (40 * 19 * 3);
  }, png);
  expect(light).toBeGreaterThan(80); // 고치기 전에는 35(글자와 단추만 보임)
});

test('그래픽을 빼앗기면(핸드폰 메모리 회수) 저장된 진행으로 다시 연다', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'min');
  await page.evaluate(() => { (window as any).old = true; (window as any).game.renderer.forceContextLoss(); });
  await page.waitForFunction(() => !(window as any).old && (window as any).game?.ready(), null, { timeout: 60_000 });
});
