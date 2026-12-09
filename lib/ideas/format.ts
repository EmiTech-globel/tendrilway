import type {Idea} from './types'

// Pure helpers for the Idea lab screen (kept out of the component so they can be tested).

export const failureMessages: Record<string, string> = {
  forbidden: 'You are not allowed to use this tool.',
  rate_limited: 'Too many requests. Wait a minute and try again.',
  daily_budget: 'Daily data budget reached. Try again tomorrow, or raise IDEAS_DAILY_BUDGET_USD.',
  data_not_configured: 'Keyword data is not set up yet. Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Vercel.',
  ai_not_configured: 'The writing step is not set up yet. Add GEMINI_API_KEY in Vercel.',
  ai_rate_limited: 'Gemini’s usage limit was reached. Wait a minute and try again, or generate fewer ideas.',
  ai_busy: 'Gemini is busy right now. Your keyword data was saved, so try again in a minute and it should cost nothing extra.',
  ai_bad_reply: 'Gemini replied in a form the app could not read. Try again.',
  no_candidates: 'Not enough related searches found for that topic. Try a broader or differently worded topic.',
  no_demand: 'No phrases with measurable search demand were found. Try a broader topic or another market.',
  failed: 'Something went wrong. Try again.',
}
export const failureText = (code: unknown) => failureMessages[String(code)] ?? failureMessages.failed

export function kdLabel(kd: number | null): {label: string; tone: string} | null {
  if (kd === null) return null
  if (kd < 30) return {label: 'Low competition', tone: 'bg-green-100 text-green-800'}
  if (kd < 55) return {label: 'Medium competition', tone: 'bg-amber-100 text-amber-900'}
  return {label: 'High competition', tone: 'bg-red-100 text-red-700'}
}

export function ideaToMarkdown(i: Idea): string {
  const b = i.brief, c = i.cluster
  return [
    `# ${b.title}`, `_${b.subtitle}_`, '',
    `**Reader:** ${b.audience}`, `**Problem:** ${b.problem}`, `**Promise:** ${b.promise}`, `**What makes it different:** ${b.angle}`,
    `**Suggested price:** $${Math.round(b.priceUsd)}`,
    `**Demand:** ${c.volume.toLocaleString('en-US')} searches/month across ${c.keywords.length} phrasings${c.kd !== null ? `, difficulty ${c.kd}` : ''}`,
    ...(b.sensitivity !== 'none' ? ['', `**Sensitive topic (${b.sensitivity}):** ${b.caution}`] : []),
    '', '## Outline',
    ...b.chapters.flatMap((ch, n) => [`${n + 1}. **${ch.title}** - ${ch.blurb}`, `   - Includes: ${ch.deliverable}`]),
    '', '## Real search phrases', ...c.keywords.map((k) => `- ${k.keyword} (${k.volume.toLocaleString('en-US')}/mo)`),
  ].join('\n')
}

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // stop spreadsheets running text as a formula
  return `"${s.replace(/"/g, '""')}"`
}
export function ideasToCsv(ideas: Idea[]): string {
  const head = ['title', 'subtitle', 'score', 'searches_per_month', 'keyword_difficulty', 'cpc_usd', 'trend_pct_12m', 'price_usd', 'audience', 'problem', 'angle', 'sensitivity', 'top_phrases']
  const rows = ideas.map((i) => [i.brief.title, i.brief.subtitle, i.score, i.cluster.volume, i.cluster.kd, i.cluster.cpc, i.cluster.trendPct, Math.round(i.brief.priceUsd), i.brief.audience, i.brief.problem, i.brief.angle, i.brief.sensitivity, i.cluster.keywords.map((k) => k.keyword).join('; ')].map(cell).join(','))
  return [head.join(','), ...rows].join('\r\n')
}
