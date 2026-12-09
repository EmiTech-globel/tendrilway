import 'server-only'
import {z} from 'zod'
import type {Brief} from './types'

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
const CHUNK = 3 // ideas written per Gemini request. Smaller requests answer faster and fail less.

const BriefZ = z.object({
  clusterId: z.number().int(),
  title: z.string().min(8).max(90),
  subtitle: z.string().max(160),
  audience: z.string().min(3),
  problem: z.string().min(5),
  promise: z.string().min(5),
  angle: z.string().min(5),
  chapters: z.array(z.object({title: z.string().min(1), blurb: z.string(), deliverable: z.string()})).min(4).max(12),
  priceUsd: z.number().min(5).max(60),
  sensitivity: z.enum(['none', 'emotional', 'medical', 'financial', 'legal']),
  caution: z.string(),
})

// Gemini does not enforce length limits, so tidy small slips (long titles, odd prices) instead of
// throwing a whole batch away. Anything still unusable after this is skipped on its own.
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : v)
function tidy(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const r = raw as Record<string, unknown>
  const price = Number(r.priceUsd)
  return {
    ...r,
    clusterId: Number(r.clusterId),
    title: str(r.title, 90),
    subtitle: str(r.subtitle ?? '', 160),
    audience: str(r.audience, 400),
    problem: str(r.problem, 600),
    promise: str(r.promise, 600),
    angle: str(r.angle, 800),
    caution: str(r.caution ?? '', 1200),
    priceUsd: Number.isFinite(price) ? Math.min(60, Math.max(5, Math.round(price))) : 15,
    sensitivity: typeof r.sensitivity === 'string' ? r.sensitivity.trim().toLowerCase() : r.sensitivity,
    chapters: Array.isArray(r.chapters)
      ? r.chapters.slice(0, 12).map((c) => {
          const o = (c ?? {}) as Record<string, unknown>
          return {title: str(o.title, 160), blurb: str(o.blurb ?? '', 300), deliverable: str(o.deliverable ?? '', 300)}
        })
      : r.chapters,
  }
}

// JSON schema Gemini must follow. Zod still validates the reply below.
const SCHEMA = {
    type: 'object',
    properties: {
      ideas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            clusterId: {type: 'integer'},
            title: {type: 'string'},
            subtitle: {type: 'string'},
            audience: {type: 'string'},
            problem: {type: 'string'},
            promise: {type: 'string'},
            angle: {type: 'string'},
            chapters: {
              type: 'array',
              items: {type: 'object', properties: {title: {type: 'string'}, blurb: {type: 'string'}, deliverable: {type: 'string'}}, required: ['title', 'blurb', 'deliverable']},
            },
            priceUsd: {type: 'number'},
            sensitivity: {type: 'string', enum: ['none', 'emotional', 'medical', 'financial', 'legal']},
            caution: {type: 'string'},
          },
          required: ['clusterId', 'title', 'subtitle', 'audience', 'problem', 'promise', 'angle', 'chapters', 'priceUsd', 'sensitivity', 'caution'],
        },
      },
    },
    required: ['ideas'],
}

const SYSTEM = `You design original PDF guides for a small digital store. You receive clusters of real search queries that people type when they have a problem. For each cluster, write one guide brief.

Rules:
- The title is specific, plain-spoken and problem-first. It names the reader's situation and the outcome. No generic "Ultimate Guide", "101", "Made Easy" or "Essentials" titles.
- Every title and structure must be your own. Do not reuse or imitate any known book, course, product or brand title. No brand names, trademarks or celebrity names anywhere.
- "problem" is one or two sentences in the reader's own words, at the moment they are searching.
- "angle" says what typical free articles and generic guides leave out, described as formats and structure (a day-by-day plan, word-for-word scripts, a decision tree, a tracker, a checklist). Do not name or describe competitors.
- Each chapter has a one-line blurb and one concrete deliverable the reader can use (script, checklist, template, tracker, worksheet).
- Never invent statistics, studies, quotes, testimonials or results. Never promise medical, legal, financial or emotional outcomes.
- sensitivity: classify honestly. For anything other than "none", "caution" states the tone required, the claims to avoid, and when the guide must point the reader to a professional (vet, doctor, counsellor, lawyer, accountant). For "none", caution is an empty string.
- priceUsd is a realistic digital-guide price between 7 and 39.
- Return exactly one idea per cluster, using the clusterId given.`

type Cluster = {id: number; keywords: string[]}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const log = (...a: unknown[]) => console.log('[ideas]', ...a)

// Models to try in order. If the main one is overloaded, the next one takes over.
function models(): string[] {
  const list = [MODEL, ...(process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-3.5-flash-lite').split(',').map((m) => m.trim())]
  return [...new Set(list.filter(Boolean))]
}

async function callModel(model: string, key: string, prompt: string, overall: AbortSignal): Promise<unknown> {
  const started = Date.now()
  const signal = AbortSignal.any([overall, AbortSignal.timeout(70_000)]) // one request may take at most 70s
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-goog-api-key': key},
    signal,
    body: JSON.stringify({
      systemInstruction: {parts: [{text: SYSTEM}]},
      contents: [{role: 'user', parts: [{text: prompt}]}],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        maxOutputTokens: 8000,
        thinkingConfig: {thinkingLevel: 'low'},
      },
    }),
  })
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 300)
    log('gemini error', model, res.status, body)
    throw Object.assign(new Error(`gemini_http_${res.status}`), {status: res.status})
  }
  const data = await res.json()
  const parts: {text?: string; thought?: boolean}[] = data?.candidates?.[0]?.content?.parts ?? []
  log('gemini ok', model, `${Date.now() - started}ms`)
  try {
    const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '')
    return JSON.parse(text)
  } catch {
    log('gemini reply was not valid JSON', model, data?.candidates?.[0]?.finishReason)
    return null
  }
}

// A busy or slow model gets one quick retry, then the next model takes over.
async function ask(key: string, prompt: string, signal: AbortSignal): Promise<unknown> {
  let last: unknown = new Error('ai_bad_reply')
  for (const model of models()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await callModel(model, key, prompt, signal)
      } catch (e) {
        last = e
        if (signal.aborted) throw e
        const status = (e as {status?: number}).status
        if (status === 400 || status === 401 || status === 403 || status === 404) break // retrying will not help; try the next model
        log('retrying', model, status ?? (e as Error).name)
        if (attempt === 0) await sleep(3000)
      }
    }
  }
  const status = (last as {status?: number}).status
  throw status === 429 ? new Error('ai_rate_limited') : status === 503 ? new Error('ai_busy') : last
}

async function one(key: string, niche: string, topic: string | undefined, clusters: Cluster[], signal: AbortSignal): Promise<z.infer<typeof BriefZ>[]> {
  const prompt = `Niche: ${niche}${topic ? `\nTopic focus: ${topic}` : ''}\n\nClusters (each is a group of related real search queries):\n${JSON.stringify(clusters)}`
  const good: z.infer<typeof BriefZ>[] = []
  for (let attempt = 0; attempt < 2 && !good.length; attempt++) {
    const reply = (await ask(key, prompt, signal)) as {ideas?: unknown} | null
    const items = Array.isArray(reply?.ideas) ? reply.ideas : []
    if (!items.length) log('reply had no ideas list')
    for (const item of items) {
      const parsed = BriefZ.safeParse(tidy(item))
      if (parsed.success) good.push(parsed.data)
      else log('skipped one idea:', parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    }
  }
  return good.filter((i) => clusters.some((c) => c.id === i.clusterId))
}

export async function writeBriefs(clusters: Cluster[], niche: string, topic?: string): Promise<Map<number, Brief>> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('ai_not_configured')
  const chunks: Cluster[][] = []
  for (let i = 0; i < clusters.length; i += CHUNK) chunks.push(clusters.slice(i, i + CHUNK))
  // Batches run one after another so the free limit (5 requests a minute) is not exceeded.
  // The whole step stops before the route's 300s limit. Batches that worked are kept.
  const signal = AbortSignal.timeout(240_000)
  const results: z.infer<typeof BriefZ>[] = []
  let failure: unknown = null
  for (const c of chunks) {
    try {
      results.push(...(await one(key, niche, topic, c, signal)))
    } catch (e) {
      failure = e
      log('batch failed', e instanceof Error ? e.message : e)
      if (signal.aborted) break
    }
  }
  if (!results.length) throw failure ?? new Error('ai_bad_reply')
  const out = new Map<number, Brief>()
  for (const {clusterId, ...brief} of results) if (!out.has(clusterId)) out.set(clusterId, brief)
  log('briefs written', out.size, 'of', clusters.length)
  return out
}
