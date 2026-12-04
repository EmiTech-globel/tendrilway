import {NextResponse} from 'next/server'
import {tokenRe} from '@/lib/newsletter-core'
import {unsubscribeToken} from '@/lib/newsletter'

// One-click unsubscribe for mail apps (the List-Unsubscribe-Post header). Mail apps send a POST to the link in the email.
// A plain visit (GET) never unsubscribes anyone, because security scanners open links automatically. It shows the confirm page instead.
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get('t') ?? ''
  if (!tokenRe.test(t)) return new NextResponse('invalid', {status: 400})
  try {
    await unsubscribeToken(t)
    return new NextResponse('unsubscribed', {status: 200})
  } catch (e) {
    console.error('[newsletter] one-click unsubscribe failed', e instanceof Error ? e.message : e)
    return new NextResponse('error', {status: 500})
  }
}

export function GET(req: Request) {
  const t = new URL(req.url).searchParams.get('t') ?? ''
  const to = new URL('/newsletter/unsubscribe', req.url)
  if (tokenRe.test(t)) to.searchParams.set('t', t)
  return NextResponse.redirect(to, 303)
}
