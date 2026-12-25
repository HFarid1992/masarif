-- ============================================================
--  مصاريفي — قاعدة البيانات والصلاحيات (Supabase)
--  شغّل الملف ده كله مرة واحدة من SQL Editor.
--  آمن تشغّله أكتر من مرة: مفيش حاجة بتتمسح.
--
--  الفكرة:
--   • المالك (owner) بيقرا ويكتب على طول.
--   • أي عضو تاني ليه صف صلاحيات مستقل (perms) بيتغيّر في أي وقت.
--   • العضو مبيقراش الجدول مباشرة أبداً — بياخد نسخة منقّحة من دالة
--     app_state_for_me() فيها المسموح له بس.
--   • كل كتابة من العضو بتبعت «عملية» واحدة واحدة، والدالة apply_ops()
--     بتراجع كل عملية على صلاحياته وترفضها لو مش مسموحة.
-- ============================================================

-- ---------- 1) جدول الأعضاء ----------
create table if not exists public.app_members (
  email       text primary key,
  role        text not null default 'member',
  perms       jsonb not null default '{}'::jsonb,
  note        text default '',
  added_by    text default '',
  created_at  timestamptz not null default now()
);

-- ترقية من نسخة قديمة (كانت viewer بدور واحد)
alter table public.app_members add column if not exists perms jsonb not null default '{}'::jsonb;
-- إيقاف/تشغيل مستخدم: المالك بس اللي بيغيّرها (السياسات تحت)
alter table public.app_members add column if not exists active boolean not null default true;
alter table public.app_members drop constraint if exists app_members_role_check;
update public.app_members set role = 'member' where role = 'viewer';
alter table public.app_members
  add constraint app_members_role_check check (role in ('owner', 'member'));

create unique index if not exists app_members_one_owner
  on public.app_members ((role)) where role = 'owner';

-- ---------- 2) جدول البيانات ----------
create table if not exists public.app_state (
  id           text primary key,
  owner_email  text,
  data         jsonb not null,
  updated_at   timestamptz not null default now()
);
alter table public.app_state add column if not exists owner_email text;

-- ---------- 3) هوية الطالب ----------
create or replace function public.my_email()
returns text language sql stable
as $$ select lower(coalesce(auth.jwt() ->> 'email', '')); $$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public
as $$ select m.role from public.app_members m where lower(m.email) = public.my_email() and coalesce(m.active, true); $$;

-- الصلاحيات الفعلية للطالب.
-- قاعدة مهمة: الأرصدة والحسابات مش بتظهر إلا لو مسموح بالدخل كمان،
-- لأن الرصيد بيفضح الدخل. والسجل والميزانية للمالك بس.
create or replace function public.my_perms()
returns jsonb language sql stable security definer set search_path = public
as $$
  select case
    when public.my_role() = 'owner' then
      '{"tx_expense":true,"tx_income":true,"tx_transfer":true,"tx_loan":true,
        "accounts":true,"cards":true,"reports":true,
        "add_txn":true,"edit_txn":true,"delete_txn":true,
        "edit_accounts":true,"edit_cards":true,"add_categories":true,
        "log":true,"budgets":true}'::jsonb
    when public.my_role() = 'member' then (
      select coalesce(m.perms, '{}'::jsonb) || jsonb_build_object(
        'accounts', coalesce((m.perms->>'accounts')::bool, false)
                    and coalesce((m.perms->>'tx_income')::bool, false),
        'log', false,
        'budgets', false
      )
      from public.app_members m where lower(m.email) = public.my_email()
    )
    else '{}'::jsonb
  end;
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public
as $$ select public.my_role() = 'owner'; $$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public
as $$ select public.my_role() is not null; $$;

-- أي صلاحية تعديل أصلاً
create or replace function public.can_edit()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce(public.my_perms()->>'add_txn', 'false')::bool
      or coalesce(public.my_perms()->>'edit_txn', 'false')::bool
      or coalesce(public.my_perms()->>'delete_txn', 'false')::bool
      or coalesce(public.my_perms()->>'edit_accounts', 'false')::bool
      or coalesce(public.my_perms()->>'edit_cards', 'false')::bool
      or coalesce(public.my_perms()->>'add_categories', 'false')::bool;
$$;

-- ---------- 4) الفلترة ----------
create or replace function public.allowed_type(t text, p jsonb)
returns boolean language sql immutable
as $$
  select case t
    when 'expense'  then coalesce((p->>'tx_expense')::bool, false)
    when 'income'   then coalesce((p->>'tx_income')::bool, false)
    when 'transfer' then coalesce((p->>'tx_transfer')::bool, false)
    when 'cardpay'  then coalesce((p->>'tx_transfer')::bool, false) or coalesce((p->>'cards')::bool, false)
    when 'loan'     then coalesce((p->>'tx_loan')::bool, false)
    when 'collect'  then coalesce((p->>'tx_loan')::bool, false)
    else false
  end;
$$;

create or replace function public.filter_state(d jsonb, p jsonb)
returns jsonb language plpgsql immutable
as $$
declare out jsonb := coalesce(d, '{}'::jsonb);
begin
  out := jsonb_set(out, '{transactions}', coalesce((
    select jsonb_agg(t)
    from jsonb_array_elements(coalesce(d->'transactions', '[]'::jsonb)) t
    where public.allowed_type(t->>'type', p)
  ), '[]'::jsonb));

  if not coalesce((p->>'accounts')::bool, false) then
    out := out - 'accounts';
  end if;

  if not coalesce((p->>'cards')::bool, false) then
    out := out - 'cards';
    out := jsonb_set(out, '{transactions}', coalesce((
      select jsonb_agg(t - 'cardId' - 'toCardId')
      from jsonb_array_elements(coalesce(out->'transactions', '[]'::jsonb)) t
    ), '[]'::jsonb));
  end if;

  if not coalesce((p->>'budgets')::bool, false) then out := out - 'budgets'; end if;

  if not (coalesce((p->>'tx_expense')::bool, false) or coalesce((p->>'tx_loan')::bool, false)) then
    out := out - 'parties';
  end if;

  if not coalesce((p->>'add_categories')::bool, false)
     and not (coalesce((p->>'tx_expense')::bool, false) or coalesce((p->>'tx_income')::bool, false)) then
    out := out - 'categories';
  end if;

  out := out - 'log';
  return out;
end;
$$;

-- ---------- 5) قراءة العضو ----------
create or replace function public.app_state_for_me(p_row text)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare d jsonb;
begin
  if not public.is_member() then return null; end if;
  select s.data into d from public.app_state s where s.id = p_row;
  if d is null then return null; end if;
  if public.is_owner() then return d; end if;
  return public.filter_state(d, public.my_perms());
end;
$$;

-- ---------- 6) كتابة العضو: عمليات مراجَعة واحدة واحدة ----------
-- بيرجع: {"ok":true,"data":{...}} أو {"ok":false,"error":"..."}
create or replace function public.apply_ops(p_row text, p_ops jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  cur jsonb;
  p jsonb;
  o jsonb;
  op text;
  t jsonb;
  oldt jsonb;
  newt jsonb;
  rid text;
  me text := public.my_email();
  acts jsonb := '[]'::jsonb;
begin
  if not public.is_member() then
    return jsonb_build_object('ok', false, 'error', 'not_member');
  end if;
  if not public.can_edit() then
    return jsonb_build_object('ok', false, 'error', 'read_only');
  end if;

  select s.data into cur from public.app_state s where s.id = p_row for update;
  if cur is null then
    return jsonb_build_object('ok', false, 'error', 'no_row');
  end if;

  p := public.my_perms();

  for o in select value from jsonb_array_elements(coalesce(p_ops, '[]'::jsonb)) loop
    op := o->>'op';

    ---------------------------------------------------------------- حركات
    if op = 'txn_add' then
      if not coalesce((p->>'add_txn')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'add_txn');
      end if;
      t := o->'txn';
      if not public.allowed_type(t->>'type', p) then
        return jsonb_build_object('ok', false, 'error', 'type');
      end if;
      cur := jsonb_set(cur, '{transactions}',
        coalesce(cur->'transactions', '[]'::jsonb) || jsonb_build_array(t));

    elsif op = 'txn_update' then
      if not coalesce((p->>'edit_txn')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_txn');
      end if;
      select c into oldt from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where c->>'id' = o->>'id';
      if oldt is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
      if not public.allowed_type(oldt->>'type', p) then
        return jsonb_build_object('ok', false, 'error', 'type');
      end if;
      newt := oldt || coalesce(o->'patch', '{}'::jsonb);
      if not public.allowed_type(newt->>'type', p) then
        return jsonb_build_object('ok', false, 'error', 'type');
      end if;
      cur := jsonb_set(cur, '{transactions}', (
        select jsonb_agg(case when c->>'id' = o->>'id' then newt else c end)
        from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c));

    elsif op = 'txn_delete' then
      if not coalesce((p->>'delete_txn')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'delete_txn');
      end if;
      select c into oldt from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where c->>'id' = o->>'id';
      if oldt is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
      if not public.allowed_type(oldt->>'type', p) then
        return jsonb_build_object('ok', false, 'error', 'type');
      end if;
      cur := jsonb_set(cur, '{transactions}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where c->>'id' <> o->>'id'), '[]'::jsonb));

    ---------------------------------------------------------------- تحصيل
    elsif op = 'collect' then
      if not (coalesce((p->>'add_txn')::bool, false) and coalesce((p->>'edit_txn')::bool, false)) then
        return jsonb_build_object('ok', false, 'error', 'collect');
      end if;
      select c into oldt from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where c->>'id' = o->>'refTxnId';
      if oldt is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
      newt := jsonb_set(oldt, '{thirdParty,collected}', to_jsonb(coalesce((o->>'newCollected')::numeric, 0)));
      cur := jsonb_set(cur, '{transactions}', (
        select jsonb_agg(case when c->>'id' = o->>'refTxnId' then newt else c end)
        from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c));
      t := o->'txn';
      if t is not null then
        cur := jsonb_set(cur, '{transactions}',
          coalesce(cur->'transactions', '[]'::jsonb) || jsonb_build_array(t));
      end if;

    ---------------------------------------------------------------- حسابات
    elsif op = 'account_add' then
      if not coalesce((p->>'edit_accounts')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_accounts');
      end if;
      cur := jsonb_set(cur, '{accounts}',
        coalesce(cur->'accounts', '[]'::jsonb) || jsonb_build_array(o->'account'));

    elsif op = 'account_update' then
      if not coalesce((p->>'edit_accounts')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_accounts');
      end if;
      cur := jsonb_set(cur, '{accounts}', coalesce((
        select jsonb_agg(case when c->>'id' = o->>'id' then c || coalesce(o->'patch', '{}'::jsonb) else c end)
        from jsonb_array_elements(coalesce(cur->'accounts', '[]'::jsonb)) c), '[]'::jsonb));

    elsif op = 'account_delete' then
      if not coalesce((p->>'edit_accounts')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_accounts');
      end if;
      rid := o->>'id';
      cur := jsonb_set(cur, '{accounts}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'accounts', '[]'::jsonb)) c
        where c->>'id' <> rid), '[]'::jsonb));
      cur := jsonb_set(cur, '{transactions}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where c->>'accountId' <> rid and coalesce(c->>'toAccountId', '') <> rid), '[]'::jsonb));

    ---------------------------------------------------------------- كروت
    elsif op = 'card_add' then
      if not coalesce((p->>'edit_cards')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_cards');
      end if;
      cur := jsonb_set(cur, '{cards}',
        coalesce(cur->'cards', '[]'::jsonb) || jsonb_build_array(o->'card'));

    elsif op = 'card_update' then
      if not coalesce((p->>'edit_cards')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_cards');
      end if;
      cur := jsonb_set(cur, '{cards}', coalesce((
        select jsonb_agg(case when c->>'id' = o->>'id' then c || coalesce(o->'patch', '{}'::jsonb) else c end)
        from jsonb_array_elements(coalesce(cur->'cards', '[]'::jsonb)) c), '[]'::jsonb));

    elsif op = 'card_delete' then
      if not coalesce((p->>'edit_cards')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'edit_cards');
      end if;
      rid := o->>'id';
      cur := jsonb_set(cur, '{cards}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'cards', '[]'::jsonb)) c
        where c->>'id' <> rid), '[]'::jsonb));
      cur := jsonb_set(cur, '{transactions}', coalesce((
        select jsonb_agg(c - 'cardId') from jsonb_array_elements(coalesce(cur->'transactions', '[]'::jsonb)) c
        where coalesce(c->>'cardId', '') <> rid and coalesce(c->>'toCardId', '') <> rid), '[]'::jsonb));

    ---------------------------------------------------------------- أصناف وأطراف
    elsif op = 'category_add' then
      if not coalesce((p->>'add_categories')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'add_categories');
      end if;
      cur := jsonb_set(cur, '{categories}',
        coalesce(cur->'categories', '[]'::jsonb) || jsonb_build_array(o->'category'));

    elsif op = 'category_delete' then
      if not coalesce((p->>'add_categories')::bool, false) then
        return jsonb_build_object('ok', false, 'error', 'add_categories');
      end if;
      cur := jsonb_set(cur, '{categories}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'categories', '[]'::jsonb)) c
        where c->>'id' <> (o->>'id')), '[]'::jsonb));

    elsif op = 'party_add' then
      if not (coalesce((p->>'add_txn')::bool, false) or coalesce((p->>'edit_txn')::bool, false)) then
        return jsonb_build_object('ok', false, 'error', 'party');
      end if;
      cur := jsonb_set(cur, '{parties}',
        coalesce(cur->'parties', '[]'::jsonb) || jsonb_build_array(o->'party'));

    elsif op = 'party_delete' then
      if not (coalesce((p->>'add_txn')::bool, false) or coalesce((p->>'edit_txn')::bool, false)) then
        return jsonb_build_object('ok', false, 'error', 'party');
      end if;
      cur := jsonb_set(cur, '{parties}', coalesce((
        select jsonb_agg(c) from jsonb_array_elements(coalesce(cur->'parties', '[]'::jsonb)) c
        where c->>'id' <> (o->>'id')), '[]'::jsonb));

    else
      return jsonb_build_object('ok', false, 'error', 'unknown_op');
    end if;

    -- سطر في السجل لكل عملية
    if coalesce(o->>'action', '') <> '' then
      acts := acts || jsonb_build_array(jsonb_build_object(
        'id', 'log-' || replace(gen_random_uuid()::text, '-', ''),
        'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'kind', coalesce(o->>'kind', 'txn'),
        'action', o->>'action',
        'summary', coalesce(o->>'summary', ''),
        'by', me
      ));
    end if;
  end loop;

  if jsonb_array_length(acts) > 0 then
    cur := jsonb_set(cur, '{log}', acts || coalesce(cur->'log', '[]'::jsonb));
  end if;

  update public.app_state set data = cur, updated_at = now() where id = p_row;

  return jsonb_build_object('ok', true, 'data', public.filter_state(cur, p));
end;
$$;

-- ---------- 7) أول مالك ----------
create or replace function public.claim_owner()
returns text language plpgsql security definer set search_path = public
as $$
declare me text := public.my_email(); existing text;
begin
  if me = '' then return 'no_auth'; end if;
  select m.email into existing from public.app_members m where m.role = 'owner' limit 1;
  if existing is not null then return 'taken'; end if;
  insert into public.app_members (email, role, added_by)
    values (me, 'owner', me)
    on conflict (email) do update set role = 'owner';
  return 'ok';
end;
$$;

-- ---------- 8) RLS ----------
alter table public.app_members enable row level security;
alter table public.app_state   enable row level security;

drop policy if exists "app_members_select" on public.app_members;
drop policy if exists "app_members_insert" on public.app_members;
drop policy if exists "app_members_update" on public.app_members;
drop policy if exists "app_members_delete" on public.app_members;

create policy "app_members_select" on public.app_members
  for select using (lower(email) = public.my_email() or public.is_owner());

create policy "app_members_insert" on public.app_members
  for insert with check (public.is_owner() and role = 'member');

create policy "app_members_update" on public.app_members
  for update using (public.is_owner() and role <> 'owner')
  with check (public.is_owner() and role = 'member');

create policy "app_members_delete" on public.app_members
  for delete using (public.is_owner() and role <> 'owner');

-- البيانات: مفيش قراءة مباشرة غير للمالك.
drop policy if exists "app_state_read"   on public.app_state;
drop policy if exists "app_state_write"  on public.app_state;
drop policy if exists "app_state_update" on public.app_state;
drop policy if exists "app_state_delete" on public.app_state;

create policy "app_state_read" on public.app_state
  for select using (public.is_owner());

create policy "app_state_write" on public.app_state
  for insert with check (public.is_owner() and lower(owner_email) = public.my_email());

create policy "app_state_update" on public.app_state
  for update using (public.is_owner())
  with check (public.is_owner() and lower(owner_email) = public.my_email());

create policy "app_state_delete" on public.app_state
  for delete using (public.is_owner());

-- ---------- 9) نسخة تاريخية (اختياري) ----------
create table if not exists public.app_state_history (
  id          bigserial primary key,
  row_id      text not null,
  data        jsonb not null,
  saved_at    timestamptz not null default now()
);

alter table public.app_state_history enable row level security;
drop policy if exists "app_state_history_write" on public.app_state_history;
drop policy if exists "app_state_history_read"  on public.app_state_history;

create policy "app_state_history_write" on public.app_state_history
  for insert with check (public.can_edit());

create policy "app_state_history_read" on public.app_state_history
  for select using (public.is_owner());

create index if not exists app_state_history_row_idx
  on public.app_state_history (row_id, saved_at desc);

-- ---------- 10) ترقية قاعدة قديمة ----------
update public.app_state s
set owner_email = (select m.email from public.app_members m where m.role = 'owner' limit 1)
where s.owner_email is null
  and exists (select 1 from public.app_members m where m.role = 'owner');

-- ============================================================
--  الخطوات اللي بعد الملف ده:
--
--  1) Authentication ← Providers ← Email:
--       خلي "Confirm email" OFF لو مش عايز وجع رسالة التأكيد.
--  2) افتح التطبيق ← الإعدادات ← Project URL و anon key ← حفظ.
--  3) اعمل حسابك من شاشة الدخول، وأول مرة اضغط
--     «خلّي حسابي مالك التطبيق» (أو شغّل):
--     insert into public.app_members (email, role)
--     values ('your@email.com', 'owner');
--  4) أي حد تاني: الإعدادات ← المستخدمون ← ضيف إيميله، وبعدين
--     زرار «الصلاحيات» جنبه: يشوف إيه ويعدّل إيه.
--
--  للمتابعة من SQL:
--     select email, role, perms from public.app_members;
-- ============================================================
