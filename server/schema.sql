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
