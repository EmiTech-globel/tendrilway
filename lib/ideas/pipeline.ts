import 'server-only'
import {db} from '@/lib/db'
import {q} from '@/lib/sanity'
import {MARKETS, NICHES, type MarketCode} from './config'
import {expandSeeds} from './autocomplete'
import {fetchMetrics} from './dataforseo'
import {clusterKeywords, scoreCluster, similarity, summarize, titleWarnings, MIN_VOLUME, type Kw} from './analyze'
import {writeBriefs} from './brief'
import type {Brief, Idea, IdeaStats, RunResult, RunSummary} from './types'

type Opts = {userId: string; niche: string; topic?: string; market: MarketCode; count: number; includeKd: boolean}
const OVERLAP_AT = 0.6

export async function runPipeline(o: Opts): Promise<RunResult> {
  const t0 = Date.now()
  const step = (name: string) => console.log('[ideas]', name, `${Date.now() - t0}ms`)
  // Check the writing step is available before paying for any data.
  if (!process.env.GEMINI_API_KEY) throw new Error('ai_not_configured')

  const sql = db()

  // 1. Free: discover real phrasing people type.
  const seeds = o.topic ? [o.topic, o.niche] : NICHES[o.niche] ?? [o.niche]
  const candidates = await expandSeeds(seeds, o.market)
  step(`autocomplete: ${candidates.length} phrases`)
  if (candidates.length < 10) throw new Error('no_candidates')

  // 2. Cache first. Only phrases we have not bought in the last 30 days go to the paid API.
  const cachedRows = await sql`
    select keyword, volume, cpc, competition, kd, trend from keyword_cache
    where market = ${o.market} and keyword = any(${candidates}::text[]) and fetched_at > now() - interval '30 days'`
  const known = new Map<string, Kw>()
  for (const r of cachedRows) {
    known.set(r.keyword as string, {
      keyword: r.keyword as string,
      volume: r.volume as number,
      cpc: r.cpc as number | null,
      competition: r.competition as number | null,
      kd: r.kd as number | null,
      trend: (r.trend as number[]) ?? [],
    })
  }
  const missing = candidates.filter((k) => !known.has(k))
  step(`cache: ${known.size} known, ${missing.length} to buy`)

  // 3. Paid, batched: one volume request plus one difficulty request for everything missing.
  let cost = 0
  if (missing.length) {
    const fetched = await fetchMetrics(missing, MARKETS[o.market].location, o.includeKd)
    cost = fetched.cost
    step(`dataforseo: cost $${cost}`)
    const rows: Kw[] = missing.map((k) => fetched.metrics.get(k) ?? {keyword: k, volume: 0, cpc: null, competition: null, kd: null, trend: []})
    rows.forEach((r) => known.set(r.keyword, r))
    for (let i = 0; i < rows.length; i += 500) {
      const c = rows.slice(i, i + 500)
      await sql`
        insert into keyword_cache (market, keyword, volume, cpc, competition, kd, trend)
        select ${o.market}, u.k, u.v, u.c, u.cp, u.d, u.t::jsonb
        from unnest(${c.map((r) => r.keyword)}::text[], ${c.map((r) => r.volume)}::int[], ${c.map((r) => r.cpc)}::float8[],
                    ${c.map((r) => r.competition)}::float8[], ${c.map((r) => r.kd)}::int[], ${c.map((r) => JSON.stringify(r.trend))}::text[])
          as u(k, v, c, cp, d, t)
        on conflict (market, keyword) do update
          set volume = excluded.volume, cpc = excluded.cpc, competition = excluded.competition, kd = excluded.kd, trend = excluded.trend, fetched_at = now()`
    }
  }

  // The paid lookup is done and cached. If a later step fails, still record its cost so the daily budget counts it.
  const recordSpend = async () => {
    if (cost <= 0) return
    try {
      await sql`insert into idea_runs (clerk_user_id, niche, topic, market, cost_usd) values (${o.userId}, ${o.niche}, ${o.topic ?? null}, ${o.market}, ${cost})`
    } catch (e) {
      console.error('ideas.recordSpend', e instanceof Error ? e.message : e)
    }
  }

  step('cache saved')
  // 4. Cluster, score, keep the best.
  const all = candidates.map((k) => known.get(k)).filter((k): k is Kw => !!k && k.volume >= MIN_VOLUME)
  const ranked = clusterKeywords(all)
    .map((c) => ({c, s: scoreCluster(c)}))
    .sort((a, b) => b.s.total - a.s.total)
    .slice(0, o.count)
  if (!ranked.length) { await recordSpend(); throw new Error('no_demand') }

  // 5. Gemini writes one original brief per cluster. Numbers never pass through the model.
  let briefs: Map<number, Brief>
  try {
    briefs = await writeBriefs(ranked.map(({c}) => ({id: c.id, keywords: c.items.slice(0, 8).map((k) => k.keyword)})), o.niche, o.topic)
  } catch (e) {
    await recordSpend() // the data was bought and is cached, so make sure the daily budget counts it
    throw e
  }

  step('briefs written')
  // 6. Overlap guard against our own catalog, past ideas, and this batch.
  const [own, past] = await Promise.all([
    q<{title: string}[]>(`*[_type=="product"]{title}`).catch(() => [] as {title: string}[]),
    sql`select brief->>'title' as t from ideas where clerk_user_id = ${o.userId} order by id desc limit 300`,
  ])
  const known_titles = [...own.map((p) => p.title), ...past.map((r) => r.t as string)].filter(Boolean)
  const kept: {c: (typeof ranked)[number]; brief: Brief}[] = []
  const batchTitles: string[] = []
  for (const r of ranked) {
    const b = briefs.get(r.c.id)
    if (!b) continue
    const hit = [...known_titles, ...batchTitles].find((t) => similarity(t, b.title) >= OVERLAP_AT)
    kept.push({c: r, brief: {...b, overlapWith: hit ?? null, warnings: titleWarnings(b.title)}})
    batchTitles.push(b.title)
  }

  // 7. Persist the run and the ideas.
  const [run] = await sql`insert into idea_runs (clerk_user_id, niche, topic, market, cost_usd) values (${o.userId}, ${o.niche}, ${o.topic ?? null}, ${o.market}, ${cost}) returning id`
  const ideas: Idea[] = await Promise.all(
    kept.map(async ({c: {c, s}, brief}) => {
      const cluster = summarize(c)
      const [row] = await sql`
        insert into ideas (run_id, clerk_user_id, score, score_breakdown, cluster, brief)
        values (${run.id}, ${o.userId}, ${s.total}, ${JSON.stringify(s)}::jsonb, ${JSON.stringify(cluster)}::jsonb, ${JSON.stringify(brief)}::jsonb)
        returning id`
      return {id: Number(row.id), score: s.total, breakdown: s, cluster, brief, saved: false}
    }),
  )
  ideas.sort((a, b) => b.score - a.score)
  step(`saved ${ideas.length} ideas`)
  return {
    ideas, costUsd: Math.round(cost * 10000) / 10000, candidates: candidates.length, fromCache: candidates.length - missing.length,
    meta: {niche: o.niche, topic: o.topic ?? null, market: o.market, createdAt: new Date().toISOString()},
  }
}

// One past run with its ideas. Pass no id for the most recent one, so the page can "continue last search".
export async function loadRun(userId: string, runId?: number): Promise<RunResult | null> {
  const sql = db()
  const [run] = runId
    ? await sql`select id, niche, topic, market, cost_usd, created_at from idea_runs where id = ${runId} and clerk_user_id = ${userId}`
    : await sql`select id, niche, topic, market, cost_usd, created_at from idea_runs where clerk_user_id = ${userId} order by id desc limit 1`
  if (!run) return null
  const rows = await sql`select id, score, score_breakdown, cluster, brief, saved from ideas where run_id = ${run.id} and clerk_user_id = ${userId} order by score desc`
  return {
    ideas: rows.map((r) => ({id: Number(r.id), score: r.score as number, breakdown: r.score_breakdown as Idea['breakdown'], cluster: r.cluster as Idea['cluster'], brief: r.brief as Idea['brief'], saved: r.saved as boolean})),
    costUsd: Math.round(Number(run.cost_usd) * 10000) / 10000, candidates: 0, fromCache: 0,
    meta: {niche: run.niche as string, topic: (run.topic as string | null) ?? null, market: run.market as string, createdAt: new Date(run.created_at as string).toISOString()},
  }
}

export const loadLastRun = (userId: string) => loadRun(userId)

// Every past search, newest first (the latest 200).
export async function loadRunList(userId: string): Promise<RunSummary[]> {
  const rows = await db()`
    select r.id, r.niche, r.topic, r.market, r.cost_usd, r.created_at,
           count(i.id)::int as idea_count, coalesce(max(i.score), 0)::int as top_score,
           (count(i.id) filter (where i.saved))::int as saved_count
    from idea_runs r left join ideas i on i.run_id = r.id
    where r.clerk_user_id = ${userId}
    group by r.id order by r.id desc limit 200`
  return rows.map((r) => ({
    id: Number(r.id), niche: r.niche as string, topic: (r.topic as string | null) ?? null, market: r.market as string,
    costUsd: Math.round(Number(r.cost_usd) * 10000) / 10000, createdAt: new Date(r.created_at as string).toISOString(),
    ideaCount: Number(r.idea_count), topScore: Number(r.top_score), savedCount: Number(r.saved_count),
  }))
}

export async function loadStats(userId: string): Promise<IdeaStats> {
  const sql = db()
  const [[s], [r]] = await Promise.all([
    sql`select (count(*) filter (where saved))::int as saved from ideas where clerk_user_id = ${userId}`,
    sql`select (count(*) filter (where created_at > now() - interval '30 days'))::int as runs30,
               coalesce(sum(cost_usd) filter (where created_at > now() - interval '24 hours'), 0)::float8 as spent24h from idea_runs where clerk_user_id = ${userId}`,
  ])
  return {saved: Number(s.saved), runs30: Number(r.runs30), spent24h: Number(r.spent24h), budget: Number(process.env.IDEAS_DAILY_BUDGET_USD ?? '2')}
}
