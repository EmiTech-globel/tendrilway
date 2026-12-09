create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  clerk_user_id text not null,
  email text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create table if not exists order_items (
  order_id uuid not null references orders(id) on delete cascade,
  product_slug text not null,
  title text not null,
  primary key (order_id, product_slug)
);
create table if not exists entitlements (
  clerk_user_id text not null,
  product_slug text not null,
  order_id uuid references orders(id),
  granted_at timestamptz not null default now(),
  primary key (clerk_user_id, product_slug)
);
create index if not exists orders_user_idx on orders (clerk_user_id);
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  product_slug text not null,
  clerk_user_id text not null,
  display_name text not null,
  rating smallint not null check (rating between 1 and 5),
  title text,
  body text not null check (char_length(body) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (product_slug, clerk_user_id)
);
create table if not exists review_media (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews(id) on delete cascade,
  object_key text not null unique,
  kind text not null check (kind in ('image','video')),
  content_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists reviews_product_idx on reviews (product_slug, status, created_at desc);
create index if not exists review_media_review_idx on review_media (review_id);
-- Admin panel: refunds and an audit trail.
alter table orders drop constraint if exists orders_status_check;
alter table orders add constraint orders_status_check check (status in ('pending','paid','failed','refunded'));
alter table orders add column if not exists refunded_at timestamptz;
create table if not exists admin_log (
  id bigint generated always as identity primary key,
  admin_user_id text not null,
  action text not null,
  target text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_log_created_idx on admin_log (created_at desc);
create index if not exists orders_created_idx on orders (created_at desc);
create index if not exists orders_status_idx on orders (status);
-- Human-friendly order numbers (TRX-0001). Existing orders are numbered automatically, oldest first.
alter table orders add column if not exists order_no bigint generated always as identity;
create unique index if not exists orders_order_no_idx on orders (order_no);
-- Contact form messages.
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default 'other' check (topic in ('order','download','refund','other')),
  order_ref text,
  message text not null check (char_length(message) between 10 and 4000),
  status text not null default 'new' check (status in ('new','read','replied','spam')),
  clerk_user_id text,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_status_idx on contact_messages (status, created_at desc);
-- Receipt emails (see db/006_receipts.sql).
alter table orders add column if not exists receipt_sent_at timestamptz;

-- Discount codes. Run this in the Neon SQL editor before deploying the discount code update.
create table if not exists discounts (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  kind text not null check (kind in ('percent', 'fixed')),
  value bigint not null check (value > 0),
  product_slugs text[],
  starts_at timestamptz,
  expires_at timestamptz,
  max_uses int check (max_uses is null or max_uses > 0),
  one_per_customer boolean not null default true,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);
create unique index if not exists discounts_code_idx on discounts (upper(code));
alter table orders add column if not exists subtotal_kobo bigint;
alter table orders add column if not exists discount_id uuid references discounts(id) on delete set null;
alter table orders add column if not exists discount_code text;
alter table orders add column if not exists discount_kobo bigint not null default 0;
-- A 100% discount makes a free order, so the amount may now be zero.
alter table orders drop constraint if exists orders_amount_kobo_check;
alter table orders add constraint orders_amount_kobo_check check (amount_kobo >= 0);
create index if not exists orders_discount_idx on orders (discount_id) where discount_id is not null;

-- Per-guide earnings and order notes. Run this in the Neon SQL editor before deploying the admin extras update.
alter table order_items add column if not exists gross_kobo bigint;
alter table order_items add column if not exists net_kobo bigint;
alter table orders add column if not exists admin_note text;

-- Orders placed before this update did not record what each guide earned.
-- Split them evenly across the guides in the order (exact for a single-guide order). New orders record the real figures.
with c as (select order_id, count(*)::bigint as n from order_items group by order_id),
     r as (select order_id, product_slug, row_number() over (partition by order_id order by product_slug)::bigint as rn from order_items)
update order_items i set
  net_kobo = o.amount_kobo / c.n + case when r.rn <= o.amount_kobo % c.n then 1 else 0 end,
  gross_kobo = coalesce(o.subtotal_kobo, o.amount_kobo + o.discount_kobo) / c.n
             + case when r.rn <= coalesce(o.subtotal_kobo, o.amount_kobo + o.discount_kobo) % c.n then 1 else 0 end
from orders o, c, r
where o.id = i.order_id and c.order_id = i.order_id and r.order_id = i.order_id and r.product_slug = i.product_slug
  and (i.net_kobo is null or i.gross_kobo is null);

-- Records when the customer agreed to the Terms and Refund policy at checkout. Run in the Neon SQL editor before deploying.
alter table orders add column if not exists terms_accepted_at timestamptz;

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

-- Review requests (see db/011_review_requests.sql).
alter table orders add column if not exists review_request_sent_at timestamptz;

-- Idea lab (admin tool for finding new guide ideas). Run in the Neon SQL editor before deploying the idea lab update. Safe to run twice.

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
