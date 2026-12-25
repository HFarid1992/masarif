-- ============================================================
--  مصاريفي — استعادة كلمة السر من غير إيميل (Supabase)
--  شغّل الملف ده كله مرة واحدة من SQL Editor، بعد schema.sql.
--  آمن تشغّله أكتر من مرة: مفيش حاجة بتتمسح ومفيش حاجة بتتكرر.
--
--  الفكرة:
--   1) الموظف بيدوس «نسيت كلمة السر» ويكتب إيميله → بيتعمل طلب (pending).
--   2) المالك بيشوف الطلبات في جرس فوق في التطبيق → يدوس «موافق».
--   3) السيرفر بيولّد كود 6 أرقام، بيخزّن الهاش بتاعه بس، وبيرجّع الكود
--      للمالك مرة واحدة عشان يبعته للموظف.
--   4) الموظف بيدخل الكود + الباسورد الجديد → الباسورد بيتغيّر.
--
--  الأمان:
--   • الجدول عليه RLS من غير أي سياسة: مفيش حد بيقراه أو بيكتبه مباشرة،
--     كل حاجة بتم عن طريق الدوال اللي تحت (SECURITY DEFINER) وبتتحقق
--     بنفسها من مين اللي بينادي.
--   • الكود مخزّن SHA-256 مع ملح خاص بكل طلب — مفيش نسخة صريحة في القاعدة.
--   • الكود صالح 60 دقيقة، لمرة واحدة، وبعد 5 محاولات غلط بيتقفل.
--   • قائمة الطلبات للمالك بس — والمنع في القاعدة مش في الواجهة.
--   • مفيش أي رد بيقول إن الإيميل متسجل ولا لأ (منع تسريب الحسابات).
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- 1) جدول الطلبات ----------
create table if not exists public.password_resets (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,
  user_id         uuid,
  status          text not null default 'pending',
  created_at      timestamptz not null default now(),
  approved_at     timestamptz,
  approved_by     text,
  code_hash       text,
  code_salt       text,
  code_expires_at timestamptz,
  attempts        int not null default 0,
  used_at         timestamptz
);

alter table public.password_resets drop constraint if exists password_resets_status_check;
alter table public.password_resets
  add constraint password_resets_status_check
  check (status in ('pending', 'approved', 'used', 'canceled', 'expired'));

create index if not exists password_resets_email_idx on public.password_resets (email, created_at desc);
create index if not exists password_resets_open_idx  on public.password_resets (status, created_at desc);

alter table public.password_resets enable row level security;

-- مفيش سياسات خالص: أي وصول مباشر من anon/authenticated مرفوض.
revoke all on public.password_resets from anon, authenticated;

-- ---------- 2) أدوات صغيرة ----------
create or replace function public.pr_hash(p_salt text, p_code text)
returns text language sql immutable
as $$ select encode(extensions.digest(coalesce(p_salt, '') || coalesce(p_code, ''), 'sha256'), 'hex'); $$;

-- كود 6 أرقام من مصدر عشوائي حقيقي (مش random())
create or replace function public.pr_code()
returns text language plpgsql volatile
as $$
declare b bytea; n bigint;
begin
  b := extensions.gen_random_bytes(4);
  n := (get_byte(b, 0)::bigint * 16777216) + (get_byte(b, 1)::bigint * 65536)
     + (get_byte(b, 2)::bigint * 256) + get_byte(b, 3)::bigint;
  return lpad((n % 1000000)::text, 6, '0');
end;
$$;

-- ---------- 3) الموظف بيعمل طلب ----------
-- بيشتغل من غير تسجيل دخول (anon). الرد واحد دايمًا.
create or replace function public.reset_request(p_email text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  em  text := lower(btrim(coalesce(p_email, '')));
  uid uuid;
  open_id uuid;
  cnt int;
begin
  if em = '' or position('@' in em) = 0 then
    return jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;

  -- لازم يكون عضو مفعّل في التطبيق (مش أي إيميل في الدنيا)
  perform 1 from public.app_members m
    where lower(m.email) = em and coalesce(m.active, true);
  if not found then
    return jsonb_build_object('ok', true);          -- رد محايد: مفيش تسريب
  end if;

  -- سقف بسيط ضد التكرار
  select count(*) into cnt from public.password_resets r
    where r.email = em and r.created_at > now() - interval '1 hour';
  if cnt >= 5 then return jsonb_build_object('ok', true); end if;

  -- طلب مفتوح موجود بالفعل؟ رجّعه زي ما هو (طلب واحد مفتوح لكل إيميل)
  select r.id into open_id from public.password_resets r
    where r.email = em and r.status in ('pending', 'approved')
    order by r.created_at desc limit 1;
  if open_id is not null then return jsonb_build_object('ok', true); end if;

  select u.id into uid from auth.users u where lower(u.email) = em limit 1;

  insert into public.password_resets (email, user_id) values (em, uid);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- 4) المالك بيشوف الطلبات ----------
create or replace function public.reset_pending()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare items jsonb; waiting int;
begin
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'owner_only');
  end if;

  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb), 
         count(*) filter (where x->>'status' = 'pending')
    into items, waiting
  from (
    select jsonb_build_object(
      'id', r.id,
      'email', r.email,
      'status', r.status,
      'created_at', to_char(r.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'waiting_minutes', floor(extract(epoch from (now() - r.created_at)) / 60)::int,
      'attempts', r.attempts,
      'code_expires_at', case when r.code_expires_at is null then null
        else to_char(r.code_expires_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end,
      'used_at', case when r.used_at is null then null
        else to_char(r.used_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end
    ) as x
    from public.password_resets r
    where r.created_at > now() - interval '30 days'
      and (r.status in ('pending', 'approved')
           or (r.status = 'used' and r.used_at > now() - interval '3 days'))
  ) s;

  return jsonb_build_object('ok', true, 'count', coalesce(waiting, 0), 'items', coalesce(items, '[]'::jsonb));
end;
$$;

-- ---------- 5) المالك بيوافق → كود 6 أرقام (بيظهر مرة واحدة) ----------
create or replace function public.reset_approve(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  r    public.password_resets;
  code text;
  salt text;
begin
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'owner_only');
  end if;

  select * into r from public.password_resets where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if r.status = 'used' then return jsonb_build_object('ok', false, 'error', 'used'); end if;
  if r.status = 'canceled' then return jsonb_build_object('ok', false, 'error', 'canceled'); end if;
  if r.user_id is null then
    select u.id into r.user_id from auth.users u where lower(u.email) = r.email limit 1;
    if r.user_id is null then return jsonb_build_object('ok', false, 'error', 'no_auth_user'); end if;
  end if;

  code := public.pr_code();
  salt := encode(extensions.gen_random_bytes(12), 'hex');

  update public.password_resets
     set status = 'approved',
         approved_at = now(),
         approved_by = public.my_email(),
         code_hash = public.pr_hash(salt, code),
         code_salt = salt,
         code_expires_at = now() + interval '60 minutes',
         attempts = 0,
         user_id = r.user_id
   where id = p_id;

  -- الكود الصريح بيرجع للمالك هنا بس، ومش بيتخزن في أي مكان
  return jsonb_build_object(
    'ok', true,
    'code', code,
    'email', r.email,
    'expires_at', to_char((now() + interval '60 minutes') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
end;
$$;

-- ---------- 6) المالك بيلغي طلب ----------
create or replace function public.reset_cancel(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public
as $$
begin
  if not public.is_owner() then
    return jsonb_build_object('ok', false, 'error', 'owner_only');
  end if;
  update public.password_resets
     set status = 'canceled', code_hash = null, code_salt = null
   where id = p_id and status in ('pending', 'approved');
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- 7) التحقق من الكود (للسيرفر بس: service_role) ----------
-- الدالة دي مش بتغيّر الباسورد. بتتحقق من الكود بس وبترجّع صاحب الطلب،
-- وبعدها Edge Function (reset-password) هي اللي تغيّر الباسورد عن طريق
-- Admin API بتاع GoTrue — مفيش كتابة مباشرة في auth.users من SQL.
create or replace function public.reset_verify(p_email text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  em   text := lower(btrim(coalesce(p_email, '')));
  code text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  r    public.password_resets;
begin
  if em = '' or position('@' in em) = 0 then
    return jsonb_build_object('ok', false, 'error', 'bad_email');
  end if;
  if length(code) <> 6 then return jsonb_build_object('ok', false, 'error', 'bad_code'); end if;

  select * into r from public.password_resets
    where email = em and status = 'approved'
    order by approved_at desc limit 1
    for update;

  if not found then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if r.code_expires_at is not null and r.code_expires_at < now() then
    update public.password_resets set status = 'expired' where id = r.id;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if r.attempts >= 5 then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if r.user_id is null then return jsonb_build_object('ok', false, 'error', 'no_auth_user'); end if;

  if r.code_hash is distinct from public.pr_hash(r.code_salt, code) then
    update public.password_resets set attempts = attempts + 1 where id = r.id;
    return jsonb_build_object('ok', false, 'error', 'bad_code', 'left', greatest(0, 4 - r.attempts));
  end if;

  return jsonb_build_object('ok', true, 'request_id', r.id, 'user_id', r.user_id, 'email', r.email);
end;
$$;

-- ---------- 7ب) إقفال الطلب بعد ما الباسورد اتغيّر فعلًا ----------
create or replace function public.reset_finish(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public
as $$
begin
  update public.password_resets
     set status = 'used', used_at = now(), code_hash = null, code_salt = null
   where id = p_id and status = 'approved';
  return jsonb_build_object('ok', true);
end;
$$;

-- لو النسخة القديمة اللي كانت بتكتب في auth.users لسه موجودة، نشيلها
drop function if exists public.reset_redeem(text, text, text);

-- ---------- 8) الصلاحيات على الدوال ----------
revoke all on function public.pr_hash(text, text)                    from public, anon, authenticated;
revoke all on function public.pr_code()                              from public, anon, authenticated;
revoke all on function public.reset_request(text)             from public;
revoke all on function public.reset_pending()                 from public;
revoke all on function public.reset_approve(uuid)             from public;
revoke all on function public.reset_cancel(uuid)              from public;
revoke all on function public.reset_verify(text, text)        from public;
revoke all on function public.reset_finish(uuid)              from public;

-- الموظف (من غير تسجيل دخول): يعمل طلب بس
grant execute on function public.reset_request(text)  to anon, authenticated;
-- المالك: يشوف الطلبات ويوافق ويلغي
grant execute on function public.reset_pending()      to authenticated;
grant execute on function public.reset_approve(uuid)  to authenticated;
grant execute on function public.reset_cancel(uuid)   to authenticated;
-- التحقق من الكود وإقفاله: للسيرفر بس (service_role) — مش للواجهة ولا للمتصفح
grant execute on function public.reset_verify(text, text) to service_role;
grant execute on function public.reset_finish(uuid)       to service_role;

-- ============================================================
--  الخطوات اللي بعد الملف ده (من لوحة Supabase):
--
--  0) لازم كمان تنشر الدالة اللي بتغيّر الباسورد:
--       Edge Functions ← Deploy a new function ← Via Editor
--       الاسم: reset-password
--       الصق محتوى supabase/functions/reset-password/index.ts
--       خلي "Verify JWT" = OFF (الدالة بتتحقق من الكود بنفسها)
--       مفيش أي مفتاح تحطه: SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY
--       بيبقوا موجودين في بيئة الدالة تلقائيًا.
--
--  1) Authentication ← Providers ← Email:
--       خلي "Confirm email" = OFF
--     عشان التسجيل مايستناش رسالة تأكيد، والحساب يبقى محتاج موافقتك إنت:
--     الموظف يعمل حساب → يظهر له «الحساب مش متضاف» → تفتح
--     الإعدادات ← المستخدمون ← تضيف إيميله → يبقى شغال.
--
--  2) Authentication ← URL Configuration:
--       Site URL = https://hfarid1992.github.io/masarif/
--     (مش لازم للاستعادة الجديدة، بس بيمنع مشاكل في أي لينك قديم.)
--
--  3) مفيش SMTP ومفيش مفاتيح في الواجهة. الكود بيتحقق منه في SQL،
--     والباسورد بيتغيّر في GoTrue عن طريق Admin API من جوه الدالة.
--
--  للمتابعة من SQL:
--     select email, status, created_at, attempts from public.password_resets
--     order by created_at desc limit 20;
-- ============================================================
