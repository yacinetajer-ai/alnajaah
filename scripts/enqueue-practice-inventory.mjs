import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.warn('Practice inventory scheduler skipped: SUPABASE_TEST_URL and SUPABASE_TEST_SERVICE_ROLE_KEY are not both configured.');
  process.exit(0);
}

if (!/^https:\/\//i.test(url) || serviceKey.length < 20) {
  throw new Error('Practice inventory scheduler configuration is invalid.');
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const { data, error } = await supabase.rpc('enqueue_due_practice_inventory_jobs', {
  p_limit: 20
});

if (error) {
  // Never print credentials or request headers.
  throw new Error('Inventory enqueue RPC failed: ' + String(error.message || 'unknown database error').slice(0, 240));
}

console.log('Practice inventory scheduler completed. New lesson jobs queued: ' + Number(data || 0) + '.');
console.log('This runner only enqueues work; it never calls an AI provider or consumes model credits.');
