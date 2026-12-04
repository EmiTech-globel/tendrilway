import Link from 'next/link'
import {notFound} from 'next/navigation'
import {getOrder} from '@/lib/admin-data'
import {formatOrderNo} from '@/lib/orders'
import {PageHead, StatusBadge, Table, btnCls, card, ngn, td, th, when} from '@/components/admin/ui'
import {grantAccess, recheckPayment, refundOrder, resendReceipt, revokeAccess, saveOrderNote} from '../../actions'

export const metadata = {title: 'Order'}

const notices: Record<string, [string, boolean]> = {
  granted: ['Access granted.', false], revoked: ['Access removed.', false], refunded: ['Order marked as refunded and access removed.', false],
  confirm: ['Tick the confirmation box first.', true], state: ['Only paid orders can be refunded.', true],
  rechecked: ['Paystack confirmed this payment. The order is now paid and access was granted.', false],
  recheck: ['Paystack did not confirm this payment.', true],
  receipt: ['Receipt email sent.', false],
  note: ['Note saved.', false],
  receipt_failed: ['The receipt could not be sent. Check that RESEND_API_KEY and EMAIL_FROM are set in Vercel and that the sending domain is verified in Resend. The server logs have the reason.', true],
  paystack: ['Paystack did not accept the refund. Nothing was changed. Check the Paystack dashboard, or the server logs for the reason.', true],
}

export default async function OrderPage({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{done?: string; error?: string; reason?: string}>}) {
  const {id} = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [data, sp] = [await getOrder(id), await searchParams]
  if (!data) notFound()
  const {order, items} = data
  const notice = notices[sp.done ?? sp.error ?? '']
  return (
    <>
      <PageHead title={`Order ${formatOrderNo(order.order_no)}`.trim()} sub={String(order.reference)}>
        <Link href="/admin/orders" className="text-sm font-semibold">Back to orders</Link>
      </PageHead>
      {notice && <div role={notice[1] ? 'alert' : 'status'} className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice[1] ? 'bg-red-100 text-red-700' : 'bg-accent/10 text-accent'}`}>{notice[0]}{sp.error === 'recheck' && sp.reason ? ` Reason: ${sp.reason.replace(/_/g, ' ')}.` : ''}</div>}

      {(order.status === 'pending' || order.status === 'failed') && (
        <div className={`${card} mb-6 flex flex-wrap items-center justify-between gap-4`}>
          <div className="min-w-0 flex-[1_1_320px]">
            <h2 className="font-heading text-lg font-bold">Payment not confirmed</h2>
            <p className="text-sm text-mute">If this customer paid in Paystack but the order is still {order.status}, ask Paystack again. If it was paid, the order is marked paid and the guides are unlocked.</p>
          </div>
          <form action={recheckPayment}><input type="hidden" name="id" value={order.id} /><button className={`${btnCls} bg-accent text-white`}>Re-check with Paystack</button></form>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <div className={`${card} min-w-0 flex-[1_1_320px]`}>
          <h2 className="mb-4 font-heading text-lg font-bold">Details</h2>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
            <dt className="text-mute">Status</dt><dd className="m-0"><StatusBadge status={order.status} /></dd>
            {Number(order.discount_kobo) > 0 && <><dt className="text-mute">Subtotal</dt><dd className="m-0">{ngn(Number(order.subtotal_kobo ?? Number(order.amount_kobo) + Number(order.discount_kobo)))}</dd>
            <dt className="text-mute">Discount</dt><dd className="m-0"><span className="font-mono font-semibold">{order.discount_code}</span> (-{ngn(Number(order.discount_kobo))})</dd></>}
            {order.terms_accepted_at && <><dt className="text-mute">Agreed to terms</dt><dd className="m-0">{when(order.terms_accepted_at)}</dd></>}
            <dt className="text-mute">Amount</dt><dd className="m-0 font-semibold">{ngn(Number(order.amount_kobo))} {order.currency}{Number(order.amount_kobo) === 0 ? ' (free order)' : ''}</dd>
            <dt className="text-mute">Customer</dt><dd className="m-0 break-all"><Link href={`/admin/customers/${order.clerk_user_id}`}>{order.email}</Link></dd>
            <dt className="text-mute">Created</dt><dd className="m-0">{when(order.created_at)}</dd>
            <dt className="text-mute">Paid</dt><dd className="m-0">{when(order.paid_at)}</dd>
            {order.refunded_at && <><dt className="text-mute">Refunded</dt><dd className="m-0">{when(order.refunded_at)}</dd></>}
            <dt className="text-mute">Reference</dt><dd className="m-0 break-all font-mono text-xs">{order.reference}</dd>
          </dl>
        </div>

        <div className="min-w-0 flex-[2_1_420px]">
          <h2 className="mb-3 font-heading text-lg font-bold">Guides in this order</h2>
          <Table>
            <thead><tr className="border-b border-line"><th className={th}>Guide</th><th className={th}>Access</th><th className={th}></th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.product_slug} className="border-b border-line last:border-0">
                  <td className={td}>{i.title}</td>
                  <td className={td}>{i.has_access ? 'Has access' : 'No access'}</td>
                  <td className={`${td} text-right`}>
                    <form action={i.has_access ? revokeAccess : grantAccess} className="inline">
                      <input type="hidden" name="userId" value={order.clerk_user_id} /><input type="hidden" name="slug" value={i.product_slug} /><input type="hidden" name="orderId" value={order.id} />
                      <button className={`${btnCls} ${i.has_access ? 'bg-white text-[#B3261E] ring-1 ring-line' : 'bg-accent text-white'}`}>{i.has_access ? 'Remove access' : 'Grant access'}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>

          <form action={saveOrderNote} className={`${card} mt-6 flex flex-col gap-3`}>
            <input type="hidden" name="id" value={order.id} />
            <div><h2 className="mb-1 font-heading text-lg font-bold">Internal note</h2><p className="text-sm text-mute">Only you can see this. It is never shown to the customer.</p></div>
            <textarea name="note" defaultValue={order.admin_note ?? ''} maxLength={1000} rows={3} aria-label="Internal note" placeholder="For example: paid by bank transfer, customer asked for a refund on 5 Dec" className="w-full rounded-lg border border-field bg-white px-3.5 py-2.5 text-sm text-ink" />
            <div><button className={`${btnCls} bg-white text-ink ring-1 ring-line`}>Save note</button></div>
          </form>

          {order.status === 'paid' && (
            <div className={`${card} mt-6 flex flex-wrap items-center justify-between gap-4`}>
              <div className="min-w-0 flex-[1_1_260px]">
                <h2 className="mb-1 font-heading text-lg font-bold">Receipt email</h2>
                <p className="break-all text-sm text-mute">{order.receipt_sent_at ? `Sent ${when(order.receipt_sent_at)} to ${order.email}.` : `Not sent yet to ${order.email}.`}</p>
              </div>
              <form action={resendReceipt}><input type="hidden" name="id" value={order.id} /><button className={`${btnCls} bg-white text-ink ring-1 ring-line`}>{order.receipt_sent_at ? 'Send receipt again' : 'Send receipt'}</button></form>
            </div>
          )}

          {order.status === 'paid' && (
            <div className={`${card} mt-6`}>
              <h2 className="mb-1 font-heading text-lg font-bold">Refund</h2>
              <p className="mb-4 text-sm text-mute">Refunds are full-amount. Access to every guide in this order is removed. Within the 7-day window in your refund policy, check the customer&rsquo;s request first.</p>
              <div className="flex flex-wrap gap-x-8 gap-y-5">
                <form action={refundOrder} className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
                  <input type="hidden" name="id" value={order.id} /><input type="hidden" name="mode" value="paystack" />
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" className="mt-1" />I understand this sends the money back through Paystack and cannot be undone.</label>
                  <button className={`${btnCls} self-start bg-[#B3261E] text-white`}>Refund via Paystack</button>
                </form>
                <form action={refundOrder} className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
                  <input type="hidden" name="id" value={order.id} /><input type="hidden" name="mode" value="record" />
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" className="mt-1" />I already refunded this in the Paystack dashboard. Just record it here.</label>
                  <button className={`${btnCls} self-start bg-white text-ink ring-1 ring-line`}>Record refund only</button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
