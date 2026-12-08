import {NextResponse} from 'next/server'
import {auth, currentUser} from '@clerk/nextjs/server'
import crypto from 'node:crypto'
import {z} from 'zod'
import {db} from '@/lib/db'
import {initialize} from '@/lib/paystack'
import {allow} from '@/lib/limit'
import {env} from '@/lib/env'
import {sameOrigin} from '@/lib/origin'
import {cartItems, priceCart} from '@/lib/cart-pricing'
import {overLimit, validateDiscount} from '@/lib/discounts'
import {lineEligible} from '@/lib/discount-rules'
import {allocateItems} from '@/lib/allocation'
import {fulfil} from '@/lib/fulfil'

const body = z.object({items: cartItems, code: z.string().max(40).optional(), accepted: z.boolean().optional()})
const err = (error: string, status: number) => NextResponse.json({error}, {status})

async function handle(req: Request) {
  if (!sameOrigin(req)) return err('forbidden', 403)
  const {userId} = await auth()
  if (!userId) return err('auth', 401)
  if (!(await allow(`checkout:${userId}`))) return err('rate_limited', 429)
  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('bad_request', 400)
  if (parsed.data.accepted !== true) return err('terms_required', 400)
  const email = (await currentUser())?.primaryEmailAddress?.emailAddress
  if (!email) return err('email_required', 400)

  const cart = await priceCart(parsed.data.items)
  if (!cart.ok) return err(cart.error, 400)
  const {grant, lines, parts, subtotalKobo} = cart

  const sql = db()
  const owned = new Set((await sql`select product_slug from entitlements where clerk_user_id = ${userId}`).map((r) => r.product_slug as string))
  if ([...grant.keys()].every((s) => owned.has(s))) return err('already_owned', 409)

  // The discount is worked out here from the database. Whatever the browser shows is only a preview.
  let discount: {id: string; code: string; kobo: number} | null = null
  let eligibleSlugs: string[] | null = null
  let maxUses: number | null = null
  if (parsed.data.code?.trim()) {
    const v = await validateDiscount(parsed.data.code, lines, userId)
    if (!v.ok) return err(`discount_${v.reason}`, 400)
    discount = {id: v.discount.id, code: v.discount.code, kobo: v.discountKobo}
    eligibleSlugs = v.discount.product_slugs
    maxUses = v.discount.max_uses
  }
  const amountKobo = subtotalKobo - (discount?.kobo ?? 0)
  if (amountKobo < 0) return err('bad_total', 400)
  // A 100% discount is a free order: nothing to charge, so skip Paystack and unlock the guides straight away.
  const free = amountKobo === 0

  const reference = `trx_${crypto.randomUUID().replace(/-/g, '')}`
  const [order] = await sql`insert into orders (reference, clerk_user_id, email, amount_kobo, subtotal_kobo, discount_id, discount_code, discount_kobo, status, paid_at, terms_accepted_at)
    values (${reference}, ${userId}, ${email}, ${amountKobo}, ${subtotalKobo}, ${discount?.id ?? null}, ${discount?.code ?? null}, ${discount?.kobo ?? 0}, ${free ? 'paid' : 'pending'}, ${free ? new Date().toISOString() : null}, now()) returning id`
  // Two customers can pass the check above at the same moment. Count again now that this order exists, and back out if the code is full.
  if (discount && maxUses != null && (await overLimit(String(order.id), discount.id, userId, maxUses))) {
    await sql`update orders set status = 'failed' where id = ${order.id}`
    return err('discount_used_up', 400)
  }
  // What each guide earned from this order (after any discount), so the admin can see earnings per guide.
  const shares = allocateItems(parts, discount?.kobo ?? 0, (p) => lineEligible({product_slugs: eligibleSlugs}, {type: p.lineType, slug: p.lineSlug}))
  await Promise.all([...grant].map(([slug, title]) => sql`insert into order_items (order_id, product_slug, title, gross_kobo, net_kobo)
    values (${order.id}, ${slug}, ${title}, ${shares.get(slug)?.gross ?? 0}, ${shares.get(slug)?.net ?? 0})`))
  const site = env().NEXT_PUBLIC_SITE_URL
  if (free) {
    const done = await fulfil(reference)
    if (!done.ok) console.error('[checkout] free order could not be fulfilled', reference, done.reason)
    return NextResponse.json({url: `${site}/checkout/success?reference=${reference}`})
  }
  try {
    const {authorization_url} = await initialize({email, amountKobo, reference, callbackUrl: `${site}/checkout/success`, metadata: {orderId: String(order.id), ...(discount ? {discount: discount.code} : {})}})
    return NextResponse.json({url: authorization_url})
  } catch {
    await sql`update orders set status = 'failed' where id = ${order.id}`
    return err('payment_unavailable', 502)
  }
}

export async function POST(req: Request) {
  try {
    return await handle(req)
  } catch (e) {
    // Shows up in Vercel > Logs with the real reason (for example a missing environment variable).
    console.error('[checkout]', e instanceof Error ? e.message : e)
    return err('server_error', 500)
  }
}
