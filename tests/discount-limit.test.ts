import {beforeEach, describe, expect, it, vi} from 'vitest'
const h = vi.hoisted(() => ({rows: [] as unknown[][], texts: [] as string[], params: [] as unknown[][]}))
vi.mock('@/lib/db', () => ({db: () => (s: TemplateStringsArray, ...v: unknown[]) => { h.texts.push(s.join('?')); h.params.push(v); return Promise.resolve(h.rows.shift() ?? []) }}))
import {overLimit} from '@/lib/discounts'

beforeEach(() => { h.rows.length = 0; h.texts.length = 0; h.params.length = 0 })

describe('overLimit', () => {
  it('is false while there are fewer earlier uses than the limit', async () => {
    h.rows.push([{n: 2}])
    expect(await overLimit('o1', 'd1', 'u1', 3)).toBe(false)
  })
  it('is true once earlier uses already fill the limit, so a late concurrent order backs out', async () => {
    h.rows.push([{n: 3}])
    expect(await overLimit('o1', 'd1', 'u1', 3)).toBe(true)
  })
  it('is false when nothing came before', async () => {
    h.rows.push([{n: 0}])
    expect(await overLimit('o1', 'd1', 'u1', 1)).toBe(false)
  })
  it('only counts orders created before this one and ignores the customer\'s own unpaid attempts', async () => {
    h.rows.push([{n: 0}])
    await overLimit('o1', 'd1', 'u1', 1)
    expect(h.texts[0]).toContain('(o.created_at, o.id) < (me.created_at, me.id)')
    expect(h.texts[0]).toContain('o.clerk_user_id <>')
    expect(h.params[0]).toEqual(['o1', 'd1', 'u1'])
  })
})
