import {describe, expect, it} from 'vitest'
import {allocateItems, splitProportional, type Part} from '@/lib/allocation'

// Small deterministic generator so the "always adds up" checks run on many cases without being flaky.
function rng(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}
const sum = (a: number[]) => a.reduce((n, x) => n + x, 0)

describe('splitProportional', () => {
  it('always adds back up to the total, whatever the weights', () => {
    const r = rng(7)
    for (let i = 0; i < 500; i++) {
      const n = 1 + Math.floor(r() * 6)
      const weights = Array.from({length: n}, () => Math.floor(r() * 2_000_000))
      const total = Math.floor(r() * 5_000_000)
      const parts = splitProportional(total, weights)
      expect(parts).toHaveLength(n)
      expect(sum(parts)).toBe(total)
      parts.forEach((p) => expect(p).toBeGreaterThanOrEqual(0))
    }
  })
  it('splits evenly when every weight is zero', () => {
    expect(splitProportional(10, [0, 0, 0])).toEqual([4, 3, 3])
  })
  it('returns zeros for a zero total or no weights', () => {
    expect(splitProportional(0, [5, 5])).toEqual([0, 0])
    expect(splitProportional(100, [])).toEqual([])
  })
  it('splits in proportion to the weights', () => {
    expect(splitProportional(100, [1, 3])).toEqual([25, 75])
  })
})

const parts: Part[] = [
  {lineType: 'product', lineSlug: 'a', itemSlug: 'a', kobo: 750_000},
  {lineType: 'bundle', lineSlug: 'pack', itemSlug: 'a', kobo: 300_000},
  {lineType: 'bundle', lineSlug: 'pack', itemSlug: 'b', kobo: 700_000},
]

describe('allocateItems', () => {
  it('records gross and net per guide, and net plus discount equals gross', () => {
    const out = allocateItems(parts, 100_000, () => true)
    const gross = sum([...out.values()].map((v) => v.gross))
    const net = sum([...out.values()].map((v) => v.net))
    expect(gross).toBe(1_750_000)
    expect(gross - net).toBe(100_000)
    expect(out.get('a')?.gross).toBe(1_050_000)
    expect(out.get('b')?.gross).toBe(700_000)
  })
  it('only reduces the parts that are eligible', () => {
    const out = allocateItems(parts, 100_000, (p) => p.lineType === 'product')
    expect(out.get('a')?.net).toBe(1_050_000 - 100_000)
    expect(out.get('b')?.net).toBe(700_000)
  })
  it('leaves everything at gross when there is no discount', () => {
    const out = allocateItems(parts, 0, () => true)
    for (const v of out.values()) expect(v.net).toBe(v.gross)
  })
})
