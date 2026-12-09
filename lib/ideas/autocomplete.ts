import 'server-only'
import type {MarketCode} from './config'

// Unofficial, free endpoint. Keep volume low, cache upstream, and never depend on it for anything critical.
const MODS = ['', 'how to', 'how do i', 'why is my', 'help with', 'stop', 'fix', 'what to do when', 'plan for', 'checklist for']
const MAX_CANDIDATES = 500

async function suggest(q: string, gl: string): Promise<string[]> {
  try {
    const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=${gl}&q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    })
    if (!res.ok) return []
    const json = (await res.json()) as [string, unknown]
    return Array.isArray(json[1]) ? (json[1] as unknown[]).filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function clean(s: string) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

// DataForSEO limits: 80 characters, 10 words per keyword.
function usable(s: string) {
  return s.length >= 8 && s.length <= 80 && s.split(' ').length <= 10 && !/[^a-z0-9 '\-]/.test(s)
}

export async function expandSeeds(seeds: string[], market: MarketCode): Promise<string[]> {
  const queries = seeds.flatMap((seed) => MODS.map((m) => clean(`${m} ${seed}`)))
  const found = new Set<string>(seeds.map(clean))
  const gl = market.toLowerCase()
  for (let i = 0; i < queries.length; i += 6) {
    const batch = await Promise.all(queries.slice(i, i + 6).map((q) => suggest(q, gl)))
    batch.flat().forEach((s) => found.add(clean(s)))
    if (found.size >= MAX_CANDIDATES * 2) break
  }
  return [...found].filter(usable).slice(0, MAX_CANDIDATES)
}
