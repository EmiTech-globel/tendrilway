import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {db} from '@/lib/db'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : '')

export async function GET() {
  const {userId} = await auth()
  if (!isAdmin(userId)) return new NextResponse('not found', {status: 404})
  const rows = await db()`select email, status, source, created_at, confirmed_at, unsubscribed_at from subscribers order by created_at desc limit 50000`
  const head = ['email', 'status', 'source', 'signed_up_at', 'confirmed_at', 'unsubscribed_at']
  const lines = [head.join(',')].concat(rows.map((r) => [r.email, r.status, r.source, iso(r.created_at), iso(r.confirmed_at), iso(r.unsubscribed_at)].map(cell).join(',')))
  await logAdmin(userId as string, 'export_subscribers', 'csv', {rows: rows.length})
  return new NextResponse(lines.join('\r\n'), {headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"`,
    'Cache-Control': 'no-store',
  }})
}
