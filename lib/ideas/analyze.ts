import type {Breakdown, ClusterSummary} from './types'

export type Kw = {keyword: string; volume: number; cpc: number | null; competition: number | null; kd: number | null; trend: number[]}
export type Cluster = {
  id: number
  head: string
  items: Kw[] // one item per distinct query, highest volume variant kept
  volume: number
  cpc: number | null
  kd: number | null
  trendRatio: number | null
  problemShare: number
}

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'with', 'my', 'your', 'is', 'are', 'do', 'i', 'me', 'how', 'what', 'can', 'you', 'it', 'at', 'by', 'from', 'be', 'as', 'that', 'this', 'when', 'why', 'does'])
const PROBLEM = /\b(how to|how do|why (is|does|won'?t|isn'?t)|fix|stop|help|can'?t|cannot|struggling|overcome|deal with|cope|coping|recover|get over|plan|checklist|template|steps|mistakes|without)\b/i
export const MIN_VOLUME = 10

// Light plural handling so "puppies" and "puppy", or "habits" and "habit", count as the same word.
const stem = (w: string) => {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
}

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem)
}

export function similarity(a: string, b: string): number {
  const A = new Set(tokens(a))
  const B = new Set(tokens(b))
  if (!A.size || !B.size) return 0
  let inter = 0
  A.forEach((t) => B.has(t) && inter++)
  return inter / (A.size + B.size - inter)
}

const canon = (s: string) => [...new Set(tokens(s))].sort().join(' ')

function sameTopic(a: Set<string>, b: Set<string>) {
  let inter = 0
  a.forEach((t) => b.has(t) && inter++)
  if (!inter) return false
  const jac = inter / (a.size + b.size - inter)
  return jac >= 0.5 || (inter >= 2 && inter / Math.min(a.size, b.size) >= 0.8)
}

export function clusterKeywords(all: Kw[]): Cluster[] {
  const sorted = all.filter((k) => k.volume >= MIN_VOLUME).sort((x, y) => y.volume - x.volume)
  const groups: {head: Kw; headTokens: Set<string>; members: Kw[]}[] = []
  for (const k of sorted) {
    const t = new Set(tokens(k.keyword))
    const g = groups.find((x) => sameTopic(t, x.headTokens))
    if (g) g.members.push(k)
    else groups.push({head: k, headTokens: t, members: [k]})
  }
  return groups.map((g, i) => {
    // Phrasings that reduce to the same words are one query, not two. Keep the biggest.
    const distinct = new Map<string, Kw>()
    for (const m of g.members) {
      const key = canon(m.keyword)
      const prev = distinct.get(key)
      if (!prev || m.volume > prev.volume) distinct.set(key, m)
    }
    const items = [...distinct.values()].sort((x, y) => y.volume - x.volume)
    const volume = items.reduce((n, k) => n + k.volume, 0)
    const wAvg = (pick: (k: Kw) => number | null) => {
      const rows = items.filter((k) => pick(k) !== null)
      const w = rows.reduce((n, k) => n + k.volume, 0)
      return w ? rows.reduce((n, k) => n + (pick(k) as number) * k.volume, 0) / w : null
    }
    const sum12 = Array.from({length: 12}, (_, j) => items.reduce((n, k) => n + (k.trend[k.trend.length - 12 + j] ?? 0), 0))
    const early = (sum12[0] + sum12[1] + sum12[2]) / 3
    const late = (sum12[9] + sum12[10] + sum12[11]) / 3
    const problemVol = items.filter((k) => PROBLEM.test(k.keyword)).reduce((n, k) => n + k.volume, 0)
    return {
      id: i,
      head: items[0].keyword,
      items,
      volume,
      cpc: wAvg((k) => k.cpc),
      kd: wAvg((k) => k.kd),
      trendRatio: early > 0 ? late / early : null,
      problemShare: volume ? problemVol / volume : 0,
    }
  })
}

// Every weight is visible in the UI. 40 demand + 25 ease + 15 value + 10 trend + 10 problem = 100.
export function scoreCluster(c: Cluster): Breakdown {
  const demand = Math.min(1, Math.log10(1 + c.volume) / Math.log10(1 + 20000)) * 40
  const ease = ((100 - (c.kd ?? 50)) / 100) * 25
  const value = Math.min(1, (c.cpc ?? 0) / 3) * 15
  const t = c.trendRatio === null ? 0 : Math.max(-0.5, Math.min(0.5, c.trendRatio - 1))
  const trend = (t + 0.5) * 10
  const problem = Math.min(1, c.problemShare / 0.4) * 10
  const r = (n: number) => Math.round(n * 10) / 10
  return {demand: r(demand), ease: r(ease), value: r(value), trend: r(trend), problem: r(problem), total: Math.round(demand + ease + value + trend + problem)}
}

export function summarize(c: Cluster): ClusterSummary {
  return {
    head: c.head,
    volume: c.volume,
    cpc: c.cpc === null ? null : Math.round(c.cpc * 100) / 100,
    kd: c.kd === null ? null : Math.round(c.kd),
    trendPct: c.trendRatio === null ? null : Math.round((c.trendRatio - 1) * 100),
    keywords: c.items.slice(0, 8).map((k) => ({keyword: k.keyword, volume: k.volume})),
  }
}

// Titles that read like every other PDF in the category. The brief prompt forbids them, and this checks the result anyway.
const GENERIC = /\b(ultimate guide|complete guide|101|made easy|essentials?|everything you need to know|for beginners|secrets?|hacks?|a step-by-step guide|master(ing)?|unlock(ing)?|the ultimate|proven (tips|methods|strategies))\b/i
export function titleWarnings(title: string): string[] {
  const out: string[] = []
  const m = title.match(GENERIC)
  if (m) out.push(`Generic title wording ("${m[0]}"). Make it name the reader's situation and the outcome.`)
  if (title.length > 80) out.push('Title is long. Aim for under 80 characters so it reads well on a cover and in search.')
  if (/[A-Z]{2,}[A-Z0-9]*\b/.test(title.replace(/\b(PDF|DIY|FAQ|ADHD|CPR)\b/g, ''))) out.push('Contains an all-caps word that could be a brand or trademark. Check before using it.')
  return out
}
