import { devices, expect, test } from '@playwright/test';

test.describe('핸드폰', () => {
  const { defaultBrowserType, ...pixel } = devices['Pixel 7 landscape'];
  test.use(pixel);

  test('세로로 들면 안내 없이 화면을 가로로 돌려 보여 주고, 조이스틱도 돌린 방향대로', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 839 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass('turn');
    const canvas = await page.evaluate(() => [document.querySelector('canvas')!.clientWidth, document.querySelector('canvas')!.clientHeight]);
    expect(canvas).toEqual([839, 412]); // 게임 화면은 가로로 길다
    // 돌린 화면에선 조이스틱이 오른쪽 아래가 아니라 왼쪽 아래(화면 기준)에 있다. 화면 오른쪽으로 끌면 = 돌린 화면의 위쪽 → 앞으로 이동
    const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
    const pad = (await page.locator('#pad').boundingBox())!;
    const [cx, cy] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + pad.width / 2, cy);
    await expect.poll(z).toBeLessThan(-0.5);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true); // 첫 터치에 전체 화면
    await page.evaluate(() => document.exitFullscreen());
    await page.setViewportSize({ width: 839, height: 412 }); // 실제로 돌리면 원래대로
    await expect(page.locator('html')).not.toHaveClass('turn');
  });

  test('조이스틱을 살짝만 밀고 앞뒤로 뒤집으며 걸어도 두 발이 몸 밑에 있고 몸이 꺼지지 않는다', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => {
      // 장면마다 두 발목이 모두 가는 쪽의 뒤에 남아 있는 시간과 엉덩이 높이를 잰다
      const g = (window as any).game, V = g.player.position.constructor, seen = ((window as any).seen = { left: 0, low: 9, went: 0 });
      let [x, z, t, left] = [g.player.position.x, g.player.position.z, performance.now(), 0];
      const look = () => {
        const p = g.player.position, [dx, dz, now] = [p.x - x, p.z - z, performance.now()], far = Math.hypot(dx, dz), dt = Math.min(0.1, (now - t) / 1000), legs: any[] = [];
        g.player.updateWorldMatrix(true, true);
        g.player.traverse((o: any) => o.rotation.order === 'YZX' && legs.push(o));
        const ends = legs.map((hip) => [hip, hip.children[0].children[0]].map((o) => o.getWorldPosition(new V())));
        left = far > 0.2 * dt && ends.every(([a, b]) => ((b.x - a.x) * dx + (b.z - a.z) * dz) / far < -0.1) ? left + dt : 0;
        Object.assign(seen, { left: Math.max(seen.left, left), low: Math.min(seen.low, ...ends.map(([a]) => a.y)), went: seen.went + far });
        [x, z, t] = [p.x, p.z, now];
        requestAnimationFrame(look);
      };
      look();
    });
    const pad = (await page.locator('#pad').boundingBox())!, [cx, cy, r] = [pad.x + pad.width / 2, pad.y + pad.height / 2, pad.width / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (const push of [0.85, 0.6, 0.85, 0.4]) for (const way of [-1, 1]) {
      await page.mouse.move(cx + 0.2 * push * r, cy + way * push * r);
      await page.waitForTimeout(1000);
    }
    await page.mouse.up();
    const seen = await page.evaluate(() => (window as any).seen);
    expect(seen.went).toBeGreaterThan(2); // 정말 걸었다
    expect(seen.left).toBeLessThan(0.5); // 전에는 걷는 내내 끌려왔다
    expect(seen.low).toBeGreaterThan(0.4); // 엉덩이는 서 있을 때 0.5m
  });

  test('아이폰에서 빠르게 이어 누르거나 벌려도 페이지가 커지지 않고, 이어 누른 단추는 모두 눌린다', async ({ page }) => {
    await page.addInitScript(() => ((window as any).ongesturestart = null)); // 아이폰에만 있는 것
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => {
      const ends = ((window as any).ends = [] as boolean[]);
      addEventListener('touchend', (e) => ends.push(e.defaultPrevented));
      addEventListener('touchstart', (e) => ((window as any).began = e.defaultPrevented));
    });
    // 결투장에서 쏘기를 이어 누르듯 같은 자리를 빠르게 누른다
    for (const at of ['#buttons [data-code=KeyF]', '#pad', 'canvas']) {
      const [fast, before] = await page.evaluate(async (at) => {
        const el = document.querySelector(at)!, ends = (window as any).ends as boolean[], from = ends.length;
        const touch = (type: string) => { const t = new Touch({ identifier: 1, target: el, clientX: 400, clientY: 200 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [t] })); };
        await new Promise((r) => setTimeout(r, 700));
        for (let i = 0; i < 4; i++) touch('touchstart'), touch('touchend');
        return [ends.slice(from + 1), ends[from]];
      }, at);
      expect(before).toBe(false);
      expect(fast).toEqual([true, true, true]);
      expect(await page.evaluate(() => (window as any).began)).toBe(true); // 대는 순간부터 막는다
    }
    expect(await page.evaluate(() => { const e = new Event('gesturestart', { bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; })).toBe(true);
    // 창 안의 단추를 빠르게 네 번 누르면 네 번 다 듣는다
    await page.locator('#set').tap();
    const row = page.locator('#shop .row', { hasText: '시점 빠르기' }), plus = row.getByRole('button', { name: '+' });
    await expect(plus).toBeVisible();
    await page.waitForTimeout(700);
    await plus.evaluate((b) => b.scrollIntoView({ block: 'center' }));
    const box = (await plus.boundingBox())!;
    for (let i = 0; i < 4; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(row).toContainText('104%');
    // 그래도 커지면 스스로 되돌아온다
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.6 });
    await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBe(1);
  });

  test('아이폰처럼 마우스 고정·전체 화면·진동이 없어도 모든 창이 열리고 게임이 이어진다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const none: [object, string[]][] = [
        [Document.prototype, ['exitPointerLock', 'pointerLockElement', 'exitFullscreen', 'fullscreenElement']],
        [Element.prototype, ['requestPointerLock', 'requestFullscreen', 'webkitRequestFullscreen']],
        [Navigator.prototype, ['vibrate', 'keyboard']], [ScreenOrientation.prototype, ['lock']],
      ];
      for (const [o, names] of none) for (const n of names) delete (o as any)[n];
    });
    await page.setViewportSize({ width: 393, height: 700 });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    const shop = page.locator('#shop'), close = shop.locator('header button').last();
    for (const id of ['set', 'log', 'pack']) {
      await page.locator(`#${id}`).tap();
      await expect(close).toBeVisible();
      expect((await shop.boundingBox())!.width).toBeGreaterThan(100); // 돌린 화면이라 가로가 창의 높이다
      await page.waitForTimeout(500); // 창을 연 터치가 닫기까지 누르지 않게
      await close.tap();
      await expect(shop).toBeHidden();
    }
    // 걸어가서 여는 상점과 배도 된다
    await page.evaluate(() => { const g = (window as any).game, d = g.explorer(); g.player.position.set(d.x, 0, d.z); });
    await expect(page.locator('#hint')).toContainText('탐험선');
    await page.locator('#buttons [data-code=KeyE]').tap();
    await expect(close).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('쿠키를 막아 저장소를 못 쓰는 브라우저에서도 타이틀을 지나 게임이 열린다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('막힘', 'SecurityError'); } });
    });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#title').tap();
    await expect(page.locator('#title')).toHaveClass('go');
    expect(errors).toEqual([]);
  });

  test('아이폰 사파리 크기(660x393)에서 은행·대장간·인챈트 단추가 잘리지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 660, height: 393 });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => {
      const g = (window as any).game, slots = [null, null, null];
      Object.assign(g.farm, { money: 123456789, bank: 98765432, items: [{ id: 'a', kind: 'rifle', tier: 3, slots }, { id: 'b', kind: 'sniper', tier: 3, slots }], equip: { main: 'a' } });
      g.go('lobby');
    });
    const shop = page.locator('#shop');
    const clipped = () => shop.evaluate((s) => [...s.querySelectorAll('button,.charms i')].filter((x) => {
      const box = (x.closest('section') ?? s).getBoundingClientRect(), r = x.getBoundingClientRect();
      return r.right > box.right + 1 || r.left < box.left - 1 || x.scrollWidth > x.clientWidth + 1;
    }).map((x) => x.textContent));
    for (const id of ['bank', 'smith']) {
      await page.evaluate((id) => { const g = (window as any).game, d = g.doors().find((d: any) => d.id === id); g.player.position.set(d.x, 0, d.z); }, id);
      await expect(page.locator('#hint')).toContainText(id === 'bank' ? '은행' : '대장간');
      await page.keyboard.press('KeyE');
      await expect(shop).toBeVisible();
      expect(await clipped()).toEqual([]);
      if (id === 'bank') await page.keyboard.press('KeyE');
    }
    await shop.locator('button', { hasText: '인챈트' }).first().tap();
    await expect(shop.locator('header')).toContainText('인챈트');
    expect(await clipped()).toEqual([]);
    // 작은 화면에서 쓰러짐 안내와 처치 기록이 겹치지 않는다
    expect(await page.evaluate(() => {
      document.getElementById('dead')!.hidden = false;
      return getComputedStyle(document.getElementById('feed')!).display;
    })).toBe('none');
  });

  test('조이스틱을 민 채로 창이 열려도 캐릭터와 시점이 멀쩡하다(화면이 검어지지 않는다)', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    const pad = (await page.locator('#pad').boundingBox())!, [cx, cy] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
    await page.evaluate(() => { const g = (window as any).game, d = g.explorer(); g.player.position.set(d.x, 0, d.z); });
    await expect(page.locator('#hint')).toContainText('탐험선');
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.keyboard.press('KeyE'); // 다른 손가락으로 E를 누른 것과 같다
    await expect(page.locator('#shop')).toBeVisible();
    for (let i = 0; i < 5; i++) await page.mouse.move(cx + i, cy - 20);
    await page.waitForTimeout(500);
    const at = await page.evaluate(() => { const g = (window as any).game; return [...g.player.position.toArray(), ...g.camera.position.toArray()]; });
    expect(at.every(Number.isFinite)).toBe(true);
    await page.mouse.up();
    await page.keyboard.press('KeyE');
    await expect(page.locator('#hint')).toContainText('탐험선'); // 창을 닫으면 그 자리 그대로
  });

  test('조이스틱으로 걷고 화면 버튼으로 씨앗 고르기·상점 열기', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('#cdRoll')).toHaveText('구르기'); // 핸드폰에는 키 이름(Shift)을 적지 않는다
    await expect(page.locator('#pad')).toBeVisible();
    const z = () => page.evaluate(() => (window as any).game.player.position.z as number);

    // 조이스틱 가운데를 누르고 위로 끌기 → 앞(위쪽)으로 이동
    const pad = (await page.locator('#pad').boundingBox())!;
    const [cx, cy] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - pad.height / 2);
    await expect.poll(() => page.evaluate(() => (window as any).game.fight.me.input.pace)).toBe(1); // 끝까지 밀면 달린다
    await expect.poll(z).toBeLessThan(-0.5);
    // 왼쪽 위 가판대까지
    await page.mouse.move(cx - pad.width / 2, cy - pad.height / 2);
    await expect(page.locator('#status')).toContainText('E: 상점');
    await page.mouse.up();
    await page.waitForTimeout(500); // 0.1초에 걸쳐 느려지며 선다
    const stopped = await z();
    await page.waitForTimeout(300);
    expect(await z()).toBe(stopped); // 손을 떼면 멈춘다

    // 버튼만 보고도 무엇인지 안다: 씨앗은 그림과 개수, E는 지금 할 일, 할 수 없는 것은 흐리게
    const key = (code: string) => page.locator(`#buttons [data-code="${code}"]`);
    await expect(key('Digit3').locator('svg > *').first()).toBeAttached();
    await expect(key('Digit3')).toHaveText('0');
    await expect(key('KeyE')).toHaveText('E상점');
    await expect(key('KeyR')).toHaveClass(/dim/);
    await key('Digit3').tap();
    await expect(key('Digit3')).toHaveClass(/on/);
    await expect(page.locator('#status')).toContainText('씨앗 호박');
    await page.locator('button[data-code="KeyE"]').tap();
    await expect(page.locator('#shop')).toBeVisible();
    await expect(page.locator('#pad')).toBeHidden(); // 조작 버튼이 상점을 가리지 않는다
    await page.locator('#shop').getByRole('button', { name: '닫기' }).tap();
    await expect(page.locator('#pad')).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const turned of [false, true]) test(`상점의 모든 물건을 살 수 있다 (${turned ? '세로로 들었을 때' : '가로'})`, async ({ page }) => {
    test.setTimeout(120_000); // 느린 검사 서버에서도 끝나게
    await page.setViewportSize(turned ? { width: 360, height: 740 } : { width: 740, height: 320 });
    await page.addInitScript(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: {
      money: 1_000_000, rod: 0, land: 0, seeds: {},
      inventory: { wheat: 1, carrot: 1, pumpkin: 1, minnow: 1, carp: 1, bass: 1, salmon: 1, goldfish: 1 },
      tiles: Array.from({ length: 9 }, () => null),
    } })));
    await page.goto('/?q=min');
    await page.evaluate(() => (window as any).game.player.position.set(-1.6, 0, -1.6));
    await expect(page.locator('#status')).toContainText('E: 상점');
    await page.locator('button[data-code="KeyE"]').tap();
    const shop = page.locator('#shop');
    await expect(shop).toContainText('1,000,000원'); // 상점을 여는 터치로 물건이 사지지 않는다
    for (const name of ['밀 씨앗', '당근 씨앗', '호박 씨앗']) await shop.getByRole('button', { name: `${name} 1개` }).tap();
    for (const name of ['낚싯대 2단계', '땅 넓히기 1단계']) await shop.locator('.row', { hasText: name }).getByRole('button').tap();
    const shard = shop.locator('.row', { hasText: '인챈트 조각' });
    await shard.getByRole('button', { name: '500,000원' }).tap();
    await expect(shard).toContainText('내 조각 1개');
    await expect(shard.getByRole('button', { name: '600,000원' })).toBeDisabled();
    for (const name of ['밀 1개 고르기', /^밀 1개 팔기/, '황금물고기 1개 고르기', /^황금물고기 1개 팔기/]) await shop.getByRole('button', { name }).tap();
    const farm = await page.evaluate(() => (window as any).game.farm);
    expect(farm.seeds).toEqual({ wheat: 1, carrot: 1, pumpkin: 1 });
    expect([farm.rod, farm.land, farm.inventory.wheat, farm.inventory.goldfish, farm.inventory.shard]).toEqual([1, 1, 0, 0, 1]);
  });

  test('손가락으로 톡 누르면 전체 화면이 되고, 설정에서 끄고 켤 수 있다', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    const full = () => page.evaluate(() => !!document.fullscreenElement);
    await page.touchscreen.tap(400, 150);
    await expect.poll(full).toBe(true);
    await expect(page.locator('#full')).toBeHidden();
    await page.locator('#set').tap();
    const row = page.locator('#shop .row', { hasText: '전체 화면' });
    await row.getByRole('button', { name: '끄기' }).tap();
    await expect.poll(full).toBe(false);
    await row.getByRole('button', { name: '켜기' }).tap();
    await expect.poll(full).toBe(true);
    await expect(row).toContainText('끄기');
    // 설정의 모든 단추를 눌러 볼 수 있다
    for (const b of await page.locator('#shop button:enabled').all()) await b.tap({ trial: true });
  });

  test('홈 화면에 설치한 앱에서 메뉴바가 나와 화면이 줄어도 게임은 작아지지 않고, 오래 남아 있으면 맞춘다', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes('display-mode') ? { matches: true } as MediaQueryList : real(q));
    });
    await page.setViewportSize({ width: 832, height: 384 });
    const phone = await page.context().newCDPSession(page);
    await phone.send('Emulation.setSafeAreaInsetsOverride' as any, { insets: { left: 34 } } as any); // 왼쪽 카메라 구멍
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    expect(await page.evaluate(() => Math.round(document.querySelector('#hud')!.getBoundingClientRect().left))).toBe(50);
    const size = () => page.evaluate(() => { const c = document.querySelector('canvas')!, r = document.querySelector('#money')!.getBoundingClientRect(); return [c.clientWidth, c.clientHeight, Math.round(r.right), Math.round(innerHeight - r.top)]; });
    const before = await size();
    expect(before.slice(0, 2)).toEqual([832, 384]);
    await page.setViewportSize({ width: 770, height: 354 }); // 위 상태 표시줄 30, 오른쪽 메뉴바 62
    await page.waitForTimeout(500);
    expect(await size()).toEqual(before); // 화면 맨 아래에서 잰 위치까지 그대로
    await page.setViewportSize({ width: 832, height: 384 });
    await expect(page.locator('html')).not.toHaveClass(/keep/);
    expect(await size()).toEqual(before);
    await page.setViewportSize({ width: 770, height: 354 });
    await expect.poll(async () => (await size()).slice(0, 2), { timeout: 30_000 }).toEqual([770, 354]);
  });

  test('홈 화면 앱은 터치하면 전체 화면을 한 번 더 요청하고, 뒤로 가기로 풀리면 열린 창을 닫는다', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes('display-mode') ? { matches: true } as MediaQueryList : real(q));
    });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.touchscreen.tap(400, 150);
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await page.locator('#log').tap();
    await expect(page.locator('#shop')).toBeVisible();
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.locator('#shop')).toBeHidden();
  });

  test('입질이 오면 진동하고, 설정에서 끄면 진동하지 않는다', async ({ page }) => {
    await page.addInitScript(() => { (window as any).buzzes = 0; navigator.vibrate = () => { (window as any).buzzes++; return true; }; });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    const bite = async () => {
      await page.evaluate(() => (window as any).game.player.position.set(0, 0, 2.45));
      await expect.poll(async () => { await page.keyboard.press('KeyF'); return page.evaluate(() => !!(window as any).game.fishing()); }).toBe(true);
      await page.evaluate(() => { (window as any).game.fishing().wait = 0.01; });
      await expect.poll(() => page.evaluate(() => 'pos' in ((window as any).game.fishing() ?? {}))).toBe(true);
      return page.evaluate(() => (window as any).buzzes as number);
    };
    expect(await bite()).toBe(1);
    await page.reload();
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#set').tap();
    await page.locator('#shop .row', { hasText: '진동' }).getByRole('button').tap();
    await page.getByRole('button', { name: '닫기' }).tap();
    expect(await bite()).toBe(0);
  });

  test('빈 화면에서 두 손가락을 벌리면 가까이, 오므리면 멀리 본다', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    const cdp = await page.context().newCDPSession(page), { width: w, height: h } = page.viewportSize()!;
    const spread = async (from: number, to: number) => {
      const at = (d: number) => [-1, 1].map((k, id) => ({ x: w / 2 + k * d, y: h * 0.35, id }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
      for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 5) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return page.evaluate(() => ({ ...(window as any).game.turn }));
    };
    const before = await page.evaluate(() => ({ ...(window as any).game.turn }));
    const near = await spread(60, 75);
    expect(near.zoom).toBeLessThan(before.zoom - 0.05);
    expect(near.yaw).toBeCloseTo(before.yaw, 5); // 거리를 바꾸는 동안 시점은 돌지 않는다
    const far = await spread(100, 60);
    expect(far.zoom).toBeGreaterThan(near.zoom + 0.1);
    expect((await spread(w * 0.35, w * 0.3)).zoom).toBeCloseTo(far.zoom, 5); // 양손 엄지가 따로 누른 것은 거리 조절이 아니다
  });

  test('결투장: 버튼 사이 빈틈이나 버튼에서 끌어도, 왼손이 화면에 닿아 있어도 시점이 돈다', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.evaluate(() => {
      const g = (window as any).game;
      g.go('easy');
      for (const b of g.fight.bots()) Object.assign(b.f, { x: 35, z: -35 }), (b.brain.next = 1e9);
    });
    const cdp = await page.context().newCDPSession(page), send = (type: string, touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints });
    const yaw = () => page.evaluate(() => (window as any).game.turn.yaw as number);
    // 왼쪽으로 60만큼 끌어 시점이 도는지 본다. rest: 이미 화면에 닿아 있는 손가락
    const turns = async (at: { x: number; y: number }, rest: { x: number; y: number; id: number }[] = []) => {
      const before = await yaw();
      if (rest.length) await send('touchStart', rest);
      await send('touchStart', [...rest, { ...at, id: 9 }]);
      for (let k = 1; k <= 6; k++) await send('touchMove', [...rest, { x: at.x - 10 * k, y: at.y, id: 9 }]);
      await expect.poll(async () => (await yaw()) - before).toBeGreaterThan(0.1);
      await send('touchEnd', []);
    };
    const box = async (code: string) => (await page.locator(`#buttons [data-code=${code}]`).last().boundingBox())!;
    const [aim, roll, money] = [await box('Aim'), await box('ShiftLeft'), (await page.locator('#money').boundingBox())!];
    await turns({ x: aim.x + aim.width + 4, y: aim.y + aim.height / 2 }); // 조준과 쏘기 사이
    await turns({ x: roll.x + roll.width / 2, y: aim.y + aim.height / 2 }); // 구르기 위 빈자리
    await turns({ x: money.x + money.width / 2, y: money.y + money.height / 2 }); // 돈 표시
    for (const code of ['Space', 'ShiftLeft', 'Aim', 'Reload', 'Attack']) {
      const b = await box(code);
      await turns({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    }
    await turns({ x: 500, y: 100 }, [{ x: 200, y: 180, id: 1 }]); // 조이스틱을 빗나간 왼손 엄지
    await turns({ x: 700, y: 100 }, [{ x: 20, y: 130, id: 1 }]);
  });

  test('뒤로 가기는 열린 창만 닫고, 창이 없으면 한 번 더 눌러야 나간다', async ({ page }) => {
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#log').tap();
    await expect(page.locator('#shop')).toBeVisible();
    await page.evaluate(() => history.back());
    await expect(page.locator('#shop')).toBeHidden();
    await page.locator('#buttons [data-code="Digit2"]:not(.arm)').tap();
    await page.evaluate(() => history.back());
    await expect(page.locator('#hint')).toContainText('한 번 더 누르면');
    expect(await page.evaluate(() => (window as any).game.ready())).toBeTruthy(); // 게임은 그대로 켜져 있다
  });

  test('아이폰: 전체 화면 기능이 없으면 홈 화면에 추가하라고 알려 주고, 손가락을 뗄 때 소리가 켜진다', async ({ page }) => {
    await page.addInitScript(() => {
      delete (Element.prototype as any).requestFullscreen;
      delete (Element.prototype as any).webkitRequestFullscreen;
      // 아이폰처럼 손가락을 뗄 때 부른 resume만 듣는다
      (window as any).AudioContext = class extends AudioContext {
        on = false;
        get state(): any { return this.on ? 'running' : 'suspended'; }
        async resume() { if (['pointerup', 'touchend'].includes(window.event?.type ?? '')) (window as any).heard = this.on = true; }
      };
    });
    await page.goto('/?q=min');
    await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
    await page.locator('#full').tap();
    await expect(page.locator('#hint')).toContainText('홈 화면에 추가');
    expect(await page.evaluate(() => (window as any).heard)).toBe(true);
  });

  test('앱 안 브라우저처럼 전체 화면이 가짜로 켜지면 끄고 크롬에서 열라고 알려 준다', async ({ page }) => {
    // 주소창이 남아 화면보다 창이 작은 상황을 흉내 낸다
    await page.addInitScript(() => Object.defineProperty(screen, 'width', { get: () => 2000 }));
    await page.goto('/');
    await page.touchscreen.tap(400, 150);
    await expect(page.locator('#status')).toContainText('크롬에서 열어 주세요');
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await expect(page.locator('#full')).toHaveText('전체 화면');
  });
});

test('PC 화면에서는 터치 버튼이 안 보인다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#set')).toBeVisible();
  await expect(page.locator('#pad')).toBeHidden();
  await page.setViewportSize({ width: 500, height: 900 }); // PC에선 창이 세로로 길어도 돌리지 않는다
  await expect(page.locator('html')).not.toHaveClass('turn');
});
