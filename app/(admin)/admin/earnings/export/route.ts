import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {isAdmin} from '@/lib/admin'
import {logAdmin, normDay} from '@/lib/admin-data'
import {guideEarnings} from '@/lib/admin-extras'

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
const ngn = (kobo: number) => (kobo / 100).toFixed(2)

export async function GET(req: Request) {
  const {userId} = await auth()
  if (!isAdmin(userId)) return new NextResponse('not found', {status: 404})
  const url = new URL(req.url)
  const from = normDay(url.searchParams.get('from')), to = normDay(url.searchParams.get('to'))
  const rows = (await guideEarnings({from, to})).sort((a, b) => b.net - a.net)
  const head = ['guide', 'slug', 'sold', 'before_discounts_ngn', 'discounts_ngn', 'net_earned_ngn', 'refunded_units', 'refunded_ngn']
  const lines = [head.join(',')].concat(rows.map((r) => [r.title, r.slug, r.units, ngn(r.gross), ngn(r.discounts), ngn(r.net), r.refundedUnits, ngn(r.refunded)].map(cell).join(',')))
  await logAdmin(userId as string, 'export_earnings', 'csv', {from, to, rows: rows.length})
  return new NextResponse(lines.join('\r\n'), {headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="earnings-${new Date().toISOString().slice(0, 10)}.csv"`,
    'Cache-Control': 'no-store',
  }})
}
