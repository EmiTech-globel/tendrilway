create table if not exists idea_runs (
  id bigserial primary key,
  clerk_user_id text not null,
  niche text not null,
  topic text,
  market text not null,
  cost_usd double precision not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idea_runs_user_time on idea_runs (clerk_user_id, created_at desc);

-- Paid keyword lookups are cached for 30 days so the same phrase is never bought twice.
-- volume = 0 rows are cached on purpose: "no data" is a result too.
create table if not exists keyword_cache (
  market text not null,
  keyword text not null,
  volume integer not null default 0,
  cpc double precision,
  competition double precision,
  kd integer,
  trend jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now(),
  primary key (market, keyword)
);

create table if not exists ideas (
  id bigserial primary key,
  run_id bigint not null references idea_runs(id) on delete cascade,
  clerk_user_id text not null,
  score integer not null,
  score_breakdown jsonb not null,
  cluster jsonb not null,
  brief jsonb not null,
  saved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ideas_user_saved on ideas (clerk_user_id, saved, created_at desc);
