import Link from 'next/link'
import {Download} from 'lucide-react'
import {q} from '@/lib/sanity'
import {normDay} from '@/lib/admin-data'
import {guideEarnings} from '@/lib/admin-extras'
import {PageHead, Table, btnCls, card, inputCls, ngn, td, th} from '@/components/admin/ui'

export const metadata = {title: 'Earnings'}
export const dynamic = 'force-dynamic'

const ymd = (d: Date) => d.toISOString().slice(0, 10)

export default async function Earnings({searchParams}: {searchParams: Promise<{from?: string; to?: string}>}) {
  const sp = await searchParams
  const from = normDay(sp.from), to = normDay(sp.to)
  const [earned, guides] = await Promise.all([
    guideEarnings({from, to}),
    q<{title: string; slug: string}[]>(`*[_type=="product"]{title,"slug":slug.current}`).catch(() => []),
  ])
  // One row per guide, including guides with no sales yet. Guides that were deleted from the Studio but have sales still show.
  const bySlug = new Map(earned.map((e) => [e.slug, e]))
  const rows = [
    ...guides.map((g) => ({title: g.title, slug: g.slug, e: bySlug.get(g.slug)})),
    ...earned.filter((e) => !guides.some((g) => g.slug === e.slug)).map((e) => ({title: `${e.title} (removed)`, slug: e.slug, e})),
  ].sort((a, b) => (b.e?.net ?? 0) - (a.e?.net ?? 0) || a.title.localeCompare(b.title))
  const tot = earned.reduce((t, e) => ({units: t.units + e.units, gross: t.gross + e.gross, discounts: t.discounts + e.discounts, net: t.net + e.net, refunded: t.refunded + e.refunded}), {units: 0, gross: 0, discounts: 0, net: 0, refunded: 0})

  const today = new Date(Date.now() + 3_600_000) // Lagos date
  const monthStart = `${ymd(today).slice(0, 8)}01`
  const last30 = ymd(new Date(today.getTime() - 29 * 86_400_000))
  const exportQs = new URLSearchParams({...(from ? {from} : {}), ...(to ? {to} : {})}).toString()
  const label = from || to ? `${from || 'the start'} to ${to || 'today'}` : 'all time'
  const chip = 'rounded-lg px-3 py-2 text-sm font-semibold no-underline ring-1 ring-line bg-white'

  return (
    <>
      <PageHead title="Earnings" sub={`What each guide earned, ${label}.`}>
        <a href={`/admin/earnings/export${exportQs ? `?${exportQs}` : ''}`} className={`${btnCls} bg-white text-ink ring-1 ring-line`}><Download size={16} className="mr-2" aria-hidden="true" />Export CSV</a>
      </PageHead>

      <form className="mb-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">From<input type="date" name="from" defaultValue={from} className={`${inputCls} font-normal`} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">To<input type="date" name="to" defaultValue={to} className={`${inputCls} font-normal`} /></label>
        <button className={`${btnCls} bg-accent text-white`}>Apply</button>
      </form>
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/earnings" className={chip}>All time</Link>
        <Link href={`/admin/earnings?from=${monthStart}&to=${ymd(today)}`} className={chip}>This month</Link>
        <Link href={`/admin/earnings?from=${last30}&to=${ymd(today)}`} className={chip}>Last 30 days</Link>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className={card}><div className="text-sm text-mute">Net earned</div><div className="font-heading text-2xl font-bold">{ngn(tot.net)}</div><div className="text-xs text-mute">After discounts, before Paystack fees</div></div>
        <div className={card}><div className="text-sm text-mute">Guides sold</div><div className="font-heading text-2xl font-bold">{tot.units}</div><div className="text-xs text-mute">Each guide in an order counts once</div></div>
        <div className={card}><div className="text-sm text-mute">Discounts given</div><div className="font-heading text-2xl font-bold">{ngn(tot.discounts)}</div><div className="text-xs text-mute">{tot.refunded > 0 ? `${ngn(tot.refunded)} refunded (not counted above)` : 'No refunds in this period'}</div></div>
      </div>

      <Table>
        <thead><tr className="border-b border-line"><th className={th}>Guide</th><th className={th}>Sold</th><th className={th}>Before discounts</th><th className={th}>Discounts</th><th className={th}>Net earned</th><th className={th}>Refunded</th></tr></thead>
        <tbody>
          {rows.map(({title, slug, e}) => (
            <tr key={slug} className="border-b border-line last:border-0">
              <td className={`${td} max-w-[280px] font-semibold`}>{title}</td>
              <td className={td}>{e?.units ?? 0}</td>
              <td className={`${td} whitespace-nowrap`}>{ngn(e?.gross ?? 0)}</td>
              <td className={`${td} whitespace-nowrap`}>{e && e.discounts > 0 ? `-${ngn(e.discounts)}` : '-'}</td>
              <td className={`${td} whitespace-nowrap font-semibold`}>{ngn(e?.net ?? 0)}</td>
              <td className={`${td} whitespace-nowrap`}>{e && e.refundedUnits > 0 ? `${e.refundedUnits} (${ngn(e.refunded)})` : '-'}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td className={`${td} text-mute`} colSpan={6}>No guides yet.</td></tr>}
          {rows.length > 0 && (
            <tr className="bg-card/60 font-semibold">
              <td className={td}>Total</td><td className={td}>{tot.units}</td><td className={`${td} whitespace-nowrap`}>{ngn(tot.gross)}</td>
              <td className={`${td} whitespace-nowrap`}>{tot.discounts > 0 ? `-${ngn(tot.discounts)}` : '-'}</td><td className={`${td} whitespace-nowrap`}>{ngn(tot.net)}</td><td className={`${td} whitespace-nowrap`}>{tot.refunded > 0 ? ngn(tot.refunded) : '-'}</td>
            </tr>
          )}
        </tbody>
      </Table>
      <p className="mt-4 max-w-[720px] text-sm text-mute">
        Figures are from paid orders, dated by the day they were paid (Lagos time). A bundle&rsquo;s price is shared between its guides by their list prices, and a discount is shared across the guides it applied to.
        Orders placed before this page existed are split evenly between the guides in the order, which is exact for single-guide orders. Paystack&rsquo;s fees are not taken off, so your payout will be a little lower.
      </p>
    </>
  )
}
