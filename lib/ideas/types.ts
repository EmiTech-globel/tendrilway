export type Breakdown = {demand: number; ease: number; value: number; trend: number; problem: number; total: number}

export type ClusterSummary = {
  head: string
  volume: number
  cpc: number | null
  kd: number | null
  trendPct: number | null
  keywords: {keyword: string; volume: number}[]
}

export type Chapter = {title: string; blurb: string; deliverable: string}

export type Sensitivity = 'none' | 'emotional' | 'medical' | 'financial' | 'legal'

export type Brief = {
  title: string
  subtitle: string
  audience: string
  problem: string
  promise: string
  angle: string
  chapters: Chapter[]
  priceUsd: number
  sensitivity: Sensitivity
  caution: string
  overlapWith?: string | null
  warnings?: string[]
}

export type Idea = {
  id: number
  score: number
  breakdown: Breakdown
  cluster: ClusterSummary
  brief: Brief
  saved: boolean
}

export type RunMeta = {niche: string; topic: string | null; market: string; createdAt: string}
export type RunResult = {ideas: Idea[]; costUsd: number; candidates: number; fromCache: number; meta?: RunMeta}
export type IdeaStats = {saved: number; runs30: number; spent24h: number; budget: number}

export type RunSummary = {id: number; niche: string; topic: string | null; market: string; costUsd: number; createdAt: string; ideaCount: number; topScore: number; savedCount: number}
