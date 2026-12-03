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
