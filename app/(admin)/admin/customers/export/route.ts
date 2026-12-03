import {NextResponse} from 'next/server'
import {auth} from '@clerk/nextjs/server'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'
import {exportCustomers} from '@/lib/admin-extras'

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : '')

export async function GET(req: Request) {
  const {userId} = await auth()
  if (!isAdmin(userId)) return new NextResponse('not found', {status: 404})
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80)
  const rows = await exportCustomers(q)
  const head = ['email', 'customer_id', 'paid_orders', 'total_spent_ngn', 'first_paid_at', 'last_paid_at']
  const lines = [head.join(',')].concat(rows.map((r) => [r.email, r.clerk_user_id, r.paid_orders, (Number(r.spent) / 100).toFixed(2), iso(r.first_paid), iso(r.last_paid)].map(cell).join(',')))
  await logAdmin(userId as string, 'export_customers', 'csv', {q, rows: rows.length})
  return new NextResponse(lines.join('\r\n'), {headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`,
    'Cache-Control': 'no-store',
  }})
}
