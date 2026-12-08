create extension if not exists "pgcrypto";

create table if not exists shopping_items (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  store text not null default 'watsons',
  name text not null,
  price text default '',
  note text default '',
  img text default '',
  images text[] not null default '{}',
  want_rating smallint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists shopping_items_username_idx on shopping_items (username);

-- 관련 링크 (기존 DB에는 이 한 줄만 SQL Editor에서 실행하세요)
alter table shopping_items add column if not exists link text not null default '';
