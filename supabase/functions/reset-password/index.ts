// ============================================================
//  Edge Function: reset-password
//  الموظف بيدخل الكود اللي المالك أداه، وبيحدد باسورد جديد.
//
//  ليه دالة سيرفر مش SQL: تغيير الباسورد لازم يعدي على GoTrue (اللي بيعمل
//  الهاش وبيتحقق من السياسة). الكتابة المباشرة في auth.users من SQL بتتخطى
//  ده كله. هنا بنستخدم Admin API بمفتاح service_role اللي سوبابيز بتحطه في
//  بيئة الدالة تلقائيًا — يعني مفيش أي مفتاح سري في الواجهة ولا في الريبو.
//
//  النشر (من لوحة سوبابيز، من غير أي أداة):
//    Edge Functions ← Deploy a new function ← Via Editor
//    الاسم: reset-password
//    الصق الملف ده كله ← Deploy
//    Verify JWT: OFF  (الدالة بتتحقق من الكود بنفسها، والكود 6 أرقام
//                     وصالح 60 دقيقة و5 محاولات بس)
//
//  الأمان:
//   • التحقق من الكود (هاش + صلاحية + عدد المحاولات) في SQL
//     عن طريق reset_verify اللي متاحة لـservice_role بس.
//   • الباسورد مش بيتكتب في أي لوج ولا بيرجع في أي رد.
//   • الطلب بيتقفل (used) بعد ما الباسورد يتغيّر فعلاً.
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
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ ok: false, error: 'server_misconfigured' }, 500);

  let body: { email?: string; code?: string; new_password?: string } = {};
  try { body = await req.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }

  const email = String(body.email || '').trim().toLowerCase();
  const code = String(body.code || '').replace(/\D/g, '');
  const password = String(body.new_password || '');

  if (!email || email.indexOf('@') < 1) return json({ ok: false, error: 'bad_email' }, 400);
  if (code.length !== 6) return json({ ok: false, error: 'bad_code' }, 400);
  if (password.length < 6) return json({ ok: false, error: 'weak_password' }, 400);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1) التحقق من الكود (كل المنطق الحساس في SQL)
  const { data: v, error: vErr } = await admin.rpc('reset_verify', { p_email: email, p_code: code });
  if (vErr) return json({ ok: false, error: 'server', detail: vErr.message }, 500);
  if (!v || v.ok !== true) return json({ ok: false, error: (v && v.error) || 'bad_code' }, 200);

  // 2) تغيير الباسورد عن طريق GoTrue (Admin API) — مش كتابة مباشرة في الجداول
  const { error: upErr } = await admin.auth.admin.updateUserById(String(v.user_id), { password });
  if (upErr) return json({ ok: false, error: 'password_update_failed', detail: upErr.message }, 200);

  // 3) إقفال الطلب بعد النجاح
  await admin.rpc('reset_finish', { p_id: v.request_id });

  return json({ ok: true });
});
