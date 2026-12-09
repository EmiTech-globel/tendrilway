import {afterEach, describe, expect, it, vi} from 'vitest'
import {writeBriefs} from '@/lib/ideas/brief'

const idea = {clusterId: 1, title: 'A plain title for a real problem', subtitle: 's', audience: 'parents', problem: 'my child will not sleep', promise: 'a calmer bedtime', angle: 'scripts and a tracker', chapters: Array(5).fill({title: 't', blurb: 'b', deliverable: 'd'}), priceUsd: 15, sensitivity: 'none', caution: ''}
const reply = () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify({ideas: [idea]})}]}}]}))
const run = () => writeBriefs([{id: 1, keywords: ['toddler sleep']}], 'Parenting')

describe('writeBriefs (Gemini)', () => {
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.GEMINI_API_KEY })
  it('parses a reply and sends the key in a header', async () => {
    process.env.GEMINI_API_KEY = 'test-not-real'
    const f = vi.fn(async (_u: string, _i: RequestInit) => reply())
    vi.stubGlobal('fetch', f)
    expect((await run()).get(1)?.title).toBe(idea.title)
    expect(f.mock.calls[0][0]).not.toContain('test-not-real')
    expect((f.mock.calls[0][1].headers as Record<string, string>)['x-goog-api-key']).toBe('test-not-real')
  })
  it('reports the rate limit', async () => {
    process.env.GEMINI_API_KEY = 'test-not-real'
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', {status: 429})))
    await expect(run()).rejects.toThrow('ai_rate_limited')
  })
})
