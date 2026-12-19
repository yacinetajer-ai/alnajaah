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
  let stageAttemptId = '';
  let stageDraftAnswers = new Map();
  let stageAnswerVersions = new Map();
  let autosaveAvailable = false;
  let stageAutosaveMessage = '';
  const autosaveTimers = new Map();
  const answerSaveQueues = new Map();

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
        (new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()) ||
        (String(a.id || '') < String(b.id || '') ? -1 : String(a.id || '') > String(b.id || '') ? 1 : 0);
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
    // Completion is derived only from a server-submitted passing attempt.
    // Never trust browser-writable legacy lesson_progress rows as proof.
    const { data, error } = await db.from('practice_attempts')
      .select('context,score,status,pending_review_count')
      .eq('student_id', user.id)
      .eq('mode', 'practice')
      .eq('status', 'submitted')
      .gte('score', 70)
      .eq('pending_review_count', 0);
    if (error) {
      progressError = 'تعذر التحقق من إنجازاتك؛ يلزم تحديث قاعدة البيانات لتفعيل سجل الاجتياز الآمن.';
      console.warn('Verified learning progress could not be loaded:', error);
      return;
    }
    completedIds = new Set((data || [])
      .filter(row => row.status === 'submitted' && Number(row.score) >= 70 &&
        Number(row.pending_review_count) === 0 && row.context?.kind === 'learning_stage' &&
        typeof row.context.lesson_id === 'string')
      .map(row => row.context.lesson_id));
  }

  async function loadLegacyStageResult(lesson, user) {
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

  async function loadStageAssessment(lesson) {
    stageQuestions = [];
    stageResult = null;
    stageLoadingError = '';
    stageAttemptId = '';
    stageDraftAnswers = new Map();
    stageAnswerVersions = new Map();
    autosaveAvailable = false;
    stageAutosaveMessage = '';
    for (const timer of autosaveTimers.values()) clearTimeout(timer);
    autosaveTimers.clear();
    answerSaveQueues.clear();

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

    // The resumable RPC is enabled only after its additive migration is installed.
    // Older deployments keep the existing submit-at-once path without losing functionality.
    const { data: attempts, error: attemptsError } = await db.from('practice_attempts')
      .select('id,status,score,correct_count,objective_questions,pending_review_count,submitted_at,context')
      .eq('student_id', user.id)
      .eq('context->>kind', 'learning_stage')
      .eq('context->>lesson_id', lesson.id)
      .order('started_at', { ascending: false })
      .limit(20);

    if (attemptsError) {
      if (attemptsError.code === '42703' || attemptsError.code === 'PGRST204' || attemptsError.code === 'PGRST200') {
        await loadLegacyStageResult(lesson, user);
        return;
      }
      stageLoadingError = 'تعذر استعادة محاولة هذه المرحلة. لم نبدأ محاولة جديدة حتى لا نفقد بياناتك.';
      console.warn('Learning stage attempt lookup failed:', attemptsError);
      return;
    }

    const activeAttempt = (attempts || []).find(item => item.status === 'in_progress');
    if (activeAttempt) {
      stageAttemptId = activeAttempt.id;
      autosaveAvailable = true;
      const { data: draftAnswers, error: draftError } = await db.from('practice_attempt_answers')
        .select('question_id,response,answer_version,saved_at')
        .eq('attempt_id', stageAttemptId);
      if (draftError) {
        stageLoadingError = 'تعذر استعادة إجاباتك المحفوظة. لم نسمح بتسليم محاولة غير مكتملة.';
        console.warn('Learning stage draft answers could not be loaded:', draftError);
        return;
      }
      const currentQuestionIds = new Set(stageQuestions.map(question => question.id));
      const savedQuestionIds = new Set((draftAnswers || []).map(answer => answer.question_id));
      if (savedQuestionIds.size !== currentQuestionIds.size || [...currentQuestionIds].some(id => !savedQuestionIds.has(id))) {
        stageAttemptId = '';
        stageLoadingError = 'تغيرت مجموعة أسئلة هذه المرحلة بعد بدء المحاولة. لم نسمح بتسليمها حتى تُراجع الأسئلة وتُستعاد مطابقتها.';
        return;
      }
      for (const answer of draftAnswers || []) {
        stageDraftAnswers.set(answer.question_id, { response: answer.response, saved_at: answer.saved_at });
        stageAnswerVersions.set(answer.question_id, Number(answer.answer_version || 0));
      }
      stageAutosaveMessage = 'تُستعاد إجاباتك المحفوظة تلقائياً من حسابك.';
      return;
    }

    const completedAttempt = (attempts || []).find(item => ['submitted','needs_review'].includes(item.status));
    if (completedAttempt) {
      const { data: result, error: resultError } = await db.rpc('finalize_learning_stage_attempt', { p_attempt_id: completedAttempt.id });
      if (resultError) {
        stageLoadingError = 'تعذر استعادة نتيجة المحاولة السابقة.';
        console.warn('Learning stage result restore failed:', resultError);
        return;
      }
      stageResult = result;
      autosaveAvailable = true;
      stageAutosaveMessage = 'هذه نتيجة آخر محاولة مكتملة. يمكنك إعادة المحاولة عند الحاجة.';
      return;
    }

    const { data: attemptId, error: startError } = await db.rpc('start_learning_stage_attempt', {
      p_question_ids: stageQuestions.map(question => question.id),
      p_lesson_id: lesson.id
    });
    if (startError || !attemptId) {
      stageLoadingError = 'تعذر تفعيل الحفظ التلقائي لهذه المرحلة. لم تُفتح صلاحيات مباشرة على جداول الإجابات.';
      console.warn('Learning stage attempt could not be started:', startError);
      return;
    }
    stageAttemptId = attemptId;
    autosaveAvailable = true;
    stageAnswerVersions = new Map(stageQuestions.map(question => [question.id, 0]));
    stageAutosaveMessage = 'الحفظ التلقائي مفعل؛ ستستعاد إجاباتك عند العودة من أي جهاز.';
  }

  function readStageResponse(question) {
    const controls = [...root.querySelectorAll('[data-learning-answer]')]
      .filter(control => control.dataset.learningAnswer === question.id);
    if (question.question_type === 'multiple_choice') {
      const selected = controls.find(control => control.checked);
      if (!selected) return { answered: false, response: null };
      try { return { answered: true, response: JSON.parse(selected.value) }; }
      catch { return { answered: false, response: null }; }
    }
    if (question.question_type === 'true_false') {
      const selected = controls.find(control => control.checked);
      return selected ? { answered: true, response: selected.value === 'true' } : { answered: false, response: null };
    }
    const response = controls[0]?.value?.trim() || '';
    return { answered: Boolean(response), response: response || null };
  }

  function saveStageAnswer(questionId, response, attemptId = stageAttemptId, versions = stageAnswerVersions) {
    if (!autosaveAvailable || !attemptId) return Promise.resolve(false);
    const queueKey = attemptId + ':' + questionId;
    const previous = answerSaveQueues.get(queueKey) || Promise.resolve(true);
    const task = previous.catch(() => false).then(async () => {
      const expectedVersion = versions.get(questionId) || 0;
      const { data, error } = await db.rpc('save_learning_stage_answer', {
        p_attempt_id: attemptId,
        p_question_id: questionId,
        p_response: response,
        p_expected_version: expectedVersion
      });
      if (error) {
        if (stageAttemptId === attemptId) {
          stageAutosaveMessage = error.code === '40001'
            ? 'اكتُشف تعديل متزامن من جهاز آخر. حدّث المرحلة لاستعادة أحدث نسخة قبل المتابعة.'
            : 'تعذر حفظ إجابة مؤقتاً؛ أبقِ الصفحة مفتوحة وأعد المحاولة.';
          const status = root.querySelector('#learningAutosaveStatus');
          if (status) status.textContent = stageAutosaveMessage;
        }
        console.warn('Learning stage answer autosave failed:', error);
        return false;
      }
      versions.set(questionId, Number(data?.answer_version ?? expectedVersion + 1));
      if (stageAttemptId === attemptId) {
        stageDraftAnswers.set(questionId, { response, saved_at: data?.saved_at || new Date().toISOString() });
        stageAutosaveMessage = 'حُفظت إجاباتك تلقائياً.';
        const status = root.querySelector('#learningAutosaveStatus');
        if (status) status.textContent = stageAutosaveMessage;
      }
      return true;
    });
    answerSaveQueues.set(queueKey, task);
    return task;
  }

  function scheduleStageAutosave(question, immediate = false) {
    if (!autosaveAvailable || !stageAttemptId) return;
    const { answered, response } = readStageResponse(question);
    const oldTimer = autosaveTimers.get(question.id);
    if (oldTimer) clearTimeout(oldTimer);
    const save = () => {
      autosaveTimers.delete(question.id);
      saveStageAnswer(question.id, answered ? response : null);
    };
    if (immediate) save();
    else autosaveTimers.set(question.id, setTimeout(save, 500));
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
            const draftAnswer = stageDraftAnswers.get(question.id);
            const previousResponse = draftAnswer ? draftAnswer.response : previousAnswer?.response;
            const inputDisabled = autosaveAvailable && !stageAttemptId ? ' disabled' : '';
            let control = '';
            if (question.question_type === 'multiple_choice') {
              control = '<div class="learning-content-grid">'+(question.options || []).map(option =>
                '<label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="'+escapeHtml(JSON.stringify(option.value))+'"'+(previousResponse !== undefined && JSON.stringify(previousResponse) === JSON.stringify(option.value) ? ' checked' : '')+inputDisabled+'> '+escapeHtml(option.label || option.text || option.value)+'</label>'
              ).join('')+'</div>';
            } else if (question.question_type === 'true_false') {
              control = '<div class="learning-content-grid"><label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="true"'+(previousResponse === true ? ' checked' : '')+inputDisabled+'> صحيح</label><label class="learning-content-card"><input type="radio" name="stage-'+qid+'" data-learning-answer="'+qid+'" value="false"'+(previousResponse === false ? ' checked' : '')+inputDisabled+'> خطأ</label></div>';
            } else {
              control = '<textarea class="field mt-3" rows="3" maxlength="5000" data-learning-answer="'+qid+'" placeholder="اكتب إجابتك هنا..."'+inputDisabled+'>' + escapeHtml(previousResponse || '') + '</textarea>';
            }
            return '<article class="learning-content-card"><h4>السؤال '+(i+1)+'</h4><p>'+escapeHtml(question.prompt)+'</p><small>المهارة: '+escapeHtml(question.skill_label)+' · الصعوبة: '+escapeHtml(question.difficulty)+'</small>'+control+'</article>';
          }).join('') +
          (stageAttemptId || !autosaveAvailable ? '<button class="btn primary mt-4" type="button" data-learning-submit-assessment="'+escapeHtml(lesson.id)+'">إرسال الإجابات وتصحيحها وحفظ المحاولة</button>' : '') +
          (autosaveAvailable ? '<p id="learningAutosaveStatus" class="learning-inline-note" role="status">'+escapeHtml(stageAutosaveMessage)+'</p>' : '') +
          (autosaveAvailable && !stageAttemptId && stageResult && Number(stageResult.score) < 70 && Number(stageResult.pending_review_count || 0) === 0 ? '<button class="btn soft mt-3" type="button" data-learning-retry-assessment="'+escapeHtml(lesson.id)+'">إعادة المحاولة</button>' : '') +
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
        lessons.slice(0, lessonIndex).some(previous => hasLessonContent(previous) && !completedIds.has(previous.id));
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

  root.addEventListener('change', event => {
    const control = event.target.closest('[data-learning-answer]');
    if (!control || !autosaveAvailable || !stageAttemptId) return;
    const question = stageQuestions.find(item => item.id === control.dataset.learningAnswer);
    if (question) scheduleStageAutosave(question, true);
  });

  root.addEventListener('input', event => {
    const control = event.target.closest('textarea[data-learning-answer]');
    if (!control || !autosaveAvailable || !stageAttemptId) return;
    const question = stageQuestions.find(item => item.id === control.dataset.learningAnswer);
    if (question) scheduleStageAutosave(question, false);
  });

  root.addEventListener('focusout', event => {
    const control = event.target.closest('textarea[data-learning-answer]');
    if (!control || !autosaveAvailable || !stageAttemptId) return;
    const question = stageQuestions.find(item => item.id === control.dataset.learningAnswer);
    if (question) scheduleStageAutosave(question, true);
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
      if (!completedIds.has(lessonId) && index > 0 && lessons.slice(0, index).some(previous => hasLessonContent(previous) && !completedIds.has(previous.id))) {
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
      for (const timer of autosaveTimers.values()) clearTimeout(timer);
      autosaveTimers.clear();
      let data, error;
      const submittingAttemptId = stageAttemptId;
      const submittingVersions = stageAnswerVersions;
      if (autosaveAvailable && submittingAttemptId) {
        for (const item of payload) {
          const saved = await saveStageAnswer(item.question_id, item.response, submittingAttemptId, submittingVersions);
          if (!saved) {
            error = { message: 'تعذر تأكيد حفظ جميع الإجابات. حدّث المرحلة قبل التسليم.' };
            break;
          }
        }
        if (!error) {
          const finalized = await db.rpc('finalize_learning_stage_attempt', { p_attempt_id: submittingAttemptId });
          data = finalized.data;
          error = finalized.error;
        }
      } else {
        const submitted = await db.rpc('submit_practice_attempt', { p_answers: payload, p_mode: 'practice' });
        data = submitted.data;
        error = submitted.error;
      }
      if (error) {
        assessmentButton.disabled = false;
        assessmentButton.textContent = 'إرسال الإجابات وتصحيحها وحفظ المحاولة';
        toast('تعذر حفظ المحاولة: '+error.message);
        return;
      }
      if (!submittingAttemptId || stageAttemptId === submittingAttemptId) {
        stageResult = data;
        stageAttemptId = '';
        stageAutosaveMessage = 'اكتمل التسليم؛ أُغلقت المحاولة ولا يمكن تعديل إجاباتها.';
        const lesson = lessonsFor(selectedSubjectId).find(item => item.id === assessmentButton.dataset.learningSubmitAssessment);
        const subject = coreSubjects().find(item => item.id === selectedSubjectId);
        if (lesson && subject && activeLessonId === lesson.id) renderStage(subject, lesson);
      }
      toast(Number(data.score) >= 70 && Number(data.pending_review_count || 0) === 0 ? 'أحسنت! اجتزت اختبار المرحلة.' : 'حُفظت المحاولة. راجع التغذية الراجعة وحاول مجدداً.');
      return;
    }
    const retryButton = event.target.closest('[data-learning-retry-assessment]');
    if (retryButton) {
      const lesson = lessonsFor(selectedSubjectId).find(item => item.id === retryButton.dataset.learningRetryAssessment);
      if (!lesson || !stageQuestions.length) return;
      retryButton.disabled = true;
      const { data: attemptId, error } = await db.rpc('start_learning_stage_attempt', {
        p_question_ids: stageQuestions.map(question => question.id), p_lesson_id: lesson.id
      });
      if (error || !attemptId) {
        retryButton.disabled = false;
        toast('تعذر بدء محاولة جديدة.');
        return;
      }
      stageAttemptId = attemptId;
      stageResult = null;
      stageDraftAnswers = new Map();
      stageAnswerVersions = new Map(stageQuestions.map(question => [question.id, 0]));
      autosaveAvailable = true;
      stageAutosaveMessage = 'بدأت محاولة جديدة؛ تُحفظ إجاباتك تلقائياً.';
      const subject = coreSubjects().find(item => item.id === selectedSubjectId);
      if (subject) renderStage(subject, lesson);
      return;
    }
    const completeButton = event.target.closest('[data-learning-complete]');
    if (completeButton) {
      const user = getUser();
      if (!user?.id) { toast('سجّل الدخول لحفظ تقدمك.'); showAuth?.(); return; }
      const lesson = lessonsFor(selectedSubjectId).find(item => item.id === completeButton.dataset.learningComplete);
      if (!lesson || !hasLessonContent(lesson) || !(Number(stageResult?.score) >= 70 && Number(stageResult?.pending_review_count || 0) === 0)) { toast('لا يمكن تسجيل اجتياز المرحلة قبل النجاح في اختبارها بنسبة 70% على الأقل.'); return; }
      completeButton.disabled = true;
      const { data: completion, error } = await db.rpc('complete_learning_stage_lesson', {
        p_lesson_id: lesson.id
      });
      if (error || !completion?.completed) {
        completeButton.disabled = false;
        toast(error?.message?.includes('successful_stage_assessment_required')
          ? 'يجب اجتياز اختبار هذه المرحلة بنجاح قبل تسجيل إتمامها.'
          : error?.message?.includes('previous_learning_stage_incomplete')
            ? 'أكمل المراحل السابقة أولاً قبل تسجيل إتمام هذه المرحلة.'
            : 'تعذر اعتماد إتمام المرحلة بأمان. تحقق من تحديث قاعدة البيانات ثم أعد المحاولة.');
        console.error('Verified learning completion failed:', error || completion);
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
