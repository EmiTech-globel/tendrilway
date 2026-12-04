import {NextResponse} from 'next/server'
import {z} from 'zod'
import {allow} from '@/lib/limit'
import {sameOrigin} from '@/lib/origin'
import {defer} from '@/lib/mail'
import {subscribe} from '@/lib/newsletter'

const body = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  source: z.string().regex(/^[a-z0-9-]{1,30}$/).optional(),
  website: z.string().max(200).optional(), // honeypot: real visitors never fill this in
  startedAt: z.number().optional(), // when the form was shown, to spot bots that submit instantly
})
const err = (error: string, status: number) => NextResponse.json({error}, {status})

// Newsletter sign-up. Every valid address gets the same answer, so the form cannot be used to find out who is already subscribed.
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return err('forbidden', 403)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!(await allow(`newsletter:${ip}`))) return err('rate_limited', 429)
    const parsed = body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return err('bad_email', 400)
    const d = parsed.data
    if (d.website || (d.startedAt && Date.now() - d.startedAt < 2000)) return NextResponse.json({ok: true})
    // Work happens after the reply, so response time is the same whether or not the address is new.
    defer(() => subscribe(d.email, d.source ?? null))
    return NextResponse.json({ok: true}, {status: 202})
  } catch (e) {
    console.error('[newsletter]', e instanceof Error ? e.message : e)
    return err('server_error', 500)
  }
}
