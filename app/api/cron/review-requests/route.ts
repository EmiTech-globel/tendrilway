import {cronDenied} from '@/lib/cron'
import {sendReviewRequests} from '@/lib/review-requests'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Called once a day by Vercel Cron (see vercel.json).
export async function GET(req: Request) {
  const denied = cronDenied(req)
  if (denied) return denied
  try {
    return Response.json(await sendReviewRequests(25))
  } catch (e) {
    console.error('[cron] review requests failed', e instanceof Error ? e.message : e)
    return new Response('Failed', {status: 500})
  }
}
