update public.lessons l
set exercises = jsonb_build_array(
 jsonb_build_object(
  'prompt',case s.name
   when 'التاريخ والجغرافيا' then 'تمرين 1: اعتمادًا على درس «'||l.title||'»، أنجز مخططًا يضم الفكرة الأساسية وثلاثة عناصر داعمة، ثم اربط كل عنصر بأثره أو نتيجته مستشهدًا بمعطيات الدرس.'
   when 'التربية الإسلامية' then 'تمرين 1: اذكر مبدأين أو حكمين مستفادين من درس «'||l.title||'»، ثم طبّق أحدهما على موقف واقعي وعلّل اختيارك.'
   when 'التربية المدنية' then 'تمرين 1: صِف موقفًا من المدرسة أو الحي يرتبط بدرس «'||l.title||'»، وحدد الحق أو الواجب المعني واقترح حلًا موافقًا للقانون.'
   when 'اللغة العربية' then 'تمرين 1: أنشئ ثلاثة أمثلة من عندك على قاعدة «'||l.title||'»، ثم حلّل كل مثال وعلّل إجابتك بالمصطلحات النحوية أو البلاغية الصحيحة.'
   when 'اللغة الفرنسية' then 'Exercice 1: rédige trois phrases qui appliquent la règle de «'||l.title||'», puis explique brièvement la construction utilisée.'
   when 'اللغة الإنجليزية' then 'Exercise 1: Write three original sentences applying “'||l.title||'”. Underline the target structure and explain one of your choices.'
   else 'تمرين 1: طبّق قاعدة درس «'||l.title||'» على وضعية جديدة، واكتب خطوات الحل أو الاستدلال، ثم تحقق من النتيجة.'
  end,
  'solution',case s.name
   when 'التاريخ والجغرافيا' then 'التصحيح: تعرض الفكرة الأساسية بوضوح، ثم ترتب العناصر في مخطط مترابط، وتربط كل عنصر بأثره اعتمادًا على الوقائع والمفاهيم الواردة في الدرس.'
   when 'التربية الإسلامية' then 'التصحيح: تستخرج المبادئ من مضمون الدرس، وتبين وجه انطباقها على الموقف، وتذكر سلوكًا صحيحًا مع تعليل مناسب.'
   when 'التربية المدنية' then 'التصحيح: يحدد المتعلم الحق أو الواجب بدقة، ويقترح إجراءً قانونيًا يحترم حقوق الآخرين والمصلحة العامة.'
   when 'اللغة العربية' then 'التصحيح: يجب أن تكون الأمثلة مطابقة للقاعدة، مع تحديد العنصر المقصود وإعرابه أو تحليل صورته وبيان أثرها بحسب موضوع الدرس.'
   when 'اللغة الفرنسية' then 'Correction: les phrases doivent respecter la règle étudiée, la conjugaison et l’ordre des mots.'
   when 'اللغة الإنجليزية' then 'Correction: each sentence must use the target structure accurately, with correct word order, spelling and punctuation.'
   else 'التصحيح: يحدد المتعلم المعطيات والمطلوب، ويختار القاعدة الملائمة، ويعرض خطوات التطبيق بوضوح، ثم يتحقق من النتيجة.'
  end
 ),
 jsonb_build_object(
  'prompt',case s.name
   when 'التاريخ والجغرافيا' then 'تمرين 2: اكتب فقرة منظمة حول «'||l.title||'» تشرح فيها تسلسل الأحداث أو العوامل، وتختم بخلاصة مستندة إلى الدرس.'
   when 'التربية الإسلامية' then 'تمرين 2: صغ نصيحة عملية مستندة إلى درس «'||l.title||'»، وادعمها بدليل أو معنى صحيح من الدرس، ثم اذكر أثرها في سلوك الفرد.'
   when 'التربية المدنية' then 'تمرين 2: اقترح مبادرة صغيرة في مؤسستك التعليمية مرتبطة بدرس «'||l.title||'»، وحدد هدفها وخطوتين لتنفيذها.'
   when 'اللغة العربية' then 'تمرين 2: صحح فقرة قصيرة من إنشائك تتضمن ثلاث حالات من «'||l.title||'»، وبيّن سبب كل تصحيح.'
   when 'اللغة الفرنسية' then 'Exercice 2: transforme deux phrases ou rédige un court paragraphe en mobilisant «'||l.title||'», puis corrige tes erreurs.'
   when 'اللغة الإنجليزية' then 'Exercise 2: Write a short paragraph using “'||l.title||'” in context. Check grammar, vocabulary and punctuation.'
   else 'تمرين 2: أنشئ وضعية قصيرة من الحياة اليومية تتطلب استعمال قاعدة «'||l.title||'»، ثم حلها وفسر لماذا اخترت هذه القاعدة.'
  end,
  'solution',case s.name
   when 'التاريخ والجغرافيا' then 'التصحيح: فقرة مترابطة، مصطلحات دقيقة، ترتيب زمني أو سببي صحيح، وخلاصة لا تتجاوز المعطيات التي يقررها الدرس.'
   when 'التربية الإسلامية' then 'التصحيح: النصيحة متصلة بمقصد الدرس، والدليل أو المعنى صحيح، والأثر السلوكي واضح وقابل للتطبيق.'
   when 'التربية المدنية' then 'التصحيح: المبادرة واقعية، هدفها محدد، وخطواتها تحترم القانون وتخدم الجماعة.'
   when 'اللغة العربية' then 'التصحيح: يذكر المتعلم مواضع الخطأ، ويصححها وفق القاعدة، ويشرح سبب التصحيح دون الاكتفاء بذكر الجواب.'
   when 'اللغة الفرنسية' then 'Correction: le paragraphe doit être cohérent et employer correctement la règle, les temps et les accords.'
   when 'اللغة الإنجليزية' then 'Correction: the paragraph should use the target form correctly and maintain clear meaning, grammar and punctuation.'
   else 'التصحيح: الوضعية مرتبطة بمضمون الدرس، والحل يتبع القاعدة الصحيحة مع تعليل الخطوات والتحقق من النتيجة.'
  end
 )
)
from public.subjects s
where s.id=l.subject_id and s.is_active=true and l.is_published=true
and (l.exercises::text ilike '%أجب في فقرة منظمة%' or l.exercises::text ilike '%علاقة السبب بالنتيجة%');
