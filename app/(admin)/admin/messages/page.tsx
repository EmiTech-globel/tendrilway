import Link from 'next/link'
import {listMessages, messageCounts} from '@/lib/admin-data'
import {PageHead, btnCls, card, when} from '@/components/admin/ui'
import {deleteMessage, setMessageStatus} from './actions'

export const metadata = {title: 'Messages'}

const tabs = ['new', 'read', 'replied', 'spam'] as const
const topicLabel: Record<string, string> = {order: 'Order', download: 'Download', refund: 'Refund', other: 'Other'}

export default async function Messages({searchParams}: {searchParams: Promise<{status?: string}>}) {
  const sp = await searchParams
  const status = (tabs as readonly string[]).includes(sp.status ?? '') ? (sp.status as string) : 'new'
  const [messages, counts] = await Promise.all([listMessages(status), messageCounts()])
  const small = `${btnCls} bg-white text-ink ring-1 ring-line`
  return (
    <>
      <PageHead title="Messages" sub="Sent from the Contact page. Replying opens your email app; then mark the message as replied." />
      <nav className="mb-6 flex flex-wrap gap-2.5" aria-label="Status">
        {tabs.map((t) => (
          <Link key={t} href={`/admin/messages?status=${t}`} aria-current={status === t ? 'page' : undefined}
            className={`rounded-full px-4 py-2 text-sm font-medium capitalize no-underline ${status === t ? 'bg-accent text-white hover:text-white' : 'bg-white text-ink ring-1 ring-line hover:text-ink'}`}>{t} ({counts[t] ?? 0})</Link>
        ))}
      </nav>
      {messages.length === 0 ? <p className="text-mute">No {status} messages.</p> : (
        <div className="flex flex-col gap-4">
          {messages.map((m) => (
            <article key={m.id} className={card}>
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <strong>{m.name}</strong>
                <a href={`mailto:${m.email}`} className="break-all">{m.email}</a>
                <span className="rounded-full bg-line px-2.5 py-0.5 text-xs font-semibold">{topicLabel[m.topic] ?? m.topic}</span>
                {m.order_ref && <span className="text-mute">Order {m.order_ref}</span>}
                <span className="text-mute">{when(m.created_at)}</span>
              </div>
              <p className="whitespace-pre-line text-body">{m.message}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: your message (${topicLabel[m.topic] ?? 'support'})`)}`} className={`${btnCls} bg-accent text-white`}>Reply by email</a>
                {status !== 'replied' && <form action={setMessageStatus}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value="replied" /><button className={small}>Mark replied</button></form>}
                {status === 'new' && <form action={setMessageStatus}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value="read" /><button className={small}>Mark read</button></form>}
                {status !== 'spam' && <form action={setMessageStatus}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value="spam" /><button className={small}>Spam</button></form>}
                <form action={deleteMessage}><input type="hidden" name="id" value={m.id} /><button className={`${btnCls} bg-white text-[#B3261E] ring-1 ring-line`}>Delete</button></form>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
