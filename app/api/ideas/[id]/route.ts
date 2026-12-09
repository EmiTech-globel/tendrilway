import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {z} from 'zod'
import {db} from '@/lib/db'
import {sameOrigin} from '@/lib/origin'
import {isAdmin} from '@/lib/admin'

export const dynamic = 'force-dynamic'
const body = z.object({saved: z.boolean()})

export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  if (!sameOrigin(req)) return NextResponse.json({error: 'forbidden'}, {status: 403})
  const {userId} = await auth()
  if (!isAdmin(userId)) return NextResponse.json({error: 'forbidden'}, {status: 403})
  const id = Number((await params).id)
  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!Number.isSafeInteger(id) || !parsed.success) return NextResponse.json({error: 'bad_request'}, {status: 400})
  await db()`update ideas set saved = ${parsed.data.saved} where id = ${id} and clerk_user_id = ${userId}`
  return NextResponse.json({ok: true})
}
