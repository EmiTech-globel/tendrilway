import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {isAdmin} from '@/lib/admin'
import {loadRun} from '@/lib/ideas/pipeline'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, {params}: {params: Promise<{runId: string}>}) {
  const {userId} = await auth()
  if (!userId || !isAdmin(userId)) return NextResponse.json({error: 'forbidden'}, {status: 403})
  const id = Number((await params).runId)
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({error: 'bad_request'}, {status: 400})
  try {
    const run = await loadRun(userId, id)
    return run ? NextResponse.json(run) : NextResponse.json({error: 'not_found'}, {status: 404})
  } catch (e) {
    console.error('ideas.run', e instanceof Error ? e.message : e)
    return NextResponse.json({error: 'failed'}, {status: 500})
  }
}
