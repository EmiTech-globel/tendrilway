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
