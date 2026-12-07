import { test, expect } from '@playwright/test';

test('public homepage renders the nine active subjects and lessons', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('طريقك إلى');
  await expect(page.locator('#subjectCount')).toHaveText('9', { timeout: 30000 });
  await expect(page.locator('#lessonCount')).toHaveText('79', { timeout: 30000 });
  await expect(page.locator('#lessonList article')).toHaveCount(79, { timeout: 30000 });
  expect(pageErrors).toEqual([]);
});

test('lesson details, deep links and search work', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lessonCount')).toHaveText('79', { timeout: 30000 });
  const lessonButton = page.locator('[data-open-lesson]').filter({ hasText: 'التوكيد' }).first();
  await lessonButton.click();
  await expect(page.locator('#lessonDetailModal')).toBeVisible();
  await expect(page.locator('#lessonDetailBody')).toContainText('التوكيد اللفظي');
  await expect(page).toHaveURL(/lesson=/);
  await page.locator('#closeLessonDetail').click();
  await expect(page.locator('#lessonDetailModal')).toBeHidden();
  await page.locator('#lessonSearch').fill('الدالة الخطية');
  await expect(page.locator('#lessonList article')).toHaveCount(1);
});

test('PWA resources are served', async ({ page }) => {
  const manifest = await page.request.get('/manifest.webmanifest');
  const worker = await page.request.get('/sw.js');
  expect(manifest.ok()).toBeTruthy();
  expect(worker.ok()).toBeTruthy();
  expect((await manifest.json()).dir).toBe('rtl');
});
