import Link from 'next/link'
import {notFound} from 'next/navigation'
import {db} from '@/lib/db'
import {q} from '@/lib/sanity'
import {mailReady} from '@/lib/mail'
import {remaining} from '@/lib/newsletter'
import {PageHead, btnCls, card, when} from '@/components/admin/ui'
import {sendNext, sendTest} from '../actions'

export const metadata = {title: 'Email'}
export const dynamic = 'force-dynamic'
export const maxDuration = 60 // sending a group of people can take a few seconds

const notices: Record<string, [string, boolean]> = {
  test: ['Test email sent to your own address. Check your inbox (and spam) to see how it looks.', false],
  mail: ['The email could not be sent. Check RESEND_API_KEY and EMAIL_FROM in Vercel, and the logs.', true],
  tested: ['Tick the box to confirm you sent yourself a test first.', true],
}

export default async function Campaign({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{done?: string; error?: string; n?: string; f?: string}>}) {
  const {id} = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const sp = await searchParams
  const [c] = await db()`select id, subject, body, audience, created_at from campaigns where id = ${id}`
  if (!c) notFound()
  const audience = String(c.audience)
  const [{all, todo}, [counts], guide] = await Promise.all([
    remaining(id, audience),
    db()`select (count(*) filter (where status = 'sent'))::int as sent, (count(*) filter (where status = 'failed'))::int as failed from campaign_sends where campaign_id = ${id}`,
    audience.startsWith('owners:') ? q<{title?: string} | null>(`*[_type=="product"&&slug.current==$s][0]{title}`, {s: audience.slice(7)}).catch(() => null) : Promise.resolve(null),
  ])
  const sent = Number(counts?.sent ?? 0), failed = Number(counts?.failed ?? 0)
  const n = Math.max(0, parseInt(sp.n ?? '0', 10) || 0), f = Math.max(0, parseInt(sp.f ?? '0', 10) || 0)
  const notice: [string, boolean] | null = sp.done === 'sent'
    ? [`Sent to ${n} ${n === 1 ? 'person' : 'people'}${f ? `. ${f} could not be sent and will be tried again next time.` : '.'}`, f > 0]
    : sp.done ? notices[sp.done] ?? null : sp.error ? notices[sp.error] ?? null : null
  const nextCount = Math.min(200, todo.length)
  const label = audience === 'subscribers' ? 'Newsletter subscribers' : `People who bought ${guide?.title ?? audience.slice(7)}`
  const small = `${btnCls} bg-white text-ink ring-1 ring-line`
  return (
    <>
      <PageHead title={String(c.subject)} sub={`${label}. Created ${when(c.created_at)}.`} />
      {notice && <div role={notice[1] ? 'alert' : 'status'} className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice[1] ? 'bg-red-100 text-red-700' : 'bg-accent/10 text-accent'}`}>{notice[0]}</div>}
      {!mailReady() && <div role="alert" className="mb-5 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-700">Email is not set up (RESEND_API_KEY or EMAIL_FROM is missing), so nothing can be sent yet.</div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className={card}><div className="text-sm text-mute">Audience now</div><div className="font-heading text-2xl font-bold">{all.length}</div><div className="text-xs text-mute">{audience === 'subscribers' ? 'Confirmed subscribers' : 'Customers who paid for the guide'}</div></div>
        <div className={card}><div className="text-sm text-mute">Sent</div><div className="font-heading text-2xl font-bold">{sent}</div><div className="text-xs text-mute">{failed > 0 ? `${failed} failed, will be retried` : 'No failures'}</div></div>
        <div className={card}><div className="text-sm text-mute">Still to send</div><div className="font-heading text-2xl font-bold">{todo.length}</div><div className="text-xs text-mute">Sent in groups of up to 200</div></div>
      </div>

      <div className={`${card} mb-6`}>
        <h2 className="mb-2 font-heading text-lg font-bold">Message</h2>
        <p className="mb-2 text-sm"><strong>Subject:</strong> {String(c.subject)}</p>
        <pre className="m-0 max-h-[320px] overflow-auto whitespace-pre-wrap rounded-lg bg-white p-4 font-sans text-sm text-ink">{String(c.body)}</pre>
      </div>

      <div className="grid max-w-[760px] gap-6">
        <form action={sendTest} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <input type="hidden" name="id" value={id} />
          <div><h2 className="mb-1 font-heading text-lg font-bold">1. Send yourself a test</h2><p className="m-0 text-sm text-mute">Goes to your own sign-in email, marked [Test]. Check it on your phone too.</p></div>
          <button className={small}>Send test</button>
        </form>
        <form action={sendNext} className={`${card} flex flex-col gap-4`}>
          <input type="hidden" name="id" value={id} />
          <div><h2 className="mb-1 font-heading text-lg font-bold">2. Send it</h2><p className="m-0 text-sm text-mute">Each press sends to the next group of up to 200 people. Nobody gets the same email twice, so it is safe to press again for the rest.</p></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="tested" value="yes" className="mt-1" />I sent myself a test and it looks right.</label>
          <div><button disabled={todo.length === 0 || !mailReady()} className={`${btnCls} bg-accent text-white disabled:cursor-not-allowed disabled:opacity-50`}>{todo.length === 0 ? 'Everyone has been sent this' : `Send to the next ${nextCount} ${nextCount === 1 ? 'person' : 'people'}`}</button></div>
        </form>
        <Link href="/admin/newsletter" className="text-sm font-semibold">Back to Newsletter</Link>
      </div>
    </>
  )
}
