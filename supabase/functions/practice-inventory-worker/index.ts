import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { inventoryQuestionsRemaining, hasIndependentProviderPair } from "./inventory-state.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const WORKER_SECRET = Deno.env.get("PRACTICE_WORKER_SECRET") ?? "";
const MAX_BATCHES_PER_RUN = 4;
const BATCH_SIZE = 5;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

function isQualified(provider: any, now = Date.now()) {
  const verified = Date.parse(provider?.free_verified_at ?? "");
  const expires = Date.parse(provider?.qualification_expires_at ?? "");
  return provider?.is_enabled === true &&
    provider?.last_status === "healthy" &&
    provider?.qualification_status === "qualified_free" &&
    provider?.free_tier_verified === true &&
    provider?.question_json_capable === true &&
    Array.isArray(provider?.qualified_tasks) &&
    provider.qualified_tasks.includes("question_generation") &&
    Number(provider?.free_quota_remaining) > 0 &&
    Number.isFinite(verified) && verified <= now &&
    Number.isFinite(expires) && expires > now &&
    provider?.circuit_state !== "open";
}

async function secretFor(admin: any, provider: any) {
  const { data, error } = await admin.rpc("ai_read_provider_secret", { p_secret_id: provider.secret_id });
  if (error || typeof data !== "string" || !data) throw new Error("provider_secret_unavailable");
  return data;
}

async function reserve(admin: any, provider: any) {
  const { data, error } = await admin.rpc("ai_reserve_free_question_generation_quota", {
    p_provider_id: provider.id, p_units: 1
  });
  return !error && data === true;
}

function parseJsonContent(value: unknown) {
  let raw = String(value ?? "").trim();
  raw = raw.replace(/^`{3}(?:json)?\s*/i, "").replace(/\s*`{3}$/i, "");
  const start = raw.indexOf("[") >= 0 ? raw.indexOf("[") : raw.indexOf("{");
  const end = raw.lastIndexOf("]") >= 0 ? raw.lastIndexOf("]") + 1 : raw.lastIndexOf("}") + 1;
  if (start < 0 || end <= start) throw new Error("provider_json_missing");
  return JSON.parse(raw.slice(start, end));
}

async function callProvider(provider: any, key: string, messages: any[]) {
  const type = provider.provider_type;
  const model = provider.model_id;
  const base = String(provider.base_url || ({
    openai_compatible: "https://api.openai.com/v1",
    nvidia: "https://integrate.api.nvidia.com/v1",
    google_gemini: "https://generativelanguage.googleapis.com",
    anthropic: "https://api.anthropic.com",
    cloudflare_workers_ai: "https://api.cloudflare.com/client/v4"
  } as Record<string,string>)[type] || "").replace(/\/+$/, "");
  let url = "", headers: Record<string,string> = { "content-type": "application/json" }, body: any;
  if (type === "openai_compatible" || type === "nvidia") {
    url = base + "/chat/completions";
    headers.authorization = "Bearer " + key;
    body = { model, messages, max_tokens: 2200, temperature: 0.15, response_format: { type: "json_object" } };
  } else if (type === "google_gemini") {
    url = base + "/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
    body = {
      contents: messages.filter(m => m.role !== "system").map(m => ({
        role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content) }]
      })),
      systemInstruction: { parts: [{ text: messages.filter(m => m.role === "system").map(m => m.content).join("\n") }] },
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2200, temperature: 0.15 }
    };
  } else if (type === "anthropic") {
    url = base + "/v1/messages";
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model, max_tokens: 2200,
      system: messages.filter(m => m.role === "system").map(m => m.content).join("\n"),
      messages: messages.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content }))
    };
  } else if (type === "cloudflare_workers_ai") {
    if (!provider.account_id) throw new Error("provider_account_missing");
    url = base + "/accounts/" + encodeURIComponent(provider.account_id) + "/ai/run/" + encodeURIComponent(model);
    headers.authorization = "Bearer " + key;
    body = { messages, max_tokens: 2200, temperature: 0.15 };
  } else {
    throw new Error("provider_type_unsupported");
  }

  const response = await fetch(url, {
    method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(40000)
  });
  if (!response.ok) throw new Error("provider_http_" + response.status);
  const result = await response.json();
  let content = "";
  if (type === "openai_compatible" || type === "nvidia") content = result?.choices?.[0]?.message?.content ?? "";
  else if (type === "google_gemini") content = result?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") ?? "";
  else if (type === "anthropic") content = result?.content?.filter((p: any) => p.type === "text").map((p: any) => p.text).join("") ?? "";
  else content = result?.result?.response ?? result?.response ?? "";
  if (!content) throw new Error("provider_empty_response");
  return parseJsonContent(content);
}

function validQuestion(q: any, lesson: any, subjectId: string) {
  if (!q || typeof q !== "object" || Array.isArray(q)) return false;
  if (String(q.lesson_id ?? lesson.id) !== String(lesson.id)) return false;
  if (String(q.subject_id ?? subjectId) !== String(subjectId)) return false;
  if (typeof q.prompt !== "string" || q.prompt.trim().length < 12 || q.prompt.length > 6000) return false;
  if (!["multiple_choice", "true_false", "short_answer", "essay"].includes(q.question_type)) return false;
  if (typeof q.skill_code !== "string" || q.skill_code.trim().length < 2) return false;
  if (typeof q.skill_label !== "string" || q.skill_label.trim().length < 2) return false;
  if (typeof q.learning_objective !== "string" || q.learning_objective.trim().length < 3) return false;
  if (typeof q.explanation !== "string" || q.explanation.trim().length < 3) return false;
  if (![1, 2, 3].includes(Number(q.difficulty))) return false;
  if (q.question_type === "multiple_choice") {
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) return false;
    const values = q.options.map((x: any) => JSON.stringify(x?.value));
    if (q.options.some((x: any) => !String(x?.label ?? "").trim() || x?.value === undefined)) return false;
    if (new Set(values).size !== values.length) return false;
    return values.filter((x: string) => x === JSON.stringify(q.correct_answer)).length === 1;
  }
  if (q.question_type === "true_false") return typeof q.correct_answer === "boolean";
  return typeof q.correct_answer === "string" && q.correct_answer.trim().length >= 2;
}

async function hashIdempotency(jobId: string, prompt: string) {
  const bytes = new TextEncoder().encode(jobId + "|" + prompt.normalize("NFKC").toLocaleLowerCase("ar").replace(/\s+/g, " ").trim());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return jobId + ":" + Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function processJob(admin: any, job: any, providers: any[]) {
  const { data: lesson, error: lessonError } = await admin.from("lessons")
    .select("id,title,content,detailed_content,subject_id,unit,term,curriculum_verified,curriculum_reference,official_order_index")
    .eq("id", job.lesson_id).single();
  if (lessonError || !lesson || lesson.curriculum_verified !== true ||
      !lesson.curriculum_reference || !Number.isInteger(lesson.official_order_index) || lesson.official_order_index < 1) {
    throw new Error("lesson_curriculum_unverified");
  }

  const verifierCandidate = [...providers].reverse().find(p => p.model_id !== providers[0]?.model_id);
  if (!verifierCandidate) throw new Error("independent_free_verifier_unavailable");
  const generatorCandidates = providers.filter(p => p.id !== verifierCandidate.id && p.model_id !== verifierCandidate.model_id).slice(0, 3);
  if (!generatorCandidates.length) throw new Error("free_generator_unavailable");
  const lessonContent = String(lesson.detailed_content || lesson.content || '').trim();
  if (lessonContent.length < 120) throw new Error('lesson_content_insufficient');

  // A previous worker may have committed drafts before crashing or losing its
  // lease. Count those links before generating so a reclaimed job resumes only
  // the missing portion instead of spending quota to recreate staged drafts.
  const { data: existingLinks, error: existingLinksError } = await admin
    .from("practice_inventory_job_questions")
    .select("question_status")
    .eq("job_id", job.id);
  if (existingLinksError) throw new Error("inventory_job_progress_lookup_failed");
  const alreadyApproved = (existingLinks || []).filter((x: any) => x.question_status === "published").length;
  const alreadyPending = (existingLinks || []).filter((x: any) => ["draft", "review"].includes(x.question_status)).length;

  let staged = 0, rejected = 0, duplicates = 0, lastFailure = "";
  for (let batch = 0; batch < MAX_BATCHES_PER_RUN && inventoryQuestionsRemaining(Number(job.requested_count), alreadyApproved, alreadyPending, staged) > 0; batch++) {
    const renew = await admin.rpc("renew_practice_inventory_job_lease", {
      p_job_id: job.id, p_lease_token: job.lease_token, p_lease_minutes: 15
    });
    if (renew.error) throw new Error("inventory_job_lease_lost");

    const count = Math.min(BATCH_SIZE, inventoryQuestionsRemaining(Number(job.requested_count), alreadyApproved, alreadyPending, staged));
    const prompt = [
      { role: "system", content: "أنت مولّد أسئلة تربوية لمنهاج السنة الرابعة متوسط في الجزائر. أخرج JSON صالحاً فقط دون Markdown. لا تخترع أي محتوى خارج الدرس المرفق. أنشئ أسئلة متنوعة بمستويات الصعوبة 1 سهل و2 متوسط و3 صعب. أرفق مفتاح الإجابة والشرح. لا تكرر السؤال أو الفكرة." },
      { role: "user", content: JSON.stringify({
        task: "generate_questions",
        count,
        subject_id: job.subject_id,
        lesson_id: lesson.id,
        lesson_title: lesson.title,
        lesson_unit: lesson.unit,
        lesson_term: lesson.term,
        curriculum_reference: lesson.curriculum_reference,
        official_order_index: lesson.official_order_index,
        lesson_content: String(lesson.detailed_content || lesson.content || "").slice(0, 14000),
        output: { questions: [{ prompt: "string", question_type: "multiple_choice|true_false|short_answer|essay", options: [{ label: "string", value: "string" }], correct_answer: "string|boolean", explanation: "string", skill_code: "string", skill_label: "string", learning_objective: "string", difficulty: 1, cognitive_level: "remember|understand|apply|analyze" }] }
      }) }
    ];

    let generated: any[] | null = null;
    let generator: any = null;
    for (const candidate of generatorCandidates) {
      if (!(await reserve(admin, candidate))) continue;
      try {
        const key = await secretFor(admin, candidate);
        const response = await callProvider(candidate, key, prompt);
        const list = Array.isArray(response) ? response : response?.questions;
        if (!Array.isArray(list) || !list.length) throw new Error("provider_questions_missing");
        generated = list.slice(0, count);
        generator = candidate;
        break;
      } catch {
        lastFailure = "provider_generation_failed";
      }
    }
    if (!generated || !generator) break;

    const verifierRenew = await admin.rpc("renew_practice_inventory_job_lease", {
      p_job_id: job.id, p_lease_token: job.lease_token, p_lease_minutes: 15
    });
    if (verifierRenew.error) throw new Error("inventory_job_lease_lost");
    if (!(await reserve(admin, verifierCandidate))) {
      lastFailure = "independent_verifier_quota_unavailable";
      break;
    }

    const verifyPrompt = [
      { role: "system", content: 'أنت مراجع مستقل لصحة أسئلة السنة الرابعة متوسط بالجزائر. لا تثق في النموذج المولد. افحص صحة كل إجابة ومطابقة السؤال للمحتوى المقدم. أخرج JSON فقط بالشكل {results:[{index:0,valid:true,reason:""}]}. عند الشك اجعل valid=false.' },
      { role: "user", content: JSON.stringify({
        lesson: { title: lesson.title, reference: lesson.curriculum_reference, content: String(lesson.detailed_content || lesson.content || "").slice(0, 14000) },
        questions: generated.map((q, index) => ({ index, prompt: q.prompt, question_type: q.question_type, options: q.options, correct_answer: q.correct_answer, explanation: q.explanation }))
      }) }
    ];
    let verification: any;
    try {
      const verifierKey = await secretFor(admin, verifierCandidate);
      verification = await callProvider(verifierCandidate, verifierKey, verifyPrompt);
    } catch {
      lastFailure = "independent_verification_failed";
      break;
    }
    const results = Array.isArray(verification) ? verification : verification?.results;
    if (!Array.isArray(results)) {
      lastFailure = "independent_verification_invalid_json";
      break;
    }

    for (let index = 0; index < generated.length; index++) {
      const q = generated[index];
      const verdict = results.find((x: any) => Number(x?.index) === index);
      if (!validQuestion(q, lesson, job.subject_id) || verdict?.valid !== true) {
        rejected++;
        continue;
      }
      const question = {
        ...q, lesson_id: lesson.id, subject_id: job.subject_id,
        options: q.question_type === "multiple_choice" ? q.options : []
      };
      const idempotency = await hashIdempotency(job.id, question.prompt);
      const { data: saved, error: saveError } = await admin.rpc("record_practice_inventory_job_question", {
        p_job_id: job.id,
        p_lease_token: job.lease_token,
        p_idempotency_key: idempotency,
        p_question: question,
        p_answer_key: { correct_answer: q.correct_answer, explanation: q.explanation },
        p_provider: generator.provider_type,
        p_model: generator.model_id
      });
      if (saveError) throw new Error("atomic_question_persistence_failed");
      if (saved?.inserted === true) staged++;
      else if (saved?.duplicate === true || saved?.inserted === false) duplicates++;
    }
    if (generated.length === 0) break;
  }

  const completed = await admin.rpc("complete_practice_inventory_job", {
    p_job_id: job.id, p_lease_token: job.lease_token, p_accepted_count: 0,
    p_error: lastFailure || (staged ? null : "no_questions_staged")
  });
  if (completed.error) throw new Error("inventory_job_completion_failed");
  return { job_id: job.id, status: completed.data, staged_drafts: staged, rejected, duplicates };
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!WORKER_SECRET || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: "worker_not_configured" }, 503);
  }
  if (request.headers.get("x-practice-worker-secret") !== WORKER_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let runId: string | null = null;
  const finishRun = async (values: Record<string, unknown>) => {
    if (!runId) return;
    await admin.from("practice_inventory_worker_runs")
      .update({ ...values, completed_at: new Date().toISOString() }).eq("id", runId);
  };

  try {
    const { data: runRecord, error: runError } = await admin.from("practice_inventory_worker_runs")
      .insert({ status: "started" }).select("id").single();
    if (runError || !runRecord?.id) throw new Error("worker_run_record_failed");
    runId = runRecord.id;
    const { data: providers, error: providerError } = await admin.from("ai_provider_configs")
      .select("id,name,provider_type,model_id,base_url,account_id,secret_id,is_enabled,last_status,circuit_state,question_json_capable,qualification_status,free_tier_verified,free_quota_remaining,free_verified_at,qualification_expires_at,qualified_tasks,question_generation_priority")
      .eq("is_enabled", true).eq("qualification_status", "qualified_free")
      .eq("free_tier_verified", true).eq("question_json_capable", true)
      .contains("qualified_tasks", ["question_generation"])
      .gt("free_quota_remaining", 0).order("question_generation_priority", { ascending: true });
    if (providerError) throw new Error("provider_qualification_lookup_failed");
    const eligible = (providers || []).filter((p: any) => isQualified(p));
    if (eligible.length < 2 || !hasIndependentProviderPair(eligible)) {
      await finishRun({ status: "waiting_for_free_provider", error_code: "no_qualified_independent_free_provider_pair" });
      return json({ status: "waiting_for_qualified_free_provider_pair", claimed: 0, processed: 0 });
    }

    const { data: jobs, error: claimError } = await admin.rpc("claim_practice_inventory_jobs", { p_limit: 1 });
    if (claimError) throw new Error("inventory_job_claim_failed");
    if (!Array.isArray(jobs) || jobs.length === 0) {
      await finishRun({ status: "idle" });
      return json({ status: "no_due_jobs", claimed: 0, processed: 0 });
    }

    const results = [];
    for (const job of jobs) {
      try {
        results.push(await processJob(admin, job, eligible));
      } catch (error) {
        const safeCode = String((error as Error)?.message || "worker_failed").replace(/[^a-z0-9_:-]/gi, "_").slice(0, 120);
        await admin.rpc("complete_practice_inventory_job", {
          p_job_id: job.id, p_lease_token: job.lease_token, p_accepted_count: 0, p_error: safeCode
        });
        results.push({ job_id: job.id, status: "retry_or_failed", error: safeCode });
      }
    }
    await finishRun({
      status: "processed",
      claimed_count: jobs.length,
      processed_count: results.filter((x: any) => x.status === "awaiting_review" || x.status === "completed").length,
      staged_drafts: results.reduce((n: number, x: any) => n + Number(x.staged_drafts || 0), 0),
      rejected_count: results.reduce((n: number, x: any) => n + Number(x.rejected || 0), 0),
      duplicate_count: results.reduce((n: number, x: any) => n + Number(x.duplicates || 0), 0),
      error_code: results.some((x: any) => x.error) ? "one_or_more_jobs_need_retry" : null
    });
    return json({ status: "processed", claimed: jobs.length, results });
  } catch {
    await finishRun({ status: "failed", error_code: "practice_worker_failed" });
    return json({ error: "practice_worker_failed" }, 500);
  }
});
