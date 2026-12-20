-- الغنيمي — مخطط قاعدة البيانات (Supabase / PostgreSQL)
-- شغّل الملف ده مرة واحدة في: Supabase Dashboard → SQL Editor → New query → Run
-- الحماية: RLS على مستوى الصفوف — كل مسؤول يشوف ويعدّل بياناته هو فقط (user_id = auth.uid()).

create table if not exists public.families (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  address text not null default '',
  phones jsonb not null default '[]'::jsonb,
  lat double precision,
  lng double precision,
  monthly_aid numeric,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint
);

create index if not exists families_user_idx on public.families(user_id);
alter table public.families enable row level security;
drop policy if exists "families_owner_all" on public.families;
create policy "families_owner_all" on public.families
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.aids (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  family_id text not null,
  type text not null check (type in ('money', 'meals', 'other')),
  amount numeric,
  details text not null default '',
  description text not null default '',
  date date not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint
);

create index if not exists aids_user_idx on public.aids(user_id);
alter table public.aids enable row level security;
drop policy if exists "aids_owner_all" on public.aids;
create policy "aids_owner_all" on public.aids
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ملاحظة: إنشاء مستخدم المسؤول بيتم من:
-- Authentication → Users → Add user (اكتب الإيميل وكلمة السر وفعّل Auto Confirm).
