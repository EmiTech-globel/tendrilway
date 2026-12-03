import {q} from '@/lib/sanity'
import {db} from '@/lib/db'
import {PageHead, StatusBadge, Table, btnCls, card, inputCls, ngn, td, th, when} from '@/components/admin/ui'
import {createDiscount, deleteDiscount, setDiscountActive} from './actions'

export const metadata = {title: 'Discounts'}
export const dynamic = 'force-dynamic'

const notices: Record<string, [string, boolean]> = {
  created: ['Discount code created.', false], deleted: ['Discount code deleted.', false],
  code: ['The code must be 3 to 32 characters: letters, numbers, dash or underscore.', true],
  exists: ['A code with that name already exists.', true],
  value: ['Choose percent or fixed amount.', true],
  percent: ['A percent discount must be a whole number from 1 to 100.', true],
  fixed: ['Enter a fixed amount in naira, more than 0.', true],
  dates: ['The expiry date must be after the start date.', true],
  max: ['The usage limit must be a whole number of 1 or more, or left empty.', true],
  used: ['This code has been used on orders, so it cannot be deleted. Switch it off instead.', true],
}

type Row = {
  id: string; code: string; kind: 'percent' | 'fixed'; value: string | number; product_slugs: string[] | null; starts_at: string | null; expires_at: string | null
  max_uses: number | null; one_per_customer: boolean; active: boolean; note: string | null; uses: number; given: string | number
}

function state(d: Row): string {
  const now = Date.now()
  if (!d.active) return 'disabled'
  if (d.expires_at && new Date(d.expires_at).getTime() <= now) return 'expired'
  if (d.starts_at && new Date(d.starts_at).getTime() > now) return 'scheduled'
  if (d.max_uses != null && d.uses >= d.max_uses) return 'used up'
  return 'active'
}

export default async function Discounts({searchParams}: {searchParams: Promise<{done?: string; error?: string}>}) {
  const sp = await searchParams
  const notice = notices[sp.done ?? sp.error ?? '']
  const [rows, guides] = await Promise.all([
    db()`select d.*,
        (select count(*)::int from orders o where o.discount_id = d.id and o.status in ('paid', 'refunded')) as uses,
        (select coalesce(sum(o.discount_kobo), 0)::bigint from orders o where o.discount_id = d.id and o.status = 'paid') as given
      from discounts d order by d.created_at desc`,
    q<{title: string; slug: string}[]>(`*[_type=="product"]|order(title asc){title,"slug":slug.current}`).catch(() => []),
  ])
  const list = rows as unknown as Row[]
  const titleOf = new Map(guides.map((g) => [g.slug, g.title]))
  const small = `${btnCls} bg-white text-ink ring-1 ring-line`
  return (
    <>
      <PageHead title="Discounts" sub="Codes customers enter in the cart. The server checks every code again at checkout and records it on the order." />
      {notice && <div role={notice[1] ? 'alert' : 'status'} className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice[1] ? 'bg-red-100 text-red-700' : 'bg-accent/10 text-accent'}`}>{notice[0]}</div>}

      <form action={createDiscount} className={`${card} mb-8 flex flex-col gap-5`}>
        <h2 className="font-heading text-lg font-bold">Create a code</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Code<input name="code" required maxLength={32} placeholder="WELCOME10" autoCapitalize="characters" autoComplete="off" className={`${inputCls} font-normal uppercase placeholder:normal-case`} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Type
            <select name="kind" defaultValue="percent" className={`${inputCls} font-normal`}><option value="percent">Percent off</option><option value="fixed">Fixed amount off (naira)</option></select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Value<input name="value" type="number" required min="1" step="any" placeholder="10" className={`${inputCls} font-normal`} /><span className="text-xs font-normal text-mute">Percent: 1 to 100. Fixed: naira.</span></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Usage limit<input name="max_uses" type="number" min="1" step="1" placeholder="No limit" className={`${inputCls} font-normal`} /><span className="text-xs font-normal text-mute">Total uses across all customers.</span></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Starts<input name="starts" type="date" className={`${inputCls} font-normal`} /><span className="text-xs font-normal text-mute">Optional. Lagos time.</span></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Expires<input name="expires" type="date" className={`${inputCls} font-normal`} /><span className="text-xs font-normal text-mute">Optional. Valid through the end of that day.</span></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">Note (only you see this)<input name="note" maxLength={120} placeholder="Instagram giveaway, December" className={`${inputCls} font-normal`} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="one_per_customer" value="yes" defaultChecked />Each customer can use this code once</label>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-semibold">Limit to certain guides (leave all unticked for every guide and bundle)</legend>
          {guides.length === 0 ? <p className="text-sm text-mute">No guides found.</p> : (
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => <label key={g.slug} className="flex items-start gap-2 text-sm"><input type="checkbox" name="slugs" value={g.slug} className="mt-1" />{g.title}</label>)}
            </div>
          )}
          <p className="mt-2 text-xs text-mute">A code limited to guides takes money off those guides only. Bundles stay at full price.</p>
        </fieldset>
        <div><button className={`${btnCls} bg-accent text-white`}>Create code</button></div>
      </form>

      <h2 className="mb-3 font-heading text-lg font-bold">All codes ({list.length})</h2>
      {list.length === 0 ? <p className="text-mute">No codes yet.</p> : (
        <Table>
          <thead><tr className="border-b border-line"><th className={th}>Code</th><th className={th}>Discount</th><th className={th}>Applies to</th><th className={th}>Used</th><th className={th}>Valid</th><th className={th}>Status</th><th className={th}></th></tr></thead>
          <tbody>
            {list.map((d) => {
              const st = state(d)
              return (
                <tr key={d.id} className="border-b border-line align-top last:border-0">
                  <td className={td}><div className="font-mono font-semibold">{d.code}</div>{d.note && <div className="max-w-[200px] text-xs text-mute">{d.note}</div>}</td>
                  <td className={td}>{d.kind === 'percent' ? `${Number(d.value)}% off` : `${ngn(Number(d.value))} off`}</td>
                  <td className={`${td} max-w-[220px] text-sm`}>{d.product_slugs ? d.product_slugs.map((s) => titleOf.get(s) ?? s).join(', ') : 'All guides and bundles'}</td>
                  <td className={td}>{d.uses}{d.max_uses != null ? ` of ${d.max_uses}` : ''}<div className="text-xs text-mute">{Number(d.given) > 0 ? `${ngn(Number(d.given))} given` : d.one_per_customer ? 'Once per customer' : 'No per-customer limit'}</div></td>
                  <td className={`${td} whitespace-nowrap text-sm`}>{d.starts_at ? <div>From {when(d.starts_at)}</div> : null}{d.expires_at ? <div>Until {when(d.expires_at)}</div> : <div className="text-mute">No expiry</div>}</td>
                  <td className={td}><StatusBadge status={st === 'active' ? 'paid' : st === 'scheduled' ? 'pending' : st === 'used up' ? 'refunded' : st === 'expired' ? 'refunded' : 'failed'} /><div className="mt-1 text-xs capitalize text-mute">{st}</div></td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <form action={setDiscountActive} className="inline"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="active" value={d.active ? 'no' : 'yes'} /><button className={small}>{d.active ? 'Switch off' : 'Switch on'}</button></form>{' '}
                    {d.uses === 0 && <form action={deleteDiscount} className="inline"><input type="hidden" name="id" value={d.id} /><button className={`${btnCls} bg-white text-[#B3261E] ring-1 ring-line`}>Delete</button></form>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}
    </>
  )
}
