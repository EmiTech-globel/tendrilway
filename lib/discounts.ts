import 'server-only'
import {db} from './db'
import {codeRe, discountAmount, normalizeCode, type PricedLine} from './discount-rules'

export type Discount = {
  id: string; code: string; kind: 'percent' | 'fixed'; value: number | string; product_slugs: string[] | null
  starts_at: string | Date | null; expires_at: string | Date | null; max_uses: number | null; one_per_customer: boolean; active: boolean
}
export type DiscountFailure = 'invalid' | 'expired' | 'not_started' | 'used_up' | 'already_used' | 'not_applicable'
export type DiscountResult = {ok: true; discount: Discount; discountKobo: number} | {ok: false; reason: DiscountFailure}

const fail = (reason: DiscountFailure): DiscountResult => ({ok: false, reason})

// Server-side check, used by the cart preview and again by the checkout. The browser never decides the discount.
// Usage counts paid and refunded orders, plus other customers' unpaid checkouts from the last 30 minutes (a short reservation,
// so a code with a limit cannot be over-used by people paying at the same moment). The customer's own abandoned attempts never block them.
export async function validateDiscount(rawCode: string, lines: PricedLine[], userId: string): Promise<DiscountResult> {
  const code = normalizeCode(rawCode)
  if (!codeRe.test(code)) return fail('invalid')
  const sql = db()
  const [row] = await sql`select * from discounts where upper(code) = ${code} and active = true`
  if (!row) return fail('invalid')
  const d = row as unknown as Discount
  const now = Date.now()
  if (d.starts_at && new Date(d.starts_at).getTime() > now) return fail('not_started')
  if (d.expires_at && new Date(d.expires_at).getTime() <= now) return fail('expired')
  const discountKobo = discountAmount(d, lines)
  if (discountKobo <= 0) return fail('not_applicable')
  if (d.max_uses != null) {
    const [r] = await sql`select count(*)::int as n from orders where discount_id = ${d.id}
      and (status in ('paid', 'refunded') or (status = 'pending' and created_at > now() - interval '30 minutes' and clerk_user_id <> ${userId}))`
    if (Number(r?.n ?? 0) >= d.max_uses) return fail('used_up')
  }
  if (d.one_per_customer) {
    const [r] = await sql`select count(*)::int as n from orders where discount_id = ${d.id} and clerk_user_id = ${userId} and status in ('paid', 'refunded')`
    if (Number(r?.n ?? 0) > 0) return fail('already_used')
  }
  return {ok: true, discount: d, discountKobo}
}
