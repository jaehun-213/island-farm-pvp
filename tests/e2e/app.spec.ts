import { expect, test } from '@playwright/test';

// 설치 앱(app/)으로 넘기는 페이지와, 앱에서 열렸을 때의 게임. 진짜 앱은 .github/workflows/app.yml이 가상 핸드폰에서 확인한다
test('앱 페이지는 이 브라우저의 진행을 보여 주고, 진행이 없으면 옮기기를 막는다', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await page.goto('/app.html');
  await expect(page.locator('#move')).toBeDisabled();
  await page.evaluate(() => localStorage.setItem('island-farm', JSON.stringify({ version: 1, farm: { money: 23839 } })));
  await page.reload();
  await expect(page.locator('#move')).toBeEnabled();
  await expect(page.locator('#moveHelp')).toContainText('23,839원');
  await page.locator('#web').scrollIntoViewIfNeeded();
  await expect(page.locator('#web')).toBeInViewport();
});

test('앱에서는 넘겨받은 진행으로 열고, 보통 브라우저는 주소로 온 진행을 받지 않는다', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const [userAgent, moved] of [['Mozilla/5.0 (Linux; Android 16) IslandStakesApp', true], ['Mozilla/5.0 (Linux; Android 16)', false]] as const) {
    const page = await (await browser.newContext({ userAgent, hasTouch: true })).newPage();
    await page.goto('/?q=min');
    const money = () => page.evaluate(() => JSON.parse(localStorage.getItem('island-farm')!).farm.money);
    await expect.poll(money).toBe(500);
    const save = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('island-farm')!); d.farm.money = 777; return encodeURIComponent(JSON.stringify(d)); });
    await page.goto(`/?moved=1#save=${save}`);
    await expect.poll(money).toBe(moved ? 777 : 500);
    expect(new URL(page.url()).hash === '').toBe(moved);
    await expect(page.locator('#full')).toBeVisible({ visible: !moved });
    await page.context().close();
  }
});
