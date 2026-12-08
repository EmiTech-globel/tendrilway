import {db} from '@/lib/db'
import {fulfil} from '@/lib/fulfil'
import {cronDenied} from '@/lib/cron'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Daily safety net. An order still pending after 10 minutes is checked with Paystack, in case a webhook never arrived.
// fulfil() is idempotent and only unlocks a guide when Paystack confirms the payment, so running this is always safe.
export async function GET(req: Request) {
  const denied = cronDenied(req)
  if (denied) return denied
  try {
    const rows = await db()`select reference from orders
      where status = 'pending' and created_at < now() - interval '10 minutes' and created_at > now() - interval '3 days'
      order by created_at limit 25`
    const out = {checked: 0, paid: 0, unpaid: 0, errors: 0}
    for (const r of rows) {
      out.checked++
      try {
        const res = await fulfil(String(r.reference))
        if (res.ok) out.paid++
        else out.unpaid++
      } catch (e) {
        out.errors++
        console.error('[reconcile]', r.reference, e instanceof Error ? e.message : e)
      }
    }
    return Response.json(out)
  } catch (e) {
    console.error('[reconcile] failed', e instanceof Error ? e.message : e)
    return new Response('Failed', {status: 500})
  }
}
