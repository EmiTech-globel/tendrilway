import {beforeEach, describe, expect, it, vi} from 'vitest'
const h = vi.hoisted(() => ({sql: [] as {text: string; vals: unknown[]}[], bought: 0, cost: 0.05, volume: 500, claude: 'ok' as 'ok' | 'fail', candidates: [] as string[]}))
vi.mock('@/lib/db', () => ({db: () => (s: TemplateStringsArray, ...v: unknown[]) => { const text = s.join('?'); h.sql.push({text, vals: v}); return Promise.resolve(text.includes('returning id') ? [{id: 5}] : []) }}))
vi.mock('@/lib/sanity', () => ({q: () => Promise.resolve([])}))
vi.mock('@/lib/ideas/autocomplete', () => ({expandSeeds: () => Promise.resolve(h.candidates)}))
vi.mock('@/lib/ideas/dataforseo', () => ({fetchMetrics: (keywords: string[]) => { h.bought++; return Promise.resolve({cost: h.cost, metrics: new Map(keywords.map((k) => [k, {keyword: k, volume: h.volume, cpc: 1, competition: 0.3, kd: 20, trend: []}]))}) }}))
vi.mock('@/lib/ideas/brief', () => ({writeBriefs: (clusters: {id: number}[]) => h.claude === 'fail' ? Promise.reject(new Error('claude down')) : Promise.resolve(new Map(clusters.map((c) => [c.id, {title: `A plain title number ${c.id} for a real problem`, subtitle: 's', audience: 'a', problem: 'p', promise: 'x', angle: 'y', chapters: [], priceUsd: 15, sensitivity: 'none', caution: ''}])))}))
import {runPipeline} from '@/lib/ideas/pipeline'

const opts = {userId: 'u1', niche: 'Dogs and puppies', market: 'US' as const, count: 5, includeKd: true}
const phrases = ['puppy crate training', 'dog barking at night', 'new puppy sleep', 'puppy biting', 'dog separation anxiety', 'potty training a puppy', 'leash pulling', 'puppy socialisation', 'dog reactivity', 'puppy teething', 'dog recall', 'puppy first week']
const fail = async (p: Promise<unknown>) => { try { await p } catch (e) { return e instanceof Error ? e.message : 'error' } return 'did not throw' }
const runInserts = () => h.sql.filter((s) => s.text.includes('insert into idea_runs'))

beforeEach(() => {
  h.sql.length = 0; h.bought = 0; h.cost = 0.05; h.volume = 500; h.claude = 'ok'; h.candidates = [...phrases]
  process.env.ANTHROPIC_API_KEY = 'sk-test-not-real'
})

describe('runPipeline spending', () => {
  it('checks the writing step is configured before buying any data', async () => {
    delete process.env.ANTHROPIC_API_KEY
    expect(await fail(runPipeline(opts))).toBe('ai_not_configured')
    expect(h.bought).toBe(0)
    expect(runInserts()).toHaveLength(0)
  })
  it('buys nothing when there are too few phrases to work with', async () => {
    h.candidates = phrases.slice(0, 4)
    expect(await fail(runPipeline(opts))).toBe('no_candidates')
    expect(h.bought).toBe(0)
  })
  it('records the data cost when Claude fails after the data was bought', async () => {
    h.claude = 'fail'
    expect(await fail(runPipeline(opts))).toBe('claude down')
    expect(h.bought).toBe(1)
    expect(runInserts()).toHaveLength(1)
    expect(runInserts()[0].vals).toContain(0.05)
  })
  it('records the data cost when no phrase has any demand', async () => {
    h.volume = 0
    expect(await fail(runPipeline(opts))).toBe('no_demand')
    expect(runInserts()).toHaveLength(1)
    expect(runInserts()[0].vals).toContain(0.05)
  })
  it('records nothing extra when the data came entirely from the cache', async () => {
    h.cost = 0
    h.claude = 'fail'
    expect(await fail(runPipeline(opts))).toBe('claude down')
    expect(runInserts()).toHaveLength(0)
  })
  it('saves exactly one run with its cost on success', async () => {
    const r = await runPipeline(opts)
    expect(r.costUsd).toBe(0.05)
    expect(r.ideas.length).toBeGreaterThan(0)
    expect(runInserts()).toHaveLength(1)
    expect(runInserts()[0].vals).toContain(0.05)
  })
})
