import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {z} from 'zod'
import {db} from '@/lib/db'
import {allow} from '@/lib/limit'
import {sameOrigin} from '@/lib/origin'
import {isAdmin} from '@/lib/admin'
import {MARKET_CODES} from '@/lib/ideas/config'
import {runPipeline} from '@/lib/ideas/pipeline'

export const dynamic = 'force-dynamic'
export const maxDuration = 300 // Hobby allows up to 300s with Fluid compute

const body = z.object({
  niche: z.string().trim().min(2).max(60),
  topic: z.string().trim().max(80).optional(),
  market: z.enum(MARKET_CODES),
  count: z.number().int().min(5).max(20),
  includeKd: z.boolean().default(true),
})
const err = (error: string, status: number) => NextResponse.json({error}, {status})

export async function POST(req: Request) {
  if (!sameOrigin(req)) return err('forbidden', 403)
  const {userId} = await auth()
  if (!isAdmin(userId)) return err('forbidden', 403)
  const uid = userId as string
  if (!(await allow(`ideas:${uid}`))) return err('rate_limited', 429)
  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('bad_request', 400)

  // Hard stop on paid-data spend per rolling 24 hours (USD). Default 2.
  const budget = Number(process.env.IDEAS_DAILY_BUDGET_USD ?? '2')
  const [{spent}] = await db()`select coalesce(sum(cost_usd), 0)::float8 as spent from idea_runs where clerk_user_id = ${uid} and created_at > now() - interval '24 hours'`
  if ((spent as number) >= budget) return err('daily_budget', 429)

  try {
    const topic = parsed.data.topic || undefined
    return NextResponse.json(await runPipeline({userId: uid, ...parsed.data, topic}))
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    if (m === 'dataforseo_not_configured') return err('data_not_configured', 503)
    if (m === 'ai_not_configured') return err('ai_not_configured', 503)
    if (m === 'no_candidates' || m === 'no_demand') return err(m, 422)
    if (m === 'ai_rate_limited') return err(m, 429)
    if (m === 'ai_busy' || m === 'ai_bad_reply') return err(m, 503)
    console.error('ideas.generate', m, e instanceof Error ? e.stack?.split('\n').slice(0, 4).join(' | ') : '')
    return err('failed', 502)
  }
}
