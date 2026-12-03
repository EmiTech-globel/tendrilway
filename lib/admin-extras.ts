import 'server-only'
import {db} from './db'
import {lagosRange} from './admin-data'

/* eslint-disable @typescript-eslint/no-explicit-any */
const clean = (q: string) => q.replace(/[\\%_]/g, '').trim().slice(0, 80)

export type GuideEarning = {slug: string; title: string; units: number; gross: number; discounts: number; net: number; refundedUnits: number; refunded: number}

// Earnings per guide from paid orders (refunded orders are shown separately and not counted as earned).
// "Net" is what customers paid for the guide after discounts, before Paystack's fees. Dated by when the order was paid.
export async function guideEarnings(f: {from?: string; to?: string}): Promise<GuideEarning[]> {
  const r = lagosRange(f.from, f.to)
  const rows = await db()`select i.product_slug, max(i.title) as title,
      (count(*) filter (where o.status = 'paid'))::int as units,
      coalesce(sum(i.gross_kobo) filter (where o.status = 'paid'), 0)::bigint as gross,
      coalesce(sum(i.net_kobo) filter (where o.status = 'paid'), 0)::bigint as net,
      (count(*) filter (where o.status = 'refunded'))::int as refunded_units,
      coalesce(sum(i.net_kobo) filter (where o.status = 'refunded'), 0)::bigint as refunded
    from order_items i join orders o on o.id = i.order_id
    where o.status in ('paid', 'refunded')
      and (${r.from}::timestamptz is null or coalesce(o.paid_at, o.created_at) >= ${r.from}::timestamptz)
      and (${r.to}::timestamptz is null or coalesce(o.paid_at, o.created_at) < ${r.to}::timestamptz)
    group by i.product_slug`
  return rows.map((x: any) => ({
    slug: x.product_slug as string, title: x.title as string, units: Number(x.units), gross: Number(x.gross), net: Number(x.net),
    discounts: Number(x.gross) - Number(x.net), refundedUnits: Number(x.refunded_units), refunded: Number(x.refunded),
  }))
}

export async function earnedBySlug(): Promise<Record<string, number>> {
  const rows = await db()`select i.product_slug, coalesce(sum(i.net_kobo), 0)::bigint as net from order_items i join orders o on o.id = i.order_id where o.status = 'paid' group by i.product_slug`
  const out: Record<string, number> = {}
  for (const r of rows) out[r.product_slug as string] = Number(r.net)
  return out
}

export async function exportCustomers(qRaw: string) {
  const q = clean(qRaw)
  return (await db()`select clerk_user_id, max(email) as email,
      (count(*) filter (where status = 'paid'))::int as paid_orders,
      coalesce(sum(amount_kobo) filter (where status = 'paid'), 0)::bigint as spent,
      min(paid_at) filter (where status = 'paid') as first_paid,
      max(paid_at) filter (where status = 'paid') as last_paid
    from orders group by clerk_user_id
    having (count(*) filter (where status = 'paid')) > 0
      and (${q}::text = '' or max(email) ilike '%' || ${q} || '%' or clerk_user_id ilike '%' || ${q} || '%')
    order by max(created_at) desc limit 10000`) as any[]
}

// ---- Clean up ----

// "2026-12-01T14:30" from a datetime-local input, read as Lagos time. Must be a real moment in the past.
export function parseLagosDateTime(s: string | undefined | null): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null
  const d = new Date(`${s}:00+01:00`)
  return Number.isNaN(d.getTime()) || d.getTime() > Date.now() ? null : d
}

export async function previewOrdersBefore(cutoff: Date) {
  const sql = db()
  const iso = cutoff.toISOString()
  const [[t], sample, [next]] = await Promise.all([
    sql`select count(*)::int as total, (count(*) filter (where status = 'paid'))::int as paid,
        coalesce(sum(amount_kobo) filter (where status = 'paid'), 0)::bigint as paid_kobo, max(created_at) as newest
      from orders where created_at < ${iso}::timestamptz`,
    sql`select id, order_no, email, amount_kobo, status, created_at from orders where created_at < ${iso}::timestamptz order by created_at desc limit 30`,
    sql`select id, order_no, email, amount_kobo, status, created_at from orders where created_at >= ${iso}::timestamptz order by created_at asc limit 1`,
  ])
  return {total: Number(t.total), paid: Number(t.paid), paidKobo: Number(t.paid_kobo), sample: sample as any[], next: (next as any) ?? null}
}

// Deletes every order created before the cutoff, with its items. Access that came from those orders is removed too,
// except where the customer also has a later paid order for the same guide, in which case their access is kept and pointed at that order.
export async function deleteOrdersBefore(cutoff: Date) {
  const sql = db()
  const iso = cutoff.toISOString()
  const [[c]] = await Promise.all([sql`select count(*)::int as total, (count(*) filter (where status = 'paid'))::int as paid from orders where created_at < ${iso}::timestamptz`])
  await sql.transaction([
    sql`update entitlements e set order_id = x.id
      from (select distinct on (o.clerk_user_id, i.product_slug) o.clerk_user_id, i.product_slug, o.id
            from orders o join order_items i on i.order_id = o.id
            where o.status = 'paid' and o.created_at >= ${iso}::timestamptz
            order by o.clerk_user_id, i.product_slug, o.created_at) x
      where e.clerk_user_id = x.clerk_user_id and e.product_slug = x.product_slug
        and e.order_id in (select id from orders where created_at < ${iso}::timestamptz)`,
    sql`delete from entitlements where order_id in (select id from orders where created_at < ${iso}::timestamptz)`,
    sql`delete from orders where created_at < ${iso}::timestamptz`,
  ])
  return {deleted: Number(c.total), paid: Number(c.paid)}
}

// Checkouts that were started but never paid. These are safe to clear once they are old enough that Paystack can no longer complete them.
export const abandonedHours = [24, 48, 72, 168, 720]
export async function abandonedCount(hours: number) {
  const [r] = await db()`select count(*)::int as n from orders where status in ('pending', 'failed') and created_at < now() - make_interval(hours => ${hours})`
  return Number(r.n)
}
export async function deleteAbandoned(hours: number) {
  const rows = await db()`delete from orders where status in ('pending', 'failed') and created_at < now() - make_interval(hours => ${hours}) returning id`
  return rows.length
}
