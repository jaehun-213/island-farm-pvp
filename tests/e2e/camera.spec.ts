import { expect, test } from '@playwright/test';

// 마우스가 고정된 동안의 움직임(테스트 브라우저는 고정 중 움직인 양을 보내지 않아 직접 만든다)
const moveLocked = (page: import('@playwright/test').Page, x: number) =>
  page.evaluate((x) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, bubbles: true })), x);

test('마우스를 움직이면 시점이 돌고, W는 보는 쪽으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 화면 없는 검사 브라우저는 진짜로 고정한 채 오래 두면 메모리가 계속 늘어 멈춘다. 진짜 고정은 다음 검사가 확인한다
  await page.addInitScript(() => {
    let at: Element | null = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => at });
    Element.prototype.requestPointerLock = async function () { at = this; };
  });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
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
  await page.goto('/?q=min');
  const yaw = () => page.evaluate(() => (window as any).game.turn.yaw as number);
  const locked = () => page.evaluate(() => document.pointerLockElement === document.querySelector('canvas'));
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 }); // 느린 검사 서버에서 화면이 뜨기 전에 누르면 클릭 처리기가 아직 없다
  await page.mouse.click(400, 300);
  await expect.poll(locked).toBe(true);
  // 버튼을 누르지 않고 움직이기. 화면 없는 검사 브라우저는 고정하는 순간 마우스가 왼쪽 끝으로 튄 것으로 알릴 때가 있어(-400), 한 번만 움직이면 그 값에 묻힌다
  await expect.poll(async () => (await moveLocked(page, 200), yaw())).toBeLessThan(-0.3);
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

test('PvP 섬에서 기둥이 바로 뒤에 있어도 시점 각도와 거리가 그대로이고, 기둥이 비쳐 보인다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.go('normal'));
  await page.keyboard.press('KeyV'); // 결투장은 1인칭으로 시작한다. 뒤에서 보는 시점으로 바꾼다
  // 기둥에서 gap만큼 앞에 서서 기둥을 등진다(gap이 크면 가리는 것이 없다)
  const stand = (gap: number) => page.evaluate((gap) => {
    const g = (window as any).game, p = g.arena.ruins.find((r: any) => r.kind === 'pillar');
    for (const o of g.fight.bots()) o.f.x = 35, o.f.z = -35, o.brain.next = 1e9;
    g.turn.yaw = 0;
    g.player.position.set(p.x - 0.5, 0, p.z - gap);
  }, gap);
  const view = () => page.evaluate(() => {
    const g = (window as any).game, c = g.camera.position, p = g.player.position;
    let ghost = false;
    g.scene.traverse((o: any) => (ghost ||= !!o.userData.ghost && o.material === o.userData.ghost));
    return { up: c.y, back: c.z - p.z, ghost };
  });
  await stand(0.9);
  await expect.poll(async () => (await view()).ghost, { timeout: 30_000 }).toBe(true);
  await page.waitForTimeout(2000);
  const v = await view();
  expect(v.up).toBeLessThan(3.6); // 예전에는 머리 위로 올라가거나 1.2m까지 붙었다
  expect(v.back).toBeGreaterThan(4.5);
});

test('로비 건물 문 앞에서 돌아서도 카메라가 지붕에 막히지 않고, 건물이 비쳐 보였다가 돌아온다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.go('lobby'));
  const look = (id: string, away: boolean) => page.evaluate(([id, away]) => {
    const g = (window as any).game, d = g.doors().find((x: any) => x.id === id);
    g.player.position.set(d.x, 0, d.z);
    // 상점은 섬 안쪽을 보고 서 있다. away면 상점을 등진다
    g.turn.yaw = Math.atan2(d.x, d.z) + (away ? 0 : Math.PI);
  }, [id, away] as const);
  const view = () => page.evaluate(() => {
    const g = (window as any).game, c = g.camera.position, p = g.player.position;
    let ghost = false;
    g.scene.traverse((o: any) => (ghost ||= !!o.userData.ghost && o.material === o.userData.ghost));
    return { up: c.y, gap: Math.hypot(c.x - p.x, c.z - p.z), ghost };
  });
  for (const id of ['shop', 'smith', 'bank', 'skin']) {
    await look(id, true);
    await expect.poll(async () => (await view()).ghost, { timeout: 30_000 }).toBe(true);
    const v = await view();
    expect(v.up).toBeLessThan(3.6);
    expect(v.gap).toBeGreaterThan(4);
    await look(id, false);
    await expect.poll(async () => (await view()).ghost, { timeout: 30_000 }).toBe(false);
  }
});

test('붙어 싸울 때 내 몸이 상대를 가리면 비쳐 보였다가, 옆으로 비키면 돌아온다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready());
  await page.evaluate(() => (window as any).game.go('easy'));
  await page.keyboard.press('KeyV'); // 결투장은 1인칭으로 시작한다. 뒤에서 보는 시점으로 바꾼다
  // 상대 하나만 세워 두고 나머지는 멀리 둔다
  const put = (dx: number, dz: number) => page.evaluate(([dx, dz]) => {
    const { fight, turn } = (window as any).game;
    turn.yaw = 0;
    fight.bots().forEach((b: any, i: number) => {
      b.brain.next = 1e9;
      Object.assign(b.f, i ? { x: 30, z: -30 + i * 2 } : { x: fight.me.x + dx, z: fight.me.z + dz });
    });
    fight.me.hp = 100;
  }, [dx, dz]);
  const faded = () => page.evaluate(() => {
    let is = false;
    (window as any).game.scene.traverse((o: any) => (is ||= !!o.isSkinnedMesh && !!o.userData.ghost && o.material === o.userData.ghost));
    return is;
  });
  await expect.poll(async () => { await put(0, -1.4); return faded(); }, { timeout: 30_000 }).toBe(true);
  await expect.poll(async () => { await put(2, -0.8); return faded(); }, { timeout: 30_000 }).toBe(false);
});

test('V로 1인칭과 3인칭을 오가고 기억한다. 결투장은 따로 기억하고 처음에는 1인칭이다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
  const ready = () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  // 카메라와 머리 사이 거리
  const far = () => page.evaluate(() => {
    const { camera, player } = (window as any).game;
    return Math.hypot(camera.position.x - player.position.x, camera.position.z - player.position.z) as number;
  });
  const arms = () => page.evaluate(() => (window as any).game.camera.children.some((c: any) => c.visible) as boolean);
  await ready();
  expect(await far()).toBeGreaterThan(3);
  await page.keyboard.press('KeyV');
  await expect.poll(far).toBeLessThan(0.1);
  expect(await arms()).toBe(true);
  // 고른 시점은 다시 열어도 그대로다
  await page.reload();
  await ready();
  await expect.poll(far).toBeLessThan(0.1);

  // 섬에서 3인칭으로 돌려도 결투장은 1인칭으로 시작하고, 거기서 바꾼 것은 섬에 옮지 않는다
  await page.keyboard.press('KeyV');
  await expect.poll(far).toBeGreaterThan(3);
  expect(await arms()).toBe(false);
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect.poll(far).toBeLessThan(0.1);
  expect(await arms()).toBe(true);
  await page.keyboard.press('KeyV');
  await expect.poll(far).toBeGreaterThan(1.5);
  await page.keyboard.press('KeyV');
  await expect.poll(far).toBeLessThan(0.1);
  await page.evaluate(() => (window as any).game.go('home'));
  await expect.poll(far).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('1인칭으로 내려다보면 발밑의 새싹이 사라지지 않고 보인다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.keyboard.press('KeyV');
  await page.evaluate(() => { const { turn, player } = (window as any).game; turn.pitch = 1.3; player.position.x = player.position.z = 0; });
  // 흙만 보이는 화면 한가운데의 새싹 색 점을 센다
  const { width, height } = page.viewportSize()!;
  const green = async () => {
    const png = (await page.screenshot({ clip: { x: width * 0.3, y: height * 0.25, width: width * 0.4, height: height * 0.35 } })).toString('base64');
    return page.evaluate(async (d) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob());
      const x = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }).getContext('2d')!;
      x.drawImage(im, 0, 0);
      const px = x.getImageData(0, 0, im.width, im.height).data;
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 1] > 60 && px[i + 1] > px[i] * 1.15) n++;
      return n / (px.length / 4);
    }, png);
  };
  await expect.poll(green, { timeout: 20_000 }).toBeGreaterThan(0.005);
});

test('3인칭으로 싸우다 조준하면 1인칭 조준 화면(저격총은 망원경)이 되고, 놓으면 돌아온다. 겨누던 곳은 그대로다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const g = (window as any).game;
    g.farm.items.push({ id: 's', kind: 'sniper', tier: 1, slots: [null, null, null] });
    g.farm.equip.main = 's';
    g.go('easy');
  });
  await page.keyboard.press('KeyV'); // 뒤에서 보는 시점
  await page.evaluate(() => { for (const b of (window as any).game.fight.bots()) Object.assign(b.f, { x: 35, z: -35 }), (b.brain.next = 1e9); });
  const state = () => page.evaluate(() => {
    const { camera, player, fight } = (window as any).game;
    return { far: Math.hypot(camera.position.x - player.position.x, camera.position.z - player.position.z), fov: camera.fov, yaw: fight.me.face, up: fight.me.aim };
  });
  const aim = () => page.dispatchEvent('#buttons [data-code=Aim]', 'pointerdown');
  await expect.poll(async () => (await state()).far, { timeout: 30_000 }).toBeGreaterThan(3);
  await page.waitForTimeout(1500);
  const before = await state();
  for (let k = 0; k < 2; k++) {
    await aim();
    await expect(page.locator('#scope')).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => (await state()).far, { timeout: 30_000 }).toBeLessThan(0.1);
    const on = await state();
    expect(on.fov).toBeLessThan(before.fov / 2);
    await aim();
    await expect(page.locator('#scope')).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => (await state()).far, { timeout: 30_000 }).toBeGreaterThan(3);
    await page.waitForTimeout(1500);
    const off = await state();
    for (const s of [on, off]) {
      expect(Math.abs(Math.sin(s.yaw - before.yaw))).toBeLessThan(0.03);
      expect(Math.abs(s.up - before.up)).toBeLessThan(0.03);
    }
  }
});

test('PC: 마우스가 고정된 채 가방을 열자마자 닫아도 설정 창이 저절로 열리지 않는다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.mouse.click(640, 200);
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    for (const code of ['Tab', 'Escape']) dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
  });
  await page.waitForTimeout(1000);
  await expect(page.locator('#shop')).toBeHidden();
});
