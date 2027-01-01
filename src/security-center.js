const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json = (value) => {
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
};
const unavailable = 'غير متاح من مصدر موثوق في هذه الواجهة حالياً';

export async function initSecurityCenter({ db, user, profile }) {
  const root = document.getElementById('securityIntegrityCenter');
  if (!root) return;
  const eligible = !!user && profile?.role === 'super_admin' && profile?.is_active !== false;
  root.hidden = !eligible;
  if (!eligible) { root.replaceChildren(); return; }

  root.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div><p class="text-xs font-bold tracking-wide text-teal-700">READ-ONLY · SUPER ADMIN</p>
        <h2 class="text-xl font-black">Alnajaah Security &amp; Integrity Center</h2>
        <p class="text-xs muted mt-1">مركز قراءة وتحليل فقط. لا ينفذ حظراً أو تعديلاً أو حذفاً أو تغييراً في الإعدادات.</p></div>
      <button id="securityCenterRefresh" type="button" class="btn soft text-xs">إعادة الفحص</button>
    </div>
    <div id="securityCenterStatus" class="mt-3 text-sm muted" role="status" aria-live="polite">جار التحقق من صلاحية الوصول...</div>
    <div id="securityCenterCards" class="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4"></div>
    <div class="grid lg:grid-cols-2 gap-4 mt-4">
      <section class="rounded-xl border p-3"><h3 class="font-bold">بيانات فعلية من قاعدة البيانات</h3><div id="securityCenterDb" class="mt-2 text-xs"></div></section>
      <section class="rounded-xl border p-3"><h3 class="font-bold">مصادر غير متاحة داخل التطبيق</h3><ul id="securityCenterUnavailable" class="mt-2 text-xs space-y-2"></ul></section>
    </div>
    <section class="rounded-xl border p-3 mt-4"><h3 class="font-bold">توصيات للمراجعة البشرية</h3>
      <ol class="list-decimal pr-5 mt-2 text-xs space-y-2">
        <li>تفعيل Leaked Password Protection يدوياً من Supabase Authentication → Settings → Password Security.</li>
        <li>مراجعة صلاحيات SECURITY DEFINER وRLS في بيئة اختبار معزولة قبل أي تغيير.</li>
        <li>اشتراط Validate وPostgreSQL 16 security وPostgreSQL 17 security في حماية main بعد التحقق من إعدادات الفرع.</li>
        <li>عدم تشغيل مزود AI أو Scheduler ما لم يثبت التأهيل المجاني وتتوفر بيئة اختبار منفصلة.</li>
      </ol>
      <p class="text-xs muted mt-3">هذه توصيات وليست إجراءات آلية؛ لا توجد أزرار لتنفيذها.</p>
    </section>`;

  const status = root.querySelector('#securityCenterStatus');
  const cards = root.querySelector('#securityCenterCards');
  const dbBox = root.querySelector('#securityCenterDb');
  const unavailableBox = root.querySelector('#securityCenterUnavailable');
  const refresh = async () => {
    status.textContent = 'جار التحقق من الصلاحية وقراءة المقاييس...';
    cards.replaceChildren(); dbBox.replaceChildren(); unavailableBox.replaceChildren();
    try {
      const auth = await db.rpc('is_super_admin');
      if (auth.error || auth.data !== true) throw new Error('رفض الخادم صلاحية مركز الأمان.');
      const names = ['get_practice_inventory_dashboard','get_practice_factory_admin_metrics','get_admin_usage_metrics'];
      const results = await Promise.all(names.map(async (name) => {
        const result = await db.rpc(name);
        return { name, ok: !result.error, data: result.data ?? null, error: result.error?.message ?? null };
      }));
      const successful = results.filter((item) => item.ok);
      const failed = results.filter((item) => !item.ok);
      cards.innerHTML = [
        ['تحقق الخادم','مصرّح لمسؤول أعلى فقط'],
        ['مصادر قاعدة البيانات', successful.length + ' / ' + names.length + ' متاحة'],
        ['مصادر فاشلة', String(failed.length)],
        ['الفحوص الخارجية','غير متاحة داخل التطبيق']
      ].map(([title,value]) => `<article class="rounded-xl border p-3"><p class="text-xs muted">${esc(title)}</p><b class="block mt-1 text-sm">${esc(value)}</b></article>`).join('');
      dbBox.innerHTML = results.map((item) => `<details class="border rounded-lg p-2 mb-2"><summary class="font-bold cursor-pointer">${esc(item.name)} · ${item.ok?'متاح':'فشل'}</summary><pre class="mt-2 whitespace-pre-wrap overflow-auto">${esc(item.ok?json(item.data):item.error)}</pre></details>`).join('');
      const missing = ['Supabase Security Advisor الكامل: '+unavailable,'سجل الفحوصات التاريخي: '+unavailable,'GitHub Check Runs وحماية main: '+unavailable,'Vercel deployment telemetry: '+unavailable,'اختبارات أدوار متعددة بمستخدمين اصطناعيين: '+unavailable,'تاريخ معالجة النتائج والأدلة: '+unavailable];
      unavailableBox.innerHTML = missing.map((item) => `<li>${esc(item)}</li>`).join('');
      status.textContent = 'اكتمل الفحص عند ' + new Date().toLocaleString() + ' — نتائج RPC فقط؛ لا تمثل هذه الصفحة تدقيقاً شاملاً.';
    } catch (error) {
      status.textContent = 'تعذر تحميل المركز: ' + error.message;
      cards.innerHTML = '<p class="text-sm text-rose-700">لم يتم عرض بيانات؛ تعذر إثبات صلاحية الوصول من الخادم.</p>';
    }
  };
  root.querySelector('#securityCenterRefresh')?.addEventListener('click', refresh);
  await refresh();
}
