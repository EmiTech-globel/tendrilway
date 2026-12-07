import {notFound, redirect} from 'next/navigation'
import {q} from '@/lib/sanity'
import {db} from '@/lib/db'
import {PageHead} from '@/components/admin/ui'
import {saveCampaign} from '../../actions'
import CampaignForm from '../../CampaignForm'

export const metadata = {title: 'Edit email'}
export const dynamic = 'force-dynamic'

export default async function EditEmail({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{error?: string; done?: string}>}) {
  const {id} = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const sp = await searchParams
  const [[c], [sends], [subs], guides] = await Promise.all([
    db()`select id, subject, body, audience from campaigns where id = ${id}`,
    db()`select count(*)::int as n from campaign_sends where campaign_id = ${id}`,
    db()`select count(*)::int as n from subscribers where status = 'confirmed'`,
    q<{title: string; slug: string}[]>(`*[_type=="product"]|order(title asc){title,"slug":slug.current}`).catch(() => []),
  ])
  if (!c) notFound()
  // Once anyone has been sent this email it is locked, so what people received always matches what is on record. Duplicate it to change it.
  if (Number(sends?.n ?? 0) > 0) redirect(`/admin/newsletter/${id}?error=locked`)
  const notice = sp.error === 'empty' ? ['Add a subject and some text.', true] as const : sp.error === 'audience' ? ['Choose who the email is for.', true] as const : sp.done === 'copied' ? ['This is a copy. Change what you need, then save it.', false] as const : null
  return (
    <>
      <PageHead title="Edit email" sub="You can change this until the first send." />
      {notice && <div role={notice[1] ? 'alert' : 'status'} className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice[1] ? 'bg-red-100 text-red-700' : 'bg-accent/10 text-accent'}`}>{notice[0]}</div>}
      <CampaignForm action={saveCampaign} initial={{id, subject: String(c.subject), body: String(c.body), audience: String(c.audience)}} subscribers={Number(subs?.n ?? 0)} guides={guides} submitLabel="Save changes" cancelHref={`/admin/newsletter/${id}`} />
    </>
  )
}
