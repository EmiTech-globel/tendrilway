import 'server-only'
import {timingSafeEqual} from 'node:crypto'

// Vercel Cron sends  Authorization: Bearer <CRON_SECRET>. Returns a response to send back when the caller is not allowed, or null when it is.
// Fails closed: without a CRON_SECRET of at least 16 characters nothing runs.
export function cronDenied(req: Request): Response | null {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return new Response('Not configured', {status: 503})
  const given = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  if (given.length !== want.length || !timingSafeEqual(given, want)) return new Response('Unauthorized', {status: 401})
  return null
}
