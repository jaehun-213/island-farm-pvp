import { expect, test } from '@playwright/test';

test('빌드한 페이지가 열리고 버전이 보인다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#title')).toHaveText('Island Stakes');
  await expect(page.locator('#version')).toContainText('버전');
  expect(errors).toEqual([]);
});
