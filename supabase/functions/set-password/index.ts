// ============================================================
//  Edge Function: set-password
//  المالك بس هو اللي يقدر يحدد باسورد مستخدم من غير إيميل.
//  مفتاح service_role بيفضل هنا على السيرفر — مش في الواجهة أبدًا.
//
//  النشر:
//    supabase functions deploy set-password
//  (المفتاحين SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY بيبقوا موجودين
//   تلقائيًا في بيئة الدوال — مش محتاج تحطهم بنفسك.)
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

  // 1) مين اللي بيطلب؟ لازم توكن مستخدم حقيقي
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401);
  const caller = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
  const { data: who, error: whoErr } = await caller.auth.getUser();
  if (whoErr || !who?.user?.email) return json({ error: 'unauthorized' }, 401);
  const callerEmail = who.user.email.toLowerCase();

  // 2) هل الطالب مالك؟ (بمفتاح السيرفر، وبيحترم الإيقاف)
  const admin = createClient(url, serviceKey);
  const { data: meRows } = await admin
    .from('app_members')
    .select('role,active')
    .eq('email', callerEmail)
    .limit(1);
  const me = meRows?.[0];
  if (!me || me.role !== 'owner' || me.active === false) return json({ error: 'forbidden' }, 403);

  // 3) التحقق من المدخلات
  let body: { email?: string; password?: string } = {};
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const target = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!target || target.indexOf('@') < 1) return json({ error: 'bad_email' }, 400);
  if (password.length < 8) return json({ error: 'weak_password' }, 400);
  // الباسورد عمره ما بيتكتب في لوج
  if (target === callerEmail) return json({ error: 'use_self_change' }, 400);

  // 4) ممنوع تغيير باسورد صاحب الحساب من هنا
  const { data: tRows } = await admin.from('app_members').select('role').eq('email', target).limit(1);
  const t = tRows?.[0];
  if (!t) return json({ error: 'not_a_member' }, 404);
  if (t.role === 'owner') return json({ error: 'owner_protected' }, 403);

  // 5) نجيب المستخدم من auth ونحدّث باسوره بالـAdmin API (هو اللي بيعمل الهاش)
  let page = 1, userId = '';
  while (page <= 20 && !userId) {
    const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (listErr) return json({ error: 'auth_error' }, 500);
    const hit = list.users.find((u) => (u.email || '').toLowerCase() === target);
    if (hit) userId = hit.id;
    if (list.users.length < 200) break;
    page++;
  }
  if (!userId) return json({ error: 'no_auth_user' }, 404);

  const { error: updErr } = await admin.auth.admin.updateUserById(userId, { password });
  if (updErr) return json({ error: 'update_failed', message: updErr.message }, 400);

  return json({ ok: true, email: target });
});
