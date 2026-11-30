'use client'
import {useEffect, useRef, useState} from 'react'
import {useUser} from '@clerk/nextjs'
import {btnPrimary, field, label} from '@/lib/ui'

const topics = [['order', 'A question about an order'], ['download', 'Trouble downloading a guide'], ['refund', 'A refund request'], ['other', 'Something else']] as const
const messages: Record<string, string> = {
  rate_limited: 'Too many messages in a short time. Please wait a minute and try again.',
  bad_request: 'Please check the form: a name, a valid email, and a message of at least 10 characters.',
  forbidden: 'This message could not be sent from this web address.',
}

export default function ContactForm() {
  const {user} = useUser()
  const started = useRef(Date.now())
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [topic, setTopic] = useState<string>('other')
  const [orderRef, setOrderRef] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!user) return
    setName((n) => n || user.fullName || '')
    setEmail((e) => e || user.primaryEmailAddress?.emailAddress || '')
  }, [user])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (message.trim().length < 10) return setError('Please write at least 10 characters.')
    setBusy(true)
    try {
      const res = await fetch('/api/contact', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name, email, topic, orderRef: orderRef || undefined, message, website, startedAt: started.current})})
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'server_error')
      setDone(true)
    } catch (err) {
      setError(messages[(err as Error).message] ?? 'Something went wrong. Please try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div role="status" className="flex flex-col gap-2 rounded-[14px] bg-card p-6 sm:p-8">
        <h2 className="font-heading text-[26px] font-bold">Message sent</h2>
        <p className="text-body">Thank you. We reply within 24 hours on working days, to {email}.</p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-[14px] bg-card p-6 sm:p-8" noValidate>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
        <label className={label}>Your name<input className={field} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
        <label className={label}>Email address<input className={field} type="email" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
      </div>
      <label className={label}>What is this about?
        <select className={field} value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {topic !== 'other' && (
        <label className={label}>Order number (optional)<input className={field} value={orderRef} maxLength={40} onChange={(e) => setOrderRef(e.target.value)} placeholder="For example TRX-0001" /></label>
      )}
      <label className={label}>Your message
        <textarea className={`${field} min-h-36 resize-y`} value={message} maxLength={4000} onChange={(e) => setMessage(e.target.value)} />
      </label>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
      </div>
      {error && <div role="alert" className="text-sm text-[#B3261E]">{error}</div>}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full border-0 disabled:cursor-not-allowed disabled:opacity-60`}>{busy ? 'Sending...' : 'Send message'}</button>
    </form>
  )
}
