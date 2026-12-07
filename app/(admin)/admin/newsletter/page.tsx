import Link from 'next/link'
import {Download, Plus, Search} from 'lucide-react'
import {db} from '@/lib/db'
import {PageHead, StatusBadge, Table, btnCls, card, inputCls, td, th, when} from '@/components/admin/ui'

export const metadata = {title: 'Newsletter'}
export const dynamic = 'force-dynamic'

const statuses = ['confirmed', 'pending', 'unsubscribed']

export default async function Newsletter({searchParams}: {searchParams: Promise<{q?: string; status?: string; done?: string}>}) {
  const sp = await searchParams
  const q = (sp.q ?? '').replace(/[\\%_]/g, '').trim().slice(0, 80)
  const status = statuses.includes(sp.status ?? '') ? (sp.status as string) : ''
  const sql = db()
  const [[stats], subs, campaigns] = await Promise.all([
    sql`select (count(*) filter (where status = 'confirmed'))::int as confirmed, (count(*) filter (where status = 'pending'))::int as pending, (count(*) filter (where status = 'unsubscribed'))::int as unsubscribed from subscribers`,
    sql`select email, status, source, created_at, confirmed_at, count(*) over()::int as total from subscribers
      where (${status}::text = '' or status = ${status}) and (${q}::text = '' or email ilike '%' || ${q} || '%') order by created_at desc limit 100`,
    sql`select c.id, c.subject, c.audience, c.created_at,
        (select count(*)::int from campaign_sends s where s.campaign_id = c.id and s.status = 'sent') as sent,
        (select count(*)::int from campaign_sends s where s.campaign_id = c.id and s.status = 'failed') as failed
      from campaigns c order by c.created_at desc limit 20`,
  ])
  const total = Number(subs[0]?.total ?? 0)
  const stat = (label: string, n: number, hint: string) => <div className={card}><div className="text-sm text-mute">{label}</div><div className="font-heading text-2xl font-bold">{n}</div><div className="text-xs text-mute">{hint}</div></div>
  const audienceLabel = (a: string) => (a === 'subscribers' ? 'Newsletter subscribers' : `Owners of ${a.slice(7)}`)
  return (
    <>
      <PageHead title="Newsletter" sub="People who asked for emails, and the emails you send them.">
        <a href="/admin/newsletter/export" className={`${btnCls} bg-white text-ink ring-1 ring-line`}><Download size={16} className="mr-2" aria-hidden="true" />Export CSV</a>
        <Link href="/admin/newsletter/new" className={`${btnCls} bg-accent text-white`}><Plus size={16} className="mr-2" aria-hidden="true" />New email</Link>
      </PageHead>

      {sp.done === 'deleted' && <div role="status" className="mb-5 rounded-lg bg-accent/10 px-4 py-3 text-sm text-accent">Draft deleted.</div>}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {stat('Subscribed', Number(stats?.confirmed ?? 0), 'Confirmed their email. These get your newsletter.')}
        {stat('Waiting to confirm', Number(stats?.pending ?? 0), 'Signed up but have not pressed the confirm button.')}
        {stat('Unsubscribed', Number(stats?.unsubscribed ?? 0), 'Never emailed again unless they sign up again.')}
      </div>

      <h2 className="mb-3 font-heading text-lg font-bold">Emails</h2>
      {campaigns.length === 0 ? <p className="mb-8 text-mute">No emails yet. Press New email to write one.</p> : (
        <div className="mb-8"><Table>
          <thead><tr className="border-b border-line"><th className={th}>Subject</th><th className={th}>To</th><th className={th}>Status</th><th className={th}>Created</th></tr></thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0">
                <td className={`${td} max-w-[320px]`}><Link href={`/admin/newsletter/${c.id}`} className="font-semibold">{c.subject}</Link></td>
                <td className={td}>{audienceLabel(String(c.audience))}</td>
                <td className={td}>{Number(c.sent) + Number(c.failed) === 0 ? 'Draft' : `Sent to ${c.sent}`}{Number(c.failed) > 0 ? <span className="text-[#B3261E]"> ({c.failed} failed)</span> : null}</td>
                <td className={`${td} whitespace-nowrap`}>{when(c.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </Table></div>
      )}

      <h2 className="mb-3 font-heading text-lg font-bold">Subscribers</h2>
      <form className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" /><input name="q" defaultValue={q} placeholder="Search email" aria-label="Search email" className={`${inputCls} pl-9`} /></div>
        <select name="status" defaultValue={status} aria-label="Status" className={inputCls}><option value="">All statuses</option>{statuses.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <button className={`${btnCls} bg-accent text-white`}>Filter</button>
        {(q || status) && <Link href="/admin/newsletter" className="text-sm font-semibold">Clear</Link>}
      </form>
      {subs.length === 0 ? <p className="text-mute">No subscribers match.</p> : (
        <>
          <Table>
            <thead><tr className="border-b border-line"><th className={th}>Email</th><th className={th}>Status</th><th className={th}>Source</th><th className={th}>Signed up</th></tr></thead>
            <tbody>
              {subs.map((r) => (
                <tr key={String(r.email)} className="border-b border-line last:border-0">
                  <td className={td}>{r.email}</td>
                  <td className={td}><StatusBadge status={r.status === 'confirmed' ? 'paid' : r.status === 'pending' ? 'pending' : 'refunded'} /><span className="ml-2 text-xs capitalize text-mute">{r.status}</span></td>
                  <td className={td}>{r.source ?? '-'}</td>
                  <td className={`${td} whitespace-nowrap`}>{when(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {total > subs.length && <p className="mt-2 text-xs text-mute">Showing the newest {subs.length} of {total}. Export the CSV for everyone.</p>}
        </>
      )}
    </>
  )
}
