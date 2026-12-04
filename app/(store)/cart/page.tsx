'use client'
import {useEffect, useState} from 'react'
import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useUser} from '@clerk/nextjs'
import {useCart} from '@/store/cart'
import Cover from '@/components/Cover'
import {naira} from '@/lib/queries'
import {btnPrimary, field, label, wrap} from '@/lib/ui'
import {failureMessages} from '@/lib/discount-rules'

const messages: Record<string, string> = {
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  item_unavailable: 'One of these items is no longer available. Remove it and try again.',
  payment_unavailable: 'Payment could not start. Try again in a moment.',
  email_required: 'Your account needs an email address before you can pay.',
  forbidden: 'This web address is not allowed to start a payment. The site owner needs to check the site URL setting.',
  terms_required: 'Please agree to the Terms and Refund policy to continue.',
  server_error: 'The server could not start the payment. The site owner can find the reason in the server logs.',
  ...failureMessages,
}

export default function Cart() {
  const {lines: stored, remove} = useCart()
  const {user, isSignedIn} = useUser()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [owned, setOwned] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [applied, setApplied] = useState<{code: string; discountKobo: number} | null>(null)
  const [codeError, setCodeError] = useState('')
  const [applying, setApplying] = useState(false)
  const [accepted, setAccepted] = useState(false)
  useEffect(() => setMounted(true), [])
  const lines = mounted ? stored : []
  const subtotal = lines.reduce((n, l) => n + l.price, 0)
  const discount = applied ? applied.discountKobo / 100 : 0
  const total = Math.max(0, subtotal - discount)
  const items = lines.map((l) => ({type: l.type, slug: l.slug}))
  // A code is worked out for one exact cart, so changing the cart clears it.
  const cartKey = items.map((i) => `${i.type}:${i.slug}`).join(',')
  useEffect(() => { setApplied(null); setCodeError('') }, [cartKey])

  async function applyCode() {
    const code = codeInput.trim()
    if (!code || applying) return
    if (!isSignedIn) return router.push('/sign-in?redirect_url=/cart')
    setApplying(true); setCodeError('')
    const res = await fetch('/api/discount', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({code, items})})
    if (res.status === 401) return router.push('/sign-in?redirect_url=/cart')
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) { setApplied({code: data.code, discountKobo: data.discountKobo}); setCodeInput('') }
    else setCodeError(messages[data.error] ?? 'That code could not be applied. Try again.')
    setApplying(false)
  }

  async function pay() {
    if (!accepted) { setError(messages.terms_required); return }
    setBusy(true); setError(''); setOwned(false)
    const res = await fetch('/api/checkout', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items, accepted: true, ...(applied ? {code: applied.code} : {})})})
    if (res.status === 401) return router.push('/sign-in?redirect_url=/cart')
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.url) return void (window.location.href = data.url)
    if (data.error === 'already_owned') setOwned(true)
    else if (String(data.error).startsWith('discount_')) { setApplied(null); setCodeError(messages[data.error] ?? 'That code could not be applied.') }
    else setError(messages[data.error] ?? `Something went wrong. Try again. (${data.error ?? `status ${res.status}`})`)
    setBusy(false)
  }

  return (
    <div className={`${wrap} pb-[72px] pt-10 sm:pt-12`}>
      <h1 className="mb-8 font-heading text-[40px] font-bold tracking-[-0.02em]">Checkout</h1>
      {!lines.length ? (
        <div className="flex flex-col items-start gap-5">
          <p className="text-mute">{mounted ? 'Your cart is empty. Pick a guide from the shop to get started.' : 'Loading your cart...'}</p>
          {mounted && <Link href="/#guides" className={btnPrimary}>Browse guides</Link>}
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-10">
          <div className="flex flex-[2_1_460px] flex-col gap-6">
            <section className="rounded-[14px] bg-card px-5 py-2 sm:px-7">
              <h2 className="mt-5 font-heading text-[22px] font-bold">Your cart ({lines.length})</h2>
              {lines.map((l) => (
                <div key={l.type + l.slug} className="flex flex-wrap items-center gap-4 border-b border-line py-5">
                  <Cover size="thumb" title={l.title} color={l.color} image={l.image} />
                  <div className="min-w-0 flex-[1_1_160px]">
                    <strong>{l.title}</strong>
                    <div className="text-sm text-mute">{l.meta ?? (l.type === 'bundle' ? 'Bundle' : 'PDF guide')}</div>
                  </div>
                  <strong>{naira(l.price)}</strong>
                  <button type="button" onClick={() => remove(l.type, l.slug)} className="border-0 bg-transparent p-0 text-sm text-ink underline hover:text-accent">Remove</button>
                </div>
              ))}
            </section>

            <section className="flex flex-col gap-4 rounded-[14px] bg-card p-6 sm:p-7">
              <h2 className="font-heading text-[22px] font-bold">Where should we send your guides?</h2>
              <label className={label}>Full name<input type="text" readOnly value={user?.fullName ?? ''} placeholder="Your full name" className={field} /></label>
              <label className={label}>Email address<input type="email" readOnly value={user?.primaryEmailAddress?.emailAddress ?? ''} placeholder="you@example.com" className={field} /></label>
              <div className="text-sm text-mute">These come from your account. Your guides appear in My library as soon as payment is confirmed.</div>
            </section>

            <section className="flex flex-col gap-4 rounded-[14px] bg-card p-6 sm:p-7">
              <h2 className="font-heading text-[22px] font-bold">Payment</h2>
              <div className="rounded-lg border-2 border-accent px-4 py-3.5 font-semibold">Paystack: card, bank transfer or USSD</div>
              <div className="text-sm text-mute">Payment is handled on the provider's secure page.</div>
            </section>
          </div>

          <aside className="flex flex-[1_1_300px] flex-col gap-3.5 rounded-[14px] bg-accent p-6 text-white sm:p-7">
            <h2 className="font-heading text-[22px] font-bold">Order summary</h2>
            <div className="flex justify-between"><span>Subtotal</span><span>{naira(subtotal)}</span></div>
            {applied ? (
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">Discount <span className="break-all font-semibold">({applied.code})</span><br />
                  <button type="button" onClick={() => { setApplied(null); setCodeError('') }} className="border-0 bg-transparent p-0 text-sm text-white underline">Remove</button>
                </span>
                <span className="whitespace-nowrap">-{naira(discount)}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label htmlFor="discount-code" className="text-sm">Discount code</label>
                <div className="flex gap-2">
                  <input
                    id="discount-code"
                    type="text"
                    value={codeInput}
                    onChange={(e) => { setCodeInput(e.target.value); setCodeError('') }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCode() } }}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={40}
                    placeholder="Enter code"
                    className={`${field} min-w-0 flex-1 uppercase placeholder:normal-case`}
                  />
                  <button type="button" onClick={applyCode} disabled={applying || !codeInput.trim()} className="rounded-lg border border-white/70 bg-transparent px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60">{applying ? 'Checking...' : 'Apply'}</button>
                </div>
                {codeError && <div role="alert" className="rounded-lg bg-white px-3 py-2 text-sm text-[#B3261E]">{codeError}</div>}
              </div>
            )}
            <div className="flex justify-between border-t border-white/35 pt-3.5 font-heading text-[26px] font-bold"><span>Total</span><span>{naira(total)}</span></div>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={accepted} onChange={(e) => { setAccepted(e.target.checked); setError('') }} className="mt-1 size-4 shrink-0 accent-white" />
              <span>I agree to the <Link href="/terms" target="_blank" className="font-semibold text-white underline">Terms</Link> and <Link href="/refunds" target="_blank" className="font-semibold text-white underline">Refund policy</Link>, and that my guides are delivered instantly as a digital download.</span>
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={pay}
              className="rounded-[10px] border-0 bg-white p-[15px] text-[17px] font-semibold text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (total === 0 ? 'Unlocking your guides...' : 'Starting payment...') : total === 0 ? 'Get my guides' : 'Pay and download'}
            </button>
            <div className="text-center text-[13px] text-accent-soft">Instant delivery. Refund terms in the policy.</div>
            {owned && (
              <div role="alert" className="rounded-lg bg-white px-3.5 py-3 text-sm text-ink">
                You already own every guide in this cart, so there is nothing to buy.{' '}
                <Link href="/library" className="font-semibold underline">Open My library</Link> to download them.
              </div>
            )}
            {error && <div role="alert" className="rounded-lg bg-white px-3.5 py-3 text-sm text-[#B3261E]">{error}</div>}
          </aside>
        </div>
      )}
    </div>
  )
}
