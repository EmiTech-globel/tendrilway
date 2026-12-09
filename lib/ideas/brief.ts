import 'server-only'
import {z} from 'zod'
import type {Brief} from './types'

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
const CHUNK = 5

const BriefZ = z.object({
  clusterId: z.number().int(),
  title: z.string().min(8).max(90),
  subtitle: z.string().max(160),
  audience: z.string().min(5),
  problem: z.string().min(10),
  promise: z.string().min(10),
  angle: z.string().min(10),
  chapters: z.array(z.object({title: z.string(), blurb: z.string(), deliverable: z.string()})).min(5).max(12),
  priceUsd: z.number().min(5).max(60),
  sensitivity: z.enum(['none', 'emotional', 'medical', 'financial', 'legal']),
  caution: z.string(),
})
const OutZ = z.object({ideas: z.array(BriefZ)})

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

async function callModel(model: string, key: string, prompt: string, signal: AbortSignal): Promise<unknown> {
  const started = Date.now()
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
        maxOutputTokens: 16000,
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
    return JSON.parse(parts.filter((p) => !p.thought).map((p) => p.text ?? '').join(''))
  } catch {
    log('gemini reply was not valid JSON', model, data?.candidates?.[0]?.finishReason)
    return null
  }
}

// Retries busy servers (503, 500, 429) with growing waits, then moves to the next model.
async function ask(key: string, prompt: string, signal: AbortSignal): Promise<unknown> {
  let last: unknown = new Error('ai_bad_reply')
  for (const model of models()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await callModel(model, key, prompt, signal)
      } catch (e) {
        last = e
        if (signal.aborted) throw e
        const status = (e as {status?: number}).status
        if (status === 400 || status === 401 || status === 403 || status === 404) break // retrying will not help; try the next model
        await sleep([4000, 10000, 20000][attempt])
      }
    }
  }
  const status = (last as {status?: number}).status
  throw status === 429 ? new Error('ai_rate_limited') : status === 503 ? new Error('ai_busy') : last
}

async function one(key: string, niche: string, topic: string | undefined, clusters: Cluster[], signal: AbortSignal): Promise<z.infer<typeof BriefZ>[]> {
  const prompt = `Niche: ${niche}${topic ? `\nTopic focus: ${topic}` : ''}\n\nClusters (each is a group of related real search queries):\n${JSON.stringify(clusters)}`
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = OutZ.safeParse(await ask(key, prompt, signal))
    if (parsed.success) return parsed.data.ideas.filter((i) => clusters.some((c) => c.id === i.clusterId))
    log('reply did not match the expected shape', parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`))
  }
  return []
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
