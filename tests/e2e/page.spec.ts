import { expect, test } from '@playwright/test';
import sounds from '../../data/sounds.json' with { type: 'json' };

test('화질을 바꾸는 순간에도 빈 화면이 나오지 않는다', async ({ page }) => {
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  // 누른 바로 그 순간의 그림을 작게 옮겨, 칠해진 화소가 있는지 본다
  await page.keyboard.press('Escape');
  const filled = (n: number) => page.evaluate((n) => {
    document.querySelectorAll<HTMLElement>('#shop .row button')[n].click(); // 그래픽 − +
    const c = Object.assign(document.createElement('canvas'), { width: 16, height: 9 }), g = c.getContext('2d')!;
    g.drawImage(document.querySelector('canvas')!, 0, 0, 16, 9);
    return g.getImageData(0, 0, 16, 9).data.filter((v, i) => i % 4 === 3 && v > 200).length;
  }, n);
  for (const n of [1, 1, 1, 0]) expect(await filled(n)).toBe(16 * 9);
});

test('섬 장면이 뜨고 W를 누르면 캐릭터가 앞으로 걷는다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page).toHaveTitle('Island Stakes');
  await expect(page.locator('canvas')).toBeVisible();
  const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
  const before = await z();
  await page.keyboard.down('KeyW');
  await expect.poll(z).toBeLessThan(before - 0.3);
  await page.keyboard.up('KeyW');
  await expect(page.locator('#fps')).toContainText('FPS');
  expect(errors).toEqual([]);
});

test('장소마다 그곳에서 쓰는 조작만 알려 준다', async ({ page }) => {
  await page.goto('/?q=min');
  await expect(page.locator('#help')).toContainText('갈아엎기', { timeout: 60_000 });
  // 섬에서는 걷고, Shift를 누르고 있는 동안 달린다
  const pace = () => page.evaluate(() => (window as any).game.fight.me.input.pace);
  await expect.poll(pace).toBeLessThan(1);
  await page.keyboard.down('ShiftLeft');
  await expect.poll(pace).toBe(1);
  await page.keyboard.up('ShiftLeft');
  await page.evaluate(() => (window as any).game.go('easy'));
  await expect(page.locator('#help')).toContainText('재장전');
  await expect(page.locator('#help')).not.toContainText('갈아엎기');
  // C로도 구른다(Shift를 이어 누르면 윈도우가 '고정 키' 창을 띄운다)
  const rolled = page.waitForFunction(() => (window as any).game.fight.me.rolling > 0, null, { timeout: 30_000 });
  await page.keyboard.press('KeyC');
  await rolled;
});

test('3D를 열 수 없는 브라우저에서는 이유와 할 일을 알려 준다', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext as any;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: any[]) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); } as any;
  });
  await page.goto('/');
  await expect(page.locator('#loading')).toContainText('그래픽 가속');
});

test('설정에서 고른 화질·시점 빠르기·소리 크기는 다시 열어도 그대로다', async ({ page }) => {
  test.setTimeout(150_000); // 게임을 두 번 여는데, 낮음 화질은 그래픽카드 없는 검사 서버에서 아주 느리다
  await page.goto('/');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const shop = page.locator('#shop'), row = (name: string) => shop.locator('.row', { hasText: name });
  await page.keyboard.press('Escape');
  await expect(row('그래픽')).toContainText('그래픽 최저');
  await row('그래픽').getByRole('button', { name: '+' }).click();
  await row('시점 빠르기').getByRole('button', { name: '+' }).click();
  for (let i = 0; i < 4; i++) await row('음악').getByRole('button', { name: '−' }).click();
  await expect(row('음악').getByRole('button', { name: '−' })).toBeDisabled();
  await page.reload();
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(row('그래픽')).toContainText('그래픽 낮음');
  await expect(row('시점 빠르기')).toContainText('101%'); // 단추는 1%씩
  const slide = row('시점 빠르기').getByRole('slider');
  await slide.fill('0');
  await expect(row('시점 빠르기')).toContainText('5%');
  await slide.fill('1');
  await expect(row('시점 빠르기')).toContainText('500%');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('island-options')!).look)).toBe(5);
  await expect(row('음악')).toContainText('음악 0%');
  await page.keyboard.press('Escape');
  await expect(shop).toBeHidden();
});

// 홈 화면 앱과 크롬 탭은 같은 저장을 쓴다. 먼저 열어 둔 쪽이 옛 진행으로 새 진행을 덮으면 안 된다
test('게임을 두 창에 열어도, 돌아온 창이 다른 창의 새 진행을 이어받는다', async ({ page, context }) => {
  test.setTimeout(150_000);
  const open = async (p: typeof page) => { await p.goto('/?q=min'); await p.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 }); };
  await open(page);
  const other = await context.newPage();
  await open(other);
  // 다른 창에서 밀을 거둔다(거두면 저장된다)
  await other.evaluate(() => { const f = (window as any).game.farm; for (const t of f.tiles) if (t) t.plantedAt = 0; });
  await other.keyboard.press('KeyE');
  await expect.poll(() => other.evaluate(() => (window as any).game.farm.inventory.wheat ?? 0), { timeout: 30_000 }).toBe(1);
  // 먼저 열어 둔 창으로 돌아온다
  await page.bringToFront();
  await page.evaluate(() => { dispatchEvent(new Event('focus')); });
  await expect.poll(() => page.evaluate(() => (window as any).game?.farm.inventory.wheat ?? 0).catch(() => 0), { timeout: 60_000 }).toBe(1);
});

test.describe('손가락 화면이 달린 노트북', () => {
  test.use({ hasTouch: true });
  test('PC로 보고 조이스틱 없이 키보드 안내를 보여 준다', async ({ page }) => {
    await page.goto('/?q=min');
    await expect(page.locator('#help')).toContainText('WASD', { timeout: 60_000 });
    await expect(page.locator('#touch')).toBeHidden();
  });
});

test('큰 모니터(QHD)에서는 상점 창과 글자가 함께 커지고 화면 가운데에 있다', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1300 });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.evaluate(() => (window as any).game.player.position.set(-1.7, 0, -1.7));
  await expect(page.locator('#hint')).toContainText('상점');
  await page.keyboard.press('KeyE');
  const box = (await page.locator('#shop').boundingBox())!;
  expect(box.width).toBeGreaterThan(1000);
  expect(Math.abs(box.x + box.width / 2 - 1280)).toBeLessThan(3);
});

test('설정에서 조작 키를 바꾸면 새 키로 움직이고, 안내의 키 이름도 바뀌며, 다시 열어도 그대로다', async ({ page }) => {
  test.setTimeout(150_000);
  const ready = () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
  const keyRow = (name: string) => page.locator('#shop .row', { hasText: name }).getByRole('button');
  await page.goto('/?q=min');
  await ready();
  await page.keyboard.press('Escape');
  await keyRow('앞으로').click();
  await expect(keyRow('앞으로')).toHaveText('새 키를 누르세요');
  await page.keyboard.press('KeyT');
  await expect(keyRow('앞으로')).toHaveText('T');
  await keyRow('심기·수확').click();
  await page.keyboard.press('KeyF'); // 낚시 키와 서로 바뀐다
  await expect(keyRow('낚시')).toHaveText('E');
  await page.keyboard.press('Escape');
  await expect(page.locator('#hint')).toContainText('R: 갈아엎기');

  await page.reload();
  await ready();
  const from = await z();
  await page.keyboard.down('KeyW'); // 옛 키는 아무 일도 하지 않는다
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  expect(await z()).toBe(from);
  await page.keyboard.down('KeyT');
  await expect.poll(z).toBeLessThan(from - 0.5);
  await page.keyboard.up('KeyT');
  await page.evaluate(() => { const g = (window as any).game; g.player.position.set(0, 0, 0); g.farm.tiles.forEach((t: any) => (t.plantedAt = 0)); });
  await expect(page.locator('#hint')).toContainText('F: 수확');
  await page.keyboard.press('KeyF');
  await expect.poll(() => page.evaluate(() => (window as any).game.farm.inventory.wheat ?? 0)).toBe(1);
  await page.keyboard.press('Escape');
  await keyRow('조작 키 모두').click();
  await expect(keyRow('앞으로')).toHaveText('W');
});

test('타이틀: 누르기 전에는 단추가 안 보이고 움직이지 않으며, 누르면 시작하고, 새로고침하면 건너뛴다', async ({ page }) => {
  test.setTimeout(150_000);
  // 캐릭터를 이미 만든 사람
  // 불러오는 화면에서 타이틀로 넘어가는 동안 로고가 두 겹으로 보이면 글자가 흐려진다
  await page.addInitScript(() => {
    const w = window as any, look = () => {
      const seen = [...document.querySelectorAll('#loading .logo, #title:not([hidden]) .logo')].filter((e) => getComputedStyle(e).visibility === 'visible' && getComputedStyle(e.closest('#loading') ?? e).visibility === 'visible').length;
      w.logos = Math.max(w.logos ?? 0, seen);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.addInitScript(() => { localStorage.setItem('island-title', 'on'); localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 0, seeds: {}, inventory: {}, tiles: Array(9).fill(null), heroes: [{ name: '하나', face: { girl: false, hair: 0, tint: 0, skin: 1, eye: 0, scarf: 0 }, equip: {}, skin: null }] } })); });
  const ready = () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const z = () => page.evaluate(() => (window as any).game.player.position.z as number);
  await page.goto('/?q=min');
  await ready();
  await expect(page.locator('#title')).toContainText('시작');
  expect(await page.evaluate(() => (window as any).logos)).toBe(1);
  await expect(page.locator('#set')).toBeHidden();
  const from = await z();
  await page.keyboard.down('KeyW'); // 시작하는 키로는 걷지 않는다
  await expect(page.locator('#set')).toBeVisible();
  await page.keyboard.up('KeyW');
  expect(await z()).toBe(from);
  await page.keyboard.down('KeyW');
  await expect.poll(z).toBeLessThan(from - 0.3);
  await page.keyboard.up('KeyW');
  await page.reload();
  await ready();
  await expect(page.locator('#title')).toBeHidden();
  await expect(page.locator('#set')).toBeVisible();
});

test('시험용: 설정의 버전을 다섯 번 누를 때마다 100만 원이 생기고, 다시 열어도 남는다', async ({ page }) => {
  await page.goto('/?q=min');
  const ready = () => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  const money = () => page.evaluate(() => (window as any).game.farm.money as number);
  await ready();
  const start = await money();
  await page.locator('#set').click();
  const version = page.locator('#shop .empty').last();
  for (let i = 0; i < 4; i++) await version.click();
  expect(await money()).toBe(start);
  await version.click();
  expect(await money()).toBe(start + 1_000_000);
  await expect(version).toContainText('1,000,000원');
  for (let i = 0; i < 5; i++) await version.click();
  expect(await money()).toBe(start + 2_000_000);
  await page.reload();
  await ready();
  expect(await money()).toBe(start + 2_000_000);
});

test('불러오는 화면이 걷힌 뒤에는 새로 준비하는 셰이더가 없다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
    (window as any).links = 0;
    P.linkProgram = function (x) { (window as any).links++; return link.call(this, x); };
  });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 90_000 });
  const n = await page.evaluate(() => (window as any).links);
  expect(n).toBeGreaterThan(20);
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => (window as any).links)).toBe(n);
});

test('첫 입력 뒤에 효과음 녹음을 모두 받아 풀고, 걸으면 발소리가 난다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const w = window as any, start = AudioBufferSourceNode.prototype.start, decode = AudioContext.prototype.decodeAudioData;
    [w.decoded, w.steps] = [0, 0];
    AudioContext.prototype.decodeAudioData = async function (b: ArrayBuffer) { const r = await decode.call(this, b); w.decoded++; return r; };
    AudioBufferSourceNode.prototype.start = function (...a: [number?, number?, number?]) { if (!this.loop && this.buffer!.duration < 1) w.steps++; return start.apply(this, a); };
  });
  const bad: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/sounds/') && !r.ok()) bad.push(r.url()); });
  await page.goto('/?q=min');
  await page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
  await page.keyboard.press('KeyL');
  const once = Object.values(sounds.takes).reduce((a, n) => a + n, 0);
  await page.waitForFunction((n) => (window as any).decoded >= n, once + 2, { timeout: 30_000 }); // 내 섬의 파도와 바람까지
  expect(bad).toEqual([]);
  const before = await page.evaluate(() => (window as any).steps);
  await page.keyboard.down('KeyS');
  await expect.poll(() => page.evaluate(() => (window as any).steps), { timeout: 15_000 }).toBeGreaterThan(before);
});
