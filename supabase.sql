-- Supabase 대시보드의 SQL Editor에서 한 번 실행한다.
-- 단어 하나가 한 줄. 앱의 단어 객체를 data에 통째로 넣는다.
create table words (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at bigint not null
);

-- 로그인한 사람은 자기 단어만 읽고 쓴다.
alter table words enable row level security;
create policy "자기 단어만" on words for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 일기. 단어와 같은 모양으로, 하루 한 편이 한 줄.
create table diary (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at bigint not null
);

alter table diary enable row level security;
create policy "자기 일기만" on diary for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
