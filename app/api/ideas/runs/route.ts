import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {isAdmin} from '@/lib/admin'
import {loadRunList} from '@/lib/ideas/pipeline'

export const dynamic = 'force-dynamic'

export async function GET() {
  const {userId} = await auth()
  if (!userId || !isAdmin(userId)) return NextResponse.json({error: 'forbidden'}, {status: 403})
  try {
    return NextResponse.json({runs: await loadRunList(userId)})
  } catch (e) {
    console.error('ideas.runs', e instanceof Error ? e.message : e)
    return NextResponse.json({error: 'failed'}, {status: 500})
  }
}
