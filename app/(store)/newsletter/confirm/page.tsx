import type {Metadata} from 'next'
import Link from 'next/link'
import {redirect} from 'next/navigation'
import {tokenRe} from '@/lib/newsletter-core'
import {confirmSubscription} from '@/lib/newsletter'
import {btnPrimary, wrap} from '@/lib/ui'

export const metadata: Metadata = {title: 'Confirm your subscription', robots: {index: false, follow: false}}
export const dynamic = 'force-dynamic'

// Confirming needs a click on the button, so a mail scanner that opens the link cannot subscribe someone by accident.
async function confirm(formData: FormData) {
  'use server'
  const t = String(formData.get('t') ?? '')
  const r = await confirmSubscription(t)
  redirect(`/newsletter/confirm?r=${r}`)
}

export default async function Confirm({searchParams}: {searchParams: Promise<{t?: string; r?: string}>}) {
  const sp = await searchParams
  const t = sp.t && tokenRe.test(sp.t) ? sp.t : ''
  const state = sp.r === 'confirmed' || sp.r === 'already' ? 'done' : sp.r === 'invalid' || (!t && !sp.r) ? 'invalid' : 'ask'
  return (
    <section className={`${wrap} pb-20 pt-14 sm:pt-20`}>
      <div className="max-w-[560px]">
        {state === 'done' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">You are subscribed</h1>
          <p className="mb-6 text-mute">Thank you. We will email you when there are new guides and updates. You can unsubscribe at any time from any email.</p>
          <Link href="/guides" className={btnPrimary}>Browse guides</Link></>)}
        {state === 'invalid' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">This link is not valid</h1>
          <p className="mb-6 text-mute">The link may have expired or already been replaced. You can sign up again from the bottom of any page.</p>
          <Link href="/" className={btnPrimary}>Go to the home page</Link></>)}
        {state === 'ask' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">Confirm your subscription</h1>
          <p className="mb-6 text-mute">Press the button to start getting new guides and updates by email.</p>
          <form action={confirm}><input type="hidden" name="t" value={t} /><button className={btnPrimary}>Confirm subscription</button></form></>)}
      </div>
    </section>
  )
}
