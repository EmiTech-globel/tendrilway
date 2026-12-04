'use client'
import {useRef, useState} from 'react'
import Link from 'next/link'

const messages: Record<string, string> = {
  bad_email: 'Please enter a valid email address.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
}

export default function NewsletterForm({source = 'footer'}: {source?: string}) {
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  const startedAt = useRef(Date.now())

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (state === 'sending') return
    setState('sending'); setError('')
    try {
      const res = await fetch('/api/newsletter', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email, source, website, startedAt: startedAt.current})})
      const data = await res.json().catch(() => ({}))
      if (res.ok) { setState('done'); setEmail(''); return }
      setError(messages[data.error] ?? 'Something went wrong. Please try again.')
    } catch { setError('Could not connect. Check your internet and try again.') }
    setState('idle')
  }

  if (state === 'done') return <p role="status" className="m-0 max-w-[420px] text-sm text-ink">Almost done. We sent you an email: open it and press the confirm button to finish subscribing.</p>
  return (
    <form onSubmit={submit} className="max-w-[420px]" noValidate>
      <label htmlFor={`nl-${source}`} className="mb-1 block font-semibold text-ink">Get new guides and updates</label>
      <p className="mb-3 mt-0 text-xs">One email when something new is worth your time. Unsubscribe whenever you like.</p>
      <div className="flex gap-2">
        <input id={`nl-${source}`} type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} placeholder="you@example.com" autoComplete="email" maxLength={120}
          className="min-w-0 flex-1 rounded-lg border border-field bg-white px-3.5 py-2.5 text-sm text-ink" />
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
        <button disabled={state === 'sending'} className="shrink-0 rounded-lg border-0 bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60">{state === 'sending' ? 'Sending...' : 'Subscribe'}</button>
      </div>
      {error && <p role="alert" className="mb-0 mt-2 text-sm text-[#B3261E]">{error}</p>}
      <p className="mb-0 mt-2 text-xs">By subscribing you agree to get emails from us. See our <Link href="/privacy" className="underline">Privacy policy</Link>.</p>
    </form>
  )
}
