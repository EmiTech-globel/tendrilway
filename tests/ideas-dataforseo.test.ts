import {beforeEach, describe, expect, it} from 'vitest'
import {fetchMetrics} from '@/lib/ideas/dataforseo'

const calls: {url: string; auth: string | undefined}[] = []
const body = {status_code: 20000, cost: 0.05, tasks: [{status_code: 20000, result: []}]}
const fail = async (p: Promise<unknown>) => { try { await p } catch (e) { return e instanceof Error ? e.message : 'error' } return 'did not throw' }

beforeEach(() => {
  calls.length = 0
  process.env.DATAFORSEO_LOGIN = 'me@example.com'
  process.env.DATAFORSEO_PASSWORD = 'not-a-real-password'
  delete process.env.DATAFORSEO_BASE_URL
  globalThis.fetch = (async (url: string, init?: {headers?: Record<string, string>}) => {
    calls.push({url, auth: init?.headers?.Authorization})
    return {ok: true, json: async () => body}
  }) as unknown as typeof fetch
})

describe('fetchMetrics base address', () => {
  it('uses the live API by default', async () => {
    await fetchMetrics(['puppy crate training'], 2840, false)
    expect(calls[0].url.startsWith('https://api.dataforseo.com/v3/')).toBe(true)
  })
  it('uses the free sandbox only when asked for it exactly', async () => {
    process.env.DATAFORSEO_BASE_URL = 'https://sandbox.dataforseo.com/v3'
    await fetchMetrics(['puppy crate training'], 2840, false)
    expect(calls[0].url.startsWith('https://sandbox.dataforseo.com/v3/')).toBe(true)
  })
  it('ignores any other address, so the login is never sent to an unknown host', async () => {
    process.env.DATAFORSEO_BASE_URL = 'https://evil.example.com/v3'
    await fetchMetrics(['puppy crate training'], 2840, false)
    expect(calls[0].url.startsWith('https://api.dataforseo.com/v3/')).toBe(true)
  })
  it('sends basic auth built from the login and password', async () => {
    await fetchMetrics(['puppy crate training'], 2840, false)
    expect(calls[0].auth).toBe('Basic ' + Buffer.from('me@example.com:not-a-real-password').toString('base64'))
  })
  it('says so when the login is missing', async () => {
    delete process.env.DATAFORSEO_LOGIN
    expect(await fail(fetchMetrics(['x'], 2840, false))).toBe('dataforseo_not_configured')
  })
  it('reports the cost the API charged', async () => {
    const r = await fetchMetrics(['puppy crate training'], 2840, false)
    expect(r.cost).toBe(0.05)
  })
})
