import 'server-only'
import {db} from './db'

export type PurchaseSummary = {reference: string; value: number; currency: string; items: {id: string; name: string}[]}

// What the browser needs to report a finished purchase to analytics. Only the order's own customer can read it.
export async function purchaseSummary(reference: string, userId: string): Promise<PurchaseSummary | null> {
  const sql = db()
  const [o] = await sql`select id, amount_kobo, currency from orders where reference = ${reference} and clerk_user_id = ${userId} and status = 'paid'`
  if (!o) return null
  const items = await sql`select product_slug, title from order_items where order_id = ${o.id} order by title`
  return {reference, value: Number(o.amount_kobo) / 100, currency: String(o.currency ?? 'NGN'), items: items.map((i) => ({id: String(i.product_slug), name: String(i.title)}))}
}
