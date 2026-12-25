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
  let lastQuestions = [];
  let practiceSessionId = '';
  let activeIndex = 0;
  let answers = new Map();
  let practiceAnswerVersions = new Map();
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
  const difficultyLabel = (value) => ({1:'سهل',2:'متوسط',3:'متقدم'}[Number(value)] || 'غير محدد');

  function renderSubjectOptions() {
    const options = (getSubjects?.() || []).map((subject) =>
      '<option value="' + escapeHtml(subject.id) + '">' + escapeHtml(subject.name) + '</option>'
    ).join('');
    ['practiceSubject', 'questionSubject', 'questionGenerationSubject', 'questionEditSubject', 'reviewCardSubject'].forEach((id) => {
      const select = $(id);
      if (select) select.innerHTML = '<option value="">كل المواد</option>' + options;
    });
  }

  async function loadQuestionGenerationLessons(subjectId) {
    const target = $('questionGenerationLesson');
    if (!target) return;
    if (!subjectId) {
      target.innerHTML = '<option value="">اختر المادة أولاً</option>';
      target.disabled = true;
      return;
    }
    target.disabled = true;
    target.innerHTML = '<option value="">جار تحميل الدروس المنشورة...</option>';
    const { data, error } = await db.from('lessons')
      .select('id,title,term,unit,detailed_content,content')
      .eq('subject_id', subjectId)
      .eq('is_published', true)
      .order('lesson_order', { ascending: true })
      .limit(120);
    if (error) {
      target.innerHTML = '<option value="">تعذر تحميل دروس المادة</option>';
      notify('تعذر تحميل قائمة الدروس: ' + error.message);
      return;
    }
    target.innerHTML = '<option value="">اختر الدرس</option>' + (data || []).map(lesson =>
      '<option value="' + escapeHtml(lesson.id) + '">' + escapeHtml(lesson.title) + ' · ' + escapeHtml(lesson.term || '') + '</option>'
    ).join('');
    target.disabled = !(data || []).length;
  }

  const normalizeQuestionText = (value) => String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('ar')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const questionSimilarity = (left, right) => {
    const a = new Set(normalizeQuestionText(left).split(' ').filter(word => word.length > 1));
    const b = new Set(normalizeQuestionText(right).split(' ').filter(word => word.length > 1));
    if (!a.size || !b.size) return 0;
    const intersection = [...a].filter(word => b.has(word)).length;
    return intersection / (a.size + b.size - intersection);
  };

  async function generateQuestionDrafts(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const status = $('questionGenerationStatus');
    const button = $('questionGenerateButton');
    const values = new FormData(form);
    const subjectId = String(values.get('subject_id') || '');
    const lessonId = String(values.get('lesson_id') || '');
    const count = Math.min(5, Math.max(1, Number(values.get('count') || 3)));
    const questionType = String(values.get('question_type') || 'multiple_choice');
    const difficulty = Math.min(3, Math.max(1, Number(values.get('difficulty') || 2)));
    if (currentProfile()?.role !== 'super_admin') {
      notify('توليد الأسئلة متاح للمسؤول الأعلى فقط.');
      return;
    }
    if (!subjectId || !lessonId) {
      notify('اختر المادة والدرس أولاً.');
      return;
    }
    button.disabled = true;
    let generationRunId = null;
    let savedCount = 0;
    let duplicateCount = 0;
    let generationProvider = '';
    let generationModel = '';
    status.textContent = 'جار التحقق من الدرس والمحتوى...';
    status.className = 'text-xs muted mt-3';
    try {
      const { data: lesson, error: lessonError } = await db.from('lessons')
        .select('id,subject_id,title,term,unit,detailed_content,content')
        .eq('id', lessonId)
        .eq('subject_id', subjectId)
        .eq('is_published', true)
        .maybeSingle();
      if (lessonError || !lesson) throw new Error('الدرس غير منشور أو لا ينتمي إلى المادة المختارة.');
      const lessonText = String(lesson.detailed_content || lesson.content || '').trim();
      if (lessonText.length < 120) throw new Error('محتوى الدرس غير كافٍ لتوليد أسئلة مسؤولة. أكمل الشرح أولاً.');
      const run = await db.rpc('begin_practice_question_generation', {
        p_subject_id: subjectId,
        p_lesson_id: lessonId,
        p_question_type: questionType,
        p_difficulty: difficulty,
        p_requested_count: count
      });
      if (run.error) {
        const message = run.error.message || '';
        if (message.includes('daily_question_generation_limit_reached')) throw new Error('بلغت حد التوليد اليومي (20 سؤالاً). حاول غداً.');
        if (message.includes('weekly_question_generation_limit_reached')) throw new Error('بلغت حد التوليد الأسبوعي (60 سؤالاً). حاول بعد تجدد الحصة الأسبوعية.');
        throw new Error('تعذر بدء سجل التوليد أو التحقق من الحصة: ' + message);
      }
      generationRunId = run.data;
      status.textContent = 'تم حجز دفعة التوليد ضمن السقف اليومي/الأسبوعي. جار فحص التكرار...';
      const { data: existing, error: existingError } = await db.from('practice_questions')
        .select('prompt')
        .eq('subject_id', subjectId)
        .eq('lesson_id', lessonId)
        .limit(300);
      if (existingError) throw new Error('تعذر فحص الأسئلة الموجودة: ' + existingError.message);
      const existingPrompts = (existing || []).map(row => normalizeQuestionText(row.prompt));
      const system = 'أنت خبير في بناء أسئلة تقييم لتلاميذ السنة الرابعة متوسط وفق المنهاج الجزائري. لا تضف معلومة غير موجودة في نص الدرس، ولا تنشئ سؤالاً رسمياً أو تنسبه إلى وزارة أو جهة. أعد JSON صالحاً فقط، دون Markdown أو مقدمات.';
      const userPrompt = [
        'أنشئ بالضبط ' + count + ' أسئلة فريدة جديدة من الدرس التالي.',
        'المادة: ' + subjectName(subjectId),
        'المستوى: السنة الرابعة متوسط — الجزائر',
        'الفصل: ' + String(lesson.term || 'غير محدد'),
        'الوحدة/المقطع: ' + String(lesson.unit || 'غير محدد'),
        'عنوان الدرس: ' + lesson.title,
        'نوع الأسئلة المطلوب: ' + questionType,
        'مستوى الصعوبة المطلوب: ' + difficulty + ' (1 سهل، 2 متوسط، 3 متقدم).',
        'لكل عنصر أعد الحقول: question_type, prompt, options, correct_answer, explanation, skill_code, skill_label, difficulty.',
        questionType === 'multiple_choice'
          ? 'في الاختيار المتعدد أعد 4 خيارات بالضبط بصيغة options=[{"label":"...","value":"A"},{"label":"...","value":"B"},{"label":"...","value":"C"},{"label":"...","value":"D"}]، واجعل correct_answer قيمة نصية مطابقة تماماً لقيمة خيار واحد.'
          : questionType === 'true_false'
            ? 'في الصح والخطأ اجعل options=[] وcorrect_answer قيمة منطقية true أو false.'
            : 'في الإجابة القصيرة أو المقالية اجعل options=[] وcorrect_answer إجابة نموذجية نصية مختصرة، مع توضيح ما يحتاج إلى مراجعة بشرية.',
        'اجعل الشرح تعليمياً يبين سبب صحة الإجابة. اربط skill_code بمهارة محددة بصيغة لاتينية قصيرة، وskill_label باسم عربي واضح.',
        'لا تكرر هذه الأسئلة أو تعيد صياغتها: ' + JSON.stringify((existing || []).slice(0, 100).map(x => x.prompt)),
        'محتوى الدرس المرجعي:',
        lessonText.slice(0, 12000),
        'أعد مصفوفة JSON فقط.'
      ].join('\n\n');
      status.textContent = 'جار توليد الأسئلة عبر مزود النجاح الذكي...';
      const generated = await db.functions.invoke('ai-gateway', {
        body: { operation: 'chat', purpose: 'practice_question_generation', question_count: count, max_tokens: 2600, messages: [{ role: 'system', content: system }, { role: 'user', content: userPrompt }] }
      });
      if (generated.error) throw new Error('تعذر الاتصال بمزود الذكاء الاصطناعي: ' + generated.error.message);
      generationProvider = String(generated.data?.provider || 'مزود غير محدد');
      generationModel = String(generated.data?.model || 'نموذج غير محدد');
      const content = String(generated.data?.content || '').trim();
      if (!content) throw new Error('أعاد مزود الذكاء الاصطناعي إجابة فارغة.');
      const cleaned = content.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/,'').trim();
      const start = cleaned.indexOf('['), end = cleaned.lastIndexOf(']');
      if (start < 0 || end <= start) throw new Error('استجابة النموذج ليست مصفوفة JSON صالحة.');
      const items = JSON.parse(cleaned.slice(start, end + 1));
      if (!Array.isArray(items) || items.length !== count) throw new Error('عدد الأسئلة الناتجة لا يطابق العدد المطلوب.');
      const accepted = [];
      const seen = [...existingPrompts];
      
      for (const item of items) {
        const prompt = String(item.prompt || '').trim();
        const skillCode = String(item.skill_code || '').trim();
        const skillLabel = String(item.skill_label || '').trim();
        const explanation = String(item.explanation || '').trim();
        const type = String(item.question_type || questionType);
        const itemDifficulty = Number(item.difficulty || difficulty);
        if (prompt.length < 12 || prompt.length > 6000 || skillCode.length < 2 || skillLabel.length < 2 || !explanation) {
          throw new Error('أحد الأسئلة يفتقد صياغة أو مهارة أو تفسيراً تعليمياً كافياً.');
        }
        if (type !== questionType || !['multiple_choice','true_false','short_answer','essay'].includes(type) || ![1,2,3].includes(itemDifficulty)) {
          throw new Error('أحد الأسئلة لا يطابق نوع السؤال أو مستوى الصعوبة المختار.');
        }
        const normalized = normalizeQuestionText(prompt);
        const nearDuplicate = seen.some(previous => {
          if (previous === normalized) return true;
          return questionSimilarity(previous, normalized) >= 0.82;
        });
        if (nearDuplicate) { duplicateCount += 1; continue; }
        let options = Array.isArray(item.options) ? item.options : [];
        let answer = item.correct_answer;
        if (type === 'multiple_choice') {
          if (options.length < 2 || options.length > 6 || !options.every(option => typeof option.label === 'string' && option.label.trim() && option.value !== undefined)) {
            throw new Error('خيارات أحد أسئلة الاختيار المتعدد غير مكتملة.');
          }
          if (!options.some(option => JSON.stringify(option.value) === JSON.stringify(answer))) {
            throw new Error('مفتاح إجابة أحد الأسئلة لا يطابق أي خيار.');
          }
        } else if (type === 'true_false') {
          options = [];
          if (typeof answer !== 'boolean') throw new Error('إجابة سؤال الصح والخطأ يجب أن تكون true أو false.');
        } else {
          options = [];
          if (typeof answer !== 'string' || answer.trim().length < 2) throw new Error('الإجابة النموذجية للسؤال الكتابي غير كافية.');
        }
        seen.push(normalized);
        accepted.push({
          subject_id: subjectId,
          lesson_id: lessonId,
          skill_code: skillCode,
          skill_label: skillLabel,
          difficulty: itemDifficulty,
          question_type: type,
          prompt,
          options,
          correct_answer: answer,
          explanation,
          source_label: 'مسودة مولّدة بالذكاء الاصطناعي من درس «' + lesson.title + '» — ' + String(generated.data?.provider || 'مزود المنصة') + '/' + String(generated.data?.model || 'نموذج غير محدد') + ' — تتطلب مراجعة بشرية.'
        });
      }
      if (!accepted.length) throw new Error('لم يبق أي سؤال جديد بعد فحص التكرار؛ لم تُحفظ أسئلة.');
      status.textContent = 'جار حفظ ' + accepted.length + ' أسئلة كمسودات للمراجعة...';
      for (const payload of accepted) {
        const created = await db.rpc('admin_create_practice_question', { p_payload: payload });
        if (created.error || !created.data) throw new Error('حُفظ ' + savedCount + ' أسئلة، ثم تعذر حفظ سؤال آخر: ' + (created.error?.message || 'لم يعد معرّف السؤال.'));
        savedCount += 1;
        const attached = await db.rpc('attach_generated_practice_question', {
          p_question_id: created.data,
          p_run_id: generationRunId,
          p_provider: generationProvider,
          p_model: generationModel
        });
        if (attached.error) throw new Error('حُفظ السؤال كمسودة لكن تعذر ربط سجل توليده: ' + attached.error.message);
      }
      const completedRun = await db.rpc('finish_practice_question_generation', {
        p_run_id: generationRunId,
        p_status: 'completed',
        p_generated_count: savedCount,
        p_duplicate_count: duplicateCount,
        p_provider: generationProvider,
        p_model: generationModel,
        p_error_message: null
      });
      if (completedRun.error) throw new Error('حُفظت المسودات لكن تعذر إغلاق سجل التوليد: ' + completedRun.error.message);
      status.textContent = 'تم حفظ ' + savedCount + ' مسودات جديدة، وتجاوز ' + duplicateCount + ' أسئلة متشابهة. لم يُنشر أي سؤال.';
      status.className = 'text-xs text-emerald-700 mt-3';
      await loadAdminQueue();
      await loadQuestionBank();
    } catch (error) {
      if (generationRunId) {
        const audit = await db.rpc('finish_practice_question_generation', {
          p_run_id: generationRunId,
          p_status: 'failed',
          p_generated_count: savedCount,
          p_duplicate_count: duplicateCount,
          p_provider: generationProvider || null,
          p_model: generationModel || null,
          p_error_message: String(error?.message || error).slice(0, 450)
        });
        if (audit.error) console.warn('Question generation failure could not be audited:', audit.error);
      }
      status.textContent = String(error?.message || error);
      status.className = 'text-xs text-rose-700 mt-3';
      notify('تعذر إكمال توليد المسودات: ' + status.textContent);
    } finally {
      button.disabled = false;
    }
  }

  async function loadQuestionBank() {
    // Never enumerate the published bank in the browser. A student's questions
    // are returned only by start_practice_session for that student's own session.
    questions = [];
    const count = $('practiceQuestionCount');
    if (count) count.textContent = 'محمية';
    const target = $('practiceBankSummary');
    if (target) target.innerHTML = '<div class="card p-4"><b>بنك الأسئلة محمي</b><p class="muted text-sm mt-2 leading-7">لا تُحمّل الأسئلة إلى المتصفح قبل بدء التدريب. يخصص الخادم أسئلة كل جلسة للتلميذ صاحبها فقط.</p></div>';
    setStatus('بنك الأسئلة جاهز؛ اختر المادة والمستوى ثم اضغط «ابدأ التدريب».');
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

  async function startPractice() {
    if (!currentUser() || currentProfile()?.role !== 'student') {
      notify('سجّل الدخول بحساب تلميذ لبدء التدريب وحفظ النتائج.');
      return;
    }
    if (busy) return;
    const requested = Math.min(20, Math.max(1, Number($('practiceCount')?.value || 10)));
    const subjectId = $('practiceSubject')?.value || null;
    const difficultyValue = $('practiceDifficulty')?.value || '';
    const parsedDifficulty = Number(difficultyValue);
    const difficulty = Number.isInteger(parsedDifficulty) && parsedDifficulty >= 1 && parsedDifficulty <= 3 ? parsedDifficulty : null;
    const mode = $('practiceMode')?.value || 'practice';
    const button = $('practiceStart');
    if (button) { button.disabled = true; button.textContent = 'جار تخصيص الأسئلة...'; }
    setStatus('يتحقق الخادم من صلاحيتك ثم يخصص أسئلة غير محجوزة لهذه الجلسة...');
    try {
      const { data, error } = await db.rpc('start_practice_session', {
        p_subject_id: subjectId,
        p_lesson_id: null,
        p_mode: mode,
        p_difficulty: difficulty,
        p_question_count: requested
      });
      if (error) throw error;
      if (!data?.session_id || !Array.isArray(data.questions) || !data.questions.length) {
        throw new Error('لم تتوفر أسئلة معتمدة كافية لإنشاء جلسة تدريب.');
      }
      practiceSessionId = data.session_id;
      activeQuestions = data.questions;
      activeIndex = 0;
      answers = new Map();
      practiceAnswerVersions = new Map();
      for (const question of activeQuestions) {
        practiceAnswerVersions.set(question.id, Number(question.answer_version || 0));
        if (question.response !== null && question.response !== undefined) answers.set(question.id, question.response);
      }
      lastResult = null;
      $('practiceResult').innerHTML = '';
      $('practiceSession').classList.remove('hidden');
      setStatus('بدأت جلسة تدريب آمنة؛ الأسئلة المخصصة لك فقط ظاهرة الآن.');
      renderActiveQuestion();
      $('practiceSession').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      setStatus('تعذر بدء جلسة التدريب: ' + String(error?.message || error), true);
      notify('تعذر بدء جلسة التدريب: ' + String(error?.message || error));
    } finally {
      if (button) { button.disabled = false; button.textContent = 'ابدأ التدريب'; }
    }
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
    $('practicePrevious')?.addEventListener('click', async () => {
      if (!await saveCurrentAnswer()) return;
      activeIndex = Math.max(0, activeIndex - 1);
      renderActiveQuestion();
    });
    $('practiceNext')?.addEventListener('click', async () => {
      if (!await saveCurrentAnswer()) return;
      if (activeIndex < activeQuestions.length - 1) { activeIndex += 1; renderActiveQuestion(); }
      else renderSubmissionReview();
    });
  }

  async function saveCurrentAnswer() {
    const question = activeQuestions[activeIndex];
    if (!question) return true;
    let response = null;
    if (question.question_type === 'multiple_choice') {
      const selected = document.querySelector('input[name="practiceAnswer"]:checked');
      if (selected) {
        try { response = JSON.parse(selected.value); } catch { return false; }
      }
    } else if (question.question_type === 'true_false') {
      const selected = document.querySelector('input[name="practiceAnswer"]:checked');
      if (selected) response = selected.value === 'true';
    } else {
      response = $('practiceFreeAnswer')?.value?.trim() || null;
    }
    if (response === null || response === '') answers.delete(question.id);
    else answers.set(question.id, response);

    if (!practiceSessionId) return false;
    const expectedVersion = practiceAnswerVersions.get(question.id) || 0;
    const { data, error } = await db.rpc('save_practice_session_answer', {
      p_session_id: practiceSessionId,
      p_question_id: question.id,
      p_response: response,
      p_expected_version: expectedVersion
    });
    if (error) {
      const message = error.code === '40001'
        ? 'تغيرت إجابة هذا السؤال من جلسة أخرى. أعد تحميل جلسة التدريب لاستعادة آخر نسخة.'
        : 'تعذر حفظ إجابتك في الجلسة الخادمية. لم ننتقل إلى السؤال التالي.';
      setStatus(message, true);
      notify(message);
      return false;
    }
    practiceAnswerVersions.set(question.id, Number(data?.answer_version ?? expectedVersion + 1));
    return true;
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
    const { data, error } = await db.rpc('submit_practice_session', { p_session_id: practiceSessionId, p_answers: payload });
    busy = false;
    if (error) {
      if (button) { button.disabled = false; button.textContent = 'تسليم الإجابات والتصحيح'; }
      notify('تعذر حفظ المحاولة: ' + error.message);
      return;
    }
    lastResult = data;
    lastQuestions = [...activeQuestions];
    activeQuestions = [];
    practiceSessionId = '';
    practiceAnswerVersions = new Map();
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
        const question = lastQuestions.find((item) => item.id === answer.question_id);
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
    const role = currentProfile()?.role;
    const isRoot = role === 'super_admin';
    const canReview = isRoot || role === 'teacher';
    $('questionAuthorPanel')?.classList.toggle('hidden', !isRoot);
    $('teacherQuestionReviewPanel')?.classList.toggle('hidden', role !== 'teacher');
    if (!canReview) return;
    const [{ data, error }, cards, inventory, publishedQuestions, factoryMetrics] = await Promise.all([
      db.rpc('get_practice_questions_review_queue'),
      isRoot ? db.from('review_cards').select('id,front,source_label,status,subjects(name)')
        .in('status', ['draft', 'review'])
        .order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      isRoot ? db.rpc('get_practice_inventory_dashboard') : Promise.resolve({ data: [], error: null }),
      isRoot ? db.from('practice_questions')
        .select('id,subject_id,lesson_id,prompt,skill_code,difficulty,question_type,source_label,subjects(name)')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(100) : Promise.resolve({ data: [], error: null }),
      isRoot ? db.rpc('get_practice_factory_admin_metrics') : Promise.resolve({ data: null, error: null })
    ]);
    const variantSelect = $('practiceVariantOriginal');
    if (variantSelect) {
      variantSelect.innerHTML = '<option value="">اختر السؤال الأصلي...</option>' + (publishedQuestions.data || []).map(item =>
        '<option value="' + escapeHtml(item.id) + '"' +
        ' data-subject-id="' + escapeHtml(item.subject_id) + '"' +
        ' data-lesson-id="' + escapeHtml(item.lesson_id || '') + '"' +
        ' data-skill-code="' + escapeHtml(item.skill_code || '') + '"' +
        ' data-difficulty="' + Number(item.difficulty || 2) + '"' +
        ' data-question-type="' + escapeHtml(item.question_type || '') + '"' +
        ' data-source-label="' + escapeHtml(item.source_label || '') + '">' +
        escapeHtml((item.subjects?.name || '') + ' · ' + item.prompt) + '</option>'
      ).join('');
      if (publishedQuestions.error) variantSelect.innerHTML = '<option value="">تعذر تحميل الأسئلة المنشورة</option>';
    }
    const metricsTarget = $('practiceFactoryMetrics');
    if (metricsTarget) {
      if (factoryMetrics.error) {
        metricsTarget.textContent = 'تعذر تحميل مؤشرات المصنع: ' + factoryMetrics.error.message;
      } else if (factoryMetrics.data) {
        const m = factoryMetrics.data;
        const cards = [
          ['مهام منتظرة', m.jobs?.queued], ['قيد التنفيذ', m.jobs?.processing],
          ['بانتظار الأستاذ', m.jobs?.awaiting_review], ['مكتملة', m.jobs?.completed],
          ['فاشلة', m.jobs?.failed], ['مسودات', m.questions?.draft],
          ['أسئلة معتمدة', m.questions?.approved], ['مرفوضة', m.questions?.rejected],
          ['معدل القبول', (m.questions?.acceptance_rate ?? 0) + '%'],
          ['دروس عند الهدف', m.lessons?.at_target], ['دروس تحتاج تجديداً', m.lessons?.need_replenishment],
          ['نماذج مجانية مؤهلة', m.models?.qualified_free], ['محدودة/غير موثقة', m.models?.limited_or_unverified],
          ['فاشلة/معطلة', m.models?.failed_or_disabled]
        ];
        const last = m.last_worker_run;
        const lastText = last
          ? 'آخر تشغيل: ' + (last.status || '') + ' · ' + (last.started_at ? new Date(last.started_at).toLocaleString('ar-DZ') : '') +
            (last.error_code ? ' · ' + last.error_code : '')
          : 'لم يُسجّل تشغيل للعامل بعد';
        metricsTarget.innerHTML = cards.map(([label, value]) =>
          '<div class="rounded-xl border p-3"><p class="text-xs muted">' + escapeHtml(label) +
          '</p><b class="text-lg">' + escapeHtml(value ?? 0) + '</b></div>'
        ).join('') + '<div class="col-span-2 md:col-span-4 rounded-xl border p-3 text-xs muted">' + escapeHtml(lastText) + '</div>';
      }
    }
    const inventoryTarget = $('practiceInventoryRows');
    if (inventoryTarget) {
      if (inventory.error) {
        inventoryTarget.innerHTML = '<p class="text-sm text-rose-700">تعذر تحميل المخزون: ' + escapeHtml(inventory.error.message) + '</p>';
      } else {
        const rows = Array.isArray(inventory.data) ? inventory.data : [];
        inventoryTarget.innerHTML = rows.length ? rows.map(item => {
          const jobs = (item.jobs || []).slice(0, 3).map(job =>
            '<div class="flex flex-wrap items-center justify-between gap-2"><p class="text-xs muted">' + escapeHtml(job.status) + ' · ' + Number(job.accepted_count || 0) + '/' + Number(job.requested_count || 0) +
            ' · محاولات: ' + Number(job.attempt_count || 0) + (job.last_error ? ' · ' + escapeHtml(job.last_error) : '') + '</p>' +
            (job.status === 'failed' ? '<button type="button" class="btn soft text-xs" data-retry-inventory-job="' + escapeHtml(job.id) + '">إعادة المحاولة</button>' : '') + '</div>'
          ).join('');
          return '<article class="card p-3" data-inventory-card="' + escapeHtml(item.lesson_id) + '">' +
            '<b>' + escapeHtml(item.subject_name || '') + ' · ' + escapeHtml(item.lesson_title || '') + '</b>' +
            '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">' +
              '<p>متاح: <b>' + Number(item.available || 0) + '</b></p><p>محجوز: <b>' + Number(item.reserved || 0) + '</b></p>' +
              '<p>مستخدم: <b>' + Number(item.used || 0) + '</b></p><p>قيد المراجعة: <b>' + Number(item.pending_review || 0) + '</b></p>' +
              '<p>عائلات: <b>' + Number(item.family_count || 0) + '</b></p><p>صيغ بديلة: <b>' + Number(item.variant_count || 0) + '</b></p>' +
              '<p>مرفوض: <b>' + Number(item.rejected || 0) + '</b></p>' +
            '</div><div class="grid grid-cols-3 gap-2 mt-3">' +
              '<label class="text-xs">حد التجديد<input data-inventory-low type="number" min="1" max="5000" class="field mt-1" value="' + Number(item.low_watermark || 50) + '"></label>' +
              '<label class="text-xs">دفعة التجديد<input data-inventory-batch type="number" min="1" max="1000" class="field mt-1" value="' + Number(item.refill_batch || 100) + '"></label>' +
              '<label class="text-xs">أسئلة الجلسة<input data-inventory-max type="number" min="1" max="20" class="field mt-1" value="' + Number(item.max_session_questions || 20) + '"></label>' +
            '</div><button type="button" class="btn soft text-xs mt-3" data-update-inventory-policy="' + escapeHtml(item.lesson_id) + '">حفظ إعدادات هذا الدرس</button>' +
            '<div class="mt-2">' + (jobs || '<p class="text-xs muted">لا توجد دورات تجديد مسجلة.</p>') + '</div></article>';
        }).join('') : '<p class="text-sm muted">لا توجد دروس منشورة ضمن مخزون التدريب بعد.</p>';
      }
    }
    const target = isRoot ? $('questionReviewQueue') : $('teacherQuestionReviewQueue');
    if (!target) return;
    if (error) { target.textContent = 'تعذر تحميل قائمة المراجعة: ' + error.message; return; }
    const queueHtml = data?.length ? data.map((item) => {
      const optionsText = Array.isArray(item.options)
        ? item.options.map((option, index) => (index + 1) + ') ' + String(option.label || '') + ' [' + String(option.value ?? '') + ']').join(' · ')
        : '';
      const answerValue = item.answer_key?.correct_answer;
      const answerText = answerValue === undefined ? 'مفتاح الإجابة غير متوفر' :
        (typeof answerValue === 'string' ? answerValue : JSON.stringify(answerValue));
      const explanationText = item.answer_key?.explanation || 'لا يوجد تفسير مرفق';
      return '<article class="card p-3">' +
      '<label class="flex items-start gap-2"><input type="checkbox" class="mt-1" data-select-question="' + item.id + '"><span><b>' + escapeHtml(item.prompt) + '</b></span></label>' +
      '<p class="text-xs muted mt-2">' + escapeHtml(item.subjects?.name || '') + ' · ' + escapeHtml(item.lesson_title || item.lesson_id || 'غير مرتبط بدرس') +
      ' · ' + escapeHtml(item.question_type) + ' · ' + difficultyLabel(item.difficulty) + ' · ' + escapeHtml(item.skill_label || '') +
      ' · ' + escapeHtml(item.source_label || 'المصدر غير محدد') + ' · ' + escapeHtml(item.status) + '</p>' +
      (optionsText ? '<p class="text-sm mt-2"><b>الخيارات:</b> ' + escapeHtml(optionsText) + '</p>' : '') +
      '<p class="text-sm mt-2"><b>الإجابة النموذجية:</b> ' + escapeHtml(answerText) + '</p>' +
      '<p class="text-sm muted mt-1"><b>التفسير:</b> ' + escapeHtml(explanationText) + '</p>' +
      '<div class="flex flex-wrap gap-2 mt-3">' +
      (isRoot ? '<button type="button" class="btn soft text-xs" data-edit-question="' + item.id + '">تحرير السؤال والإجابة</button>' : '') +
      '<button type="button" class="btn primary text-xs" data-approve-question="' + item.id + '">اعتماد ونشر</button>' +
      '<button type="button" class="btn soft text-xs" data-reject-question="' + item.id + '">رفض</button></div></article>';
    }).join('') : '<p class="muted text-sm">لا توجد أسئلة بانتظار المراجعة.</p>';
    target.innerHTML = queueHtml;
    const cardTarget = $('reviewCardQueue');
    if (cardTarget) cardTarget.innerHTML = cards.error ? '<p class="text-sm text-rose-700">تعذر تحميل بطاقات المراجعة: ' + escapeHtml(cards.error.message) + '</p>' : cards.data?.length ? cards.data.map((card) =>
      '<article class="card p-3"><b>' + escapeHtml(card.front) + '</b><p class="text-xs muted mt-1">' + escapeHtml(card.subjects?.name || '') + ' · ' + escapeHtml(card.source_label || '') + '</p>' +
      '<div class="flex gap-2 mt-3"><button type="button" class="btn primary text-xs" data-approve-card="' + card.id + '">اعتماد البطاقة</button><button type="button" class="btn soft text-xs" data-reject-card="' + card.id + '">رفض</button></div></article>'
    ).join('') : '<p class="muted text-sm">لا توجد بطاقات مراجعة بانتظار الاعتماد.</p>';
  }

  function closeQuestionEdit() {
    $('questionEditModal')?.classList.add('hidden');
    $('questionAuthorForm')?.querySelector('[name="prompt"]')?.focus();
  }

  async function loadQuestionEditorLessons(subjectId, selectedLessonId = '') {
    const target = $('questionEditLessonId');
    if (!target) return;
    target.disabled = true;
    target.innerHTML = '<option value="">جار تحميل دروس المادة...</option>';
    if (!subjectId) {
      target.innerHTML = '<option value="">غير مرتبط بدرس</option>';
      target.disabled = false;
      return;
    }
    const { data, error } = await db.from('lessons')
      .select('id,title,term')
      .eq('subject_id', subjectId)
      .eq('is_published', true)
      .order('lesson_order', { ascending: true })
      .limit(150);
    if (error) {
      target.innerHTML = '<option value="">تعذر تحميل الدروس</option>';
      notify('تعذر تحميل دروس المادة: ' + error.message);
      return;
    }
    target.innerHTML = '<option value="">غير مرتبط بدرس</option>' + (data || []).map(lesson =>
      '<option value="' + escapeHtml(lesson.id) + '">' + escapeHtml(lesson.title) + ' · ' + escapeHtml(lesson.term || '') + '</option>'
    ).join('');
    target.value = selectedLessonId || '';
    target.disabled = false;
  }

  async function openQuestionEditor(questionId) {
    if (currentProfile()?.role !== 'super_admin') return notify('تحرير بنك الأسئلة متاح للمسؤول الأعلى فقط.');
    const button = $('questionReviewQueue')?.querySelector('[data-edit-question="' + questionId + '"]');
    if (button) button.disabled = true;
    try {
      const { data, error } = await db.rpc('admin_get_practice_question_for_review', { p_question_id: questionId });
      if (error || !data?.question || !data?.answer_key) throw new Error(error?.message || 'لم يتم العثور على السؤال أو مفتاح إجابته.');
      const q = data.question;
      const key = data.answer_key;
      $('questionEditId').value = q.id;
      $('questionEditSubject').value = q.subject_id;
      await loadQuestionEditorLessons(q.subject_id, q.lesson_id || '');
      $('questionEditPrompt').value = q.prompt || '';
      $('questionEditSkillCode').value = q.skill_code || '';
      $('questionEditSkillLabel').value = q.skill_label || '';
      $('questionEditDifficulty').value = String(q.difficulty || 2);
      $('questionEditType').value = q.question_type || 'multiple_choice';
      $('questionEditSource').value = q.source_label || '';
      $('questionEditOptions').value = JSON.stringify(q.options || [], null, 2);
      $('questionEditAnswer').value = JSON.stringify(key.correct_answer ?? null, null, 2);
      $('questionEditExplanation').value = key.explanation || '';
      $('questionEditModal').classList.remove('hidden');
      $('questionEditPrompt').focus();
    } catch (error) {
      notify('تعذر فتح محرر السؤال: ' + String(error?.message || error));
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function saveQuestionEdit(event) {
    event.preventDefault();
    if (currentProfile()?.role !== 'super_admin') return notify('تحرير بنك الأسئلة متاح للمسؤول الأعلى فقط.');
    const values = new FormData(event.currentTarget);
    let options, answer;
    try {
      options = values.get('question_type') === 'multiple_choice'
        ? JSON.parse(values.get('options') || '[]')
        : [];
      answer = JSON.parse(values.get('correct_answer') || 'null');
    } catch {
      notify('تحقق من صيغة JSON للخيارات ومفتاح الإجابة.');
      return;
    }
    const payload = {
      subject_id: values.get('subject_id'),
      lesson_id: values.get('lesson_id') || null,
      prompt: values.get('prompt'),
      skill_code: values.get('skill_code'),
      skill_label: values.get('skill_label'),
      difficulty: Number(values.get('difficulty')),
      question_type: values.get('question_type'),
      options,
      correct_answer: answer,
      source_label: values.get('source_label'),
      explanation: values.get('explanation')
    };
    const button = $('saveQuestionEdit');
    button.disabled = true;
    const { error } = await db.rpc('admin_update_practice_question', {
      p_question_id: values.get('id'),
      p_payload: payload
    });
    button.disabled = false;
    if (error) return notify('تعذر حفظ التعديلات: ' + error.message);
    closeQuestionEdit();
    notify('حُفظت تعديلات السؤال كمسودة للمراجعة.');
    await loadAdminQueue();
  }

  async function reviewSelectedQuestions(approve) {
    const role = currentProfile()?.role;
    if (!['super_admin','teacher'].includes(role)) return notify('مراجعة الأسئلة متاحة للأستاذ أو المسؤول الأعلى فقط.');
    const queueId = role === 'teacher' ? 'teacherQuestionReviewQueue' : 'questionReviewQueue';
    const selected = [...($(queueId)?.querySelectorAll('[data-select-question]:checked') || [])]
      .map(input => input.dataset.selectQuestion);
    if (!selected.length) return notify('حدد سؤالاً واحداً على الأقل أولاً.');
    if (selected.length > 50) return notify('يمكن مراجعة 50 سؤالاً في الدفعة الواحدة.');
    if (!confirm((approve ? 'سيتم اعتماد ونشر ' : 'سيتم رفض ') + selected.length + ' سؤالاً. هل تريد المتابعة؟')) return;
    const button = $(role === 'teacher'
      ? (approve ? 'teacherApproveSelectedQuestions' : 'teacherRejectSelectedQuestions')
      : (approve ? 'approveSelectedQuestions' : 'rejectSelectedQuestions'));
    button.disabled = true;
    const { data, error } = await db.rpc('admin_review_practice_questions', {
      p_question_ids: selected,
      p_approve: approve
    });
    button.disabled = false;
    if (error) return notify('تعذرت مراجعة المجموعة: ' + error.message);
    notify(approve ? 'تم اعتماد ونشر ' + Number(data || 0) + ' أسئلة.' : 'تم رفض ' + Number(data || 0) + ' أسئلة.');
    await Promise.all([loadAdminQueue(), loadQuestionBank()]);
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
    const editButton = event.target.closest('[data-edit-question]');
    if (editButton) {
      await openQuestionEditor(editButton.dataset.editQuestion);
      return;
    }
    const button = event.target.closest('[data-approve-question],[data-reject-question],[data-approve-card],[data-reject-card]');
    if (!button) return;
    const isCard = button.hasAttribute('data-approve-card') || button.hasAttribute('data-reject-card');
    const approve = button.hasAttribute('data-approve-question') || button.hasAttribute('data-approve-card');
    const id = button.dataset.approveQuestion || button.dataset.rejectQuestion || button.dataset.approveCard || button.dataset.rejectCard;
    button.disabled = true;
    const { error } = isCard
      ? await db.rpc('admin_review_review_card', { p_card_id: id, p_approve: approve })
      : await db.rpc('admin_review_practice_questions', { p_question_ids: [id], p_approve: approve });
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
  $('practiceSubject')?.addEventListener('change', () => setStatus('سيخصص الخادم الأسئلة المعتمدة حسب المادة المختارة عند بدء التدريب.'));
  $('questionAuthorForm')?.addEventListener('submit', createQuestion);
  $('questionGenerationSubject')?.addEventListener('change', event => loadQuestionGenerationLessons(event.target.value));
  $('questionGenerationForm')?.addEventListener('submit', generateQuestionDrafts);
  $('reviewCardAuthorForm')?.addEventListener('submit', createReviewCard);
  $('practiceVariantCreate')?.addEventListener('click', async () => {
    if (currentProfile()?.role !== 'super_admin') return notify('إنشاء الصيغ البديلة متاح للمسؤول الأعلى فقط.');
    const select = $('practiceVariantOriginal');
    const option = select?.selectedOptions?.[0];
    if (!option?.value) return notify('اختر السؤال الأصلي أولاً.');
    const prompt = $('practiceVariantPrompt')?.value?.trim() || '';
    const answerText = $('practiceVariantAnswer')?.value?.trim() || '';
    let correctAnswer;
    let options = [];
    try {
      correctAnswer = JSON.parse(answerText);
      const rawOptions = $('practiceVariantOptions')?.value?.trim() || '';
      options = rawOptions ? JSON.parse(rawOptions) : [];
    } catch {
      return notify('صيغة JSON للإجابة أو الخيارات غير صحيحة.');
    }
    if (option.dataset.questionType === 'multiple_choice' && !Array.isArray(options)) {
      return notify('خيارات السؤال يجب أن تكون مصفوفة JSON.');
    }
    const button = $('practiceVariantCreate');
    button.disabled = true;
    const { data, error } = await db.rpc('admin_create_question_variant', {
      p_original_question_id: option.value,
      p_payload: {
        subject_id: option.dataset.subjectId,
        lesson_id: option.dataset.lessonId || null,
        skill_code: option.dataset.skillCode,
        difficulty: Number(option.dataset.difficulty),
        question_type: option.dataset.questionType,
        prompt,
        options,
        correct_answer: correctAnswer,
        explanation: $('practiceVariantExplanation')?.value?.trim() || '',
        source_label: option.dataset.sourceLabel || 'صيغة بديلة من سؤال منشور'
      }
    });
    button.disabled = false;
    if (error) return notify('تعذر إنشاء الصيغة البديلة: ' + error.message);
    $('practiceVariantPrompt').value = '';
    $('practiceVariantOptions').value = '';
    $('practiceVariantAnswer').value = '';
    $('practiceVariantExplanation').value = '';
    notify('حُفظت الصيغة البديلة كمسودة. لم تُنشر وتحتاج إلى مراجعة بشرية.');
    await loadAdminQueue();
  });

  $('practiceInventoryRows')?.addEventListener('click', async event => {
    const retryButton = event.target.closest('[data-retry-inventory-job]');
    if (retryButton) {
      if (currentProfile()?.role !== 'super_admin') return notify('إعادة محاولة المهام متاحة للمسؤول الأعلى فقط.');
      if (!confirm('ستُعاد جدولة هذه المهمة مع إعادة ضبط عداد المحاولات. هل تريد المتابعة؟')) return;
      retryButton.disabled = true;
      const { error } = await db.rpc('admin_retry_practice_inventory_job', { p_job_id: retryButton.dataset.retryInventoryJob });
      retryButton.disabled = false;
      if (error) return notify('تعذرت إعادة محاولة المهمة: ' + error.message);
      notify('أُعيدت المهمة إلى قائمة الانتظار.');
      await loadAdminQueue();
      return;
    }
    const button = event.target.closest('[data-update-inventory-policy]');
    if (!button) return;
    if (currentProfile()?.role !== 'super_admin') return notify('تعديل سياسة المخزون متاح للمسؤول الأعلى فقط.');
    const card = button.closest('[data-inventory-card]');
    if (!card) return;
    const low = Number(card.querySelector('[data-inventory-low]')?.value);
    const batch = Number(card.querySelector('[data-inventory-batch]')?.value);
    const maximum = Number(card.querySelector('[data-inventory-max]')?.value);
    if (!Number.isInteger(low) || low<1 || low>5000 || !Number.isInteger(batch) || batch<1 || batch>1000 || !Number.isInteger(maximum) || maximum<1 || maximum>20) {
      notify('تحقق من الحدود: 1–5000 للمخزون، 1–1000 لدفعة التجديد، و1–20 لأسئلة الجلسة.');
      return;
    }
    button.disabled = true;
    const { error } = await db.rpc('admin_update_practice_lesson_inventory_policy', {
      p_lesson_id: button.dataset.updateInventoryPolicy,
      p_low_watermark: low,
      p_refill_batch: batch,
      p_max_session_questions: maximum
    });
    button.disabled = false;
    if (error) return notify('تعذر حفظ سياسة المخزون: ' + error.message);
    notify('حُفظت حدود المخزون لهذا الدرس.');
    await loadAdminQueue();
  });

  $('questionReviewQueue')?.addEventListener('click', reviewQuestion);
  $('questionEditForm')?.addEventListener('submit', saveQuestionEdit);
  $('questionEditSubject')?.addEventListener('change', event => loadQuestionEditorLessons(event.target.value));
  $('closeQuestionEdit')?.addEventListener('click', closeQuestionEdit);
  $('cancelQuestionEdit')?.addEventListener('click', closeQuestionEdit);
  $('questionEditModal')?.addEventListener('click', event => { if (event.target === $('questionEditModal')) closeQuestionEdit(); });
  $('approveSelectedQuestions')?.addEventListener('click', () => reviewSelectedQuestions(true));
  $('rejectSelectedQuestions')?.addEventListener('click', () => reviewSelectedQuestions(false));
  $('teacherApproveSelectedQuestions')?.addEventListener('click', () => reviewSelectedQuestions(true));
  $('teacherRejectSelectedQuestions')?.addEventListener('click', () => reviewSelectedQuestions(false));
  $('teacherQuestionReviewQueue')?.addEventListener('click', reviewQuestion);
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
