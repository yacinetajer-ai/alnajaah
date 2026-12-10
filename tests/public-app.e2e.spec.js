import { test, expect } from '@playwright/test';

const subjects = Array.from({ length: 13 }, (_, index) => ({
  id: 'subject-' + (index + 1),
  name: ['اللغة العربية', 'الرياضيات', 'اللغة الفرنسية', 'اللغة الإنجليزية', 'علوم الطبيعة والحياة', 'العلوم الفيزيائية والتكنولوجيا', 'التاريخ والجغرافيا', 'التربية الإسلامية', 'التربية المدنية', 'اللغة الأمازيغية', 'الإعلام الآلي', 'التربية الفنية', 'التربية الموسيقية'][index],
  sort_order: index + 1,
  is_active: true
}));

const lessons = Array.from({ length: 79 }, (_, index) => ({
  id: 'lesson-' + (index + 1),
  title: index === 0 ? 'التوكيد' : index === 1 ? 'الدالة الخطية' : 'درس تجريبي ' + (index + 1),
  subject_id: subjects[index % subjects.length].id,
  unit: 'الوحدة ' + (Math.floor(index / 9) + 1),
  term: ['الفصل الأول', 'الفصل الثاني', 'الفصل الثالث'][Math.floor(index / 27)] || 'الفصل الثالث',
  lesson_order: index + 1,
  content: 'ملخص تعليمي للدرس ' + (index + 1),
  detailed_content: index === 0 ? 'التوكيد اللفظي والتوكيد المعنوي. التوكيد اللفظي هو إعادة اللفظ نفسه لتقوية المعنى.' : 'شرح تجريبي مفصل للدرس مع توضيح المفاهيم والخطوات والأفكار الأساسية.',
  examples: [{ title: 'مثال محلول', prompt: 'استخرج العنصر المطلوب من الجملة.', solution: 'نحدد العنصر ثم نعلل الإجابة.' }],
  exercises: [{ prompt: 'تدرب على تطبيق القاعدة.', solution: 'التصحيح النموذجي متاح.' }],
  youtube_url: null,
  is_published: true,
  created_at: new Date(2026, 0, index + 1).toISOString()
}));

async function mockPublicSupabase(page) {
  await page.route('**/rest/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let body = [];
    if (path.endsWith('/subjects')) body = subjects;
    else if (path.endsWith('/lessons')) body = lessons;
    else if (path.endsWith('/exam_papers') || path.endsWith('/announcements')) body = [];
    else body = [];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
      body: JSON.stringify(body)
    });
  });
}

test('public homepage renders active subjects, lesson cards and the AI tutor', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockPublicSupabase(page);
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('طريقك إلى');
  await expect(page.locator('#subjectCount')).toHaveText('13');
  await expect(page.locator('#lessonCount')).toHaveText('79');
  console.log('LESSON LIST DIAGNOSTIC', await page.locator('#lessonList').innerText());
  await expect(page.locator('#lessonList article')).toHaveCount(79);
  expect(pageErrors).toEqual([]);
});

test('lesson details, deep links, الفصل grouping and search work', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/');
  await expect(page.locator('#lessonCount')).toHaveText('79');
  const lessonCard = page.locator('#lessonList article').filter({ hasText: 'التوكيد' }).first();
  await lessonCard.locator('[data-open-lesson]').click();
  console.log('DETAIL MODAL DIAGNOSTIC', await page.locator('#lessonList').innerText());
  await expect(page.locator('#lessonDetailModal')).toBeVisible();
  await expect(page.locator('#lessonDetailBody')).toContainText('التوكيد اللفظي');
  await expect(page.locator('#lessonDetailExamples article')).toHaveCount(1);
  await expect(page.locator('#lessonDetailExercises article')).toHaveCount(1);
  await expect(page).toHaveURL(/lesson=/);
  await page.locator('#closeLessonDetail').click();
  await expect(page.locator('#lessonDetailModal')).toBeHidden();
  await page.locator('#lessonSearch').fill('الدالة الخطية');
  await expect(page.locator('#lessonList article')).toHaveCount(1);
});


test('individual exam archive lists every subject separately from 2007 through 2026', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockPublicSupabase(page);
  await page.goto('/');
  await expect(page.locator('#examArchiveList article')).toHaveCount(199);
  await expect(page.locator('#examCount')).toHaveText('199');
  await page.locator('#examFilterYear').selectOption('2007');
  await expect(page.locator('#examArchiveList article')).toHaveCount(9);
  await expect(page.locator('#examArchiveList a').first()).toHaveAttribute('href', /dzeducative\.com/);
  await page.locator('#examFilterYear').selectOption('2024');
  await expect(page.locator('#examArchiveList article')).toHaveCount(10);
  await expect(page.locator('#examArchiveList a').first()).toHaveAttribute('href', /bem-2024/);
  await expect(page.locator('#aiTutor')).toBeVisible();
  await expect(page.locator('#aiPersonalPanel')).toBeHidden();
  await expect(page.locator('#accountActionBtn')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('PWA resources are served', async ({ page }) => {
  const manifest = await page.request.get('/manifest.webmanifest');
  const worker = await page.request.get('/sw.js');
  expect(manifest.ok()).toBeTruthy();
  expect(worker.ok()).toBeTruthy();
  expect((await manifest.json()).dir).toBe('rtl');
});
