import 'server-only'
import type {Kw} from './analyze'

const LIVE = 'https://api.dataforseo.com/v3'
const SANDBOX = 'https://sandbox.dataforseo.com/v3'
// Set DATAFORSEO_BASE_URL to the sandbox address to test the whole feature for free (it returns dummy data).
// Any other value is ignored, so the login is never sent to an unknown host.
const base = () => (process.env.DATAFORSEO_BASE_URL === SANDBOX ? SANDBOX : LIVE)

function authHeader() {
  const login = process.env.DATAFORSEO_LOGIN
  const password = process.env.DATAFORSEO_PASSWORD
  if (!login || !password) throw new Error('dataforseo_not_configured')
  return 'Basic ' + Buffer.from(`${login}:${password}`).toString('base64')
}

type Envelope<T> = {status_code: number; cost?: number; tasks?: {status_code: number; cost?: number; result?: T | null}[]}

async function post<T>(path: string, body: unknown): Promise<{result: T; cost: number}> {
  const res = await fetch(`${base()}${path}`, {
    method: 'POST',
    headers: {Authorization: authHeader(), 'Content-Type': 'application/json'},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`dataforseo_http_${res.status}`)
  const json = (await res.json()) as Envelope<T>
  const task = json.tasks?.[0]
  if (json.status_code !== 20000 || !task || task.status_code !== 20000) throw new Error(`dataforseo_${task?.status_code ?? json.status_code}`)
  return {result: (task.result ?? []) as T, cost: json.cost ?? task.cost ?? 0}
}

type VolumeRow = {
  keyword: string
  search_volume: number | null
  cpc: number | null
  competition_index: number | null
  monthly_searches?: {year: number; month: number; search_volume: number | null}[] | null
}
type KdResult = {items?: {keyword: string; keyword_difficulty: number | null}[] | null}[]

// Both endpoints accept up to 1,000 keywords per request, so one run is two requests.
export async function fetchMetrics(keywords: string[], location: number, includeKd: boolean) {
  const out = new Map<string, Kw>()
  let cost = 0
  const language_code = 'en'

  const vol = await post<VolumeRow[]>('/keywords_data/google_ads/search_volume/live', [{keywords, location_code: location, language_code}])
  cost += vol.cost
  for (const r of vol.result) {
    const trend = [...(r.monthly_searches ?? [])]
      .sort((a, b) => a.year - b.year || a.month - b.month)
      .map((m) => m.search_volume ?? 0)
    out.set(r.keyword.toLowerCase(), {
      keyword: r.keyword.toLowerCase(),
      volume: r.search_volume ?? 0,
      cpc: r.cpc ?? null,
      competition: r.competition_index ?? null,
      kd: null,
      trend,
    })
  }

  if (includeKd) {
    const withVolume = [...out.values()].filter((k) => k.volume >= 10).map((k) => k.keyword)
    if (withVolume.length) {
      const kd = await post<KdResult>('/dataforseo_labs/google/bulk_keyword_difficulty/live', [{keywords: withVolume, location_code: location, language_code}])
      cost += kd.cost
      for (const it of kd.result[0]?.items ?? []) {
        const k = out.get(it.keyword.toLowerCase())
        if (k) k.kd = it.keyword_difficulty ?? null
      }
    }
  }
  return {metrics: out, cost}
}
