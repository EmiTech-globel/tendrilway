import {q} from '@/lib/sanity'
import {db} from '@/lib/db'
import {PageHead} from '@/components/admin/ui'
import {createCampaign} from '../actions'
import CampaignForm from '../CampaignForm'

export const metadata = {title: 'New email'}
export const dynamic = 'force-dynamic'

export default async function NewEmail({searchParams}: {searchParams: Promise<{error?: string}>}) {
  const sp = await searchParams
  const [[c], guides] = await Promise.all([
    db()`select count(*)::int as n from subscribers where status = 'confirmed'`,
    q<{title: string; slug: string}[]>(`*[_type=="product"]|order(title asc){title,"slug":slug.current}`).catch(() => []),
  ])
  const notice = sp.error === 'empty' ? 'Add a subject and some text.' : sp.error === 'audience' ? 'Choose who the email is for.' : ''
  return (
    <>
      <PageHead title="New email" sub="Write it, send yourself a test, then send it to the group in steps. You can edit it until the first send." />
      {notice && <div role="alert" className="mb-5 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-700">{notice}</div>}
      <CampaignForm action={createCampaign} subscribers={Number(c?.n ?? 0)} guides={guides} submitLabel="Save email" cancelHref="/admin/newsletter" />
    </>
  )
}
