import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {z} from 'zod'
import {db} from '@/lib/db'
import {allow} from '@/lib/limit'
import {sameOrigin} from '@/lib/origin'
import {defer} from '@/lib/mail'
import {notifyContact} from '@/lib/emails'

const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
const body = z.object({
  name: z.string().transform(clean).pipe(z.string().min(1).max(80)),
  email: z.string().trim().toLowerCase().email().max(120),
  topic: z.enum(['order', 'download', 'refund', 'other']),
  orderRef: z.string().transform(clean).pipe(z.string().max(40)).optional(),
  message: z.string().transform(clean).pipe(z.string().min(10).max(4000)),
  website: z.string().max(200).optional(), // honeypot: real visitors never fill this in
  startedAt: z.number().optional(), // when the form was opened, to spot bots that submit instantly
})
const err = (error: string, status: number) => NextResponse.json({error}, {status})

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return err('forbidden', 403)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!(await allow(`contact:${ip}`))) return err('rate_limited', 429)
    const parsed = body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return err('bad_request', 400)
    const d = parsed.data
    // Bots get a success response so they do not learn what tripped them, but nothing is saved.
    if (d.website || (d.startedAt && Date.now() - d.startedAt < 3000)) return NextResponse.json({ok: true})
    const {userId} = await auth()
    const [row] = await db()`insert into contact_messages (name, email, topic, order_ref, message, clerk_user_id)
      values (${d.name}, ${d.email}, ${d.topic}, ${d.orderRef || null}, ${d.message}, ${userId ?? null}) returning id`
    // Best-effort notification to support. The message is already saved, so a mail problem never changes the response.
    if (row?.id) defer(() => notifyContact({id: String(row.id), name: d.name, email: d.email, topic: d.topic, orderRef: d.orderRef, message: d.message}))
    return NextResponse.json({ok: true}, {status: 201})
  } catch (e) {
    console.error('[contact]', e instanceof Error ? e.message : e)
    return err('server_error', 500)
  }
}
