import {auth} from '@clerk/nextjs/server'
import {notFound} from 'next/navigation'
import {db} from '@/lib/db'
import {isAdmin} from '@/lib/admin'
import {loadLastRun, loadStats} from '@/lib/ideas/pipeline'
import {PageHead} from '@/components/admin/ui'
import IdeasClient from '@/components/admin/IdeasClient'
import type {Idea} from '@/lib/ideas/types'

export const metadata = {title: 'Idea lab'}
export const dynamic = 'force-dynamic'

export default async function IdeasPage() {
  const {userId} = await auth()
  if (!isAdmin(userId)) notFound()
  const uid = userId as string
  const [rows, lastRun, stats] = await Promise.all([
    db()`select id, score, score_breakdown, cluster, brief from ideas where clerk_user_id = ${uid} and saved order by created_at desc limit 200`,
    loadLastRun(uid).catch(() => null),
    loadStats(uid).catch(() => ({saved: 0, runs30: 0, spent24h: 0, budget: 2})),
  ])
  const saved: Idea[] = rows.map((r) => ({
    id: Number(r.id), score: r.score as number, breakdown: r.score_breakdown as Idea['breakdown'],
    cluster: r.cluster as Idea['cluster'], brief: r.brief as Idea['brief'], saved: true,
  }))
  return (
    <>
      <PageHead title="Idea lab" sub="Guide ideas built from real search demand, scored with a formula you can see. Every title and outline is written fresh, never copied from a competitor." />
      <IdeasClient initialSaved={saved} lastRun={lastRun} stats={stats} />
    </>
  )
}
