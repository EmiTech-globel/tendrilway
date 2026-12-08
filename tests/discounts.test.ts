import {beforeEach, describe, expect, it, vi} from 'vitest'
const h = vi.hoisted(() => ({queue: [] as unknown[][], texts: [] as string[]}))
vi.mock('@/lib/db', () => ({db: () => (s: TemplateStringsArray) => { h.texts.push(s.join('?')); return Promise.resolve(h.queue.shift() ?? []) }}))
import {validateDiscount, type Discount} from '@/lib/discounts'

const lines = [{type: 'product' as const, slug: 'a', kobo: 1_000_000}]
const day = 86_400_000
const code = (over: Partial<Discount> = {}): Discount => ({
  id: 'd1', code: 'LAUNCH20', kind: 'percent', value: 20, product_slugs: null, starts_at: null, expires_at: null,
  max_uses: null, one_per_customer: false, active: true, ...over,
})
// Each call to the database takes the next prepared answer: the code row first, then any usage counts.
const answers = (...rows: unknown[][]) => { h.queue.push(...rows) }

beforeEach(() => { h.queue.length = 0; h.texts.length = 0 })

describe('validateDiscount', () => {
  it('rejects a badly shaped code without touching the database', async () => {
    expect(await validateDiscount('no spaces allowed', lines, 'u1')).toEqual({ok: false, reason: 'invalid'})
    expect(h.texts).toHaveLength(0)
  })
  it('rejects a code that does not exist or is switched off', async () => {
    answers([])
    expect(await validateDiscount('NOPE', lines, 'u1')).toEqual({ok: false, reason: 'invalid'})
  })
  it('accepts a good code and works out the amount on the server', async () => {
    answers([code()])
    const r = await validateDiscount('launch20', lines, 'u1')
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.discountKobo).toBe(200_000)
  })
  it('rejects a code that has not started or has expired', async () => {
    answers([code({starts_at: new Date(Date.now() + day)})])
    expect(await validateDiscount('LAUNCH20', lines, 'u1')).toEqual({ok: false, reason: 'not_started'})
    answers([code({expires_at: new Date(Date.now() - 1000)})])
    expect(await validateDiscount('LAUNCH20', lines, 'u1')).toEqual({ok: false, reason: 'expired'})
  })
  it('rejects a code that does not apply to anything in the cart', async () => {
    answers([code({product_slugs: ['other-guide']})])
    expect(await validateDiscount('LAUNCH20', lines, 'u1')).toEqual({ok: false, reason: 'not_applicable'})
  })
  it('rejects a code that has reached its usage limit, and accepts one that has room', async () => {
    answers([code({max_uses: 5})], [{n: 5}])
    expect(await validateDiscount('LAUNCH20', lines, 'u1')).toEqual({ok: false, reason: 'used_up'})
    answers([code({max_uses: 5})], [{n: 4}])
    expect((await validateDiscount('LAUNCH20', lines, 'u1')).ok).toBe(true)
  })
  it('only lets a customer use a one-per-customer code once', async () => {
    answers([code({one_per_customer: true})], [{n: 1}])
    expect(await validateDiscount('LAUNCH20', lines, 'u1')).toEqual({ok: false, reason: 'already_used'})
    answers([code({one_per_customer: true})], [{n: 0}])
    expect((await validateDiscount('LAUNCH20', lines, 'u1')).ok).toBe(true)
  })
  it('does not count the customer\'s own unpaid checkouts against a limited code', async () => {
    answers([code({max_uses: 1})], [{n: 0}])
    await validateDiscount('LAUNCH20', lines, 'u1')
    expect(h.texts[1]).toContain('clerk_user_id <>')
  })
})
