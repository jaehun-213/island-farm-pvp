import { expect, test, type Page } from '@playwright/test';

// 돌격소총·권총·갑옷을 갖춘 채로 시작한다
const start = async (page: Page) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('island-farm')) return;
    const gear = (id: string, kind: string) => ({ id, kind, tier: 1, slots: [null, null, null] });
    const farm = { money: 500, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array(9).fill(null), bank: 0, items: [gear('m', 'rifle'), gear('s', 'pistol'), gear('a', 'top'), gear('p', 'pants')], equip: { main: 'm', sub: 's', top: 'a', pants: 'p' } };
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm }));
  });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
};
// 봇 하나를 내 앞에 세워 두고(움직이지 않게) 체력을 hp로 맞춘다
const pin = (page: Page, hp: number) => page.evaluate((hp) => {
  const g = (window as any).game, f = g.fight, b = f.bots()[0];
  b.f.x = f.me.x; b.f.z = f.me.z - 3; b.f.shield = 0; b.f.hp = hp; b.f.spawnedAt = -100; b.brain.next = 1e9; b.brain.state = 'idle';
  for (const o of f.bots().slice(1)) { o.f.x = 30; o.f.z = -30; o.brain.next = 1e9; }
  g.turn.yaw = 0;
  g.turn.pitch = 0;
  return b.f.name as string;
}, hp);
// 봇 하나(from, 'me'면 나)를 상대 옆에 세워 총을 쏘게 한다. to: 'me'나 봇 번호. hp가 1이면 쓰러질 때까지, 크면 한 번 맞을 때까지
const shoot = (page: Page, to: 'me' | number, { hp = 1, dx = 0, dz = 1.5, from = 4 as 'me' | number } = {}) => page.evaluate(([to, hp, dx, dz, from]) => {
  const f = (window as any).game.fight, v = to === 'me' ? f.me : f.bots()[to].f, k = from === 'me' ? f.me : f.bots()[from].f, up = f.update, old = k.input, d = Math.hypot(dx, dz);
  k.input = {}; // 두뇌가 정한 값은 무시하고 늘 이 값을 읽게 한다
  for (const [key, value] of Object.entries({ attack: true, zoom: false, reload: false, roll: false, jump: false, slot: 0, mx: 0, mz: 0, face: Math.atan2(-dx, -dz), aim: -Math.atan2(0.55, d) })) Object.defineProperty(k.input, key, { get: () => value, set() {} });
  Object.assign(v, { hp, shield: 0 });
  for (const b of f.bots()) b.brain.next = 1e9; // 다른 봇이 먼저 쓰러뜨리지 않게 멈춘다
  f.update = (dt: number, t: number) => {
    Object.assign(k, { x: v.x + dx, z: v.z + dz, hp: 100, reload: 0, swap: 0 });
    k.ammo[0] = 5;
    if (hp === 1) v.shield = 0;
    const out = up(dt, t);
    if (!v.alive || v.hp < hp) [f.update, k.input] = [up, old];
    return out;
  };
}, [to, hp, dx, dz, from] as const);

test.describe('핸드폰', () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });

  test('PvP 이지: 봇 5명이 [봇] 이름표를 달고 들어오고, 공격 버튼으로 쓰러뜨리면 보상(봇 50%)을 받는다', async ({ page }) => {
    test.setTimeout(200_000);
    await start(page);
    await page.evaluate(() => (window as any).game.go('lobby'));
    expect(await page.evaluate(() => (window as any).game.fight.bots().length)).toBe(0); // 로비에는 싸움이 없다
    expect(await page.evaluate(() => (window as any).game.fight.w.peace)).toBe(true);
    await page.evaluate(() => (window as any).game.go('easy'));
    await expect(page.locator('.tag:not(.go)')).toHaveCount(5);
    await expect(page.locator('.tag i').first()).toHaveText('봇');
    await expect(page.locator('#hp')).toBeVisible();
    await pin(page, 100); // 느린 검사 서버에서 자리를 재는 사이 봇이 나를 쓰러뜨리지 않게 세워 둔다
    // 전투 버튼이 가장 작은 가로 화면 안에 다 들어온다
    await expect(page.locator('#buttons [data-code=KeyE]')).toBeVisible(); // 부두 앞이라 배 타기 단추가 보인다
    const boxes = [];
    for (const code of ['.arm[data-code=Digit1]', '.arm[data-code=Digit2]', '[data-code=Space]', '[data-code=ShiftLeft]', '[data-code=Aim]', '[data-code=Reload]', '[data-code=Attack]', '[data-code=KeyE]']) {
      const box = (await page.locator(`#buttons ${code}`).boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(320);
      expect(box.x + box.width).toBeLessThanOrEqual(568);
      for (const o of boxes) expect(box.x >= o.x + o.width || o.x >= box.x + box.width || box.y >= o.y + o.height || o.y >= box.y + box.height).toBe(true); // 서로 겹치지 않는다
      boxes.push(box);
    }
    const name = await pin(page, 1);
    const pay = name === '산호' ? 13 : 50; // 산호는 친구 흉내 목록에 있어 25%가 한 번 더 곱해진다
    await page.dispatchEvent('#buttons [data-code=Attack]', 'pointerdown');
    await expect.poll(async () => {
      const money = await page.evaluate(() => (window as any).game.farm.money);
      if (money === 500) await pin(page, 1); // 아직이면 다시 앞에 세운다
      return money;
    }, { timeout: 60_000 }).toBe(500 + pay);
    // 쓰러지지 않고 한 명 더 쓰러뜨리면 연속 처치
    await expect.poll(async () => {
      await pin(page, 1);
      return page.locator('#goal').textContent();
    }, { timeout: 60_000 }).toContain('2연속(최고 2)');
    await page.dispatchEvent('#buttons [data-code=Attack]', 'pointerup');
    await expect(page.locator('#feed')).toContainText(name);
  });
});

test('쓰러지면 사망 대기(10초) 동안 기다렸다가 적에게서 먼 곳에서 체력 가득 다시 일어난다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => { const g = (window as any).game; g.farm.equip = {}; g.go('easy'); });
  await shoot(page, 'me', { dz: -1.5 }); // 등 뒤는 바다라 앞에서 쏜다
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#dead')).toContainText('10초');
  // 기다리는 동안 화면은 나를 쓰러뜨린 상대를 따라가고, 무엇에 졌는지 알려 준다
  await expect(page.locator('#downBy')).toContainText(/\(.+\)에게/);
  await expect(page.locator('#goal')).toContainText('쓰러짐 1'); // 왼쪽 위에 이번 결투 성적
  await expect(page.locator('#tip')).toContainText('대장간'); // 산 총이 없으면 총부터 사라고 한다
  const camTo = (who: string) => page.evaluate((who) => {
    const g = (window as any).game, f = who === 'me' ? g.fight.me : g.fight.bots()[4].f;
    if (who !== 'me') Object.assign(f, { x: 0, z: 25, hp: 100 });
    return Math.hypot(g.camera.position.x - f.x, g.camera.position.z - f.z);
  }, who);
  await page.evaluate(() => ((window as any).game.fight.w.time += 2));
  await expect.poll(() => camTo('bot'), { timeout: 60_000 }).toBeLessThan(9);
  expect(await page.evaluate(() => (window as any).game.farm.pvp.deaths.length)).toBe(1);
  await page.evaluate(() => ((window as any).game.fight.w.time += 10)); // 기다리는 시간을 건너뛴다
  await expect(page.locator('#dead')).toBeHidden({ timeout: 30_000 });
  expect(await page.evaluate(() => (window as any).game.fight.me.hp)).toBe(100);
  await expect.poll(() => camTo('me'), { timeout: 30_000 }).toBeLessThan(9);
});

// 한 명만 눈앞 8m에, 가운데에서 off만큼 비켜 세운다
const ahead = (page: Page, off = 0) => page.evaluate((off) => {
  const g = (window as any).game, f = g.fight, me = f.me;
  f.bots().forEach((b: any, i: number) => { b.brain.next = 1e9; Object.assign(b.f, { x: i ? 35 : me.x + 8 * Math.tan(off), z: i ? 35 - i * 2 : me.z - 8, vx: 0, vz: 0, shield: 0 }); });
  Object.assign(me, { hp: 100 });
  return f.bots()[0].f.hp as number;
}, off);
const press = (page: Page, code: string) => page.evaluate((code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); }, code);

test('PC: 가운데 조준점으로 쏘고, 1·2로 총을 바꾸고, 재장전하고, 오른쪽 버튼으로 당겨 본다. 에임 보정은 없다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  const cross = (await page.locator('#cross').boundingBox())!, size = page.viewportSize()!;
  expect(Math.abs(cross.x - size.width / 2)).toBeLessThan(2);
  expect(Math.abs(cross.y - size.height / 2)).toBeLessThan(2);
  // 창 없는 브라우저의 page.mouse는 누를 때마다 시점을 크게 튀게 한다. 움직임 없는 이벤트로 누르고 뗀다
  await page.locator('canvas').click();
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  const mouse = (type: string, button: number) => page.evaluate(([type, button]) => { dispatchEvent(new MouseEvent(type as string, { button: button as number })); }, [type, button]);
  const look = (yaw: number) => page.evaluate((yaw) => { const { turn } = (window as any).game; turn.yaw = yaw; turn.pitch = 0.05; }, yaw);
  await look(0);
  // 조금 비켜 선 상대: 누르고 있어도 시점이 끌려가지 않는다
  await ahead(page, 0.09);
  await mouse('mousedown', 0);
  await expect.poll(async () => { await ahead(page, 0.09); return page.evaluate(() => (window as any).game.fight.me.ammo[0]); }, { timeout: 60_000 }).toBeLessThan(28);
  await mouse('mouseup', 0);
  expect(Math.abs(await page.evaluate(() => (window as any).game.turn.yaw))).toBeLessThan(0.05); // 반동만큼만 흔들린다
  // 조준점 위의 상대는 맞는다
  await page.evaluate(() => ((window as any).game.fight.bots()[0].f.hp = 100));
  await mouse('mousedown', 0);
  await expect.poll(async () => { await look(0); return ahead(page); }, { timeout: 60_000 }).toBeLessThan(100);
  await mouse('mouseup', 0);
  // 재장전, 바꿔 들기
  await press(page, 'KeyR');
  await expect(page.locator('#pull')).toBeVisible();
  await expect.poll(async () => { await ahead(page); return page.evaluate(() => (window as any).game.fight.me.ammo[0]); }, { timeout: 60_000 }).toBe(30); // 봇이 기다리는 나를 쓰러뜨리지 않게 계속 채운다
  await press(page, 'Digit2');
  await expect(page.locator('#arms [data-code=Digit2]')).toHaveClass(/on/);
  await expect.poll(() => page.evaluate(() => (window as any).game.fight.me.slot)).toBe(1);
  await press(page, 'KeyQ');
  await expect.poll(() => page.evaluate(() => (window as any).game.fight.me.slot)).toBe(0);
  // 당겨 보기
  const fov = () => page.evaluate(() => (window as any).game.camera.fov as number), wide = await fov();
  await mouse('mousedown', 2);
  await expect.poll(fov, { timeout: 30_000 }).toBeLessThan(wide - 8);
  await mouse('mouseup', 2);
  await expect.poll(fov, { timeout: 30_000 }).toBeGreaterThan(wide - 1);
});

test.describe('핸드폰 에임 보정', () => {
  test.use({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });

  test('조준점 가까이 있는 상대를 쏠 때만 시점이 조금 따라간다', async ({ page }) => {
    test.setTimeout(120_000);
    await start(page);
    await page.evaluate(() => (window as any).game.go('easy'));
    const yaw = () => page.evaluate(() => (window as any).game.turn.yaw as number);
    await page.evaluate(() => { const { turn } = (window as any).game; turn.yaw = 0; turn.pitch = 0.05; });
    await ahead(page, 0.06);
    await page.waitForTimeout(500);
    expect(await yaw()).toBe(0); // 쏘지 않으면 그대로
    await page.dispatchEvent('#buttons [data-code=Attack]', 'pointerdown');
    await expect.poll(async () => { await ahead(page, 0.06); return yaw(); }, { timeout: 30_000 }).toBeLessThan(-0.02);
    await page.dispatchEvent('#buttons [data-code=Attack]', 'pointerup');
  });
});

test('하드는 소지금 2만 원 미만이면 배를 탈 수 없다', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const g = (window as any).game;
    g.go('lobby');
    const d = g.docks().find((d: any) => d.to === 'hard');
    g.player.position.set(d.x, 0, d.z);
  });
  await expect(page.locator('#hint')).toContainText('20,000원↑');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#hint')).toContainText('20,000원 이상');
  expect(await page.evaluate(() => [(window as any).game.place(), !!(window as any).game.voyage()])).toEqual(['lobby', false]);
});

test('하드: 쓰러진 봇이 2만 원을 떨어뜨리고, E로 주우면 내 돈이 된다', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await page.evaluate(() => { const g = (window as any).game; g.farm.money = 20_000; g.go('hard'); });
  await page.waitForFunction(() => (window as any).game.fight.bots().length === 5);
  await shoot(page, 0, { from: 'me' });
  await page.waitForFunction(() => (window as any).game.fight.drops().length > 0, null, { timeout: 30_000 });
  await page.evaluate(() => { const g = (window as any).game, d = g.fight.drops().at(-1); g.player.position.set(d.x, 0, d.z); });
  await expect(page.locator('#hint')).toContainText('20,000원');
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => (window as any).game.farm.money), { timeout: 20_000 }).toBe(40_000);
});

test('노멀: 쓰러지면 입은 장비와 가방을 그 자리에 떨어뜨리고, 돌아가 E로 주우면 다시 입는다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => {
    const g = (window as any).game;
    g.farm.inventory = { wheat: 2 };
    g.go('normal');
  });
  await page.evaluate(() => {
    const f = (window as any).game.fight;
    // 봇이 짐을 바로 줍지 못하게 멀리 멈춰 세운다
    f.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; Object.assign(o.f, { x: 35 - i * 4, z: -35 }); });
  });
  await shoot(page, 'me', { dz: -3 }); // 쓰러진 자리에 바로 닿지 않게 떨어져서 쏜다
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  const at = await page.evaluate(() => {
    const g = (window as any).game, d = g.fight.drops().find((d: any) => d.id.startsWith('me'));
    return { equip: g.farm.equip, goods: g.farm.inventory, items: d.loot.items.length, x: d.x, z: d.z };
  });
  expect(at).toMatchObject({ equip: {}, goods: {}, items: 4 });
  await page.evaluate(() => {
    const g = (window as any).game;
    g.fight.w.time += 10;
    g.fight.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; o.f.input.attack = false; Object.assign(o.f, { x: 35 - i * 4, z: -35 }); }); // 봇이 먼저 줍거나 저희끼리 싸우지 못하게 띄워 세운다
  });
  await expect(page.locator('#dead')).toBeHidden({ timeout: 30_000 });
  // 봇이 주워 가면 그 봇을 가리키고, 그 봇이 쓰러지면 짐이 다시 나온다
  await expect(page.locator('#lost')).toContainText('내 짐');
  const shift = (by: number) => page.evaluate((by) => { (window as any).game.fight.drops().find((d: any) => d.id.startsWith('me')).x += by; }, by);
  await shift(20); // 짐이 부두 앞이면 줍기 안내가 먼저 나온다
  await page.evaluate(() => { const g = (window as any).game, d = g.docks()[0]; g.player.position.set(d.x, 0, d.z); });
  await expect(page.locator('#hint')).toContainText('지금 떠나면 떨어뜨린 짐을 잃어요', { timeout: 30_000 });
  await shift(-20);
  // 앞에서 쓰러진 봇이면 되살아날 때까지 다시 놓는다(쓰러진 봇은 줍지 못한다)
  await expect(async () => {
    await page.evaluate(({ x, z }) => { const b = (window as any).game.fight.bots()[1]; b.brain.next = 1e9; Object.assign(b.f, { x, z }); }, at);
    await expect(page.locator('#lost')).toContainText('내 짐 든', { timeout: 1000 });
  }).toPass({ timeout: 25_000 });
  await page.evaluate(() => {
    const f = (window as any).game.fight, up = f.update;
    // 되살아난 봇은 생각이 새로 켜지므로 늘 멈춰 두고 멀리 띄워 놓는다
    f.update = (dt: number, t: number) => {
      f.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; if (i !== 1) Object.assign(o.f, { x: 35 - i * 4, z: 35 }); });
      return up(dt, t);
    };
    Object.assign(f.bots()[1].f, { x: 0, z: 35 });
  });
  await shoot(page, 1, { from: 'me', dz: -8 }); // 내가 쓰러뜨려야 내 짐이라고 알려 준다
  const back = await page.waitForFunction(() => (window as any).game.fight.drops().find((d: any) => d.id.startsWith('me')), null, { timeout: 60_000 });
  await expect(page.locator('#hint')).toContainText('내 짐을 다시 주우세요');
  const spot = await back.evaluate((d: any) => ({ x: d.x, z: d.z }));
  await page.evaluate(({ x, z }) => { const g = (window as any).game; g.player.position.set(x, 0, z); }, spot);
  await expect(page.locator('#hint')).toContainText('E: 줍기');
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => {
    const f = (window as any).game.farm;
    return [Object.keys(f.equip).sort(), f.inventory.wheat];
  })).toEqual([['main', 'pants', 'sub', 'top'], 2]);
});

test('PvP: 화면 밖에서 맞으면 맞은 쪽을 붉게 가리킨다', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect.poll(() => page.evaluate(() => { const g = (window as any).game; return g.fight.me.x === g.player.position.x && g.fight.me.z === g.player.position.z; })).toBe(true);
  // 보는 쪽(위)을 0으로 오른쪽 90도, 뒤돌아 서면 180도
  for (const [side, deg] of [[[3, 0, 0], 90], [[0, -3, Math.PI], 180]] as const) {
    await page.evaluate((yaw) => {
      const g = (window as any).game;
      for (const o of g.fight.bots()) o.brain.next = 1e9, Object.assign(o.f, { x: 35, z: -35 });
      g.turn.yaw = yaw;
    }, side[2]);
    await shoot(page, 'me', { hp: 100, dx: side[0], dz: side[1] });
    await expect.poll(() => page.evaluate(() => {
      const el = document.getElementById('from')!, m = new DOMMatrix(getComputedStyle(el).transform);
      return el.hidden ? null : Math.round(Math.abs((Math.atan2(m.b, m.a) * 180) / Math.PI) / 10) * 10;
    }), { intervals: [50] }).toBe(deg);
  }
});

test('PvP: 둘레에 아무도 없으면 가까운 상대 쪽을 알려 주고, 봇은 몇 번을 쓰러져도 10초 뒤 일어난다', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect.poll(() => page.evaluate(() => { const g = (window as any).game; return g.fight.me.x === g.player.position.x && g.fight.me.z === g.player.position.z; })).toBe(true);
  const hold = () => page.evaluate(() => { for (const o of (window as any).game.fight.bots()) o.brain.next = 1e9, o.brain.state = 'idle', o.brain.wait = 1e9, Object.assign(o.f, { x: 35, z: -35, shield: 0 }); });
  await hold();
  await page.evaluate(() => ((window as any).game.fight.w.time += 5));
  await expect(page.locator('#lost')).toContainText('가까운 상대');
  for (let k = 0; k < 2; k++) {
    await hold();
    await page.evaluate(() => Object.assign((window as any).game.fight.bots()[0].f, { x: 0, z: 35 }));
    await shoot(page, 0);
    const wait = await page.evaluate(async () => {
      const b = (window as any).game.fight.bots()[0];
      while (b.f.alive) await new Promise(requestAnimationFrame);
      return b.wake - b.f.diedAt;
    });
    expect(Math.round(wait)).toBe(10);
    await page.evaluate(() => ((window as any).game.fight.w.time += 10));
    await expect.poll(() => page.evaluate(() => (window as any).game.fight.bots()[0].f.alive)).toBe(true);
  }
});

test('쓰러진 화면에서 로비나 내 섬으로 떠날 수 있고, 남은 대기 시간 동안은 결투장 배를 탈 수 없다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => { const g = (window as any).game; g.farm.equip = {}; g.go('easy'); });
  await shoot(page, 'me', { dz: -1.5 });
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => ((window as any).game.farm.pvp.until += 600)); // 느린 컴퓨터에서도 시간이 남아 있게
  await page.locator('#dead button', { hasText: '로비로' }).click();
  await expect(page.locator('#dead')).toBeHidden();
  const at = () => page.evaluate(() => { const g = (window as any).game, d = g.docks().find((d: any) => d.to === 'easy'); return d ? Math.hypot(g.player.position.x - d.x, g.player.position.z - d.z) : 99; });
  await expect.poll(at, { timeout: 60_000 }).toBeLessThan(0.1); // 로비의 이지 부두에 내린다
  await expect(page.locator('body')).not.toHaveClass(/sailing/, { timeout: 30_000 });
  await expect(page.locator('#hint')).toContainText('초 뒤');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#hint')).toContainText('초 뒤에 결투장에 들어갈 수 있어요');
  await expect(page.locator('body')).not.toHaveClass(/sailing/);
  // 시간이 지나면 다시 탈 수 있다
  await page.evaluate(() => ((window as any).game.farm.pvp.until = 0));
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).toHaveClass(/sailing/);
});

test('쓰러진 동안 H를 누르면 내 섬으로 돌아온다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => { const g = (window as any).game; g.farm.equip = {}; g.go('easy'); });
  await shoot(page, 'me', { dz: -1.5 });
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('KeyH');
  await expect(page.locator('body')).not.toHaveClass(/arena|away/);
  await expect(page.locator('body')).not.toHaveClass(/sailing/, { timeout: 60_000 });
  expect(await page.evaluate(() => (window as any).game.fight.me.alive)).toBe(true);
});

test('PC: 결투장에서도 P로 전체 화면을 켜고 끄고, Esc는 게임이 받아 설정을 열고, Tab으로 가방을 연다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    (window as any).locked = [];
    (navigator as any).keyboard.lock = async (k: string[]) => void (window as any).locked.push(...k);
  });
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  const full = () => page.evaluate(() => !!document.fullscreenElement);
  await expect(page.locator('#pack')).toHaveText('가방 Tab');
  await expect(page.locator('#full')).toHaveText('전체 화면 P');
  await page.keyboard.press('p');
  await expect.poll(full).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).locked)).toEqual(['Escape']); // Esc 한 번에 풀리지 않게
  await page.keyboard.press('Escape');
  await expect(page.locator('#shop')).toContainText('설정');
  expect(await full()).toBe(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(page.locator('#shop')).toContainText('내 장비');
  await page.keyboard.press('Tab');
  await page.keyboard.press('p');
  await expect.poll(full).toBe(false);
  await expect(page.locator('#full')).toBeVisible(); // 풀려도 단추로 다시 켤 수 있다
});

test('PC: 가방을 연 채로 걷고, 시점과 공격은 멈추고, 싸움은 이어지고, 바깥을 누르면 닫힌다', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  await page.evaluate(() => {
    const g = (window as any).game, f = g.fight;
    for (const o of f.bots()) { o.f.x = 30; o.f.z = -30; o.brain.next = 1e9; }
    Object.assign(f.me, { shield: 60 });
    g.player.position.set(0, 0, 25);
  });
  const now = () => page.evaluate(() => { const g = (window as any).game; return { z: g.player.position.z, yaw: g.turn.yaw, time: g.fight.me.shield, ammo: [...g.fight.me.ammo] }; });
  await page.keyboard.press('Tab');
  await expect(page.locator('#shop')).toContainText('내 장비');
  const was = await now();
  await page.keyboard.down('w');
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await now()).z).toBeLessThan(was.z - 1);
  await page.keyboard.up('w');
  await page.keyboard.up('ArrowRight');
  const is = await now();
  expect([is.yaw, is.ammo]).toEqual([was.yaw, was.ammo]);
  expect(is.time).toBeLessThan(was.time);
  // 가운데 조준점 쪽을 가리지 않는다
  expect((await page.locator('#shop').boundingBox())!.x).toBeGreaterThan(page.viewportSize()!.width / 2 + 40);
  await page.mouse.click(100, 300);
  await expect(page.locator('#shop')).toBeHidden();
  // 설정은 예전처럼 싸움을 멈춘다
  await page.keyboard.press('Escape');
  await expect(page.locator('#shop')).toContainText('설정');
  const stop = await now();
  await page.keyboard.down('w');
  await page.waitForTimeout(400);
  await page.keyboard.up('w');
  expect(await now()).toEqual(stop);
  await page.keyboard.press('Escape');
  // 쓰러지면 떠나기 단추가 보이게 가방이 닫힌다
  await page.keyboard.press('Tab');
  await expect(page.locator('#shop')).toContainText('내 장비');
  await page.evaluate(() => ((window as any).game.fight.me.alive = false));
  await expect(page.locator('#shop')).toBeHidden();
});
