import Link from 'next/link'
import {q} from '@/lib/sanity'
import {db} from '@/lib/db'
import {PageHead, btnCls, card, inputCls} from '@/components/admin/ui'
import {createCampaign} from '../actions'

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
      <PageHead title="New email" sub="Write it, send yourself a test, then send it to the group in steps." />
      {notice && <div role="alert" className="mb-5 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-700">{notice}</div>}
      <form action={createCampaign} className={`${card} flex max-w-[760px] flex-col gap-5`}>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Send to
          <select name="audience" defaultValue="subscribers" className={`${inputCls} font-normal`}>
            <option value="subscribers">Newsletter subscribers ({Number(c?.n ?? 0)} confirmed)</option>
            {guides.map((g) => <option key={g.slug} value={`owners:${g.slug}`}>People who bought: {g.title}</option>)}
          </select>
          <span className="text-xs font-normal text-mute">Use &ldquo;People who bought&rdquo; only for news about that guide, such as a new version. Do not use it for promotions.</span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Subject<input name="subject" required maxLength={150} className={`${inputCls} font-normal`} placeholder="A new version of Stone Painting is ready" /></label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Message
          <textarea name="body" required rows={12} maxLength={20000} className={`${inputCls} font-normal`} placeholder={'Hello,\n\nWe have just released version 2 with three new projects.\n\n[button: Open My library | https://tendrilway.com/library]'} />
          <span className="text-xs font-normal text-mute">Leave a blank line between paragraphs. Web addresses starting with https:// become links. To add a button, put this on its own line: [button: Label | https://link]</span>
        </label>
        <div className="flex flex-wrap items-center gap-4"><button className={`${btnCls} bg-accent text-white`}>Create email</button><Link href="/admin/newsletter" className="text-sm font-semibold">Cancel</Link></div>
      </form>
    </>
  )
}
