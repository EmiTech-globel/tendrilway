import Link from 'next/link'
import {btnCls, card, inputCls} from '@/components/admin/ui'

type Props = {
  action: (formData: FormData) => Promise<void>
  initial?: {id?: string; subject: string; body: string; audience: string}
  subscribers: number
  guides: {title: string; slug: string}[]
  submitLabel: string
  cancelHref: string
}

// Used for writing a new email and for editing a draft.
export default function CampaignForm({action, initial, subscribers, guides, submitLabel, cancelHref}: Props) {
  return (
    <form action={action} className={`${card} flex max-w-[760px] flex-col gap-5`}>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Send to
        <select name="audience" defaultValue={initial?.audience ?? 'subscribers'} className={`${inputCls} font-normal`}>
          <option value="subscribers">Newsletter subscribers ({subscribers} confirmed)</option>
          {guides.map((g) => <option key={g.slug} value={`owners:${g.slug}`}>People who bought: {g.title}</option>)}
        </select>
        <span className="text-xs font-normal text-mute">Use &ldquo;People who bought&rdquo; only for news about that guide, such as a new version. Do not use it for promotions.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Subject<input name="subject" required maxLength={150} defaultValue={initial?.subject} className={`${inputCls} font-normal`} placeholder="A new version of Stone Painting is ready" /></label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Message
        <textarea name="body" required rows={12} maxLength={20000} defaultValue={initial?.body} className={`${inputCls} font-normal`} placeholder={'Hello,\n\nWe have just released version 2 with three new projects.\n\n[button: Open My library | https://tendrilway.com/library]'} />
        <span className="text-xs font-normal text-mute">Leave a blank line between paragraphs. Web addresses starting with https:// become links. To add a button, put this on its own line: [button: Label | https://link]</span>
      </label>
      <div className="flex flex-wrap items-center gap-4"><button className={`${btnCls} bg-accent text-white`}>{submitLabel}</button><Link href={cancelHref} className="text-sm font-semibold">Cancel</Link></div>
    </form>
  )
}
