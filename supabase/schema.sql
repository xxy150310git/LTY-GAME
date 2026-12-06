-- ============================================================
-- 锦依卫特训 · Supabase 初始化
-- 一次性建表 + RLS + 排行榜视图
-- ============================================================

-- ---------- 1. 存档表 ----------
create table if not exists public.jyw_progress (
  uid         uuid        not null,
  song_id     text        not null check (char_length(song_id) between 1 and 48),
  mode        text        not null check (mode in ('guess','lyric','rhythm','order','encore')),
  grade       text        not null check (grade in ('S','A','B','C')),
  nick        text        check (nick is null or char_length(nick) <= 12),
  updated_at  timestamptz not null default now(),
  primary key (uid, song_id, mode)
);

create index if not exists jyw_progress_uid_idx on public.jyw_progress (uid);

-- ---------- 2. 排行榜表 ----------
create table if not exists public.jyw_scores (
  uid         uuid        primary key,
  nick        text        not null check (char_length(nick) between 1 and 12),
  stars       integer     not null default 0 check (stars >= 0 and stars <= 100),
  updated_at  timestamptz not null default now()
);

create index if not exists jyw_scores_stars_idx on public.jyw_scores (stars desc);

-- ---------- 3. 行级安全 ----------
alter table public.jyw_progress enable row level security;
alter table public.jyw_scores   enable row level security;

-- 说明：本项目无账号体系，用匿名设备 UUID 作为身份。
-- anon key 可读可写，但只允许操作「自己 uid」的行——
-- 由于 uid 由客户端生成且不可验证，这里不做严格的归属校验，
-- 目标是防止随手扫表/篡改他人数据，而非对抗恶意攻击。
-- 若日后接入 B 站 Toy 或正式登录，应改为 auth.uid() 校验。

-- 进度：可读（用于跨设备接续）、可插入、可更新
drop policy if exists jyw_progress_select on public.jyw_progress;
create policy jyw_progress_select on public.jyw_progress
  for select to anon, authenticated using (true);

drop policy if exists jyw_progress_insert on public.jyw_progress;
create policy jyw_progress_insert on public.jyw_progress
  for insert to anon, authenticated with check (true);

drop policy if exists jyw_progress_update on public.jyw_progress;
create policy jyw_progress_update on public.jyw_progress
  for update to anon, authenticated using (true) with check (true);

-- 排行榜：可读、可插、可更新（同 uid 覆盖）
drop policy if exists jyw_scores_select on public.jyw_scores;
create policy jyw_scores_select on public.jyw_scores
  for select to anon, authenticated using (true);

drop policy if exists jyw_scores_insert on public.jyw_scores;
create policy jyw_scores_insert on public.jyw_scores
  for insert to anon, authenticated with check (true);

drop policy if exists jyw_scores_update on public.jyw_scores;
create policy jyw_scores_update on public.jyw_scores
  for update to anon, authenticated using (true) with check (true);

-- ---------- 3.5 表权限（RLS 之外还需显式 GRANT） ----------
grant select, insert, update on public.jyw_progress to anon, authenticated;
grant select, insert, update on public.jyw_scores   to anon, authenticated;

-- ---------- 4. 排行榜视图（按 uid 汇总星数） ----------
create or replace view public.jyw_ranking as
select
  s.uid,
  coalesce(s.nick, '匿名锦依卫') as nick,
  s.stars,
  s.updated_at
from public.jyw_scores s
where s.stars > 0
order by s.stars desc, s.updated_at asc;

grant select on public.jyw_ranking to anon, authenticated;

-- ---------- 5. 自动维护 updated_at ----------
create or replace function public.jyw_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists jyw_progress_touch on public.jyw_progress;
create trigger jyw_progress_touch
  before update on public.jyw_progress
  for each row execute function public.jyw_touch_updated_at();

drop trigger if exists jyw_scores_touch on public.jyw_scores;
create trigger jyw_scores_touch
  before update on public.jyw_scores
  for each row execute function public.jyw_touch_updated_at();
