'use client'
import {useState} from 'react'
import {Bookmark, BookmarkCheck, ClipboardCopy, Download, Sparkles, TrendingDown, TrendingUp} from 'lucide-react'
import {MARKETS, MARKET_CODES, NICHES, type MarketCode} from '@/lib/ideas/config'
import {failureText, ideaToMarkdown, ideasToCsv, kdLabel} from '@/lib/ideas/format'
import type {Idea, IdeaStats, RunResult, RunSummary} from '@/lib/ideas/types'

const CUSTOM = '__custom'
const card = 'rounded-[14px] border border-line bg-white p-5 sm:p-6'
const inputCls = 'w-full rounded-lg border border-field bg-white px-3.5 py-2.5 text-sm text-ink'
const btn = 'inline-flex items-center justify-center gap-2 rounded-lg border-0 px-4 py-2.5 text-sm font-semibold transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50'

function Bar({label, value, max}: {label: string; value: number; max: number}) {
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-24 shrink-0 text-mute">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-card"><span className="block h-full rounded-full bg-accent" style={{width: `${Math.min(100, (value / max) * 100)}%`}} /></span>
      <span className="w-12 text-right tabular-nums">{value}/{max}</span>
    </div>
  )
}

function IdeaCard({idea, onToggle}: {idea: Idea; onToggle: (i: Idea) => void}) {
  const {brief: b, cluster: c, breakdown: s} = idea
  const [copied, setCopied] = useState(false)
  const kd = kdLabel(c.kd)
  const copy = async () => {
    try { await navigator.clipboard.writeText(ideaToMarkdown(idea)); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* clipboard blocked: nothing to do */ }
  }
  return (
    <article className={`${card} flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-heading text-xl font-bold leading-tight">{b.title}</h3>
          <p className="m-0 mt-1 text-sm text-mute">{b.subtitle}</p>
        </div>
        <div className="shrink-0 text-right" title="Opportunity score out of 100">
          <span className="font-heading text-3xl font-bold text-accent">{idea.score}</span><span className="text-sm text-mute">/100</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <span className="rounded-full bg-accent/10 px-2.5 py-1 text-accent">{c.volume.toLocaleString('en-US')} searches/mo</span>
        {kd && <span className={`rounded-full px-2.5 py-1 ${kd.tone}`}>{kd.label}{c.kd !== null ? ` (${c.kd})` : ''}</span>}
        {c.cpc !== null && <span className="rounded-full bg-card px-2.5 py-1">CPC ${c.cpc.toFixed(2)}</span>}
        {c.trendPct !== null && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${c.trendPct >= 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
            {c.trendPct >= 0 ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}{c.trendPct > 0 ? '+' : ''}{c.trendPct}% 12 mo
          </span>
        )}
        <span className="rounded-full bg-card px-2.5 py-1">Price ${Math.round(b.priceUsd)}</span>
      </div>

      <p className="m-0 text-sm"><strong>Problem:</strong> {b.problem}</p>
      <p className="m-0 text-sm"><strong>Reader:</strong> {b.audience}</p>
      <p className="m-0 text-sm"><strong>Promise:</strong> {b.promise}</p>
      <p className="m-0 text-sm"><strong>What makes it different:</strong> {b.angle}</p>

      {b.overlapWith && <div role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">Too close to an existing title: {b.overlapWith}. Rename it before using it.</div>}
      {(b.warnings ?? []).map((w) => <div key={w} className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">{w}</div>)}
      {b.sensitivity !== 'none' && (
        <div className="rounded-lg border border-field p-3 text-sm"><strong>Sensitive topic ({b.sensitivity}).</strong> {b.caution}</div>
      )}

      <details>
        <summary className="cursor-pointer text-sm font-semibold">Why this score</summary>
        <div className="mt-2 flex flex-col gap-1.5">
          <Bar label="Demand" value={s.demand} max={40} /><Bar label="Ease" value={s.ease} max={25} /><Bar label="Buyer value" value={s.value} max={15} />
          <Bar label="Trend" value={s.trend} max={10} /><Bar label="Problem intent" value={s.problem} max={10} />
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">Outline ({b.chapters.length} chapters)</summary>
        <ol className="m-0 mt-2 list-none p-0">
          {b.chapters.map((ch, i) => (
            <li key={i} className="border-t border-line py-2.5 text-sm first:border-0">
              <strong>{i + 1}. {ch.title}</strong>
              <div className="text-mute">{ch.blurb}</div>
              <div>Includes: {ch.deliverable}</div>
            </li>
          ))}
        </ol>
      </details>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">Real search phrases ({c.keywords.length})</summary>
        <ul className="m-0 mt-2 list-none p-0 text-sm">
          {c.keywords.map((k) => <li key={k.keyword} className="flex justify-between gap-3 border-t border-line py-2 first:border-0"><span>{k.keyword}</span><span className="text-mute">{k.volume.toLocaleString('en-US')}/mo</span></li>)}
        </ul>
      </details>

      <div className="flex flex-wrap gap-2 pt-1">
        <button onClick={() => onToggle(idea)} className={`${btn} ${idea.saved ? 'bg-white text-ink ring-1 ring-line' : 'bg-accent text-white'}`}>
          {idea.saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}{idea.saved ? 'Saved' : 'Save idea'}
        </button>
        <button onClick={copy} className={`${btn} bg-white text-ink ring-1 ring-line`}><ClipboardCopy size={16} aria-hidden="true" />{copied ? 'Copied' : 'Copy brief'}</button>
      </div>
    </article>
  )
}

export default function IdeasClient({initialSaved, lastRun, stats}: {initialSaved: Idea[]; lastRun: RunResult | null; stats: IdeaStats}) {
  const [tab, setTab] = useState<'generate' | 'saved' | 'history'>('generate')
  const [niche, setNiche] = useState(Object.keys(NICHES)[0])
  const [custom, setCustom] = useState('')
  const [topic, setTopic] = useState('')
  const [market, setMarket] = useState<MarketCode>('US')
  const [count, setCount] = useState(10)
  const [includeKd, setIncludeKd] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [run, setRun] = useState<RunResult | null>(lastRun)
  const [fresh, setFresh] = useState(false) // true once this visit has produced a new run
  const [saved, setSaved] = useState<Idea[]>(initialSaved)
  const [spent, setSpent] = useState(stats.spent24h)
  const [history, setHistory] = useState<RunSummary[] | null>(null)
  const [filter, setFilter] = useState('')
  const [viewed, setViewed] = useState<RunResult | null>(null)
  const [histBusy, setHistBusy] = useState(false)

  async function openHistory() {
    setTab('history'); setViewed(null); setError('')
    setHistBusy(true)
    try {
      const res = await fetch('/api/ideas/runs')
      const data = await res.json().catch(() => ({}))
      if (res.ok) setHistory(data.runs as RunSummary[])
      else setError(failureText(data.error))
    } catch { setError(failureText('failed')) }
    setHistBusy(false)
  }

  async function openRun(id: number) {
    setHistBusy(true); setError('')
    try {
      const res = await fetch(`/api/ideas/runs/${id}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) setViewed(data as RunResult)
      else setError(failureText(data.error))
    } catch { setError(failureText('failed')) }
    setHistBusy(false)
  }

  async function generate() {
    const n = niche === CUSTOM ? custom.trim() : niche
    if (n.length < 2) return setError('Enter a niche or topic.')
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/ideas/generate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({niche: n, topic: topic.trim() || undefined, market, count, includeKd})})
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(failureText(data.error))
      else { setRun(data as RunResult); setFresh(true); setSpent((x) => x + (data as RunResult).costUsd) }
    } catch {
      setError(failureText('failed'))
    }
    setBusy(false)
  }

  async function toggle(idea: Idea) {
    const next = !idea.saved
    const res = await fetch(`/api/ideas/${idea.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({saved: next})})
    if (!res.ok) return setError(failureText('failed'))
    const updated = {...idea, saved: next}
    setRun((r) => (r ? {...r, ideas: r.ideas.map((x) => (x.id === idea.id ? updated : x))} : r))
    setViewed((r) => (r ? {...r, ideas: r.ideas.map((x) => (x.id === idea.id ? updated : x))} : r))
    setHistory((h) => (h ? h.map((r) => (viewed && r.createdAt === viewed.meta?.createdAt ? {...r, savedCount: Math.max(0, r.savedCount + (next ? 1 : -1))} : r)) : h))
    setSaved((list) => (next ? [updated, ...list.filter((x) => x.id !== idea.id)] : list.filter((x) => x.id !== idea.id)))
  }

  function exportCsv() {
    const blob = new Blob([ideasToCsv(saved)], {type: 'text/csv;charset=utf-8'})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `saved-ideas-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(a.href)
  }

  const tabBtn = (id: 'generate' | 'saved' | 'history', label: string) => (
    <button onClick={() => (id === 'history' ? openHistory() : setTab(id))} aria-pressed={tab === id} className={`${btn} ${tab === id ? 'bg-accent text-white' : 'bg-white text-ink ring-1 ring-line'}`}>{label}</button>
  )

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className={card}><div className="text-sm text-mute">Saved ideas</div><div className="font-heading text-2xl font-bold">{saved.length}</div><div className="text-xs text-mute">Your shortlist</div></div>
        <div className={card}><div className="text-sm text-mute">Searches in the last 30 days</div><div className="font-heading text-2xl font-bold">{stats.runs30}</div><div className="text-xs text-mute">{run?.meta ? `Last: ${run.meta.topic || run.meta.niche}` : 'No searches yet'}</div></div>
        <div className={card}><div className="text-sm text-mute">Data spend today</div><div className="font-heading text-2xl font-bold">${spent.toFixed(2)}</div><div className="text-xs text-mute">Daily limit ${stats.budget.toFixed(2)}</div></div>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">{tabBtn('generate', 'Generate')}{tabBtn('saved', `Saved (${saved.length})`)}{tabBtn('history', 'History')}</div>

      {tab === 'generate' && (
        <>
          <div className={`${card} mb-8 flex flex-col gap-5`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">Niche
                <select className={`${inputCls} font-normal`} value={niche} onChange={(e) => setNiche(e.target.value)}>
                  {Object.keys(NICHES).map((n) => <option key={n} value={n}>{n}</option>)}
                  <option value={CUSTOM}>Custom</option>
                </select>
              </label>
              {niche === CUSTOM && <label className="flex flex-col gap-1.5 text-sm font-semibold">Your niche<input className={`${inputCls} font-normal`} value={custom} maxLength={60} placeholder="e.g. caring for an elderly parent" onChange={(e) => setCustom(e.target.value)} /></label>}
              <label className="flex flex-col gap-1.5 text-sm font-semibold">Specific topic or problem (optional)<input className={`${inputCls} font-normal`} value={topic} maxLength={80} placeholder="e.g. puppy crate panic" onChange={(e) => setTopic(e.target.value)} /></label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">Market
                <select className={`${inputCls} font-normal`} value={market} onChange={(e) => setMarket(e.target.value as MarketCode)}>{MARKET_CODES.map((m) => <option key={m} value={m}>{MARKETS[m].name}</option>)}</select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">Number of ideas: {count}<input type="range" min={5} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} className="accent-accent" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeKd} onChange={(e) => setIncludeKd(e.target.checked)} />Include keyword difficulty (one extra paid request, about one cent)</label>
            <div className="flex flex-wrap items-center gap-4">
              <button disabled={busy} onClick={generate} className={`${btn} bg-accent text-white`}><Sparkles size={16} aria-hidden="true" />{busy ? 'Researching demand and writing briefs...' : 'Generate ideas'}</button>
              {busy && <span className="text-sm text-mute">This takes 20 to 50 seconds. Please keep this page open.</span>}
            </div>
            {error && <div role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-700">{error}</div>}
          </div>

          {run && run.ideas.length > 0 && (
            <>
              <p className="mb-4 text-sm text-mute">
                {fresh
                  ? `${run.ideas.length} ideas from ${run.candidates} real search phrases. ${run.fromCache} came from the cache. Data cost this run: $${run.costUsd.toFixed(4)}.`
                  : `Your last search${run.meta ? `: ${run.meta.topic || run.meta.niche} (${MARKETS[run.meta.market as MarketCode]?.name ?? run.meta.market})` : ''}. Generate again for fresh ideas.`}
              </p>
              <div className="grid gap-5 lg:grid-cols-2">{run.ideas.map((i) => <IdeaCard key={i.id} idea={i} onToggle={toggle} />)}</div>
            </>
          )}
        </>
      )}

      {tab === 'history' && (
        <>
          {error && <div role="alert" className="mb-4 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-700">{error}</div>}
          {viewed ? (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <button onClick={() => setViewed(null)} className={`${btn} bg-white text-ink ring-1 ring-line`}>Back to all searches</button>
                <p className="text-sm text-mute">{viewed.meta?.topic || viewed.meta?.niche} ({MARKETS[viewed.meta?.market as MarketCode]?.name ?? viewed.meta?.market}), {viewed.meta ? new Date(viewed.meta.createdAt).toLocaleString() : ''}. Data cost ${viewed.costUsd.toFixed(4)}.</p>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">{viewed.ideas.map((i) => <IdeaCard key={i.id} idea={i} onToggle={toggle} />)}</div>
            </>
          ) : histBusy && !history ? <p className="text-mute">Loading your searches...</p> : !history || history.length === 0 ? <p className="text-mute">No searches yet. Run one from the Generate tab.</p> : (
            <>
              <input className={`${inputCls} mb-4 max-w-sm`} value={filter} placeholder="Filter by niche or topic" onChange={(e) => setFilter(e.target.value)} aria-label="Filter searches" />
              <div className="flex flex-col gap-3">
                {history.filter((r) => `${r.niche} ${r.topic ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase())).map((r) => (
                  <button key={r.id} disabled={histBusy} onClick={() => openRun(r.id)} className={`${card} flex flex-wrap items-center justify-between gap-3 text-left transition hover:border-accent disabled:opacity-60`}>
                    <span>
                      <span className="block font-semibold">{r.topic || r.niche}</span>
                      <span className="block text-xs text-mute">{r.topic ? `${r.niche}, ` : ''}{MARKETS[r.market as MarketCode]?.name ?? r.market} · {new Date(r.createdAt).toLocaleString()}</span>
                    </span>
                    <span className="text-right text-xs text-mute">{r.ideaCount} ideas · top score {r.topScore} · {r.savedCount} saved · ${r.costUsd.toFixed(2)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'saved' && (
        saved.length === 0 ? <p className="text-mute">No saved ideas yet. Press Save idea on a result to keep it here.</p> : (
          <>
            <div className="mb-5"><button onClick={exportCsv} className={`${btn} bg-white text-ink ring-1 ring-line`}><Download size={16} aria-hidden="true" />Export CSV</button></div>
            <div className="grid gap-5 lg:grid-cols-2">{saved.map((i) => <IdeaCard key={i.id} idea={i} onToggle={toggle} />)}</div>
          </>
        )
      )}
    </>
  )
}
