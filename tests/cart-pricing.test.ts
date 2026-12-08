import {beforeEach, describe, expect, it, vi} from 'vitest'
const h = vi.hoisted(() => ({products: [] as unknown[], bundles: [] as unknown[]}))
vi.mock('@/lib/sanity', () => ({q: (query: string) => Promise.resolve(query.includes('"bundle"') ? h.bundles : h.products)}))
import {priceCart} from '@/lib/cart-pricing'

beforeEach(() => { h.products = []; h.bundles = [] })

describe('priceCart', () => {
  it('prices a guide from Sanity in whole kobo, including decimal naira prices', async () => {
    h.products = [{title: 'Stone', slug: 'stone', price: 7499.9}]
    const r = await priceCart([{type: 'product', slug: 'stone'}])
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.subtotalKobo).toBe(749_990)
      expect([...r.grant.keys()]).toEqual(['stone'])
    }
  })
  it('does not lose a kobo to floating point (19.99 is 1999 kobo, 4.35 is 435)', async () => {
    h.products = [{title: 'A', slug: 'a', price: 19.99}, {title: 'B', slug: 'b', price: 4.35}]
    const r = await priceCart([{type: 'product', slug: 'a'}, {type: 'product', slug: 'b'}])
    expect(r.ok && r.subtotalKobo).toBe(1999 + 435)
  })
  it('refuses a cart containing a guide that is missing or inactive', async () => {
    h.products = [{title: 'Stone', slug: 'stone', price: 5000}]
    const r = await priceCart([{type: 'product', slug: 'stone'}, {type: 'product', slug: 'gone'}])
    expect(r).toEqual({ok: false, error: 'item_unavailable'})
  })
  it('counts a repeated guide once', async () => {
    h.products = [{title: 'Stone', slug: 'stone', price: 5000}]
    const r = await priceCart([{type: 'product', slug: 'stone'}, {type: 'product', slug: 'stone'}])
    expect(r.ok && r.subtotalKobo).toBe(500_000)
  })
  it('grants a bundle\'s live guides and splits its price between them exactly', async () => {
    h.bundles = [{title: 'Pack', slug: 'pack', price: 10000, items: [
      {title: 'One', slug: 'one', price: 6000, active: true},
      {title: 'Two', slug: 'two', price: 4000, active: true},
      {title: 'Old', slug: 'old', price: 9000, active: false},
      null,
    ]}]
    const r = await priceCart([{type: 'bundle', slug: 'pack'}])
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect([...r.grant.keys()].sort()).toEqual(['one', 'two'])
      expect(r.subtotalKobo).toBe(1_000_000)
      expect(r.parts.reduce((n, p) => n + p.kobo, 0)).toBe(1_000_000)
    }
  })
  it('refuses a bundle with no live guides', async () => {
    h.bundles = [{title: 'Empty', slug: 'empty', price: 1000, items: [{title: 'Old', slug: 'old', price: 500, active: false}]}]
    expect(await priceCart([{type: 'bundle', slug: 'empty'}])).toEqual({ok: false, error: 'item_unavailable'})
  })
})
