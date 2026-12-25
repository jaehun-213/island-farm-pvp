import { expect, test, type Page } from '@playwright/test';

// 검·갑옷을 입은 채로 시작한다
const start = async (page: Page, weapon = 'sword') => {
  await page.addInitScript((weapon) => {
    if (localStorage.getItem('island-farm')) return;
    const gear = (id: string, kind: string) => ({ id, kind, tier: 1, slots: [null, null, null] });
    const farm = { money: 500, rod: 0, land: 0, seeds: {}, inventory: {}, tiles: Array(9).fill(null), bank: 0, items: [gear('w', weapon), gear('a', 'armor')], equip: { weapon: 'w', armor: 'a' } };
    localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm }));
  }, weapon);
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
};
// 봇 하나를 내 앞에 세워 두고(움직이지 않게) 체력을 hp로 맞춘다
const pin = (page: Page, hp: number) => page.evaluate((hp) => {
  const g = (window as any).game, f = g.fight, b = f.bots()[0];
  b.f.x = f.me.x; b.f.z = f.me.z - 1.2; b.f.hp = hp; b.f.spawnedAt = -100; b.brain.next = 1e9; b.brain.state = 'idle';
  for (const o of f.bots().slice(1)) { o.f.x = 30; o.f.z = -30; o.brain.next = 1e9; }
  f.w.arrows.length = 0; // 날아가던 화살이 세워 둔 봇을 먼저 쓰러뜨리면 보상이 없다
  g.turn.yaw = 0;
  return b.f.name as string;
}, hp);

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
    // 전투 버튼이 가장 작은 가로 화면 안에 다 들어온다
    for (const code of ['Space', 'ShiftLeft', 'KeyQ', 'Attack', 'KeyE']) {
      const box = (await page.locator(`#buttons [data-code=${code}]`).boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(320);
      expect(box.x + box.width).toBeLessThanOrEqual(568);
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
  await page.evaluate(() => {
    const f = (window as any).game.fight, b = f.bots().find((x: any) => x.f.weapon !== 'bow') ?? f.bots()[0];
    f.me.hp = 1;
    Object.assign(b.f, { x: f.me.x, z: f.me.z - 1, weapon: 'sword', attack: 30 });
  });
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#dead')).toContainText('10초');
  // 기다리는 동안 화면은 나를 쓰러뜨린 상대를 따라가고, 무엇에 졌는지 알려 준다
  await expect(page.locator('#downBy')).toContainText('(검');
  await expect(page.locator('#goal')).toContainText('쓰러짐 1'); // 왼쪽 위에 이번 결투 성적
  await expect(page.locator('#tip')).toContainText('맨손은 약하다'); // 맨손이면 무기부터 사라고 한다
  const camTo = (who: string) => page.evaluate((who) => {
    const g = (window as any).game, f = who === 'me' ? g.fight.me : g.fight.bots().find((x: any) => x.f.weapon === 'sword' && x.f.attack === 30).f;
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

test('PC 활: 오른쪽 버튼으로 조준하면 십자선이 뜨고, 십자선 위의 봇을 맞힌다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page, 'bow');
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect(page.locator('#cdGuard')).toBeHidden(); // 활은 막지 못한다
  await page.locator('canvas').click();
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  // 창 없는 브라우저의 page.mouse는 누를 때마다 시점을 크게 튀게 한다. 움직임 없는 이벤트로 누르고 뗀다
  const mouse = (type: string, button: number) => page.evaluate(([type, button]) => { dispatchEvent(new MouseEvent(type as string, { button: button as number })); }, [type, button]);
  await mouse('mousedown', 2);
  await expect(page.locator('#cross')).toBeVisible();
  // 십자선이 가리키는 곳(카메라 가운데 줄 10m 앞)에 봇을 세워 둔다
  const pinAhead = () => page.evaluate(() => {
    const g = (window as any).game, f = g.fight, b = f.bots()[0], c = g.camera.position, d = g.camera.getWorldDirection(c.clone());
    b.f.x = c.x + d.x * 10; b.f.z = c.z + d.z * 10; b.brain.next = 1e9; b.brain.state = 'idle';
    for (const o of f.bots().slice(1)) { o.f.x = 30; o.f.z = -30; o.brain.next = 1e9; } // 다른 봇이 나를 쓰러뜨려 활시위가 풀리지 않게 멀리 둔다
    return b.f.hp;
  });
  // 누르고 있으면 당기고, 떼면 쏜다
  await expect.poll(async () => {
    await mouse('mousedown', 0);
    await expect.poll(async () => (await pinAhead(), page.evaluate(() => (window as any).game.fight.me.draw)), { timeout: 60_000 }).toBeGreaterThan(0.5);
    await expect(page.locator('#pull')).toBeVisible();
    await mouse('mouseup', 0);
    await page.waitForTimeout(700);
    return pinAhead();
  }, { timeout: 150_000 }).toBeLessThan(100);
  await mouse('mouseup', 2);
  await expect(page.locator('#cross')).toBeHidden();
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

test('노멀: 쓰러지면 입은 장비와 가방을 그 자리에 떨어뜨리고, 돌아가 E로 주우면 다시 입는다', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  await page.evaluate(() => {
    const g = (window as any).game;
    g.farm.inventory = { wheat: 2 };
    g.go('normal');
  });
  await page.evaluate(() => {
    const f = (window as any).game.fight, b = f.bots()[0];
    // 봇이 짐을 바로 줍지 못하게 멀리 멈춰 세우고, 날아온 화살에 쓰러지게 한다
    f.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; Object.assign(o.f, { x: 35 - i * 4, z: -35 }); });
    f.me.hp = 1;
    f.w.arrows.push({ x: f.me.x, y: 1, z: f.me.z, vx: 1, vy: 0, vz: 0, owner: b.f.id, life: 1, stuck: 0, power: 1 });
  });
  await expect(page.locator('#dead')).toBeVisible({ timeout: 60_000 });
  const at = await page.evaluate(() => {
    const g = (window as any).game, d = g.fight.drops()[0];
    return { equip: g.farm.equip, goods: g.farm.inventory, items: d.loot.items.length, x: d.x, z: d.z };
  });
  expect(at).toMatchObject({ equip: {}, goods: {}, items: 2 });
  await page.evaluate(() => {
    const g = (window as any).game;
    g.fight.w.time += 10;
    g.fight.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; o.f.input.attack = false; Object.assign(o.f, { x: 35 - i * 4, z: -35 }); }); // 봇이 먼저 줍거나 저희끼리 싸우지 못하게 띄워 세운다
  });
  await expect(page.locator('#dead')).toBeHidden({ timeout: 30_000 });
  // 봇이 주워 가면 그 봇을 가리키고, 그 봇이 쓰러지면 짐이 다시 나온다
  await expect(page.locator('#lost')).toContainText('내 짐');
  const shift = (by: number) => page.evaluate((by) => { (window as any).game.fight.drops()[0].x += by; }, by);
  await shift(20); // 짐이 부두 앞이면 줍기 안내가 먼저 나온다
  await page.evaluate(() => { const g = (window as any).game, d = g.docks()[0]; g.player.position.set(d.x, 0, d.z); });
  await expect(page.locator('#hint')).toContainText('지금 떠나면 떨어뜨린 짐을 잃어요', { timeout: 30_000 });
  await shift(-20);
  await page.evaluate(({ x, z }) => { const f = (window as any).game.fight; Object.assign(f.bots()[1].f, { x, z }); }, at);
  await expect(page.locator('#lost')).toContainText('내 짐 든');
  await page.evaluate(() => {
    const f = (window as any).game.fight, b = f.bots()[1], up = f.update;
    // 되살아난 봇은 생각이 새로 켜지므로 늘 멈춰 두고 멀리 띄워 놓는다. 주워 간 봇은 화살 한 발로 쓰러뜨린다
    f.update = (dt: number, t: number) => {
      f.bots().forEach((o: any, i: number) => { o.brain.next = 1e9; if (o !== b) Object.assign(o.f, { x: 35 - i * 4, z: 35 }); });
      if (b.f.alive && !f.drops().some((d: any) => d.id.startsWith('me'))) {
        Object.assign(b.f, { hp: 1, x: 0, z: 35 });
        f.w.arrows.push({ x: 0, y: 1, z: 35, vx: 1, vy: 0, vz: 0, owner: 'me', life: 1, stuck: 0, power: 1 });
      }
      return up(dt, t);
    };
  });
  const back = await page.waitForFunction(() => (window as any).game.fight.drops().find((d: any) => d.id.startsWith('me')), null, { timeout: 60_000 });
  await expect(page.locator('#hint')).toContainText('내 짐을 다시 주우세요');
  const spot = await back.evaluate((d: any) => ({ x: d.x, z: d.z }));
  await page.evaluate(({ x, z }) => { const g = (window as any).game; g.player.position.set(x, 0, z); }, spot);
  await expect(page.locator('#hint')).toContainText('E: 줍기');
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => {
    const f = (window as any).game.farm;
    return [Object.keys(f.equip).sort(), f.inventory.wheat];
  })).toEqual([['armor', 'weapon'], 2]);
});

test('PvP: 맞기 직전에 Q로 쳐내면 다치지 않고 "쳐냈다!"와 반격 기회가 뜬다', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  await pin(page, 100);
  // 봇이 휘두르기 시작하는 바로 그 프레임에 Q를 누른다
  await page.evaluate(() => {
    const f = (window as any).game.fight, b = f.bots()[0], up = f.update;
    Object.assign(b.f, { weapon: 'sword', cool: 0, face: 0 });
    let seen = -1;
    // 봇이 제자리에서 나를 보고 계속 휘두르게 한다(두뇌가 정한 값은 무시)
    for (const [k, v] of Object.entries({ attack: true, face: 0, mx: 0, mz: 0, roll: false, guard: false })) Object.defineProperty(b.f.input, k, { get: () => v, set() {} });
    f.update = (dt: number, t: number) => up(Math.min(dt, 0.05), t);
    const watch = () => {
      if (b.f.swing >= 0 && seen !== b.f.swings) (seen = b.f.swings), dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
      if (f.me.crit > 0) (window as any).countered = true;
      requestAnimationFrame(watch);
    };
    watch();
  });
  await expect(page.locator('.dmg.word').first()).toHaveText('쳐냈다!', { timeout: 30_000 });
  expect(await page.evaluate(() => (window as any).countered)).toBe(true);
});

test('PvP: 화면 밖에서 맞으면 맞은 쪽을 붉게 가리킨다', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect.poll(() => page.evaluate(() => { const g = (window as any).game; return g.fight.me.x === g.player.position.x && g.fight.me.z === g.player.position.z; })).toBe(true);
  // 보는 쪽(위)을 0으로 오른쪽 90도, 뒤돌아 서면 180도
  for (const [side, deg] of [[[8, 0, 0], 90], [[0, -8, Math.PI], 180]] as const) {
    await page.evaluate(([x, z, yaw]) => {
      const g = (window as any).game, f = g.fight, b = f.bots()[0].f;
      for (const o of f.bots()) o.brain.next = 1e9, Object.assign(o.f, { x: 35, z: -35 });
      g.turn.yaw = yaw;
      f.me.hp = 100;
      Object.assign(b, { x: f.me.x + x, z: f.me.z + z });
      f.w.arrows.push({ x: f.me.x, y: 1, z: f.me.z, vx: -1, vy: 0, vz: 0, owner: b.id, life: 1, stuck: 0, power: 0.1 });
    }, side);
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
    const wait = await page.evaluate(async () => {
      const f = (window as any).game.fight, b = f.bots()[0];
      Object.assign(b.f, { x: 0, z: 35, hp: 1 });
      f.w.arrows.push({ x: 0, y: 1, z: 35, vx: 1, vy: 0, vz: 0, owner: 'me', life: 1, stuck: 0, power: 1 });
      while (b.f.alive) await new Promise(requestAnimationFrame);
      return b.wake - b.f.diedAt;
    });
    expect(Math.round(wait)).toBe(10);
    await page.evaluate(() => ((window as any).game.fight.w.time += 10));
    await expect.poll(() => page.evaluate(() => (window as any).game.fight.bots()[0].f.alive)).toBe(true);
  }
});
