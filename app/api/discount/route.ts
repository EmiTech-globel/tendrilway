import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {z} from 'zod'
import {allow} from '@/lib/limit'
import {sameOrigin} from '@/lib/origin'
import {cartItems, priceCart} from '@/lib/cart-pricing'
import {validateDiscount} from '@/lib/discounts'

const body = z.object({code: z.string().min(1).max(40), items: cartItems})
const err = (error: string, status: number) => NextResponse.json({ok: false, error}, {status})

// Cart preview: tells the cart how much a code takes off. The checkout checks the code again, so this is never trusted for the charge.
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return err('forbidden', 403)
    const {userId} = await auth()
    if (!userId) return err('auth', 401)
    // Same limiter as checkout (10 a minute per customer), which also slows down anyone guessing codes.
    if (!(await allow(`discount:${userId}`))) return err('rate_limited', 429)
    const parsed = body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return err('bad_request', 400)
    const cart = await priceCart(parsed.data.items)
    if (!cart.ok) return err(cart.error, 400)
    const v = await validateDiscount(parsed.data.code, cart.lines, userId)
    if (!v.ok) return err(`discount_${v.reason}`, 400)
    return NextResponse.json({ok: true, code: v.discount.code, discountKobo: v.discountKobo, subtotalKobo: cart.subtotalKobo, totalKobo: cart.subtotalKobo - v.discountKobo})
  } catch (e) {
    console.error('[discount]', e instanceof Error ? e.message : e)
    return err('server_error', 500)
  }
}
