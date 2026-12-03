import Link from 'next/link'
import {formatOrderNo} from '@/lib/orders'
import {abandonedCount, abandonedHours, parseLagosDateTime, previewOrdersBefore} from '@/lib/admin-extras'
import {PageHead, StatusBadge, Table, btnCls, card, inputCls, ngn, td, th, when} from '@/components/admin/ui'
import {clearAbandoned, clearOrdersBefore} from './actions'

export const metadata = {title: 'Clean up'}
export const dynamic = 'force-dynamic'

const hoursLabel = (h: number) => (h < 48 ? `${h} hours` : h % 24 === 0 ? `${h / 24} days` : `${h} hours`)

export default async function Cleanup({searchParams}: {searchParams: Promise<{done?: string; error?: string; n?: string; h?: string; before?: string}>}) {
  const sp = await searchParams
  const hours = abandonedHours.includes(Number(sp.h)) ? Number(sp.h) : 48
  const before = sp.before ?? ''
  const cutoff = parseLagosDateTime(before)
  const n = Math.max(0, parseInt(sp.n ?? '0', 10) || 0)
  const [abandoned, preview] = await Promise.all([abandonedCount(hours), cutoff ? previewOrdersBefore(cutoff) : Promise.resolve(null)])

  const notice: [string, boolean] | null =
    sp.done === 'abandoned' ? [`Removed ${n} abandoned ${n === 1 ? 'checkout' : 'checkouts'}.`, false]
    : sp.done === 'test' ? [`Deleted ${n} ${n === 1 ? 'order' : 'orders'}.`, false]
    : sp.error === 'hours' ? ['Choose one of the listed time spans.', true]
    : sp.error === 'cutoff' ? ['Pick a date and time that is in the past.', true]
    : sp.error === 'confirm' ? ['Type DELETE in capitals to confirm. Nothing was deleted.', true]
    : null
  const small = `${btnCls} bg-white text-ink ring-1 ring-line`

  return (
    <>
      <PageHead title="Clean up" sub="Remove orders that should not be in your records. Deleting cannot be undone." />
      {notice && <div role={notice[1] ? 'alert' : 'status'} className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice[1] ? 'bg-red-100 text-red-700' : 'bg-accent/10 text-accent'}`}>{notice[0]}</div>}

      <section className={`${card} mb-8`}>
        <h2 className="mb-1 font-heading text-lg font-bold">Abandoned checkouts</h2>
        <p className="mb-4 max-w-[640px] text-sm text-mute">
          People who opened the payment page and never paid leave a pending or failed order behind. These never unlocked anything and are safe to remove once they are old enough that the payment can no longer be completed.
        </p>
        <form className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">Older than
            <select name="h" defaultValue={String(hours)} className={`${inputCls} font-normal`}>{abandonedHours.map((x) => <option key={x} value={x}>{hoursLabel(x)}</option>)}</select>
          </label>
          <button className={small}>Show count</button>
        </form>
        <form action={clearAbandoned} className="flex flex-wrap items-center gap-4">
          <input type="hidden" name="hours" value={hours} />
          <span className="text-sm"><strong>{abandoned}</strong> unpaid {abandoned === 1 ? 'order is' : 'orders are'} older than {hoursLabel(hours)}.</span>
          <button disabled={abandoned === 0} className={`${btnCls} bg-[#B3261E] text-white disabled:cursor-not-allowed disabled:opacity-50`}>Remove them</button>
        </form>
      </section>

      <section className={card}>
        <h2 className="mb-1 font-heading text-lg font-bold">Clear test orders</h2>
        <p className="mb-4 max-w-[680px] text-sm text-mute">
          Orders made while Paystack was in test mode are not real sales. Choose the moment your first real payment happened, and every order created <strong>before</strong> that is removed along with the access it gave.
          If a customer also has a later paid order for the same guide, their access is kept. Look at the list below before you confirm, and <a href="/admin/orders/export" className="font-semibold">download the orders CSV</a> first if you want a copy.
        </p>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">Delete orders created before (Lagos time)
            <input type="datetime-local" name="before" defaultValue={before} required className={`${inputCls} font-normal`} />
          </label>
          <button className={small}>Preview</button>
          {before && <Link href="/admin/cleanup" className="text-sm font-semibold">Clear</Link>}
        </form>

        {before && !cutoff && <p role="alert" className="text-sm text-[#B3261E]">That date and time is not valid or is in the future.</p>}
        {preview && (
          preview.total === 0 ? <p className="text-sm text-mute">No orders were created before that time.</p> : (
            <>
              <div className="mb-4 rounded-lg bg-card p-4 text-sm">
                <strong>{preview.total}</strong> {preview.total === 1 ? 'order' : 'orders'} would be deleted, including <strong>{preview.paid}</strong> paid {preview.paid === 1 ? 'order' : 'orders'} worth <strong>{ngn(preview.paidKobo)}</strong>.
                {preview.next
                  ? <> The first order that would be kept is <strong>{formatOrderNo(preview.next.order_no) || 'the next one'}</strong> from {when(preview.next.created_at)} ({String(preview.next.email)}). If that is a test order, move the time later.</>
                  : <> No orders would be kept, so every order in the store is included.</>}
              </div>
              <Table>
                <thead><tr className="border-b border-line"><th className={th}>Date</th><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Amount</th><th className={th}>Status</th></tr></thead>
                <tbody>
                  {preview.sample.map((r) => (
                    <tr key={r.id} className="border-b border-line last:border-0">
                      <td className={`${td} whitespace-nowrap`}>{when(r.created_at)}</td>
                      <td className={td}>{formatOrderNo(r.order_no)}</td>
                      <td className={`${td} max-w-[240px] truncate`}>{r.email}</td>
                      <td className={`${td} whitespace-nowrap`}>{ngn(Number(r.amount_kobo))}</td>
                      <td className={td}><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {preview.total > preview.sample.length && <p className="mt-2 text-xs text-mute">Showing the newest {preview.sample.length} of the {preview.total} orders that would be deleted.</p>}
              <form action={clearOrdersBefore} className="mt-5 flex flex-wrap items-end gap-3">
                <input type="hidden" name="before" value={before} />
                <label className="flex flex-col gap-1 text-sm font-semibold">Type DELETE to confirm
                  <input name="confirm" autoComplete="off" placeholder="DELETE" className={`${inputCls} font-normal`} />
                </label>
                <button className={`${btnCls} bg-[#B3261E] text-white`}>Delete {preview.total} {preview.total === 1 ? 'order' : 'orders'}</button>
              </form>
            </>
          )
        )}
      </section>
    </>
  )
}
