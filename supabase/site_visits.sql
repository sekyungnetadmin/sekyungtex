-- 방문 기록 테이블 (Supabase SQL Editor에서 한 번 실행)
create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  result text, country text, city text, ip text, path text, ua text, referer text, lang text
);
alter table public.site_visits add column if not exists result text;
alter table public.site_visits enable row level security;
-- 홈페이지는 기록 추가만 가능 (읽기·수정·삭제 불가)
drop policy if exists "insert only" on public.site_visits;
create policy "insert only" on public.site_visits for insert to anon with check (true);
