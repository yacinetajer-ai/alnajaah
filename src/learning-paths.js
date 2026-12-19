const CORE_SUBJECTS = [
  'اللغة العربية','الرياضيات','اللغة الفرنسية','اللغة الإنجليزية',
  'علوم الطبيعة والحياة','العلوم الفيزيائية والتكنولوجيا',
  'التاريخ والجغرافيا','التربية الإسلامية','التربية المدنية'
];

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char]));

const hasLessonContent = lesson => Boolean(
  String(lesson?.detailed_content || '').trim() || String(lesson?.content || '').trim()
);

export function initLearningPaths({ db, getUser, getSubjects, getLessons, toast, showAuth }) {
  const root = document.getElementById('learningPathContent');
  if (!root || !db) return;
  let selectedSubjectId = new URLSearchParams(location.search).get('subject') || '';
  let activeLessonId = '';
  let completedIds = new Set();
  let progressError = '';
  let stageQuestions = [];
  let stageResult = null;
  let stageLoadingError = '';

  const coreSubjects = () => (getSubjects() || [])
    .filter(subject => subject.is_active !== false && CORE_SUBJECTS.includes(subject.name))
    .sort((a,b) => (a.sort_order || 0) - (b.sort_order || 0));

  const lessonsFor = subjectId => (getLessons() || [])
    .filter(lesson => lesson.subject_id === subjectId && lesson.is_published !== false)
    .sort((a,b) => {
      const termOrder = ['الفصل الأول','الفصل الثاني','الفصل الثالث','غير محدد'];
      const ta = termOrder.indexOf(a.term || 'غير محدد');
      const tb = termOrder.indexOf(b.term || 'غير محدد');
      return (ta - tb) || ((a.lesson_order || 0) - (b.lesson_order || 0)) ||
        String(a.title || '').localeCompare(String(b.title || ''), 'ar');
    });

  const groupsFor = lessons => {
    const groups = [];
    for (const lesson of lessons) {
      const label = [lesson.term || 'غير محدد', lesson.unit || 'دروس متنوعة'].join(' · ');
      let group = groups.find(item => item.label === label);
      if (!group) { group = { label, lessons: [] }; groups.push(group); }
      group.lessons.push(lesson);
    }
    return groups;
  };

  async function loadProgress() {
    const user = getUser();
    completedIds = new Set();
    progressError = '';
    if (!user?.id) return;
    const { data, error } = await db.from('lesson_progress')
      .select('lesson_id,completed_at')
      .eq('student_id', user.id);
    if (error) {
      progressError = 'تعذر تحميل تقدمك المحفوظ حالياً.';
      console.warn('Learning path progress could not be loaded:', error);
      return;
    }
    completedIds = new Set((data || []).map(row => row.lesson_id));
  }

  async function loadStageAssessment(lesson) {
    stageQuestions = [];
    stageResult = null;
    stageLoadingError = '';
    const { data, error } = await db.from('practice_questions')
      .select('id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,max_points')
      .eq('lesson_id', lesson.id)
      .eq('status', 'published')
      .order('created_at', { ascending: true })
      .limit(50);
    if (error) {
      stageLoadingError = 'تعذر تحميل اختبار هذه المرحلة حالياً.';
      console.warn('Learning stage questions could not be loaded:', error);
      return;
    }
    stageQuestions = data || [];
    const user = getUser();
    if (!user?.id || !stageQuestions.length) return;

    const { data: attempts, error: attemptsError } = await db.from('practice_attempts')
      .select('id,score,status,correct_count,objective_questions,pending_review_count,submitted_at')
      .eq('student_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(50);
    if (attemptsError || !attempts?.length) return;

    const { data: savedAnswers, error: answersError } = await db.from('practice_attempt_answers')
      .select('attempt_id,question_id,response,is_correct,feedback,points')
      .in('attempt_id', attempts.map(item => item.id));
    if (answersError || !savedAnswers?.length) return;

    const questionIds = [...new Set(savedAnswers.map(item => item.question_id))];
    const { data: linkedQuestions, error: linkedError } = await db.from('practice_questions')
      .select('id,lesson_id')
      .in('id', questionIds);
    if (linkedError || !linkedQuestions?.length) return;
    const stageQuestionIds = new Set(linkedQuestions.filter(item => item.lesson_id === lesson.id).map(item => item.id));
    for (const attempt of attempts) {
      const matching = savedAnswers.filter(item => item.attempt_id === attempt.id && stageQuestionIds.has(item.question_id));
      if (!matching.length) continue;
      stageResult = {
        ...attempt,
        answers: matching.map(item => ({
          question_id: item.question_id,
          response: item.response,
          is_correct: item.is_correct,
          feedback: item.feedback,
          points: item.points
        }))
      };
      break;
    }
  }

  function renderCatalog() {
    const subjects = coreSubjects();
    if (!subjects.length) {
      root.innerHTML = '<div class="card p-6">لا توجد مواد منشورة حالياً في مسارات التعلم.</div>';
      return;
    }
    const cards = subjects.map(subject => {
      const lessons = lessonsFor(subject.id);
      const done = lessons.filter(lesson => completedIds.has(lesson.id)).length;
      const percent = lessons.length ? Math.round(done / lessons.length * 100) : 0;
      const hasStarted = done > 0;
      return `<article class="learning-subject-card">
        <div class="learning-subject-top"><span class="learning-subject-icon">${subject.name.includes('رياض')?'∑':subject.name.includes('عربي')?'أ':subject.name.includes('فرنسي')?'🇫🇷':subject.name.includes('إنجليزي')?'🇬🇧':subject.name.includes('طبيعة')?'🧬':subject.name.includes('فيزي')?'⚛️':subject.name.includes('تاريخ')?'🌍':subject.name.includes('إسلام')?'☪️':'⚖️'}</span><span class="badge">${hasStarted?'بدأته':'متاح للبدء'}</span></div>
        <h3>${escapeHtml(subject.name)}</h3>
        <p>${lessons.length} درساً منشوراً في أرشيف المادة، مرتباً حسب الفصل والوحدة.</p>
        <div class="learning-progress-track"><span style="width:${percent}%"></span></div>
        <div class="learning-progress-meta"><span>${done} من ${lessons.length} مكتمل</span><b>${percent}%</b></div>
        <a class="btn primary" href="/learn?subject=${encodeURIComponent(subject.id)}" data-learning-open-subject="${escapeHtml(subject.id)}">${hasStarted?'متابعة المسار':'ابدأ المسار'}</a>
      </article>`;
    }).join('');
    root.innerHTML = `
      <div class="learning-overview-strip">
        <div><span class="badge">تعلم موجّه</span><h2>اختر مادة وابدأ رحلتك</h2><p>المراحل هنا مبنية على الدروس المنشورة فعلياً في المنصة، وليست وحدات منهجية مولّدة أو غير موثقة.</p></div>
        <div class="learning-overview-count"><b>${subjects.length}</b><span>مواد أساسية</span></div>
      </div>
      ${progressError ? '<p class="learning-inline-note" role="status">'+progressError+'</p>' : ''}
      <div class="learning-subject-grid">${cards}</div>`;
  }

  function renderSubject(subject) {
    const lessons = lessonsFor(subject.id);
    const groups = groupsFor(lessons);
    const done = lessons.filter(lesson => completedIds.has(lesson.id)).length;
    const percent = lessons.length ? Math.round(done / lessons.length * 100) : 0;
    const list = groups.map(group => {
      const stages = group.lessons.map((lesson, index) => {
        const globalIndex = lessons.findIndex(item => item.id === lesson.id);
        const completed = completedIds.has(lesson.id);
    const assessmentPassed = Number(stageResult?.score) >= 70 && Number(stageResult?.pending_review_count || 0) === 0;
        const available = hasLessonContent(lesson);
        const previous = lessons.slice(0, globalIndex).every(item => completedIds.has(item.id) || !hasLessonContent(item));
        const locked = !completed && !previous;
        const status = completed ? 'مكتمل' : !available ? 'يحتاج إلى استكمال المحتوى' : locked ? 'يفتح بعد إتمام المرحلة السابقة' : 'متاح الآن';
        return `<article class="learning-stage ${completed?'is-complete':''} ${locked?'is-locked':''}">
          <span class="learning-stage-number">${globalIndex+1}</span>
          <div class="learning-stage-body"><b>${escapeHtml(lesson.title)}</b><small>${escapeHtml(status)}</small></div>
          ${completed ? '<span class="learning-stage-check" aria-label="مكتمل">✓</span><button class="btn soft" type="button" data-learning-open-stage="${escapeHtml(lesson.id)}">مراجعة</button>' : locked || !available ? '<span class="learning-stage-lock" aria-hidden="true">◌</span>' : `<button class="btn soft" type="button" data-learning-open-stage="${escapeHtml(lesson.id)}">ابدأ المرحلة</button>`}
        </article>`;
      }).join('');
      return `<section class="learning-unit"><h3>${escapeHtml(group.label)}</h3><div class="learning-stage-list">${stages}</div></section>`;
    }).join('');
    root.innerHTML = `
      <div class="learning-path-header">
        <button class="btn soft" type="button" data-learning-back="catalog">← كل المسارات</button>
        <span class="badge">مسار تعليمي</span>
        <h2>${escapeHtml(subject.name)}</h2>
        <p>تعلّم وفق الدروس المنشورة، وأكمل كل مرحلة لتسجيل تقدمك وفتح المرحلة التالية.</p>
        <div class="learning-path-progress"><div class="learning-progress-track"><span style="width:${percent}%"></span></div><div class="learning-progress-meta"><span>${done} من ${lessons.length} مرحلة مكتملة</span><b>${percent}%</b></div></div>
      </div>
      ${progressError ? '<p class="learning-inline-note" role="status">'+progressError+'</p>' : ''}
      ${lessons.length ? list : '<div class="card p-5">لا توجد دروس منشورة لهذه المادة بعد.</div>'}
      <div class="learning-path-footer"><a href="/lessons" data-page-link="/lessons">تصفح أرشيف الدروس التقليدي ←</a></div>`;
  }

  function renderStage(subject, lesson) {
    const lessons = lessonsFor(subject.id);
    const index = lessons.findIndex(item => item.id === lesson.id);
    const previous = index > 0 ? lessons[index-1] : null;
    const next = index < lessons.length-1 ? lessons[index+1] : null;
    const content = String(lesson.detailed_content || lesson.content || '').trim();
    const examples = Array.isArray(lesson.examples) ? lesson.examples : [];
    const exercises = Array.isArray(lesson.exercises) ? lesson.exercises : [];
    const completed = completedIds.has(lesson.id);
    const assessmentPassed = Number(stageResult?.score) >= 70 && Number(stageResult?.pending_review_count || 0) === 0;
    const canMoveNext = !next || completed;
    const exampleHtml = examples.length ? examples.map((item, i) => `<article class="learning-content-card"><h4>مثال ${i+1}: ${escapeHtml(item.title || 'تطبيق')}</h4><p>${escapeHtml(item.prompt || '')}</p>${item.solution ? '<div class="learning-solution"><b>الحل:</b><p>'+escapeHtml(item.solution)+'</p></div>' : ''}</article>`).join('') : '<p class="learning-inline-note">لا توجد أمثلة مرفقة بهذا الدرس حتى الآن.</p>';
    const exerciseHtml = exercises.length ? exercises.map((item, i) => `<article class="learning-content-card"><h4>نشاط ${i+1}</h4><p>${escapeHtml(item.prompt || item.question || '')}</p>${item.solution ? '<details><summary>عرض التصحيح</summary><p>'+escapeHtml(item.solution)+'</p></details>' : '<small>لم يرفق تصحيح لهذا النشاط.</small>'}</article>`).join('') : '<p class="learning-inline-note">لا توجد أنشطة منشورة لهذه المرحلة بعد.</p>';
    const assessmentHtml = stageLoadingError
      ? '<p class="learning-inline-note" role="alert">'+escapeHtml(stageLoadingError)+'</p>'
      : !stageQuestions.length
        ? '<div class="learning-inline-note">لا توجد أسئلة مراجعة منشورة لهذه المرحلة بعد. ستظل المرحلة متاحة للدراسة، لكن لا يمكن تسجيل اجتيازها أو فتح المرحلة التالية قبل اعتماد أسئلة مناسبة.</div>'
        : '<section class="learning-content-section learning-stage-assessment"><h3>اختبار اجتياز المرحلة</h3><p class="learning-inline-note">أجب عن الأسئلة ثم أرسلها للتصحيح والحفظ. شرط الاجتياز 70% على الأقل، مع اكتمال مراجعة الإجابات الكتابية إن وجدت.</p>' +
          stageQuestions.map((question, i) => {
            const qid = escapeHtml(question.id);
            const previousAnswer = (stageResult?.answers || []).find(answer => answer.question_id === question.id);
            const previousResponse = previousAnswer?.response;
            let control = '';
            if (question.question_type === 'multiple_choice') {
              control = '<div class="learning-content-grid">'+(question.options || []).map(option =>
                '<label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="'+escapeHtml(JSON.stringify(option.value))+'"'+(previousAnswer && JSON.stringify(previousResponse) === JSON.stringify(option.value) ? ' checked' : '')+'> '+escapeHtml(option.label || option.text || option.value)+'</label>'
              ).join('')+'</div>';
            } else if (question.question_type === 'true_false') {
              control = '<div class="learning-content-grid"><label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="true"'+(previousAnswer && previousResponse === true ? ' checked' : '')+'> صحيح</label><label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="false"'+(previousAnswer && previousResponse === false ? ' checked' : '')+'> خطأ</label></div>';
            } else {
              control = '<textarea class="field mt-3" rows="3" maxlength="5000" data-learning-answer="'+qid+'" placeholder="اكتب إجابتك هنا...">'+escapeHtml(previousResponse || '')+'</textarea>';
            }
            return '<article class="learning-content-card"><h4>السؤال '+(i+1)+'</h4><p>'+escapeHtml(question.prompt)+'</p><small>المهارة: '+escapeHtml(question.skill_label)+' · الصعوبة: '+escapeHtml(question.difficulty)+'</small>'+control+'</article>';
          }).join('') +
          '<button class="btn primary mt-4" type="button" data-learning-submit-assessment="'+escapeHtml(lesson.id)+'">إرسال الإجابات وتصحيحها وحفظ المحاولة</button>' +
          (stageResult ? '<div class="learning-inline-note" role="status"><b>آخر محاولة:</b> '+(stageResult.score == null ? 'بانتظار مراجعة الإجابات الكتابية' : Number(stageResult.score).toFixed(1)+'%')+' · '+stageResult.correct_count+' إجابة صحيحة · '+stageResult.pending_review_count+' قيد المراجعة'+(assessmentPassed ? ' · اجتزت هذه المرحلة' : ' · لم يتحقق شرط الاجتياز بعد')+'</div>' +
            '<div class="learning-content-grid">'+(stageResult.answers || []).map((answer, i) => '<article class="learning-content-card"><b>تصحيح السؤال '+(i+1)+': '+(answer.is_correct == null ? 'بانتظار مراجعة الأستاذ' : answer.is_correct ? 'صحيح' : 'غير صحيح')+'</b><p>'+escapeHtml(answer.feedback || '')+'</p></article>').join('')+'</div>' : '') +
          '</section>';
    root.innerHTML = `
      <div class="learning-stage-view">
        <div class="learning-stage-toolbar"><button class="btn soft" type="button" data-learning-back="subject">← خطة المادة</button><span class="badge">${index+1} / ${lessons.length}</span></div>
        <span class="learning-kicker">${escapeHtml(subject.name)} · ${escapeHtml(lesson.term || '')} · ${escapeHtml(lesson.unit || '')}</span>
        <h2>${escapeHtml(lesson.title)}</h2>
        <div class="learning-objective"><b>هدف هذه المرحلة</b><p>فهم محتوى الدرس المنشور، واستيعاب أمثلته، ومراجعة الأنشطة المرتبطة به.</p></div>
        ${content ? '<section class="learning-content-section"><h3>الشرح</h3><div class="learning-rich-text">'+escapeHtml(content).replace(/\n/g,'<br>')+'</div></section>' : '<div class="learning-inline-note">محتوى هذه المرحلة يحتاج إلى استكمال من فريق التحرير؛ لن نسجلها مكتملة قبل توفر شرح منشور.</div>'}
        <section class="learning-content-section"><h3>أمثلة توضيحية</h3><div class="learning-content-grid">${exampleHtml}</div></section>
        <section class="learning-content-section"><h3>أنشطة وتطبيقات</h3><div class="learning-content-grid">${exerciseHtml}</div></section>
        ${assessmentHtml}
        <div class="learning-stage-actions">
          ${previous ? '<button class="btn soft" type="button" data-learning-open-stage="'+escapeHtml(previous.id)+'">السابق</button>' : '<span></span>'}
          ${!completed && assessmentPassed ? '<button class="btn primary" type="button" data-learning-complete="'+escapeHtml(lesson.id)+'">تسجيل اجتياز المرحلة</button>' : completed ? '<span class="badge">✓ أنجزت هذه المرحلة</span>' : ''}
          ${next ? '<button class="btn primary" type="button" data-learning-open-stage="'+escapeHtml(next.id)+'" '+(canMoveNext?'':'disabled title="أكمل المرحلة الحالية أولاً"')+'>التالي</button>' : '<span class="badge">نهاية المسار المنشور</span>'}
        </div>
        <p class="learning-disclaimer">يُسجل اجتياز المرحلة بعد تحقيق 70% على الأقل في اختبارها الموضوعي واكتمال مراجعة الإجابات الكتابية.</p>
      </div>`;
  }

  async function render() {
    const routeParams = new URLSearchParams(location.search);
    selectedSubjectId = routeParams.get('subject') || '';
    activeLessonId = routeParams.get('stage') || '';
    await loadProgress();
    const allSubjects = getSubjects() || [];

    if (!allSubjects.length) {
      root.innerHTML = '<div class="card p-5">جار تحميل بيانات المواد والدروس...</div>';
      return;
    }
    const subjects = coreSubjects();
    const subject = subjects.find(item => item.id === selectedSubjectId);
    if (!subject) {
      selectedSubjectId = '';
      activeLessonId = '';
      renderCatalog();
      return;
    }
    if (activeLessonId) {
      const lessons = lessonsFor(subject.id);
      const lessonIndex = lessons.findIndex(item => item.id === activeLessonId);
      const lesson = lessons[lessonIndex];
      const lockedByPrevious = lessonIndex > 0 && !completedIds.has(lesson.id) &&
        hasLessonContent(lessons[lessonIndex-1]) && !completedIds.has(lessons[lessonIndex-1].id);
      if (lesson && !lockedByPrevious) { await loadStageAssessment(lesson); renderStage(subject, lesson); return; }
      activeLessonId = '';
      const url = new URL(location.href); url.searchParams.delete('stage'); history.replaceState({}, '', url);
    }
    renderSubject(subject);
  }

  async function openSubject(id) {
    selectedSubjectId = id;
    activeLessonId = '';
    const url = new URL(location.href);
    url.pathname = '/learn';
    url.searchParams.set('subject', id);
    if (typeof window.alnajaahNavigate === 'function') window.alnajaahNavigate(url.pathname + url.search);
    else {
      history.pushState({ scrollY: window.scrollY }, '', url.pathname + url.search);
      const page = document.getElementById('learningPaths');
      document.querySelectorAll('main > section').forEach(section => { section.hidden = section !== page; });
      window.dispatchEvent(new CustomEvent('alnajaah:route', { detail: { path: '/learn' } }));
    }
    await render();
  }

  document.addEventListener('click', event => {
    const subjectLink = event.target.closest('[data-learning-open-subject]');
    if (event.defaultPrevented || !subjectLink || root.contains(subjectLink)) return;
    event.preventDefault();
    openSubject(subjectLink.dataset.learningOpenSubject);
  });

  root.addEventListener('click', async event => {
    const subjectButton = event.target.closest('[data-learning-open-subject]');
    if (subjectButton) { event.preventDefault(); await openSubject(subjectButton.dataset.learningOpenSubject); return; }
    const backButton = event.target.closest('[data-learning-back]');
    if (backButton) {
      activeLessonId = '';
      const url = new URL(location.href);
      url.searchParams.delete('stage');
      if (backButton.dataset.learningBack === 'catalog') {
        selectedSubjectId = '';
        url.searchParams.delete('subject');
      }
      history.replaceState({}, '', url);
      await render(); return;
    }
    const stageButton = event.target.closest('[data-learning-open-stage]');
    if (stageButton) {
      const lessonId = stageButton.dataset.learningOpenStage;
      const subject = coreSubjects().find(item => item.id === selectedSubjectId);
      const lessons = subject ? lessonsFor(subject.id) : [];
      const index = lessons.findIndex(item => item.id === lessonId);
      if (!completedIds.has(lessonId) && index > 0 && !completedIds.has(lessons[index-1].id) && hasLessonContent(lessons[index-1])) {
        toast('أكمل المرحلة السابقة أولاً، أو راجع محتواها.');
        return;
      }
      activeLessonId = lessonId;
      const url = new URL(location.href); url.searchParams.set('stage', lessonId); history.pushState({}, '', url);
      if (subject) { await loadStageAssessment(lessons[index]); renderStage(subject, lessons[index]); }
      return;
    }
    const assessmentButton = event.target.closest('[data-learning-submit-assessment]');
    if (assessmentButton) {
      const user = getUser();
      if (!user?.id) { toast('سجّل الدخول لحفظ محاولتك.'); showAuth?.(); return; }
      if (!stageQuestions.length || stageQuestions.length > 50) return;
      const payload = [];
      for (const question of stageQuestions) {
        const controls = [...root.querySelectorAll('[data-learning-answer="'+question.id+'"]')];
        let response;
        if (question.question_type === 'multiple_choice') {
          const selected = controls.find(control => control.checked);
          if (!selected) { toast('أجب عن جميع الأسئلة قبل الإرسال.'); return; }
          try { response = JSON.parse(selected.value); } catch { toast('تعذر قراءة إحدى الإجابات.'); return; }
        } else if (question.question_type === 'true_false') {
          const selected = controls.find(control => control.checked);
          if (!selected) { toast('أجب عن جميع الأسئلة قبل الإرسال.'); return; }
          response = selected.value === 'true';
        } else {
          response = controls[0]?.value?.trim() || '';
          if (!response) { toast('أجب عن جميع الأسئلة قبل الإرسال.'); return; }
        }
        payload.push({ question_id: question.id, response });
      }
      assessmentButton.disabled = true;
      assessmentButton.textContent = 'جار التصحيح والحفظ...';
      const { data, error } = await db.rpc('submit_practice_attempt', { p_answers: payload, p_mode: 'practice' });
      if (error) {
        assessmentButton.disabled = false;
        assessmentButton.textContent = 'إرسال الإجابات وتصحيحها وحفظ المحاولة';
        toast('تعذر حفظ المحاولة: '+error.message);
        return;
      }
      stageResult = data;
      const lesson = lessonsFor(selectedSubjectId).find(item => item.id === assessmentButton.dataset.learningSubmitAssessment);
      if (lesson) { await loadStageAssessment(lesson); renderStage(coreSubjects().find(item => item.id === selectedSubjectId), lesson); }
      toast(Number(data.score) >= 70 && Number(data.pending_review_count || 0) === 0 ? 'أحسنت! اجتزت اختبار المرحلة.' : 'حُفظت المحاولة. راجع التغذية الراجعة وحاول مجدداً.');
      return;
    }
    const completeButton = event.target.closest('[data-learning-complete]');
    if (completeButton) {
      const user = getUser();
      if (!user?.id) { toast('سجّل الدخول لحفظ تقدمك.'); showAuth?.(); return; }
      const lesson = lessonsFor(selectedSubjectId).find(item => item.id === completeButton.dataset.learningComplete);
      if (!lesson || !hasLessonContent(lesson) || !(Number(stageResult?.score) >= 70 && Number(stageResult?.pending_review_count || 0) === 0)) { toast('لا يمكن تسجيل اجتياز المرحلة قبل النجاح في اختبارها بنسبة 70% على الأقل.'); return; }
      completeButton.disabled = true;
      const { error } = await db.from('lesson_progress').upsert(
        { student_id: user.id, lesson_id: lesson.id },
        { onConflict: 'student_id,lesson_id' }
      );
      if (error) {
        completeButton.disabled = false;
        toast('تعذر حفظ التقدم. حاول مرة أخرى.');
        console.error('Learning progress save failed:', error);
        return;
      }
      completedIds.add(lesson.id);
      toast('تم حفظ إتمام المرحلة في حسابك.');
      const subject = coreSubjects().find(item => item.id === selectedSubjectId);
      if (subject) renderStage(subject, lesson);
    }
  });

  window.addEventListener('alnajaah:public-data-ready', () => {
    render().catch(error => { console.error(error); root.textContent = 'تعذر تحميل المسارات التعليمية.'; });
  });
  window.addEventListener('alnajaah:account-ready', () => {
    render().catch(error => { console.error(error); root.textContent = 'تعذر تحميل تقدمك المحفوظ.'; });
  });

  window.addEventListener('alnajaah:route', event => {
    if (event.detail?.path !== '/learn') return;
    selectedSubjectId = new URLSearchParams(location.search).get('subject') || '';
    activeLessonId = new URLSearchParams(location.search).get('stage') || '';
    render().catch(error => { console.error(error); root.textContent = 'تعذر تحميل مسارك التعليمي.'; });
  });

  render().catch(error => { console.error(error); root.textContent = 'تعذر تحميل المسارات التعليمية.'; });
}
