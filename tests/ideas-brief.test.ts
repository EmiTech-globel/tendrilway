import {afterEach, describe, expect, it, vi} from 'vitest'
import {writeBriefs} from '@/lib/ideas/brief'

const idea = {clusterId: 1, title: 'A plain title for a real problem', subtitle: 's', audience: 'parents', problem: 'my child will not sleep', promise: 'a calmer bedtime', angle: 'scripts and a tracker', chapters: Array(5).fill({title: 't', blurb: 'b', deliverable: 'd'}), priceUsd: 15, sensitivity: 'none', caution: ''}
const ok = () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify({ideas: [idea]})}]}}]}))
const run = () => writeBriefs([{id: 1, keywords: ['toddler sleep']}], 'Parenting')

describe('writeBriefs (Gemini)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); delete process.env.GEMINI_API_KEY })

  it('parses a reply and sends the key in a header, not the address', async () => {
    process.env.GEMINI_API_KEY = 'test-not-real'
    const f = vi.fn(async (_u: string, _i: RequestInit) => ok())
    vi.stubGlobal('fetch', f)
    expect((await run()).get(1)?.title).toBe(idea.title)
    expect(f.mock.calls[0][0]).not.toContain('test-not-real')
    expect((f.mock.calls[0][1].headers as Record<string, string>)['x-goog-api-key']).toBe('test-not-real')
  })

  it('retries a busy 503 and then succeeds', async () => {
    vi.useFakeTimers()
    process.env.GEMINI_API_KEY = 'test-not-real'
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async () => (++n < 3 ? new Response('busy', {status: 503}) : ok())))
    const p = run()
    await vi.runAllTimersAsync()
    expect((await p).get(1)?.title).toBe(idea.title)
    expect(n).toBe(3)
  })

  it('moves to the fallback model when the first stays busy', async () => {
    vi.useFakeTimers()
    process.env.GEMINI_API_KEY = 'test-not-real'
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(u); return u.includes('flash-lite') ? ok() : new Response('busy', {status: 503}) }))
    const p = run()
    await vi.runAllTimersAsync()
    expect((await p).get(1)?.title).toBe(idea.title)
    expect(urls.some((u) => u.includes('flash-lite'))).toBe(true)
  })

  it('reports ai_busy if everything stays overloaded', async () => {
    vi.useFakeTimers()
    process.env.GEMINI_API_KEY = 'test-not-real'
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', {status: 503})))
    const p = run().catch((e: Error) => e.message)
    await vi.runAllTimersAsync()
    expect(await p).toBe('ai_busy')
  })

  it('keeps good ideas and tidies small slips', async () => {
    process.env.GEMINI_API_KEY = 'test-not-real'
    const messy = {...idea, title: 'T'.repeat(120), priceUsd: 99.4, sensitivity: ' None '}
    const broken = {...idea, clusterId: 2, chapters: []}
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify({ideas: [messy, broken]})}]}}]}))))
    const out = await writeBriefs([{id: 1, keywords: ['a']}, {id: 2, keywords: ['b']}], 'Parenting')
    expect(out.get(1)?.title.length).toBe(90)
    expect(out.get(1)?.priceUsd).toBe(60)
    expect(out.has(2)).toBe(false)
  })

  it('reports the rate limit', async () => {
    vi.useFakeTimers()
    process.env.GEMINI_API_KEY = 'test-not-real'
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', {status: 429})))
    const p = run().catch((e: Error) => e.message)
    await vi.runAllTimersAsync()
    expect(await p).toBe('ai_rate_limited')
  })
})
