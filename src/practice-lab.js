const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const difficultyLabel = (value) => ({ 1: 'سهل', 2: 'متوسط', 3: 'متقدم' }[value] || 'متوسط');

export function initPracticeLab({ db, getUser, getProfile, getSubjects, toast }) {
  const root = $('practice');
  if (!root || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  let questions = [];
  let activeQuestions = [];
  let activeIndex = 0;
  let answers = new Map();
  let revealedCard = false;
  let currentReviewCard = null;
  let lastResult = null;
  let busy = false;

  const notify = (message) => toast?.(message);
  const setStatus = (message, isError = false) => {
    const target = $('practiceStatus');
    if (!target) return;
    target.textContent = message;
    target.className = isError ? 'text-sm text-rose-700 mt-3' : 'text-sm muted mt-3';
  };
  const currentUser = () => getUser?.();
  const currentProfile = () => getProfile?.();
  const subjectName = (id) => (getSubjects?.() || []).find((subject) => subject.id === id)?.name || 'مادة غير محددة';

  function renderSubjectOptions() {
    const options = (getSubjects?.() || []).map((subject) =>
      '<option value="' + escapeHtml(subject.id) + '">' + escapeHtml(subject.name) + '</option>'
    ).join('');
    ['practiceSubject', 'questionSubject', 'reviewCardSubject'].forEach((id) => {
      const select = $(id);
      if (select) select.innerHTML = '<option value="">كل المواد</option>' + options;
    });
  }

  async function loadQuestionBank() {
    const { data, error } = await db.from('practice_questions')
      .select('id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(250);
    if (error) {
      if (error.code === '42P01' || /practice_questions/i.test(error.message || '')) {
        setStatus('منظومة التدريب قيد التهيئة. سيظهر بنك الأسئلة بعد اعتماد ترحيل قاعدة البيانات.', true);
        return;
      }
      setStatus('تعذر تحميل بنك الأسئلة: ' + error.message, true);
      return;
    }
    questions = data || [];
    const count = $('practiceQuestionCount');
    if (count) count.textContent = String(questions.length);
    renderQuestionBankState();
  }

  function renderQuestionBankState() {
    const target = $('practiceBankSummary');
    if (!target) return;
    if (!questions.length) {
      target.innerHTML = '<div class="card p-5"><b>بنك الأسئلة ينتظر المحتوى المعتمد</b><p class="muted text-sm mt-2 leading-7">لن نضيف أسئلة مولدة أو غير موثقة على أنها أسئلة رسمية. يستطيع المسؤول الأعلى إدخال أسئلة موثقة بمصدرها ومراجعتها قبل إتاحتها للتلاميذ.</p></div>';
      return;
    }
    const bySubject = new Map();
    questions.forEach((question) => bySubject.set(question.subject_id, (bySubject.get(question.subject_id) || 0) + 1));
    target.innerHTML = '<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">' +
      [...bySubject.entries()].map(([id, total]) =>
        '<article class="card p-4"><b>' + escapeHtml(subjectName(id)) + '</b><p class="text-sm muted mt-1">' + total + ' سؤال معتمد</p></article>'
      ).join('') + '</div>';
  }

  function getFilteredQuestions() {
    const subjectId = $('practiceSubject')?.value || '';
    const difficulty = $('practiceDifficulty')?.value || '';
    return questions.filter((question) =>
      (!subjectId || question.subject_id === subjectId) &&
      (!difficulty || String(question.difficulty) === difficulty)
    );
  }

  function startPractice() {
    if (!currentUser() || currentProfile()?.role !== 'student') {
      notify('سجّل الدخول بحساب تلميذ لبدء التدريب وحفظ النتائج.');
      return;
    }
    const pool = getFilteredQuestions();
    const requested = Math.min(30, Math.max(1, Number($('practiceCount')?.value || 10)));
    if (!pool.length) {
      setStatus('لا توجد أسئلة معتمدة تطابق هذه التصفية بعد. اختر مادة أخرى أو انتظر اعتماد أسئلة موثقة.');
      return;
    }
    activeQuestions = [...pool].sort(() => Math.random() - 0.5).slice(0, requested);
    activeIndex = 0;
    answers = new Map();
    lastResult = null;
    $('practiceResult').innerHTML = '';
    $('practiceSession').classList.remove('hidden');
    renderActiveQuestion();
    $('practiceSession').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderActiveQuestion() {
    const target = $('practiceQuestion');
    const question = activeQuestions[activeIndex];
    if (!target || !question) return;
    const saved = answers.get(question.id);
    let answerControl = '';
    if (question.question_type === 'multiple_choice') {
      answerControl = '<div class="grid gap-2 mt-4">' + (question.options || []).map((option) => {
        const selected = saved !== undefined && JSON.stringify(saved) === JSON.stringify(option.value);
        return '<label class="practice-option flex items-center gap-3 card p-3 cursor-pointer"><input type="radio" name="practiceAnswer" value="' +
          escapeHtml(JSON.stringify(option.value)) + '"' + (selected ? ' checked' : '') + '><span>' + escapeHtml(option.label || option.text || option.value) + '</span></label>';
      }).join('') + '</div>';
    } else if (question.question_type === 'true_false') {
      answerControl = '<div class="flex gap-3 mt-4"><label class="practice-option card p-3 flex-1"><input type="radio" name="practiceAnswer" value="true"' +
        (saved === true ? ' checked' : '') + '> صحيح</label><label class="practice-option card p-3 flex-1"><input type="radio" name="practiceAnswer" value="false"' +
        (saved === false ? ' checked' : '') + '> خطأ</label></div>';
    } else if (question.question_type === 'essay') {
      answerControl = '<textarea id="practiceFreeAnswer" class="field mt-4" rows="5" maxlength="5000" placeholder="اكتب إجابتك هنا...">' + escapeHtml(saved || '') + '</textarea>';
    } else {
      answerControl = '<input id="practiceFreeAnswer" class="field mt-4" maxlength="1000" placeholder="اكتب إجابتك باختصار..." value="' + escapeHtml(saved || '') + '">';
    }
    target.innerHTML = '<div class="flex flex-wrap justify-between gap-2 text-xs muted"><span>السؤال ' + (activeIndex + 1) + ' من ' + activeQuestions.length + '</span><span>' +
      escapeHtml(subjectName(question.subject_id)) + ' · ' + escapeHtml(difficultyLabel(question.difficulty)) + '</span></div>' +
      '<h3 class="text-lg md:text-xl font-black leading-8 mt-4">' + escapeHtml(question.prompt) + '</h3>' +
      '<p class="text-xs muted mt-2">المهارة: ' + escapeHtml(question.skill_label) + '</p>' + answerControl +
      '<div class="flex flex-wrap justify-between gap-2 mt-5"><button id="practicePrevious" type="button" class="btn soft"' +
      (activeIndex === 0 ? ' disabled' : '') + '>السابق</button><button id="practiceNext" type="button" class="btn primary">' +
      (activeIndex === activeQuestions.length - 1 ? 'مراجعة الإجابات' : 'التالي') + '</button></div>';
    $('practicePrevious')?.addEventListener('click', () => { saveCurrentAnswer(); activeIndex = Math.max(0, activeIndex - 1); renderActiveQuestion(); });
    $('practiceNext')?.addEventListener('click', () => {
      saveCurrentAnswer();
      if (activeIndex < activeQuestions.length - 1) { activeIndex += 1; renderActiveQuestion(); }
      else renderSubmissionReview();
    });
  }

  function saveCurrentAnswer() {
    const question = activeQuestions[activeIndex];
    if (!question) return;
    let response;
    if (question.question_type === 'multiple_choice') {
      const selected = document.querySelector('input[name="practiceAnswer"]:checked');
      if (!selected) { answers.delete(question.id); return; }
      try { response = JSON.parse(selected.value); } catch { return; }
    } else if (question.question_type === 'true_false') {
      const selected = document.querySelector('input[name="practiceAnswer"]:checked');
      if (!selected) { answers.delete(question.id); return; }
      response = selected.value === 'true';
    } else {
      response = $('practiceFreeAnswer')?.value?.trim() || '';
    }
    if (response !== '') answers.set(question.id, response);
    else answers.delete(question.id);
  }

  function renderSubmissionReview() {
    const target = $('practiceQuestion');
    const unanswered = activeQuestions.filter((question) => !answers.has(question.id)).length;
    target.innerHTML = '<h3 class="text-xl font-black">مراجعة الإجابات قبل التسليم</h3><p class="muted text-sm mt-2">أجبت عن ' +
      answers.size + ' من ' + activeQuestions.length + ' أسئلة. الأسئلة غير المجابة: ' + unanswered + '.</p>' +
      '<div class="flex flex-wrap gap-2 mt-5"><button id="practiceBackToQuestions" class="btn soft" type="button">العودة للأسئلة</button>' +
      '<button id="practiceSubmit" class="btn primary" type="button"' + (busy ? ' disabled' : '') + '>تسليم الإجابات والتصحيح</button></div>';
    $('practiceBackToQuestions').onclick = () => { activeIndex = 0; renderActiveQuestion(); };
    $('practiceSubmit').onclick = submitAttempt;
  }

  async function submitAttempt() {
    if (busy) return;
    busy = true;
    const button = $('practiceSubmit');
    if (button) { button.disabled = true; button.textContent = 'جار التصحيح والحفظ...'; }
    const payload = activeQuestions.map((question) => ({
      question_id: question.id,
      response: answers.has(question.id) ? answers.get(question.id) : null
    }));
    const mode = $('practiceMode')?.value || 'practice';
    const { data, error } = await db.rpc('submit_practice_attempt', { p_answers: payload, p_mode: mode });
    busy = false;
    if (error) {
      if (button) { button.disabled = false; button.textContent = 'تسليم الإجابات والتصحيح'; }
      notify('تعذر حفظ المحاولة: ' + error.message);
      return;
    }
    lastResult = data;
    activeQuestions = [];
    $('practiceSession').classList.add('hidden');
    renderResult(data);
    await loadStudentProgress();
    notify('تم حفظ المحاولة وتحليل المهارات التي تحتاج إلى مراجعة.');
  }

  function renderResult(result) {
    const target = $('practiceResult');
    if (!target) return;
    const score = result.score == null ? 'بانتظار المراجعة' : Number(result.score).toFixed(1) + '%';
    target.innerHTML = '<article class="card p-5 border border-emerald-200"><div class="flex flex-wrap items-center justify-between gap-3"><div><span class="badge">نتيجة المحاولة</span><h3 class="text-3xl font-black mt-2">' +
      escapeHtml(score) + '</h3><p class="text-sm muted mt-1">' + result.correct_count + ' إجابة صحيحة من ' + result.objective_questions + ' سؤال موضوعي</p></div>' +
      '<div class="text-sm"><p>عدد الأسئلة: ' + result.total_questions + '</p><p>تحتاج مراجعة بشرية: ' + result.pending_review_count + '</p></div></div>' +
      '<div class="mt-4 space-y-3">' + (result.answers || []).map((answer, index) => {
        const question = questions.find((item) => item.id === answer.question_id);
        return '<div class="rounded-xl bg-slate-50 p-3"><b>السؤال ' + (index + 1) + ': ' +
          (answer.is_correct === null ? 'محفوظ للمراجعة' : answer.is_correct ? 'إجابة صحيحة' : 'إجابة تحتاج إلى تصحيح') +
          '</b><p class="text-sm mt-1">' + escapeHtml(question?.prompt || '') + '</p>' +
          (answer.correct_answer !== null && answer.correct_answer !== undefined ? '<p class="text-sm mt-1">الإجابة المعتمدة: ' + escapeHtml(typeof answer.correct_answer === 'string' ? answer.correct_answer : JSON.stringify(answer.correct_answer)) + '</p>' : '') +
          (answer.explanation ? '<p class="text-sm muted mt-1">' + escapeHtml(answer.explanation) + '</p>' : '') + '</div>';
      }).join('') + '</div></article>';
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function loadStudentProgress() {
    const user = currentUser();
    if (!user || currentProfile()?.role !== 'student') {
      $('practiceProgress')?.classList.add('hidden');
      return;
    }
    $('practiceProgress')?.classList.remove('hidden');
    const [attempts, mastery, plan] = await Promise.all([
      db.from('practice_attempts').select('id,score,status,correct_count,objective_questions,pending_review_count,submitted_at,mode')
        .eq('student_id', user.id).order('submitted_at', { ascending: false }).limit(10),
      db.from('student_skill_mastery').select('subject_id,skill_code,skill_label,mastery_score,evidence_count,confidence,last_practiced_at')
        .eq('student_id', user.id).order('mastery_score', { ascending: true }).limit(30),
      db.from('student_study_plan_items').select('id,subject_id,skill_code,title,description,due_at,status,priority')
        .eq('student_id', user.id).in('status', ['pending', 'in_progress']).order('priority', { ascending: true }).order('due_at').limit(8)
    ]);
    if (attempts.error || mastery.error || plan.error) {
      setStatus('تعذر تحميل سجل التقدم. تحقق من ترحيل منظومة التدريب وصلاحيات الحساب.', true);
      return;
    }
    const attemptTarget = $('practiceHistory');
    if (attemptTarget) attemptTarget.innerHTML = attempts.data?.length ? attempts.data.map((item) =>
      '<div class="flex justify-between gap-3 border-b py-2 text-sm"><span>' + new Date(item.submitted_at).toLocaleDateString('ar-DZ') +
      ' · ' + escapeHtml(item.mode) + '</span><b>' + (item.score == null ? 'قيد المراجعة' : Number(item.score).toFixed(1) + '%') + '</b></div>'
    ).join('') : '<p class="muted text-sm">ستظهر محاولاتك هنا بعد أول تدريب.</p>';
    const skillTarget = $('practiceSkills');
    if (skillTarget) skillTarget.innerHTML = mastery.data?.length ? mastery.data.map((item) => {
      const percent = Math.round(Number(item.mastery_score) * 100);
      const confidence = Math.round(Number(item.confidence) * 100);
      return '<article class="card p-3"><div class="flex justify-between gap-2"><b>' + escapeHtml(item.skill_label) + '</b><span class="text-sm font-bold">' + percent + '%</span></div>' +
        '<div class="h-2 rounded-full bg-slate-100 mt-2 overflow-hidden"><div class="h-full bg-teal-600 rounded-full" style="width:' + percent + '%"></div></div>' +
        '<p class="text-xs muted mt-2">' + escapeHtml(subjectName(item.subject_id)) + ' · أدلة: ' + item.evidence_count + ' · ثقة التقدير: ' + confidence + '%</p></article>';
    }).join('') : '<p class="muted text-sm">لم يُقدّر مستوى مهاراتك بعد. ابدأ باختبار تشخيصي لبناء ملف تعلمك.</p>';
    const planTarget = $('practicePlan');
    if (planTarget) planTarget.innerHTML = plan.data?.length ? plan.data.map((item) =>
      '<article class="card p-3"><b>' + escapeHtml(item.title) + '</b><p class="text-xs muted mt-1">' + escapeHtml(subjectName(item.subject_id)) + ' · أولوية ' + item.priority + '</p>' +
      '<p class="text-sm mt-2">' + escapeHtml(item.description) + '</p><button type="button" class="btn soft text-xs mt-3" data-complete-plan="' + item.id + '">تسجيل إتمام المهمة</button></article>'
    ).join('') : '<p class="muted text-sm">ستنشأ توصيات شخصية تلقائياً عندما تكشف نتائجك عن مهارات تحتاج إلى دعم.</p>';
  }

  async function loadReviewCard() {
    const target = $('reviewCardArea');
    if (!target) return;
    const user = currentUser();
    if (!user || currentProfile()?.role !== 'student') {
      target.innerHTML = '<p class="muted text-sm">سجّل الدخول بحساب تلميذ لحفظ جدول المراجعة.</p>';
      return;
    }
    const [cards, schedules] = await Promise.all([
      db.from('review_cards').select('id,subject_id,card_type,front,back').eq('status', 'published').limit(100),
      db.from('student_review_schedule').select('card_id,due_at,interval_days').eq('student_id', user.id).order('due_at').limit(100)
    ]);
    if (cards.error || schedules.error) {
      target.innerHTML = '<p class="text-sm text-rose-700">تعذر تحميل بطاقات المراجعة.</p>';
      return;
    }
    const cardMap = new Map((cards.data || []).map((card) => [card.id, card]));
    const scheduleRows = schedules.data || [];
    const now = Date.now();
    const due = scheduleRows.filter((schedule) => new Date(schedule.due_at).getTime() <= now).map((schedule) => cardMap.get(schedule.card_id)).filter(Boolean);
    currentReviewCard = due[0] || (cards.data || []).find((card) => !scheduleRows.some((schedule) => schedule.card_id === card.id)) || null;
    revealedCard = false;
    if (!currentReviewCard) {
      const nextDue = scheduleRows[0]?.due_at;
      target.innerHTML = nextDue ? '<div class="card p-4"><b>أكملت مراجعة البطاقات المستحقة حالياً</b><p class="text-sm muted mt-1">موعد المراجعة التالية: ' + escapeHtml(new Date(nextDue).toLocaleDateString('ar-DZ')) + '</p></div>' : '<div class="card p-4"><b>لا توجد بطاقات مراجعة منشورة بعد</b><p class="text-sm muted mt-1">عند اعتماد بطاقات من المكتبة التعليمية ستظهر هنا وفق جدول المراجعة المتباعدة.</p></div>';
      return;
    }
    renderReviewCard();
  }

  function renderReviewCard() {
    const target = $('reviewCardArea');
    const card = currentReviewCard;
    if (!target || !card) return;
    target.innerHTML = '<article class="card p-5"><span class="badge">' + escapeHtml(subjectName(card.subject_id)) + ' · ' + escapeHtml(card.card_type) +
      '</span><p class="text-lg font-black leading-8 mt-4">' + escapeHtml(card.front) + '</p>' +
      (revealedCard ? '<div class="rounded-xl bg-teal-50 p-4 mt-4"><b>الإجابة</b><p class="leading-7 mt-2">' + escapeHtml(card.back) + '</p></div>' :
        '<button id="reviewReveal" class="btn primary mt-4" type="button">إظهار الإجابة</button>') +
      (revealedCard ? '<div class="mt-4"><p class="text-sm font-bold mb-2">كيف كان تذكرك للمعلومة؟</p><div class="grid grid-cols-3 sm:grid-cols-6 gap-2">' +
        [0,1,2,3,4,5].map((grade) => '<button type="button" class="btn soft review-grade" data-grade="' + grade + '">' + grade + '</button>').join('') +
        '</div><p class="text-xs muted mt-2">0 = لم أتذكر، 5 = تذكرت بسهولة. يتغير موعد المراجعة حسب تقييمك.</p></div>' : '') + '</article>';
    $('reviewReveal')?.addEventListener('click', () => { revealedCard = true; renderReviewCard(); });
    target.querySelectorAll('[data-grade]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      const { data, error } = await db.rpc('review_practice_card', {
        p_card_id: currentReviewCard.id,
        p_grade: Number(button.dataset.grade)
      });
      if (error) { button.disabled = false; notify('تعذر حفظ المراجعة: ' + error.message); return; }
      notify('تم حفظ التقييم. موعد المراجعة التالية: ' + new Date(data.due_at).toLocaleDateString('ar-DZ'));
      await loadReviewCard();
    }));
  }


  async function loadTeacherReviewQueue() {
    const role = currentProfile()?.role;
    const panel = $('teacherReviewPanel');
    if (!panel) return;
    if (!['teacher', 'institution_admin', 'super_admin'].includes(role)) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');
    const target = $('teacherReviewQueue');
    const { data, error } = await db.from('practice_attempt_answers')
      .select('id,response,answered_at,practice_questions!inner(id,prompt,question_type,skill_label,max_points,subjects(name)),practice_attempts!inner(id,student_id,submitted_at)')
      .is('is_correct', null)
      .eq('practice_attempts.status', 'needs_review')
      .order('answered_at', { ascending: true })
      .limit(50);
    if (error) {
      target.innerHTML = '<p class="text-sm text-rose-700">تعذر تحميل الإجابات المعلقة: ' + escapeHtml(error.message) + '</p>';
      return;
    }
    if (!data?.length) {
      target.innerHTML = '<div class="card p-4"><b>لا توجد إجابات كتابية بانتظار المراجعة</b><p class="text-sm muted mt-1">ستظهر هنا الإجابات التي تحتاج إلى تصحيح وفق صلاحيات المؤسسة والقسم.</p></div>';
      return;
    }
    target.innerHTML = data.map((item) => {
      const question = item.practice_questions;
      const attempt = item.practice_attempts;
      const responseText = typeof item.response === 'string' ? item.response : JSON.stringify(item.response ?? '');
      const maxPoints = Number(question.max_points || 1);
      return '<article class="card p-4" data-review-answer-card="' + item.id + '">' +
        '<div class="flex flex-wrap justify-between gap-2 text-xs muted"><span>' + escapeHtml(question.subjects?.name || '') + ' · ' + escapeHtml(question.skill_label || '') + '</span><span>محاولة ' + escapeHtml(String(attempt.id).slice(0, 8)) + '</span></div>' +
        '<h3 class="font-bold leading-7 mt-3">' + escapeHtml(question.prompt) + '</h3>' +
        '<div class="rounded-xl bg-slate-50 p-3 mt-3"><span class="text-xs muted">إجابة التلميذ</span><p class="text-sm leading-7 mt-1 whitespace-pre-wrap">' + escapeHtml(responseText) + '</p></div>' +
        '<div class="grid sm:grid-cols-[140px_1fr] gap-3 mt-3"><label class="text-sm font-bold">العلامة / ' + maxPoints + '<input data-review-points class="field mt-1" type="number" min="0" max="' + maxPoints + '" step="0.25" value="' + maxPoints + '"></label>' +
        '<label class="text-sm font-bold">ملاحظة تربوية<textarea data-review-feedback class="field mt-1" rows="2" maxlength="2000" placeholder="وضح مواضع الصواب والخطأ..."></textarea></label></div>' +
        '<button type="button" class="btn primary mt-3" data-review-answer="' + item.id + '">حفظ التصحيح</button></article>';
    }).join('');
  }

  async function reviewWrittenAnswer(event) {
    const button = event.target.closest('[data-review-answer]');
    if (!button) return;
    const card = button.closest('[data-review-answer-card]');
    const points = Number(card.querySelector('[data-review-points]')?.value);
    const max = Number(card.querySelector('[data-review-points]')?.max);
    const feedback = card.querySelector('[data-review-feedback]')?.value || '';
    if (!Number.isFinite(points) || points < 0 || points > max) {
      notify('أدخل علامة صحيحة ضمن المجال المحدد.');
      return;
    }
    button.disabled = true;
    button.textContent = 'جار حفظ التصحيح...';
    const { data, error } = await db.rpc('review_practice_answer', {
      p_answer_id: button.dataset.reviewAnswer,
      p_points: points,
      p_feedback: feedback
    });
    if (error) {
      button.disabled = false;
      button.textContent = 'حفظ التصحيح';
      notify('تعذر حفظ التصحيح: ' + error.message);
      return;
    }
    notify(data.score == null
      ? 'حُفظ التصحيح، وما زالت هناك إجابات أخرى قيد المراجعة.'
      : 'اكتملت مراجعة المحاولة. النتيجة: ' + Number(data.score).toFixed(1) + '%');
    await Promise.all([loadTeacherReviewQueue(), loadStudentProgress()]);
  }

  async function loadAdminQueue() {
    if (currentProfile()?.role !== 'super_admin') {
      $('questionAuthorPanel')?.classList.add('hidden');
      return;
    }
    $('questionAuthorPanel')?.classList.remove('hidden');
    const [{ data, error }, cards] = await Promise.all([
      db.from('practice_questions').select('id,prompt,skill_label,source_label,status,subjects(name)').in('status', ['draft', 'review']).order('created_at', { ascending: false }).limit(50),
      db.from('review_cards').select('id,front,source_label,status,subjects(name)').in('status', ['draft', 'review']).order('created_at', { ascending: false }).limit(50)
    ]);
    const target = $('questionReviewQueue');
    if (!target) return;
    if (error) { target.textContent = 'تعذر تحميل قائمة المراجعة: ' + error.message; return; }
    target.innerHTML = data?.length ? data.map((item) =>
      '<article class="card p-3"><b>' + escapeHtml(item.prompt) + '</b><p class="text-xs muted mt-1">' +
      escapeHtml(item.subjects?.name || '') + ' · ' + escapeHtml(item.skill_label) + ' · ' + escapeHtml(item.source_label || 'المصدر غير محدد') +
      '</p><div class="flex gap-2 mt-3"><button type="button" class="btn primary text-xs" data-approve-question="' + item.id + '">اعتماد ونشر</button>' +
      '<button type="button" class="btn soft text-xs" data-reject-question="' + item.id + '">رفض</button></div></article>'
    ).join('') : '<p class="muted text-sm">لا توجد أسئلة بانتظار المراجعة.</p>';
    const cardTarget = $('reviewCardQueue');
    if (cardTarget) cardTarget.innerHTML = cards.error ? '<p class="text-sm text-rose-700">تعذر تحميل بطاقات المراجعة: ' + escapeHtml(cards.error.message) + '</p>' : cards.data?.length ? cards.data.map((card) =>
      '<article class="card p-3"><b>' + escapeHtml(card.front) + '</b><p class="text-xs muted mt-1">' + escapeHtml(card.subjects?.name || '') + ' · ' + escapeHtml(card.source_label || '') + '</p>' +
      '<div class="flex gap-2 mt-3"><button type="button" class="btn primary text-xs" data-approve-card="' + card.id + '">اعتماد البطاقة</button><button type="button" class="btn soft text-xs" data-reject-card="' + card.id + '">رفض</button></div></article>'
    ).join('') : '<p class="muted text-sm">لا توجد بطاقات بانتظار المراجعة.</p>';
  }

  async function createQuestion(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    let options;
    let answer;
    try {
      options = values.get('question_type') === 'multiple_choice' ? JSON.parse(values.get('options') || '[]') : [];
      answer = JSON.parse(values.get('correct_answer_json'));
    } catch {
      notify('تحقق من صيغة JSON للخيارات والإجابة المعتمدة.');
      return;
    }
    const payload = {
      subject_id: values.get('subject_id'),
      lesson_id: values.get('lesson_id') || null,
      skill_code: values.get('skill_code'),
      skill_label: values.get('skill_label'),
      difficulty: Number(values.get('difficulty')),
      question_type: values.get('question_type'),
      prompt: values.get('prompt'),
      options,
      source_label: values.get('source_label'),
      correct_answer: answer,
      explanation: values.get('explanation')
    };
    const { data, error } = await db.rpc('admin_create_practice_question', { p_payload: payload });
    if (error) { notify('تعذر حفظ السؤال: ' + error.message); return; }
    form.reset();
    notify('حُفظ السؤال كمسودة. راجعه ثم اعتمده للنشر.');
    await loadAdminQueue();
  }

  async function createReviewCard(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload = { subject_id: values.get('subject_id'), lesson_id: values.get('lesson_id') || null, skill_code: values.get('skill_code'), card_type: values.get('card_type'), front: values.get('front'), back: values.get('back'), source_label: values.get('source_label') };
    const { error } = await db.rpc('admin_create_review_card', { p_payload: payload });
    if (error) { notify('تعذر حفظ بطاقة المراجعة: ' + error.message); return; }
    form.reset(); notify('حُفظت البطاقة كمسودة للمراجعة.'); await loadAdminQueue();
  }

  async function reviewQuestion(event) {
    const button = event.target.closest('[data-approve-question],[data-reject-question],[data-approve-card],[data-reject-card]');
    if (!button) return;
    const isCard = button.hasAttribute('data-approve-card') || button.hasAttribute('data-reject-card');
    const approve = button.hasAttribute('data-approve-question') || button.hasAttribute('data-approve-card');
    const id = button.dataset.approveQuestion || button.dataset.rejectQuestion || button.dataset.approveCard || button.dataset.rejectCard;
    button.disabled = true;
    const { error } = await db.rpc(isCard ? 'admin_review_review_card' : 'admin_review_practice_question', isCard ? { p_card_id: id, p_approve: approve } : { p_question_id: id, p_approve: approve });
    if (error) { button.disabled = false; notify('تعذر تحديث حالة السؤال: ' + error.message); return; }
    notify(approve ? (isCard ? 'تم اعتماد بطاقة المراجعة ونشرها.' : 'تم اعتماد السؤال ونشره.') : (isCard ? 'تم رفض البطاقة.' : 'تم رفض السؤال.'));
    await Promise.all([loadAdminQueue(), loadQuestionBank(), loadReviewCard()]);
  }

  function refreshForAccount() {
    renderSubjectOptions();
    loadStudentProgress();
    loadReviewCard();
    loadAdminQueue();
    loadTeacherReviewQueue();
  }

  $('practiceStart')?.addEventListener('click', startPractice);
  $('practiceSubject')?.addEventListener('change', () => setStatus('عدد الأسئلة المتاحة بعد التصفية: ' + getFilteredQuestions().length));
  $('questionAuthorForm')?.addEventListener('submit', createQuestion);
  $('reviewCardAuthorForm')?.addEventListener('submit', createReviewCard);
  $('questionReviewQueue')?.addEventListener('click', reviewQuestion);
  $('reviewCardQueue')?.addEventListener('click', reviewQuestion);
  $('teacherReviewQueue')?.addEventListener('click', reviewWrittenAnswer);
  $('practicePlan')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-complete-plan]');
    if (!button) return;
    button.disabled = true;
    const { error } = await db.rpc('complete_study_plan_item', { p_item_id: button.dataset.completePlan });
    if (error) { button.disabled = false; notify('تعذر تحديث المهمة: ' + error.message); return; }
    notify('أُنجزت المهمة.'); await loadStudentProgress();
  });
  window.addEventListener('alnajaah:account-ready', refreshForAccount);
  renderSubjectOptions();
  loadQuestionBank();
  refreshForAccount();
}
