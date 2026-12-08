import {describe, expect, it} from 'vitest'
import {codeRe, discountAmount, normalizeCode, type PricedLine} from '@/lib/discount-rules'

const lines: PricedLine[] = [
  {type: 'product', slug: 'a', kobo: 750_000},
  {type: 'product', slug: 'b', kobo: 500_000},
  {type: 'bundle', slug: 'pack', kobo: 1_000_000},
]
const total = 2_250_000

describe('discountAmount', () => {
  it('takes a percentage of every line when the code is not limited to guides', () => {
    expect(discountAmount({kind: 'percent', value: 10, product_slugs: null}, lines)).toBe(225_000)
  })
  it('rounds a percentage to whole kobo', () => {
    expect(discountAmount({kind: 'percent', value: 15, product_slugs: null}, [{type: 'product', slug: 'a', kobo: 999}])).toBe(150)
  })
  it('keeps decimal naira prices exact (7499.9 is 749990 kobo)', () => {
    expect(discountAmount({kind: 'percent', value: 10, product_slugs: null}, [{type: 'product', slug: 'a', kobo: 749_990}])).toBe(74_999)
  })
  it('takes a fixed amount once, not once per line', () => {
    expect(discountAmount({kind: 'fixed', value: 100_000, product_slugs: null}, lines)).toBe(100_000)
  })
  it('never takes more than the eligible total', () => {
    expect(discountAmount({kind: 'fixed', value: 99_999_999, product_slugs: null}, lines)).toBe(total)
    expect(discountAmount({kind: 'percent', value: 100, product_slugs: null}, lines)).toBe(total)
  })
  it('only discounts the guides a code lists, and leaves bundles at full price', () => {
    expect(discountAmount({kind: 'percent', value: 20, product_slugs: ['a']}, lines)).toBe(150_000)
    expect(discountAmount({kind: 'fixed', value: 900_000, product_slugs: ['a']}, lines)).toBe(750_000)
  })
  it('is zero when nothing in the cart is eligible', () => {
    expect(discountAmount({kind: 'percent', value: 50, product_slugs: ['zzz']}, lines)).toBe(0)
    expect(discountAmount({kind: 'percent', value: 50, product_slugs: null}, [])).toBe(0)
  })
  it('accepts a value that arrives as a string from the database', () => {
    expect(discountAmount({kind: 'percent', value: '10', product_slugs: null}, lines)).toBe(225_000)
  })
})

describe('codes', () => {
  it('normalises case and spaces', () => {
    expect(normalizeCode('  launch-20 ')).toBe('LAUNCH-20')
  })
  it('accepts normal codes and rejects odd ones', () => {
    for (const ok of ['LAUNCH20', 'SPRING-2026', 'A_B-C']) expect(codeRe.test(ok)).toBe(true)
    for (const bad of ['AB', 'WITH SPACE', 'lowercase', "X'; DROP", 'A'.repeat(33), '']) expect(codeRe.test(bad)).toBe(false)
  })
})
