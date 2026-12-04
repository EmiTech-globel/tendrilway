import type {Metadata} from 'next'
import Link from 'next/link'
import {redirect} from 'next/navigation'
import {tokenRe} from '@/lib/newsletter-core'
import {unsubscribeToken} from '@/lib/newsletter'
import {btnPrimary, wrap} from '@/lib/ui'

export const metadata: Metadata = {title: 'Unsubscribe', robots: {index: false, follow: false}}
export const dynamic = 'force-dynamic'

async function unsubscribe(formData: FormData) {
  'use server'
  const r = await unsubscribeToken(String(formData.get('t') ?? ''))
  redirect(`/newsletter/unsubscribe?r=${r}`)
}

export default async function Unsubscribe({searchParams}: {searchParams: Promise<{t?: string; r?: string}>}) {
  const sp = await searchParams
  const t = sp.t && tokenRe.test(sp.t) ? sp.t : ''
  const state = sp.r === 'unsubscribed' || sp.r === 'already' ? 'done' : sp.r === 'invalid' || (!t && !sp.r) ? 'invalid' : 'ask'
  return (
    <section className={`${wrap} pb-20 pt-14 sm:pt-20`}>
      <div className="max-w-[560px]">
        {state === 'done' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">You are unsubscribed</h1>
          <p className="mb-6 text-mute">You will not get any more newsletter emails. Receipts for your orders are not affected. Changed your mind? You can sign up again at the bottom of any page.</p>
          <Link href="/" className={btnPrimary}>Go to the home page</Link></>)}
        {state === 'invalid' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">This link is not valid</h1>
          <p className="mb-6 text-mute">If you still get emails you do not want, <Link href="/contact" className="font-semibold underline">contact us</Link> and we will remove you.</p>
          <Link href="/" className={btnPrimary}>Go to the home page</Link></>)}
        {state === 'ask' && (<><h1 className="mb-3 font-heading text-[clamp(30px,5vw,42px)] font-bold leading-[1.05]">Unsubscribe</h1>
          <p className="mb-6 text-mute">Press the button to stop receiving newsletter emails. Receipts for your orders will still be sent.</p>
          <form action={unsubscribe}><input type="hidden" name="t" value={t} /><button className={btnPrimary}>Unsubscribe</button></form></>)}
      </div>
    </section>
  )
}
