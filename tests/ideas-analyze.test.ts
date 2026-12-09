import {describe, expect, it} from 'vitest'
import {clusterKeywords, scoreCluster, similarity, summarize, titleWarnings, tokens, MIN_VOLUME, type Kw} from '@/lib/ideas/analyze'

const kw = (keyword: string, volume: number, extra: Partial<Kw> = {}): Kw => ({keyword, volume, cpc: null, competition: null, kd: null, trend: [], ...extra})
const flat = (n: number) => Array.from({length: 12}, () => n)

describe('tokens and similarity', () => {
  it('drops filler words and plural endings', () => {
    expect(tokens('How to stop my puppies barking')).toEqual(['stop', 'puppy', 'barking'])
  })
  it('matches singular and plural forms, including words ending in ies', () => {
    expect(similarity('puppies barking', 'puppy barking')).toBe(1)
    expect(similarity('toddler habits', 'toddler habit')).toBe(1)
    expect(tokens('glass bus')).toEqual(['glass', 'bus']) // words that only look plural are left alone
  })
  it('scores identical wording as 1 and unrelated wording as 0', () => {
    expect(similarity('puppy crate training', 'crate training puppy')).toBe(1)
    expect(similarity('puppy crate training', 'emergency fund budget')).toBe(0)
  })
  it('treats empty input as no similarity', () => expect(similarity('', 'anything')).toBe(0))
})

describe('clusterKeywords', () => {
  it('ignores phrases below the minimum volume', () => {
    const out = clusterKeywords([kw('rare phrase here', MIN_VOLUME - 1), kw('common phrase here', 500)])
    expect(out).toHaveLength(1)
    expect(out[0].head).toBe('common phrase here')
  })
  it('groups related phrasings and never double counts the same query', () => {
    const out = clusterKeywords([
      kw('stop puppy barking', 1000), kw('how to stop puppy barking', 800), kw('puppy barking at night', 400),
      kw('emergency fund for beginners', 600),
    ])
    const dog = out.find((c) => c.head === 'stop puppy barking')!
    // "how to stop puppy barking" reduces to the same words as "stop puppy barking", so it is one query, not two.
    expect(dog.items.map((i) => i.keyword)).not.toContain('how to stop puppy barking')
    expect(dog.volume).toBe(1000 + 400)
    expect(out).toHaveLength(2)
  })
  it('uses volume-weighted CPC and difficulty', () => {
    const [c] = clusterKeywords([kw('puppy crate training', 900, {cpc: 1, kd: 20}), kw('crate training puppy at night', 100, {cpc: 3, kd: 60})])
    expect(c.cpc).toBeCloseTo(1.2, 5)
    expect(c.kd).toBeCloseTo(24, 5)
  })
  it('measures the 12-month trend from the last three months against the first three', () => {
    const rising = kw('single mom budget', 500, {trend: [...flat(100).slice(0, 9), 200, 200, 200]})
    expect(clusterKeywords([rising])[0].trendRatio).toBeCloseTo(2, 5)
    expect(clusterKeywords([kw('single mom budget', 500)])[0].trendRatio).toBeNull()
  })
})

describe('scoreCluster', () => {
  const base = () => clusterKeywords([kw('puppy crate training', 2000, {cpc: 1.5, kd: 30, trend: flat(100)})])[0]
  it('adds up its own parts and stays within 0 to 100', () => {
    const s = scoreCluster(base())
    expect(s.total).toBe(Math.round(s.demand + s.ease + s.value + s.trend + s.problem))
    expect(s.total).toBeGreaterThanOrEqual(0)
    expect(s.total).toBeLessThanOrEqual(100)
  })
  it('rewards more demand, easier keywords and a rising trend', () => {
    const low = scoreCluster({...base(), volume: 50})
    const high = scoreCluster({...base(), volume: 20000})
    expect(high.demand).toBeGreaterThan(low.demand)
    expect(scoreCluster({...base(), kd: 10}).ease).toBeGreaterThan(scoreCluster({...base(), kd: 80}).ease)
    expect(scoreCluster({...base(), trendRatio: 1.5}).trend).toBeGreaterThan(scoreCluster({...base(), trendRatio: 0.6}).trend)
  })
  it('caps each part at its weight', () => {
    const s = scoreCluster({...base(), volume: 1e9, kd: 0, cpc: 50, trendRatio: 9, problemShare: 1})
    expect(s.demand).toBeLessThanOrEqual(40); expect(s.ease).toBeLessThanOrEqual(25); expect(s.value).toBeLessThanOrEqual(15)
    expect(s.trend).toBeLessThanOrEqual(10); expect(s.problem).toBeLessThanOrEqual(10); expect(s.total).toBe(100)
  })
  it('treats unknown difficulty as medium (50) and an unknown trend as neutral, equal to a flat one', () => {
    expect(scoreCluster({...base(), kd: null}).ease).toBe(12.5)
    expect(scoreCluster({...base(), trendRatio: null}).trend).toBe(5)
    expect(scoreCluster({...base(), trendRatio: 1}).trend).toBe(5)
  })
  it('summarises with rounded numbers for the screen', () => {
    const s = summarize({...base(), cpc: 1.2345, kd: 29.6, trendRatio: 1.234})
    expect(s).toMatchObject({head: 'puppy crate training', cpc: 1.23, kd: 30, trendPct: 23})
  })
})

describe('titleWarnings', () => {
  it('flags generic filler wording', () => {
    expect(titleWarnings('Puppy Training 101: Essential Tips').length).toBeGreaterThan(0)
    expect(titleWarnings('Crate Training Made Easy')[0]).toContain('Generic')
  })
  it('accepts a specific, problem-first title', () => {
    expect(titleWarnings('When Your Puppy Screams in the Crate: A 14-Night Settling Plan')).toEqual([])
  })
  it('flags very long titles and possible brand names in capitals', () => {
    expect(titleWarnings('x'.repeat(90)).some((w) => w.includes('long'))).toBe(true)
    expect(titleWarnings('A Plan for NETFLIX Nights').some((w) => w.includes('brand'))).toBe(true)
    expect(titleWarnings('A DIY Plan for Rainy Weekends')).toEqual([])
  })
})
