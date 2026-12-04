-- Newsletter: subscribers (double opt-in), campaigns, and a per-recipient send record so a send can be resumed and never repeats.
-- Run this in the Neon SQL editor before deploying the newsletter update.
create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  token text not null unique,
  source text,
  created_at timestamptz not null default now(),
  last_confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz
);
create unique index if not exists subscribers_email_idx on subscribers (lower(email));
create index if not exists subscribers_status_idx on subscribers (status, created_at desc);

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  body text not null,
  audience text not null,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists campaign_sends (
  campaign_id uuid not null references campaigns(id) on delete cascade,
  email text not null,
  status text not null check (status in ('sent', 'failed')),
  sent_at timestamptz not null default now(),
  primary key (campaign_id, email)
);
