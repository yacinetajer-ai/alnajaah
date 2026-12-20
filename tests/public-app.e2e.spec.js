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
  detailed_content: index === 0 ? 'التوكيد اللفظي والتوكيد المعنوي. التوكيد اللفظي هو إعادة اللفظ نفسه لتقوية المعنى. ويكون المعنوي بألفاظ مخصوصة مثل نفس وعين وكل وجميع، ويتبع التوكيد المؤكد في الإعراب. نحدد المؤكد ثم نوع التوكيد وعلامة إعرابه ونعلل ذلك.' : 'شرح تجريبي مفصل يتناول المفاهيم الأساسية وتعريفاتها، ويبين القواعد والخطوات العملية وأسباب استعمالها، مع ربطها بتطبيق واقعي يساعد التلميذ على الفهم والمراجعة والاستعداد للتمارين.',
  examples: [{ title: 'مثال محلول', prompt: 'استخرج العنصر المطلوب من الجملة.', solution: 'نحدد العنصر ثم نعلل الإجابة.' }],
  exercises: [{ prompt: 'تدرب على تطبيق القاعدة.', solution: 'التصحيح النموذجي متاح.' }],
  youtube_url: null,
  is_published: true,
  created_at: new Date(2026, 0, index + 1).toISOString()
}));

async function mockPublicSupabase(page, overrides = {}) {
  await page.route('**/rest/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let body = [];
    if (path.endsWith('/subjects')) body = overrides.subjects || subjects;
    else if (path.endsWith('/lessons')) body = overrides.lessons || lessons;
    else if (path.endsWith('/exam_papers')) body = overrides.exam_papers || [];
    else if (path.endsWith('/announcements')) body = overrides.announcements || [];
    else body = [];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
      body: JSON.stringify(body)
    });
  });
}

async function loginAiTestStudent(page, userId, role = 'student', mockOverrides = {}) {
  await mockPublicSupabase(page, mockOverrides);
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'student@example.test', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { username: 'student-test' }, created_at: new Date().toISOString() };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const accessToken = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, aud: 'authenticated', role: 'authenticated', exp })}.test-signature`;
  await page.route('**/functions/v1/username-login', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ role, session: { access_token: accessToken, refresh_token: 'test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: exp, user } }) }));
  await page.route('**/rest/v1/profiles**', route => { const row = { id: user.id, username: 'student-test', full_name: role === 'super_admin' ? 'مسؤول أعلى تجريبي' : 'تلميذ تجريبي', role, is_active: true, can_use_personal_ai_key: false }; const single = (route.request().headers()['accept'] || '').includes('application/vnd.pgrst.object+json'); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? row : [row]) }); });
  const aiConversations = [], aiMessages = [];
  await page.route('**/rest/v1/ai_conversations**', async route => {
    const request = route.request(), method = request.method(), url = new URL(request.url());
    if (method === 'GET') { const rows = aiConversations.filter(x => url.searchParams.get('user_id') ? x.user_id === url.searchParams.get('user_id').replace('eq.','') : true).filter(x => url.searchParams.get('id') ? x.id === url.searchParams.get('id').replace('eq.','') : true).sort((a,b) => b.updated_at.localeCompare(a.updated_at)); const single = (request.headers()['accept'] || '').includes('application/vnd.pgrst.object+json'); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? rows[0] || {} : rows) }); }
    if (method === 'POST') {
      const body = request.postDataJSON(), row = { id: 'conversation-' + (aiConversations.length + 1), user_id: body.user_id, title: body.title, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      aiConversations.push(row);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(row) });
    }
    if (method === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.',''), body = request.postDataJSON(), row = aiConversations.find(x => x.id === id);
      if (row) Object.assign(row, body);
      return route.fulfill({ status: 204, body: '' });
    }
    if (method === 'DELETE') {
      const id = url.searchParams.get('id')?.replace('eq.','');
      const index = aiConversations.findIndex(x => x.id === id);
      if (index >= 0) aiConversations.splice(index,1);
      for (let i=aiMessages.length-1;i>=0;i--) if (aiMessages[i].conversation_id === id) aiMessages.splice(i,1);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/rest/v1/ai_conversation_messages**', async route => {
    const request = route.request(), method = request.method(), url = new URL(request.url());
    if (method === 'GET') {
      const id = url.searchParams.get('conversation_id')?.replace('eq.','');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(aiMessages.filter(x => x.conversation_id === id).sort((a,b) => a.created_at.localeCompare(b.created_at))) });
    }
    if (method === 'POST') {
      const body = request.postDataJSON();
      for (const item of Array.isArray(body) ? body : [body]) aiMessages.push({ ...item, id: 'message-' + (aiMessages.length + 1), created_at: new Date().toISOString() });
      return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    }
    if (method === 'DELETE') {
      const id = url.searchParams.get('conversation_id')?.replace('eq.','');
      for (let i=aiMessages.length-1;i>=0;i--) if (aiMessages[i].conversation_id === id) aiMessages.splice(i,1);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/functions/v1/ai-gateway', async route => {
    const payload = route.request().postDataJSON() || {};
    if (payload.operation === 'list') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, providers: [] }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, content: 'إجابة افتراضية للاختبار.' }) });
  });
  await page.route('**/auth/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) }));
  await page.goto('/');
  await page.locator('#accountBtn').click();
  await page.locator('#username').fill('student-test');
  await page.locator('#password').fill('correct-test-password');
  await page.locator('#authSubmit').click();
  await expect(page.locator('#authModal')).toBeHidden({ timeout: 12000 });
  await expect(page.locator('#accountBtn')).toContainText(role === 'super_admin' ? 'مسؤول أعلى تجريبي' : 'تلميذ تجريبي', { timeout: 12000 });
  await page.goto('/assistant');
}


async function installStudentGroupMocks(page, userId, state) {
  const institutionId = 'institution-4am-test';
  await page.route('**/rest/v1/profiles**', async route => {
    const accept = route.request().headers()['accept'] || '';
    const row = {
      id: userId, username: 'student-' + userId.slice(0, 4),
      full_name: 'تلميذ اختبار', role: 'student', is_active: true,
      institution_id: institutionId, can_use_personal_ai_key: false
    };
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(accept.includes('application/vnd.pgrst.object+json') ? row : [row])
    });
  });
  await page.route('**/rest/v1/class_group_members**', async route => {
    const url = new URL(route.request().url());
    const filter = url.searchParams.get('user_id')?.replace('eq.', '');
    const rows = state.members.filter(member => !filter || member.user_id === filter);
    const accept = route.request().headers()['accept'] || '';
    const row = rows[0] || null;
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(accept.includes('application/vnd.pgrst.object+json') ? (row || {}) : rows)
    });
  });
  await page.route('**/rest/v1/class_groups**', async route => {
    const accept = route.request().headers()['accept'] || '';
    const rows = state.group && state.group.is_active ? [state.group] : [];
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(accept.includes('application/vnd.pgrst.object+json') ? (rows[0] || {}) : rows)
    });
  });
  await page.route('**/rest/v1/class_messages**', async route => {
    const request = route.request();
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      const row = { ...body, id: 'message-' + (state.messages.length + 1), created_at: new Date().toISOString(), edited_at: null, deleted_at: null };
      state.messages.push(row);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(row) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state.messages) });
  });
  await page.route('**/rest/v1/rpc/**', async route => {
    const url = new URL(route.request().url());
    const fn = url.pathname.split('/').pop();
    const payload = route.request().postDataJSON() || {};
    const groupId = state.group?.id || 'group-test-1';
    if (fn === 'list_public_class_groups') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    if (fn === 'create_student_class_group') {
      state.createPayload = payload;
      state.group = {
        id: groupId, name: payload.p_name, description: payload.p_description,
        group_type: payload.p_group_type, visibility: payload.p_visibility,
        join_policy: payload.p_join_policy, subject_id: payload.p_subject_id,
        academic_year: payload.p_academic_year, grade: '4 متوسط',
        institution_id: 'institution-4am-test', owner_id: userId, teacher_id: null,
        is_active: true, created_at: new Date().toISOString()
      };
      state.members = [{ group_id: groupId, user_id: userId, member_role: 'student', group_role: 'owner', joined_at: new Date().toISOString() }];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(groupId) });
    }
    if (fn === 'create_class_group_invite') {
      state.inviteCode = 'BEM61-INVITE';
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state.inviteCode) });
    }
    if (fn === 'list_class_group_members') {
      const rows = state.members.map(member => ({
        user_id: member.user_id,
        full_name: member.user_id === state.ownerId ? 'منشئ القسم' : 'تلميذ منضم',
        username: 'student-test',
        profile_role: 'student',
        group_role: member.group_role,
        joined_at: member.joined_at
      }));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
    }
    if (fn === 'list_class_group_join_requests' || fn === 'list_class_group_invites') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    if (fn === 'join_class_group') {
      if (!state.inviteCode || payload.p_invite_code !== state.inviteCode) {
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'invalid_or_expired_invitation' }) });
      }
      if (!state.members.some(member => member.user_id === userId)) {
        state.members.push({ group_id: groupId, user_id: userId, member_role: 'student', group_role: 'member', joined_at: new Date().toISOString() });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(groupId) });
    }
    if (fn === 'leave_class_group' || fn === 'deactivate_class_group' || fn === 'revoke_class_group_invite') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
}


test('a student can create a private BEM group and a second student can join by invite code', async ({ browser }) => {
  const state = { group: null, members: [], messages: [], inviteCode: null, createPayload: null, ownerId: '51000000-0000-4000-8000-000000000001' };
  const firstContext = await browser.newContext();
  await firstContext.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copiedInvite = text; } } });
  });
  const firstPage = await firstContext.newPage();
  await loginAiTestStudent(firstPage, state.ownerId);
  await installStudentGroupMocks(firstPage, state.ownerId, state);
  await firstPage.reload();
  await firstPage.goto('/classroom');
  await expect(firstPage.locator('#chatApp')).toBeVisible();
  await expect(firstPage.locator('#teacherTools')).toBeVisible();
  await firstPage.locator('#groupName').fill('رفقاء البيام 2027');
  await firstPage.locator('#groupDescription').fill('مجموعة مراجعة وتعاون بين تلاميذ الرابعة متوسط.');
  await firstPage.locator('#groupType').selectOption('bem_prep');
  await firstPage.locator('#groupVisibility').selectOption('private');
  await firstPage.locator('#groupJoinPolicy').selectOption('invite_only');
  await firstPage.locator('#groupAcademicYear').fill('2026-2027');
  await firstPage.locator('#createGroup button[type="submit"]').click();
  await expect(firstPage.locator('#activeGroupName')).toHaveText('رفقاء البيام 2027');
  expect(state.createPayload).toMatchObject({
    p_name: 'رفقاء البيام 2027',
    p_group_type: 'bem_prep',
    p_visibility: 'private',
    p_join_policy: 'invite_only'
  });
  await expect(firstPage.locator('#deleteGroup')).toBeVisible();
  await expect(firstPage.locator('#copyInvite')).toBeVisible();
  await firstPage.locator('#copyInvite').click();
  await expect.poll(() => state.inviteCode).toBe('BEM61-INVITE');

  const secondContext = await browser.newContext();
  const secondId = '51000000-0000-4000-8000-000000000002';
  const secondPage = await secondContext.newPage();
  await loginAiTestStudent(secondPage, secondId);
  await installStudentGroupMocks(secondPage, secondId, state);
  await secondPage.reload();
  await secondPage.goto('/classroom');
  await expect(secondPage.locator('#chatApp')).toBeVisible();
  await expect(secondPage.locator('#teacherTools')).toBeVisible();
  await secondPage.locator('#joinGroup input[name="code"]').fill('BEM61-INVITE');
  await secondPage.locator('#joinGroup button[type="submit"]').click();
  await expect(secondPage.locator('#activeGroupName')).toHaveText('رفقاء البيام 2027');
  await expect(secondPage.locator('#groupMemberCount')).toContainText('2');
  await expect(secondPage.locator('#deleteGroup')).toBeHidden();
  await expect(secondPage.locator('#copyInvite')).toBeHidden();
  expect(state.members.map(member => member.user_id)).toContain(secondId);
  await firstContext.close();
  await secondContext.close();
});
test('homepage exposes unified navigation and destination pages load on demand', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => console.log('BROWSER CONSOLE', message.text()));
  await mockPublicSupabase(page);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toContainText('طريقك إلى');
  await expect(page.locator('#mainNav a')).toHaveCount(7);
  await expect(page.locator('#lessons')).toBeHidden();
  await expect(page.locator('#chat')).toBeHidden();
  await expect(page.locator('#aiTutor')).toBeHidden();
  await expect(page.locator('#mainNav')).toBeVisible();
  await page.locator('.home-shortcut[href="/lessons"]').click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.locator('#lessonList article')).toHaveCount(79);
  await expect(page.locator('#mainNav')).toBeVisible();
  await expect(page.locator('#mainNav a[href="/exams"]')).toBeVisible();
  await page.locator('#mainNav a[href="/assistant"]').click();
  await expect(page.locator('#aiTutor')).toBeVisible();
  await expect(page.locator('#mainNav')).toBeVisible();
  await expect(page.locator('#aiMessages')).toContainText('مرحبًا بك! أنا النجاح');
  expect(pageErrors).toEqual([]);
});


test('learning path assessment saves a submitted answer and unlocks stage completion only after passing', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await loginAiTestStudent(page, '77777777-7777-4777-8777-777777777777');
  const question = {
    id: 'question-1', subject_id: 'subject-1', lesson_id: 'lesson-1',
    skill_code: 'AR_TEST_SKILL', skill_label: 'تمييز المؤشرات',
    difficulty: 1, question_type: 'multiple_choice',
    prompt: 'أي خيار يمثل إجابة صحيحة للاختبار التجريبي؟',
    options: [{ label: 'الإجابة الصحيحة', value: 'B' }, { label: 'إجابة أخرى', value: 'A' }],
    max_points: 1
  };
  let savedAttempts = [];
  let savedAnswers = [];
  let draftAnswers = [];
  let saveCalls = 0;
  await page.route('**/rest/v1/practice_questions**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([question]) }));
  await page.route('**/rest/v1/practice_attempts**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(savedAttempts) }));
  await page.route('**/rest/v1/practice_attempt_answers**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(draftAnswers.length ? draftAnswers : savedAnswers) }));
  const sessionQuestions = () => [{
    ...question,
    response: draftAnswers[0]?.response ?? null,
    answer_version: draftAnswers[0]?.answer_version ?? 0,
    saved_at: draftAnswers[0]?.saved_at ?? null
  }];
  await page.route('**/rest/v1/rpc/start_learning_stage_session', async route => {
    if (!savedAttempts.some(item => item.status === 'in_progress')) {
      savedAttempts = [{ id: 'attempt-draft-1', student_id: '77777777-7777-4777-8777-777777777777', status: 'in_progress', score: null, correct_count: 0, objective_questions: 0, pending_review_count: 0, context: { kind: 'learning_stage', lesson_id: 'lesson-1' }, started_at: new Date().toISOString() }];
      draftAnswers = [{ attempt_id: 'attempt-draft-1', question_id: 'question-1', response: null, answer_version: 0, saved_at: null }];
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      session_id: 'session-1', attempt_id: 'attempt-draft-1', mode: 'practice',
      lesson_id: 'lesson-1', question_count: 1, expires_at: new Date(Date.now()+3600000).toISOString(),
      questions: sessionQuestions()
    }) });
  });
  await page.route('**/rest/v1/rpc/get_learning_stage_session', async route => {
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      session_id: 'session-1', attempt_id: 'attempt-draft-1', status: 'in_progress',
      questions: sessionQuestions()
    }) });
  });
  await page.route('**/rest/v1/rpc/save_learning_stage_answer', async route => {
    const payload = route.request().postDataJSON();
    const answer = draftAnswers.find(item => item.question_id === payload.p_question_id && item.attempt_id === payload.p_attempt_id);
    if (!answer || answer.answer_version !== payload.p_expected_version) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: '40001', message: 'answer_version_conflict' }) });
    answer.response = payload.p_response;
    answer.answer_version += 1;
    answer.saved_at = new Date().toISOString();
    saveCalls += 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ attempt_id: payload.p_attempt_id, question_id: payload.p_question_id, answer_version: answer.answer_version, saved_at: answer.saved_at }) });
  });
  await page.route('**/rest/v1/rpc/finalize_learning_stage_attempt', async route => {
    savedAttempts = [{ ...savedAttempts[0], status: 'submitted', score: 100, correct_count: 1, objective_questions: 1, pending_review_count: 0, submitted_at: new Date().toISOString() }];
    savedAnswers = [{ attempt_id: 'attempt-draft-1', question_id: 'question-1', response: 'B', is_correct: true, feedback: 'إجابة صحيحة.', points: 1 }];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ attempt_id: 'attempt-draft-1', total_questions: 1, objective_questions: 1, score: 100, status: 'submitted', correct_count: 1, pending_review_count: 0, answers: [{ question_id: 'question-1', response: 'B', is_correct: true, feedback: 'إجابة صحيحة.', points: 1, correct_answer: 'B', explanation: 'تفسير الاختيار.' }] }) });
  });
  await page.route('**/rest/v1/rpc/complete_learning_stage_lesson', async route => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lesson_id: 'lesson-1', completed: true })
    });
  });

  await page.goto('/');
  await expect(page.locator('#mainNav a[href="/learn"]')).toBeVisible();
  await page.locator('.home-subject-card [data-learning-open-subject]').first().click();
  await expect(page).toHaveURL(/\/learn\?subject=subject-1$/);
  await expect(page.locator('#learningPaths')).toBeVisible();
  await expect(page.locator('#learningPathContent')).toContainText('اللغة العربية');
  await expect(page.locator('.learning-path-header h2')).toHaveText('اللغة العربية');
  await page.locator('[data-learning-open-stage="lesson-1"]').click();
  await expect(page.locator('.learning-stage-view h2')).toContainText('التوكيد');
  await expect(page.locator('.learning-rich-text')).toContainText('التوكيد اللفظي');
  await expect(page.locator('[data-learning-submit-assessment="lesson-1"]')).toBeVisible();
  await expect(page.locator('[data-learning-complete="lesson-1"]')).toHaveCount(0);
  await page.locator('[data-learning-answer="question-1"]').first().check();
  await expect.poll(() => saveCalls).toBeGreaterThan(0);
  await expect(page.locator('#learningAutosaveStatus')).toContainText('حُفظت إجاباتك تلقائياً');
  await page.reload();
  await expect(page.locator('[data-learning-answer="question-1"]').first()).toBeChecked();
  await expect(page.locator('#learningAutosaveStatus')).toContainText('تُستعاد الأسئلة وإجاباتك المحفوظة');
  await page.locator('[data-learning-submit-assessment="lesson-1"]').click();
  await expect(page.locator('.learning-stage-assessment')).toContainText('100.0%');
  await expect(page.locator('[data-learning-complete="lesson-1"]')).toBeVisible();
  await page.locator('[data-learning-complete="lesson-1"]').click();
  await expect(page.locator('.learning-stage-view')).toContainText('أنجزت هذه المرحلة');
  await expect(page.locator('.learning-stage-view')).toContainText('أمثلة توضيحية');
  await page.locator('[data-learning-back="subject"]').click();
  await expect(page.locator('.learning-path-header h2')).toHaveText('اللغة العربية');
  await page.locator('[data-learning-back="catalog"]').click();
  await expect(page.locator('.learning-subject-card')).toHaveCount(9);
  expect(pageErrors).toEqual([]);
});

test('assistant attachment menu exposes a camera capture input and voice recording remains visible on phones', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/assistant');
  await expect(page.locator('#aiAttachBtn')).toBeVisible();
  await page.locator('#aiAttachBtn').click();
  await expect(page.locator('[data-ai-attach="camera"]')).toBeVisible();
  await expect(page.locator('#aiCameraAttachment')).toHaveAttribute('capture', 'environment');
  await expect(page.locator('[data-ai-attach="camera-front"]')).toBeVisible();
  await expect(page.locator('#aiFrontCameraAttachment')).toHaveAttribute('capture', 'user');
  await expect(page.locator('#aiVoiceRecordBtn')).toBeVisible();
  await expect(page.locator('#aiDictateBtn')).toBeVisible();
  await expect(page.locator('#aiSendBtn')).toBeVisible();
  await page.locator('#aiCameraAttachment').setInputFiles({ name: 'camera-test.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5Z8AAAAASUVORK5CYII=', 'base64') });
  await expect(page.locator('.ai-file-preview-image')).toBeVisible();
  await expect(page.locator('#aiFilePreview')).toContainText('camera-test.png');
});

test('super-admin sees the normal public homepage until the account button is pressed', async ({ page }) => {
  await loginAiTestStudent(page, '88888888-8888-4888-8888-888888888888', 'super_admin');
  await page.goto('/');
  await expect(page.locator('.hero h1')).toContainText('طريقك إلى');
  await expect(page.locator('#mainNav a')).toHaveCount(7);
  await expect(page.locator('#adminModal')).toBeHidden();
  await expect(page.locator('#adminQuickNav')).toBeHidden();
  await page.locator('#accountBtn').click();
  await expect(page).toHaveURL(/\/admin\/overview$/);
  await expect(page.locator('#adminModal')).toBeVisible();
  await expect(page.locator('#adminQuickNav')).toBeVisible();
});

test('exam navigation remains visible and quarterly exam controls are available', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/');
  await page.locator('#mainNav a[href="/exams"]').click();
  await expect(page).toHaveURL(/\/exams$/);
  await expect(page.locator('#mainNav')).toBeVisible();
  await expect(page.locator('#quarterlyExamList')).toBeVisible();
  await expect(page.locator('#examFilterType')).toBeVisible();
  await expect(page.locator('#examFilterType option[value="الفصل الأول"]')).toHaveText('الفصل الأول');
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  await expect(page.locator('#examList')).toBeVisible();
  expect(html).toContain('name="exam_type"');
});

test('lesson details, deep links, الفصل grouping and search work', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/lessons');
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


test('BEM archive exposes only platform-hosted PDF files, never external platform links', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockPublicSupabase(page);
  await page.goto('/exams');
  await expect(page.locator('#examList')).toContainText('لا توجد مواضيع شهادة التعليم المتوسط بصيغة PDF');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,nofollow');
  await expect(page.locator('#exams a[href^="http"]')).toHaveCount(0);
  await expect(page.locator('#examArchiveList')).toHaveCount(0);
  await expect(page.locator('#aiTutor')).toBeHidden();
  await expect(page.locator('#aiPersonalPanel')).toBeHidden();
  await expect(page.locator('#accountActionBtn')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('BEM PDF cards open the embedded viewer and offer optional downloads only for platform files', async ({ page }) => {
  await mockPublicSupabase(page, { exam_papers: [{
    id: 'bem-2025-math',
    title: 'امتحان الرياضيات 2025',
    subject_id: subjects[1].id,
    year: 2025,
    exam_type: 'BEM',
    image_paths: ['papers/bem/2025/math.pdf', 'https://external.example/paper.pdf'],
    solution_paths: ['solutions/bem/2025/math.pdf'],
    is_published: true,
    is_official: true,
    verification_status: 'verified',
    duration_minutes: 120
  }] });
  await page.route('**/files/exams/**', route => route.fulfill({status:404,contentType:'text/plain',body:'PDF unavailable'}));
  await page.goto('/exams');
  await expect(page.locator('#examList')).toContainText('امتحان الرياضيات 2025');
  await expect(page.locator('#examList [data-open-exam-pdf]')).toHaveCount(2);
  await expect(page.locator('#examList a[href^="/files/exams/"]')).toHaveCount(2);
  await expect(page.locator('#examList a[href*="?download=1"]')).toHaveCount(2);
  await expect(page.locator('#examList a[href*="external.example"]')).toHaveCount(0);
  await page.locator('#examList [data-open-exam-pdf]').first().click();
  await expect(page.locator('#examPdfModal')).toBeVisible();
  await expect(page.locator('#examPdfStatus')).toContainText('تعذر تحميل ملف الامتحان');
  await expect(page).toHaveURL(/\/exams$/);
});

test('verified BEM exam session saves, resumes and submits a digital answer sheet', async ({ page }) => {
  const exam = {
    id: 'bem-verified-2025-math',
    title: 'امتحان الرياضيات 2025',
    subject_id: subjects[1].id,
    year: 2025,
    exam_type: 'BEM',
    image_paths: ['papers/bem/2025/math.pdf'],
    solution_paths: [],
    is_published: true,
    is_official: true,
    verification_status: 'verified',
    duration_minutes: null,
    institution_id: null
  };
  await loginAiTestStudent(page, '51000000-0000-4000-8000-000000000901', 'student', { exam_papers: [exam] });
  const saved = [];
  let starts = 0;
  let submitted = false;
  await page.route('**/rest/v1/rpc/start_bem_exam_session', route => {
    starts += 1;
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        session_id: 'bem-session-test-1', status: 'in_progress',
        duration_seconds: null, started_at: new Date().toISOString(),
        due_at: null, last_saved_at: new Date().toISOString(), resumed: starts > 1
      })
    });
  });
  await page.route('**/rest/v1/bem_exam_session_answers**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(saved)
  }));
  await page.route('**/rest/v1/rpc/save_bem_exam_session_answer', async route => {
    const payload = route.request().postDataJSON();
    let item = saved.find(x => x.question_ref === payload.p_question_ref);
    if (!item) {
      item = { question_ref: payload.p_question_ref, response: payload.p_response, answer_version: 0, saved_at: new Date().toISOString() };
      saved.push(item);
    } else if (item.answer_version !== payload.p_expected_version) {
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: 'answer_version_conflict' }) });
    } else {
      item.response = payload.p_response;
      item.answer_version += 1;
      item.saved_at = new Date().toISOString();
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ session_id: payload.p_session_id, question_ref: item.question_ref, answer_version: item.answer_version, saved_at: item.saved_at })
    });
  });
  await page.route('**/rest/v1/rpc/submit_bem_exam_session', async route => {
    submitted = true;
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ session_id: 'bem-session-test-1', status: 'submitted', submitted_at: new Date().toISOString(), answers: saved.map(x => ({ question_ref: x.question_ref, response: x.response })), idempotent: false })
    });
  });
  await page.goto('/exams');
  await expect(page.locator('#examList')).toContainText('امتحان الرياضيات 2025');
  await expect(page.locator('#examList [data-start-bem-session="bem-verified-2025-math"]')).toHaveCount(1);
  await page.locator('#examList [data-start-bem-session="bem-verified-2025-math"]').click();
  await expect(page.locator('#bemSimulatorModal')).toBeVisible();
  await expect(page.locator('#bemSimulatorTimer')).toContainText('المدة غير محددة');
  await page.locator('#bemSimulatorAnswers input[data-bem-question-ref]').first().fill('التمرين 1 - السؤال 1');
  await page.locator('#bemSimulatorAnswers textarea[data-bem-response]').first().fill('الإجابة التجريبية للحفظ والاستعادة');
  await expect.poll(() => saved.length).toBe(1);
  await expect(page.locator('#bemSimulatorSaveStatus')).toContainText('تم حفظ الإجابة تلقائياً');
  await page.locator('#bemSimulatorClose').click();
  await page.locator('#examList [data-start-bem-session="bem-verified-2025-math"]').click();
  await expect(page.locator('#bemSimulatorModal')).toBeVisible();
  await expect(page.locator('#bemSimulatorAnswers textarea[data-bem-response]').first()).toHaveValue('الإجابة التجريبية للحفظ والاستعادة');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#bemSimulatorSubmit').click();
  await expect.poll(() => submitted).toBe(true);
  await expect(page.locator('#bemSimulatorSessionState')).toContainText('تم تسليم المحاولة');
  await expect(page.locator('#bemSimulatorAnswers textarea[data-bem-response]').first()).toBeDisabled();
});
test('assistant plus menu opens searchable lesson picker and keeps attachment inputs hidden by default', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/assistant');
  await expect(page.locator('#aiAttachBtn')).toBeVisible();
  await expect(page.locator('#aiAttachMenu')).toBeHidden();
  await expect(page.locator('#aiAttachment')).toBeHidden();
  await page.locator('#aiAttachBtn').click();
  await expect(page.locator('#aiAttachMenu')).toBeVisible();
  await page.locator('[data-ai-attach="lesson"]').click();
  await expect(page.locator('#aiLessonPicker')).toBeVisible();
  await expect(page.locator('#aiLessonSelect option').nth(1)).toBeAttached({ timeout: 10000 });
  await page.locator('#aiLessonSearch').fill('الدالة الخطية');
  await expect(page.locator('#aiLessonSelect option:not([hidden])')).toHaveCount(1);
  await expect(page.locator('#aiLessonSelect option:not([hidden])').first()).toContainText('الدالة الخطية');
});

test('AI history opens as an overlay drawer and chat fills the phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPublicSupabase(page);
  await page.goto('/assistant');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,nofollow');
  await expect(page.locator('#aiHistoryToggle')).toBeVisible();
  await page.locator('#aiHistoryToggle').click();
  await expect(page.locator('body')).toHaveClass(/ai-history-open/);
  await expect(page.locator('#aiHistoryPanel')).toBeVisible();
  await expect(page.locator('#aiHistoryBackdrop')).toBeVisible();
  const layout = await page.evaluate(() => ({
    drawerPosition: getComputedStyle(document.querySelector('#aiHistoryPanel')).position,
    chatHeight: document.querySelector('.ai-chat-panel').getBoundingClientRect().height,
    viewport: innerHeight,
    width: document.documentElement.scrollWidth
  }));
  expect(layout.drawerPosition).toBe('fixed');
  expect(layout.chatHeight).toBeGreaterThan(500);
  expect(layout.width).toBeLessThanOrEqual(390);
  await page.locator('#aiHistoryBackdrop').click();
  await expect(page.locator('body')).not.toHaveClass(/ai-history-open/);
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktop = await page.evaluate(() => ({ chatHeight: document.querySelector('.ai-chat-panel').getBoundingClientRect().height, chatWidth: document.querySelector('.ai-chat-panel').getBoundingClientRect().width, pageWidth: document.documentElement.scrollWidth }));
  expect(desktop.chatHeight).toBeGreaterThan(500);
  expect(desktop.chatWidth).toBeGreaterThan(700);
  expect(desktop.pageWidth).toBeLessThanOrEqual(1440);
  await page.locator('#aiHistoryToggle').click();
  await expect(page.locator('#aiHistoryPanel')).toBeVisible();
});


test('top navigation opens independent page routes instead of scrolling to sections', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/');
  await expect(page.locator('#lessons')).toBeHidden();
  await page.locator('.home-shortcut[href="/lessons"]').click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.locator('#lessons')).toBeVisible();
  await expect(page.locator('#exams')).toBeHidden();
  await page.locator('#mainNav a[href="/classroom"]').click();
  await expect(page).toHaveURL(/\/classroom$/);
  await expect(page.locator('#chat')).toBeVisible();
  await expect(page.locator('#lessons')).toBeHidden();
  await expect(page.locator('#exams')).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.locator('#lessons')).toBeVisible();
  await page.goto('/classroom');
  await expect(page.locator('#chat')).toBeVisible();
  await expect(page.locator('#lessons')).toBeHidden();
});


test('super-admin interface stays hidden for a student account', async ({ page }) => {
  await loginAiTestStudent(page, '66666666-6666-4666-8666-666666666666', 'student');
  await expect(page.locator('#aiAdminSidebar')).toBeHidden();
  await expect(page.locator('#aiAdminOnlyHeader')).toBeHidden();
  await page.locator('#accountBtn').click();
  await expect(page.locator('#adminModal')).toBeHidden();
});

test('super-admin controls stay hidden on the assistant page until account navigation', async ({ page }) => {
  await loginAiTestStudent(page, '77777777-7777-4777-8777-777777777777', 'super_admin');
  await expect(page.locator('#aiAdminSidebar')).toBeHidden();
  await expect(page.locator('#aiAdminOnlyHeader')).toBeHidden();
  await page.locator('#accountBtn').click();
  await expect(page).toHaveURL(/\/admin\/overview$/);
  await expect(page.locator('#adminModal')).toBeVisible();
  await expect(page.locator('#adminOverview')).toBeVisible();
  await expect(page.locator('#adminQuickNav')).toBeVisible();
});


test('super-admin quick navigation opens independent admin pages', async ({ page }) => {
  await loginAiTestStudent(page, '88888888-8888-4888-8888-888888888888', 'super_admin');
  await page.locator('#accountBtn').click();
  await expect(page).toHaveURL(/\/admin\/overview$/);
  await expect(page.locator('#adminModal')).toBeVisible();
  await page.locator('#adminQuickNav a[data-admin-page-link="/admin/users"]').click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.locator('#adminUsers')).toBeVisible();
  await expect(page.locator('#adminGroupPanel')).toBeHidden();
  await page.locator('#adminQuickNav a[data-admin-page-link="/admin/groups"]').click();
  await expect(page).toHaveURL(/\/admin\/groups$/);
  await expect(page.locator('#adminGroupPanel')).toBeVisible();
  await expect(page.locator('#adminUsers')).toBeHidden();
  await page.locator('#adminQuickNav a[data-admin-page-link="/admin/conversations"]').click();
  await expect(page).toHaveURL(/\/admin\/conversations$/);
  await expect(page.locator('#adminConversationMetrics')).toBeVisible();
  await expect(page.locator('#adminMetricCards')).toBeHidden();
});

test('PWA resources are served', async ({ page }) => {
  const manifest = await page.request.get('/manifest.webmanifest');
  const worker = await page.request.get('/sw.js');
  expect(manifest.ok()).toBeTruthy();
  expect(worker.ok()).toBeTruthy();
  expect((await manifest.json()).dir).toBe('rtl');
});


test('username login completes, account refresh does not deadlock, and logout restores guest state', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockPublicSupabase(page);
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'student@example.test', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { username: 'student-test' }, created_at: new Date().toISOString() };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const accessToken = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, aud: 'authenticated', role: 'authenticated', exp })}.test-signature`;
  await page.route('**/functions/v1/username-login', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ role: 'student', session: { access_token: accessToken, refresh_token: 'test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: exp, user } }) }));
  await page.route('**/rest/v1/profiles**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: user.id, username: 'student-test', full_name: 'طالب الاختبار', role: 'student', can_use_personal_ai_key: false }) }));
  await page.route('**/auth/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) }));
  await page.goto('/');
  await page.locator('#accountBtn').click();
  await page.locator('#username').fill('student-test');
  await page.locator('#password').fill('correct-test-password');
  await page.locator('#authSubmit').click();
  await expect(page.locator('#authModal')).toBeHidden({ timeout: 12000 });
  await expect(page.locator('#accountBtn')).toContainText('طالب الاختبار', { timeout: 12000 });
  await expect(page.locator('#accountActionBtn')).toBeVisible();
  await page.locator('#accountActionBtn').click();
  await expect(page.locator('#accountBtn')).toHaveText('دخول / حساب جديد', { timeout: 12000 });
  await expect(page.locator('#accountActionBtn')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('failed username login displays an error and re-enables the submit button', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.route('**/functions/v1/username-login', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }) }));
  await page.goto('/');
  await page.locator('#accountBtn').click();
  await page.locator('#username').fill('unknown-user');
  await page.locator('#password').fill('incorrect-test-password');
  await page.locator('#authSubmit').click();
  await expect(page.locator('#authMessage')).toContainText('غير صحيحة.');
  await expect(page.locator('#authSubmit')).toBeEnabled();
  await expect(page.locator('#authModal')).toBeVisible();
});


test('AI tutor displays the submitted question and returned answer, and exposes copy/edit actions', async ({ page }) => {
  const pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message));
  await loginAiTestStudent(page, '33333333-3333-4333-8333-333333333333');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.__copiedText = value; } } }));
  await page.route('**/functions/v1/ai-gateway', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }, body: JSON.stringify({ ok: true, content: 'هذه إجابة اختبارية ظاهرة في المحادثة.' }) });
  });
  await page.locator('#aiChatForm').evaluate(form => form.addEventListener('submit', () => { window.__aiSubmitSeen = true; }));
  await page.locator('#aiQuestion').fill('اشرح لي قاعدة في الرياضيات');
  await page.locator('#aiSendBtn').click();
  await expect(page.locator('#aiMessages .ai-message-wrap')).toHaveCount(2);
  expect(pageErrors).toEqual([]);
  await expect(page.locator('#aiMessages')).toContainText('اشرح لي قاعدة في الرياضيات');
  await expect(page.locator('#aiMessages')).toContainText('هذه إجابة اختبارية ظاهرة في المحادثة.');
  await page.locator('#aiMessages .ai-message-wrap[data-role="user"] [data-copy-ai]').click();
  await expect.poll(() => page.evaluate(() => window.__copiedText)).toBe('اشرح لي قاعدة في الرياضيات');
  await page.locator('#aiMessages .ai-message-wrap[data-role="assistant"] [data-copy-ai]').click();
  await expect.poll(() => page.evaluate(() => window.__copiedText)).toBe('هذه إجابة اختبارية ظاهرة في المحادثة.');
  await page.locator('#aiMessages .ai-message-wrap[data-role="user"] [data-edit-ai]').click();
  await page.locator('#aiMessages .ai-edit-area').fill('سؤال معدل للاختبار');
  await page.getByRole('button', { name: 'إرسال التعديل' }).click();
  await expect(page.locator('#aiMessages')).toContainText('سؤال معدل للاختبار');
  await expect(page.locator('#aiMessages')).toContainText('هذه إجابة اختبارية ظاهرة في المحادثة.');
});


test('AI conversations are saved, can be reopened, and new chats are independent', async ({ page }) => {
  const pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message));
  await loginAiTestStudent(page, '55555555-5555-4555-8555-555555555555');
  await page.route('**/functions/v1/ai-gateway', route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }, body: JSON.stringify({ ok: true, content: 'إجابة محفوظة للاختبار.' }) }));
  await page.locator('#aiQuestion').fill('ما معنى التناسب؟');
  await page.locator('#aiSendBtn').click();
  await expect(page.locator('#aiMessages')).toContainText('إجابة محفوظة للاختبار.');
  await expect(page.locator('#aiHistoryList .ai-history-row')).toHaveCount(1);
  await page.locator('#aiHistoryToggle').click();
  await page.locator('#aiNewConversation').click();
  await expect(page.locator('#aiMessages')).toContainText('مرحبًا بك');
  await page.locator('#aiHistoryList [data-ai-history]').first().click();
  await expect(page.locator('#aiMessages')).toContainText('ما معنى التناسب؟');
  await expect(page.locator('#aiMessages')).toContainText('إجابة محفوظة للاختبار.');
  expect(pageErrors).toEqual([]);
});

test('Arabic speech recognition replaces interim text instead of duplicating السلام عليكم', async ({ page }) => {
  await loginAiTestStudent(page, '99999999-9999-4999-8999-999999999999');
  await page.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        const result = { 0: { transcript: 'السلام عليكم' }, isFinal: false };
        this.onresult({ results: [result], resultIndex: 0 });
        const finalResult = { 0: { transcript: 'السلام عليكم' }, isFinal: true };
        this.onresult({ results: [finalResult], resultIndex: 0 });
      }
      stop() {}
    };
  });
  await page.locator('#aiDictateBtn').click();
  await expect(page.locator('#aiQuestion')).toHaveValue('السلام عليكم ');
});

test('long AI answers remain complete in the scrollable message history', async ({ page }) => {
  await loginAiTestStudent(page, '99999999-9999-4999-8999-999999999998');
  const longAnswer = 'هذه إجابة طويلة ومفصلة. '.repeat(500);
  await page.route('**/functions/v1/ai-gateway', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, content: longAnswer }) }));
  await page.locator('#aiQuestion').fill('اكتب شرحًا مفصلًا');
  await page.locator('#aiSendBtn').click();
  await expect(page.locator('#aiMessages')).toContainText('هذه إجابة طويلة ومفصلة.');
  const layout = await page.locator('#aiMessages').evaluate(el => ({ overflowY: getComputedStyle(el).overflowY, height: el.clientHeight, scrollHeight: el.scrollHeight, text: el.innerText }));
  expect(layout.overflowY).toBe('auto');
  expect(layout.scrollHeight).toBeGreaterThan(layout.height);
  expect(layout.text.split('هذه إجابة طويلة ومفصلة.').length - 1).toBe(500);
  await expect(page.locator('#aiChatForm')).toBeInViewport();
});

test('AI tutor stop button cancels a pending response and leaves the question visible', async ({ page }) => {
  const pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message));
  await loginAiTestStudent(page, '44444444-4444-4444-8444-444444444444');
  await page.route('**/functions/v1/ai-gateway', async route => {
    await new Promise(resolve => setTimeout(resolve, 5000));
    try { await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }, body: JSON.stringify({ ok: true, content: 'late response' }) }); } catch {}
  });
  await page.locator('#aiChatForm').evaluate(form => form.addEventListener('submit', () => { window.__aiSubmitSeen = true; }));
  await page.locator('#aiQuestion').fill('أوقف الإجابة بعد إرسال السؤال');
  await page.locator('#aiSendBtn').click();
  await expect(page.locator('#aiStopBtn')).toBeVisible();
  expect(pageErrors).toEqual([]);
  await page.locator('#aiStopBtn').click();
  await expect(page.locator('#aiMessages')).toContainText('تم إيقاف الرد.');
  await expect(page.locator('#aiMessages')).toContainText('أوقف الإجابة بعد إرسال السؤال');
  await expect(page.locator('#aiStopBtn')).toBeHidden();
});


test('super-admin-only assistant header and role-specific user explorer are present and guarded', async () => {
  const { readFile } = await import('node:fs/promises');
  const [html, js] = await Promise.all([readFile(new URL('../index.html', import.meta.url), 'utf8'), readFile(new URL('../src/main.js', import.meta.url), 'utf8')]);
  expect(html).not.toContain('id="aiAdminOnlyHeader"');
  expect(html).not.toContain('النجاح · محرك ذكاء اصطناعي متعدد النماذج');
  expect(html).toContain('النجاح – مساعدك الدراسي');
  expect(js).toContain("const isSuperAdmin=profile?.role==='super_admin'");
  expect(js).toContain("['adminOverview','adminQuickNav','aiAdminPanel','adminGroupPanel','lessonAdminPanel']");
  expect(js).toContain("'/lessons':{selector:'#lessons'");
  expect(js).toContain("'/assistant':{selector:'#aiTutor'");
  expect(js).toContain('main>section[hidden]{display:none!important} #adminModal[hidden],#adminModal.hidden{display:none!important}');
  expect(js).toContain('data-admin-role=');
  expect(html).toContain('adminUserSearchName');
  expect(html).toContain('adminUserSearchUsername');
  expect(html).toContain('adminUserSearchStatus');
  expect(html).toContain('adminUserSearchAi');
  expect(html).toContain('adminUserSearchInstitution');
  expect(js).toContain('function renderAdminRoleUsers()');
  expect(js).toContain('async function showAdminUserDetail(id)');
  expect(js).toContain('function showAdminConversation(id)');
  expect(js).toContain('لا يمكن استرجاع كلمة المرور الحالية');
});


test('reference navy-blue dashboard layout and password visibility control are present', async () => {
  const { readFile } = await import('node:fs/promises');
  const [html, js] = await Promise.all([readFile(new URL('../index.html', import.meta.url), 'utf8'), readFile(new URL('../src/main.js', import.meta.url), 'utf8')]);
  expect(html).toContain('class="site-header sticky top-0 z-40"');
  expect(html).toContain('id="mainNav"');
  expect(html).toContain('grid-template-areas:"history chat admin"');
  expect(html).toContain('id="aiAdminSidebar"');
  expect(html).toContain('background:linear-gradient(110deg,#082f58,#0b477e)');
  expect(html.indexOf('id="aiAdminSidebar"')).toBeGreaterThan(html.indexOf('class="ai-workspace"'));
  expect(js).toContain("document.body.dataset.role=profile?.role||'guest'");
  expect(js).toContain("new MutationObserver");
  expect(js).toContain("b.setAttribute('aria-pressed',String(show))");
  expect(js).toContain("input.type=show?'text':'password'");
});


test('password visibility toggle shows and hides the entered password', async ({ page }) => {
  await page.goto('/');
  await page.locator('#accountBtn').click();
  const password = page.locator('#password');
  await password.fill('correct-horse-123');
  await expect(password).toHaveAttribute('type', 'password');
  await page.locator('#authForm .password-toggle').click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(page.locator('#authForm .password-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#authForm .password-toggle').click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page.locator('#authForm .password-toggle')).toHaveAttribute('aria-pressed', 'false');
});


test('super-admin controls remain hidden until the account button is opened', async ({ page }) => {
  await loginAiTestStudent(page, '55555555-5555-4555-8555-555555555555', 'super_admin');
  await page.goto('/');
  await expect(page.locator('#aiAdminSidebar')).toBeHidden();
  await expect(page.locator('#adminModal')).toBeHidden();
  await page.locator('#accountBtn').click();
  await expect(page.locator('#adminModal')).toBeVisible();
  await expect(page.locator('#adminQuickNav')).toBeVisible();
});


test('published lessons still render when the exams endpoint is unavailable', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.route('**/rest/v1/exam_papers**', route => route.fulfill({
    status: 503, contentType: 'application/json',
    body: JSON.stringify({ message: 'temporary exam endpoint failure' })
  }));
  await page.goto('/');
  await expect(page.locator('#lessonList article')).toHaveCount(79);
  await page.locator('#mainNav a[href="/exams"]').click();
  await expect(page.locator('#examList [role="alert"]')).toContainText('تعذر تحميل الامتحانات');
  await expect(page.locator('#examList')).toContainText('تعذر تحميل الامتحانات');
  await expect(page.locator('#exams a[href^="http"]')).toHaveCount(0);
});

test('AI composer remains visible while only the message history scrolls on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPublicSupabase(page);
  await page.goto('/assistant');
  await expect(page.locator('#aiChatForm')).toBeVisible();
  const before = await page.evaluate(() => {
    const messages = document.querySelector('#aiMessages');
    messages.innerHTML = Array.from({ length: 35 }, (_, i) => '<p>رسالة اختبار طويلة رقم ' + i + ' لقياس مساحة المحادثة.</p>').join('');
    messages.scrollTop = 0;
    const form = document.querySelector('#aiChatForm').getBoundingClientRect();
    return { top: form.top, bottom: form.bottom, viewport: innerHeight, messageOverflow: getComputedStyle(messages).overflowY, messageHeight: messages.clientHeight, messageScroll: messages.scrollHeight, pageWidth: document.documentElement.scrollWidth };
  });
  await page.locator('#aiMessages').evaluate(el => { el.scrollTop = el.scrollHeight; });
  const after = await page.evaluate(() => {
    const form = document.querySelector('#aiChatForm').getBoundingClientRect();
    return { top: form.top, bottom: form.bottom, pageY: scrollY };
  });
  expect(before.messageOverflow).toBe('auto');
  expect(before.messageScroll).toBeGreaterThan(before.messageHeight);
  expect(before.bottom).toBeLessThanOrEqual(before.viewport);
  expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(2);
  expect(after.pageY).toBe(0);
  expect(before.pageWidth).toBeLessThanOrEqual(390);
});


test('homepage and assistant layout remain usable from 320px through 430px', async ({ page }) => {
  await mockPublicSupabase(page);
  for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.locator('#homeHub')).toBeVisible();
    await expect(page.locator('#homeSubjectGrid .home-subject-card')).toHaveCount(9);
    const homeWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(homeWidth).toBeLessThanOrEqual(width);

    await page.goto('/assistant');
    await expect(page.locator('#aiChatForm')).toBeVisible();
    const layout = await page.evaluate(() => {
      const messages = document.querySelector('#aiMessages');
      const form = document.querySelector('#aiChatForm');
      const question = document.querySelector('#aiQuestion');
      const rect = form.getBoundingClientRect();
      return {
        pageWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        messageOverflow: getComputedStyle(messages).overflowY,
        messageHeight: messages.clientHeight,
        composerBottom: rect.bottom,
        textareaHeight: question.getBoundingClientRect().height,
        mainNavVisible: getComputedStyle(document.querySelector('#mainNav')).display !== 'none'
      };
    });
    expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.messageOverflow).toBe('auto');
    expect(layout.messageHeight).toBeGreaterThanOrEqual(300);
    expect(layout.composerBottom).toBeLessThanOrEqual(844);
    expect(layout.textareaHeight).toBeGreaterThanOrEqual(100);
    expect(layout.mainNavVisible).toBeTruthy();
    await expect(page.locator('#aiSendBtn')).toBeVisible();
    await expect(page.locator('#aiAttachBtn')).toBeVisible();
  }
});


test('dark mode toggle is accessible and persists across app routes', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/');
  const toggle = page.locator('#themeToggle');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator('body')).toHaveClass(/dark-theme/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('alnajaah-theme'))).toBe('dark');
  await page.goto('/assistant');
  await expect(page.locator('body')).toHaveClass(/dark-theme/);
  await page.locator('#themeToggle').click();
  await expect(page.locator('body')).not.toHaveClass(/dark-theme/);
  expect(await page.evaluate(() => localStorage.getItem('alnajaah-theme'))).toBe('light');
});

test('model quota usage is located in model management, not statistics', async ({ page }) => {
  await loginAiTestStudent(page, '88888888-8888-4888-8888-888888888888', 'super_admin');
  await page.locator('#accountBtn').click();
  await expect(page.locator('#adminModal')).toBeVisible();
  const placement = await page.evaluate(() => ({
    modelPanelContains: !!document.querySelector('#aiAdminPanel #adminModelMetrics'),
    statisticsContains: !!document.querySelector('#adminOverview #adminModelMetrics'),
    heading: document.querySelector('#aiAdminPanel #adminModelMetrics')?.previousElementSibling?.textContent || ''
  }));
  expect(placement.modelPanelContains).toBeTruthy();
  expect(placement.statisticsContains).toBeFalsy();
  expect(placement.heading).toContain('استهلاك النماذج وإعادة ضبط الحصص');
});


test('super-admin dashboard remains usable without horizontal overflow on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAiTestStudent(page, '99999999-9999-4999-8999-999999999999', 'super_admin');
  await page.goto('/');
  await page.locator('#accountBtn').click();
  await expect(page.locator('#adminModal')).toBeVisible();
  const layout = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    nav: getComputedStyle(document.querySelector('#adminQuickNav')).overflowX
  }));
  expect(layout.document).toBeLessThanOrEqual(layout.viewport);
  expect(layout.nav).toBe('auto');
});


test('contact page is directly navigable and public contact channels render', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/contact');
  await expect(page.locator('#contactChannelsPublic')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'اتصل بنا' })).toBeVisible();
  await expect(page.locator('#contactChannelsPublic')).toContainText('لم تُضف إدارة المنصة وسائل تواصل بعد');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index,follow');
});

test('super-admin navigation includes contact channel management', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#adminQuickNav a[href="/admin/contact"]')).toHaveText('وسائل التواصل');
  await expect(page.locator('#contactChannelsForm')).toHaveCount(1);
});


test('adaptive practice page loads as an independent route and hides authoring from guests', async ({ page }) => {
  await mockPublicSupabase(page);
  await page.goto('/practice');
  await expect(page.locator('#practice')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'التدريب الذكي والمراجعة' })).toBeVisible();
  await expect(page.locator('#questionAuthorPanel')).toBeHidden();
  await expect(page.locator('#practiceStart')).toBeVisible();
});

test('student practice workspace shows personal learning progress but not content authoring', async ({ page }) => {
  await loginAiTestStudent(page, '88888888-8888-4888-8888-888888888888', 'student');
  await page.goto('/practice');
  await expect(page.locator('#practiceProgress')).toBeVisible();
  await expect(page.locator('#questionAuthorPanel')).toBeHidden();
  await expect(page.locator('#practiceSkills')).toBeVisible();
});

test('only super-admin can access practice question and review-card authoring tools', async ({ page }) => {
  await loginAiTestStudent(page, '77777777-7777-4777-8777-777777777777', 'super_admin');
  await page.goto('/practice');
  await expect(page.locator('#questionAuthorPanel')).toBeVisible();
  await expect(page.locator('#questionAuthorForm')).toBeVisible();
  await expect(page.locator('#reviewCardAuthorForm')).toBeVisible();
});


test('assigned teachers see written-answer review but not super-admin authoring', async ({ page }) => {
  await loginAiTestStudent(page, '66666666-6666-4666-8666-666666666666', 'teacher');
  await page.goto('/practice');
  await expect(page.locator('#teacherReviewPanel')).toBeVisible();
  await expect(page.locator('#questionAuthorPanel')).toBeHidden();
});
