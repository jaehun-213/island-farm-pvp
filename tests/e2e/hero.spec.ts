import { expect, test, type Page } from '@playwright/test';

const ready = (page: Page) => page.waitForFunction(() => (window as any).game?.ready(), null, { timeout: 60_000 });
const farm = (page: Page) => page.evaluate(() => { const { heroes, hero, money, equip, skin } = (window as any).game.farm; return { names: heroes.map((h: any) => h.name), face: heroes[hero]?.face, hero, money, equip, skin }; });
const gun = { id: 'i1', kind: 'rifle', tier: 1, slots: [null, null, null] };

test.describe('핸드폰 가장 작은 가로 화면(높이 320)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 }, storageState: { cookies: [], origins: [] } });

  test('캐릭터 만들기: 타이틀 다음에 한 번 열리고, 모든 단추에 손이 닿고, 만들기 전에는 닫히지 않으며, 하던 진행은 그대로다', async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((g) => {
      localStorage.setItem('island-story', 'off');
      if (!localStorage.getItem('island-farm')) localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 777, seeds: {}, inventory: {}, tiles: Array(9).fill(null), items: [g], equip: { main: 'i1' }, skins: ['pirate'], skin: 'pirate' } }));
    }, gun);
    await page.goto('/?q=min');
    await ready(page);
    await page.locator('#title').tap();
    const shop = page.locator('#shop');
    await expect(shop).toContainText('캐릭터 만들기');
    await expect(shop.locator('.close')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(shop).toContainText('캐릭터 만들기');
    // 창 안을 밀어 올리면 모든 단추가 창 안에 다 보인다
    const lost = await shop.evaluate((s) => [...s.querySelectorAll('button,input')].filter((b) => {
      b.scrollIntoView({ block: 'nearest' });
      const [r, m] = [b.getBoundingClientRect(), (b.closest('.make') ?? s).getBoundingClientRect()];
      return r.width < 20 || r.left < m.left || r.right > m.right || r.top < m.top - 1 || r.bottom > Math.min(m.bottom, innerHeight) + 1;
    }).map((b) => b.getAttribute('aria-label') ?? b.textContent));
    expect(lost).toEqual([]);
    await shop.getByRole('textbox').fill('  ');
    await expect(shop.getByRole('button', { name: '시작하기' })).toBeDisabled();
    await shop.getByRole('textbox').fill('바다');
    // 머리 모양은 고른 성별의 것만 보인다
    const hairs = () => shop.locator('.hairs button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
    const boys = await hairs();
    await shop.getByRole('button', { name: '여자', exact: true }).evaluate((b: HTMLElement) => b.click());
    const girls = await hairs();
    expect([boys.length, girls.length, boys.filter((n) => girls.includes(n))]).toEqual([8, 8, []]);
    await expect(shop.locator('.hairs [aria-pressed=true]')).toHaveCount(1);
    for (const name of ['긴 머리', '머리색 3', '스카프 4']) await shop.getByRole('button', { name, exact: true }).evaluate((b: HTMLElement) => b.click());
    await expect(shop.getByRole('textbox')).toHaveValue('바다');
    await shop.getByRole('button', { name: '시작하기' }).tap();
    await expect(shop).toBeHidden();
    const made = { names: ['바다'], face: { girl: true, hair: 5, tint: 2, skin: 1, eye: 0, scarf: 3 }, hero: 0, money: 30_777, equip: { main: 'i1' }, skin: 'pirate' };
    expect(await farm(page)).toEqual(made); // 스킨에 능력이 있던 때 산 값 3만 원을 한 번 돌려받는다
    await expect(page.locator('#hint')).toContainText('30,000원');
    await page.reload();
    await ready(page);
    await expect(page.locator('#set')).toBeVisible();
    await expect(shop).toBeHidden();
    expect(await farm(page)).toEqual(made);
    expect(errors).toEqual([]);
  });

  test('능력: 모든 능력에 손이 닿고, 두 번 눌러야 배우며, 고른 길만 이어지고, 껐다 켜도 남는다', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      for (const k of ['island-story', 'island-title']) localStorage.setItem(k, 'off');
      if (!localStorage.getItem('island-farm')) localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 45_000, settled: true, seeds: {}, inventory: {}, tiles: Array(9).fill(null), hero: 0, heroes: [{ name: '하나', face: { girl: false, hair: 0, tint: 0, skin: 1, eye: 0, scarf: 0 }, equip: {}, skin: null }] } }));
    });
    await page.goto('/?q=min');
    await ready(page);
    const shop = page.locator('#shop'), open = async () => { await page.locator('#pack').tap(); await shop.getByRole('button', { name: '능력', exact: true }).tap(); }, node = (name: string) => shop.locator('.node', { hasText: name });
    const now = () => page.evaluate(() => { const g = (window as any).game; return [g.farm.money, g.farm.heroes[0].skills, g.fight.me.body.hp]; });
    await open();
    await expect(shop.locator('.node')).toHaveCount(43);
    await expect(shop.locator('.node.open')).toHaveCount(5);
    const lost = await shop.locator('.node').evaluateAll((all) => all.filter((b) => {
      b.scrollIntoView({ block: 'nearest' });
      const r = b.querySelector('i')!.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return r.width < 36 || r.left < 0 || r.right > 568 || !b.contains(hit);
    }).map((b) => b.textContent));
    expect(lost).toEqual([]);
    await node('튼튼한 몸').tap();
    await expect(shop.locator('.learn')).toContainText('최대 체력 2 더');
    await shop.locator('.learn button').tap();
    expect(await now()).toEqual([45_000, undefined, 100]); // 한 번 더 묻는다
    await shop.getByRole('button', { name: '정말 배우기' }).tap();
    expect(await now()).toEqual([42_000, ['body'], 102]);
    await expect(shop.locator('.node.open')).toHaveCount(2);
    await node('농부의 손').tap();
    await expect(shop.locator('.learn button')).toBeDisabled();
    await node('응급 처치').tap();
    await shop.locator('.learn button').tap();
    await shop.getByRole('button', { name: '정말 배우기' }).tap();
    expect(await now()).toEqual([2000, ['body', 'medic'], 102]);
    await page.reload();
    await ready(page);
    await open();
    await expect(shop.locator('.learn')).toContainText('최대 체력 2 더 · 구급상자 회복 25% 더');
    await shop.locator('.close').tap();
    await page.evaluate(() => (window as any).game.go('easy'));
    await page.keyboard.press('Tab');
    await expect(shop.getByRole('button', { name: '능력', exact: true })).toBeDisabled();
    expect(errors).toEqual([]);
  });
});

test('PC: 가방에서 캐릭터를 더 만들고 바꾸면 장비가 따로이고, 이름을 쓰는 글자로는 움직이지 않으며, 결투장에서는 못 바꾼다', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?q=min');
  await ready(page);
  await page.evaluate((g) => {
    const f = (window as any).game.farm, face = { girl: false, hair: 0, tint: 0, skin: 1, eye: 0, scarf: 0 };
    Object.assign(f, { money: 150_000, items: [g], equip: { main: 'i1' }, heroes: [{ name: '하나', face, equip: {}, skin: null }], hero: 0 });
  }, gun);
  const shop = page.locator('#shop'), tab = shop.getByRole('button', { name: '캐릭터', exact: true });
  await page.keyboard.press('Tab');
  await tab.click();
  await shop.getByRole('button', { name: /100,000/ }).click();
  const at = () => page.evaluate(() => { const { x, z } = (window as any).game.player.position; return [x, z]; });
  const was = await at();
  await shop.getByRole('textbox').fill('');
  await shop.getByRole('textbox').pressSequentially('wasde', { delay: 80 });
  await expect(shop.getByRole('textbox')).toHaveValue('wasde');
  expect(await at()).toEqual(was);
  await shop.getByRole('button', { name: /캐릭터 만들기/ }).click();
  expect(await farm(page)).toMatchObject({ names: ['하나', 'wasde'], hero: 1, money: 50_000, equip: {} });
  await expect(shop.getByRole('button', { name: /300,000/ })).toBeDisabled();
  await shop.getByRole('button', { name: '바꾸기', exact: true }).click();
  expect(await farm(page)).toMatchObject({ hero: 0, money: 50_000, equip: { main: 'i1' } });
  await page.keyboard.press('Escape');
  await expect(shop).toBeHidden();
  await page.evaluate(() => (window as any).game.go('easy'));
  await page.keyboard.press('Tab');
  await expect(tab).toBeDisabled();
  expect(errors).toEqual([]);
});
