update public.lessons l
set examples = jsonb_build_array(
 jsonb_build_object(
  'title','مثال تطبيقي مرتبط بالدرس',
  'prompt',
  case s.name
   when 'الرياضيات' then 'تطبيق: في درس «'||l.title||'»، استعمل القاعدة أو العلاقة الواردة في المحتوى الآتي لحل وضعية جديدة، واكتب خطوات الحل والتحقق: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'العلوم الفيزيائية والتكنولوجيا' then 'وضعية علمية: بالاعتماد على درس «'||l.title||'»، فسّر الظاهرة أو احسب الكمية المطلوبة، وحدد القانون والوحدات وخطوات الاستدلال. معطيات الدرس: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'علوم الطبيعة والحياة' then 'حلّل وضعية علمية مرتبطة بدرس «'||l.title||'»: حدّد المعطيات، واشرح الآلية الحيوية، واربط البنية بالوظيفة أو السبب بالنتيجة وفق ما ورد في الدرس: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'التربية الإسلامية' then 'وضعية إدماجية: واجه تلميذ موقفًا يتصل بدرس «'||l.title||'». استخرج الحكم أو القيمة المناسبة، واستدل بمعنى الدرس، ثم اقترح سلوكًا عمليًا صحيحًا. مرجع الإجابة: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'التربية المدنية' then 'وضعية مواطنة: في المدرسة أو الحي حدث موقف يرتبط بدرس «'||l.title||'». حدّد الحق أو الواجب أو المؤسسة المعنية، واقترح تصرفًا يحترم القانون والمصلحة العامة. مرجع الدرس: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'اللغة العربية' then 'نشاط لغوي: أنشئ مثالًا من عندك يطبق مفهوم «'||l.title||'»، ثم حلله أو أعربه أو بيّن أثره بحسب طبيعة القاعدة. استند إلى عناصر الدرس: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'اللغة الفرنسية' then 'Activité d’application — leçon «'||l.title||'»: réalise une transformation ou une courte production en appliquant la règle étudiée. Justifie ton choix à partir de cette règle: '||left(coalesce(l.detailed_content,l.content,''),520)
   when 'اللغة الإنجليزية' then 'Application task — lesson “'||l.title||'”: write your own example, apply the target grammar or communication rule, then explain why your answer is correct. Lesson reference: '||left(coalesce(l.detailed_content,l.content,''),520)
   else 'نشاط تطبيقي في درس «'||l.title||'»: استخرج المفاهيم الأساسية من المحتوى، ثم طبّقها على وضعية جديدة وعلّل إجابتك: '||left(coalesce(l.detailed_content,l.content,''),520)
  end,
  'solution',
  case s.name
   when 'الرياضيات' then 'التصحيح: ابدأ بتحديد المعطيات والمطلوب، ثم اختر القاعدة المناسبة من الدرس، وعوّض مع احترام ترتيب العمليات والوحدات، واكتب النتيجة وتحقق منها بإعادة التعويض أو النشر.'
   when 'العلوم الفيزيائية والتكنولوجيا' then 'التصحيح: حدّد النظام المدروس والمعطيات، اكتب القانون المناسب، وحّد الوحدات، ثم عوّض واحسب. اختم بتفسير النتيجة في سياق الظاهرة واحترام شروط السلامة.'
   when 'علوم الطبيعة والحياة' then 'التصحيح: استخرج المعطيات من الوثيقة، وصف الملاحظة بدقة، ثم فسّرها باستعمال المصطلحات العلمية الواردة في الدرس واربط بين البنية والوظيفة أو بين السبب والنتيجة.'
   when 'التربية الإسلامية' then 'التصحيح: يذكر المتعلم المفهوم أو الحكم الذي يقرره الدرس، ويبيّن وجه انطباقه على الوضعية، ثم يستخلص قيمة سلوكية عملية من غير تعميم خارج معطيات الدرس.'
   when 'التربية المدنية' then 'التصحيح: تسمية الحق أو الواجب أو المؤسسة المعنية بدقة، وبيان سبب الاختيار، ثم اقتراح حل قانوني يحفظ الحقوق ويخدم المصلحة العامة.'
   when 'اللغة العربية' then 'التصحيح: يقدّم المتعلم مثالا صحيحا يطابق مفهوم الدرس، ويحدد عناصره أو موقعه الإعرابي بحسب الموضوع، ثم يعلل الإجابة بالقاعدة.'
   when 'اللغة الفرنسية' then 'Correction: vérifie la structure grammaticale, le connecteur ou la transformation demandée, puis justifie la réponse par la règle de la leçon.'
   when 'اللغة الإنجليزية' then 'Correction: check the sentence structure, verb form and target rule. The answer must use the lesson pattern correctly and communicate a clear meaning.'
   else 'التصحيح: إجابة منظمة تستعمل مفاهيم الدرس وتربطها مباشرة بالوضعية، مع تعليل واضح.'
  end
 )
)
from public.subjects s
where s.id=l.subject_id and s.is_active=true and l.is_published=true
and (l.examples::text ilike '%مثال تطبيقي موجّه%' or l.examples::text ilike '%أمامك وضعية وثائقية%');
