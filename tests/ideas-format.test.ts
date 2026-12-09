import {describe, expect, it} from 'vitest'
import {failureText, ideaToMarkdown, ideasToCsv, kdLabel} from '@/lib/ideas/format'
import type {Idea} from '@/lib/ideas/types'

const idea = (over: Partial<Idea['brief']> = {}): Idea => ({
  id: 1, score: 72, saved: false,
  breakdown: {demand: 30, ease: 15, value: 8, trend: 6, problem: 8, total: 72},
  cluster: {head: 'puppy crate training', volume: 4200, cpc: 1.2, kd: 28, trendPct: 12, keywords: [{keyword: 'puppy crate training', volume: 3000}, {keyword: 'crate train a puppy at night', volume: 1200}]},
  brief: {
    title: 'The First Fourteen Nights: Settling a New Puppy in the Crate', subtitle: 'A night-by-night plan', audience: 'New puppy owners losing sleep', problem: 'My puppy screams all night in the crate.',
    promise: 'A calmer night in two weeks', angle: 'Night-by-night scripts and a tracker instead of general advice.', priceUsd: 19, sensitivity: 'none', caution: '',
    chapters: [{title: 'Before night one', blurb: 'Set up the space', deliverable: 'Setup checklist'}, {title: 'Nights 1 to 3', blurb: 'What to expect', deliverable: 'Night log'}],
    ...over,
  },
})

describe('kdLabel', () => {
  it('has no label for unknown difficulty', () => expect(kdLabel(null)).toBeNull())
  it('bands difficulty', () => {
    expect(kdLabel(10)?.label).toBe('Low competition')
    expect(kdLabel(40)?.label).toBe('Medium competition')
    expect(kdLabel(80)?.label).toBe('High competition')
  })
})

describe('failureText', () => {
  it('maps known codes and falls back for unknown ones', () => {
    expect(failureText('daily_budget')).toContain('budget')
    expect(failureText('ai_not_configured')).toContain('ANTHROPIC_API_KEY')
    expect(failureText('anything_else')).toBe(failureText('failed'))
    expect(failureText(undefined)).toBe(failureText('failed'))
  })
})

describe('ideaToMarkdown', () => {
  it('writes the outline, deliverables and the real phrases', () => {
    const md = ideaToMarkdown(idea())
    expect(md).toContain('# The First Fourteen Nights')
    expect(md).toContain('1. **Before night one** - Set up the space')
    expect(md).toContain('   - Includes: Night log')
    expect(md).toContain('- puppy crate training (3,000/mo)')
    expect(md).not.toContain('Sensitive topic')
  })
  it('includes the caution for sensitive topics', () => {
    expect(ideaToMarkdown(idea({sensitivity: 'medical', caution: 'Point readers to a vet.'}))).toContain('**Sensitive topic (medical):** Point readers to a vet.')
  })
})

describe('ideasToCsv', () => {
  it('writes a header and one row per idea', () => {
    const lines = ideasToCsv([idea(), idea()]).split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0].startsWith('title,subtitle,score')).toBe(true)
  })
  it('escapes quotes and defuses spreadsheet formulas', () => {
    const csv = ideasToCsv([idea({title: '=HYPERLINK("http://x")', problem: 'She said "no"'})])
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csv).toContain('"She said ""no"""')
  })
})
