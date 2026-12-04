import type {Metadata} from 'next'
import Link from 'next/link'
import {q} from '@/lib/sanity'
import {settingsQ, type Settings} from '@/lib/queries'
import {analyticsId} from '@/lib/analytics'
import {eyebrow, wrap} from '@/lib/ui'

export const metadata: Metadata = {
  title: 'Cookie policy',
  description: 'The cookies and browser storage TendrilWay uses, what each one is for, and how to change your choice.',
  alternates: {canonical: '/cookies'},
}

export const revalidate = 3600

const th = 'border-b border-line px-3 py-2 text-left font-semibold'
const td = 'border-b border-line px-3 py-2.5 align-top'

export default async function Cookies() {
  const s = await q<Settings>(settingsQ).catch(() => null)
  const ga = analyticsId()
  const name = s?.name ?? 'This site'
  return (
    <section className={`${wrap} pb-16 pt-10 sm:pt-16`}>
      <div className="max-w-[760px]">
        <div className={`${eyebrow} mb-3`}>Legal</div>
        <h1 className="mb-2 font-heading text-[clamp(34px,5vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">Cookie policy</h1>
        <p className="mb-8 text-sm text-mute">Last updated 4 December 2026</p>

        <div className="flex flex-col gap-5 text-body">
          <p>Cookies are small files a website stores in your browser. Browser storage (local storage) works in a similar way. {name} uses a few of each, listed below, so the shop works and you stay signed in.</p>

          <h2 className="mt-4 font-heading text-2xl font-bold text-ink">What we use</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead><tr><th className={th}>Name or provider</th><th className={th}>What it does</th><th className={th}>Type</th></tr></thead>
              <tbody>
                <tr><td className={td}>Sign-in cookies (Clerk)</td><td className={td}>Keep you signed in to your account and protect sign-in from abuse.</td><td className={td}>Essential</td></tr>
                <tr><td className={td}>Security check (Cloudflare)</td><td className={td}>Tells people and bots apart on sign-in and sign-up.</td><td className={td}>Essential</td></tr>
                <tr><td className={td}>store-cart (local storage)</td><td className={td}>Remembers the guides in your cart in your browser.</td><td className={td}>Essential</td></tr>
                <tr><td className={td}>tw-consent (local storage)</td><td className={td}>Remembers the cookie choice you made so we do not ask every visit.</td><td className={td}>Essential</td></tr>
                {ga && <tr><td className={td}>Google Analytics (_ga, _ga_*)</td><td className={td}>Counts visits and shows which pages are useful. Only set if you accept analytics.</td><td className={td}>Analytics (optional)</td></tr>}
              </tbody>
            </table>
          </div>
          <p>Essential cookies and storage are needed for the shop to work, so they are always on. {ga ? 'Analytics is optional and stays off unless you accept it.' : 'We do not currently use analytics, advertising or tracking cookies.'}</p>

          <h2 className="mt-4 font-heading text-2xl font-bold text-ink">Payments</h2>
          <p>When you pay, you are taken to Paystack&rsquo;s secure payment page. Paystack may set its own cookies there to process and secure your payment. Those are covered by Paystack&rsquo;s own policies, not this one.</p>

          <h2 className="mt-4 font-heading text-2xl font-bold text-ink">Your choices</h2>
          <p>You can change your choice at any time with the <strong>Cookie settings</strong> link in the footer of every page. You can also block or delete cookies in your browser settings, but sign-in and the cart will not work without the essential ones.</p>

          <h2 className="mt-4 font-heading text-2xl font-bold text-ink">Questions</h2>
          <p>If you have a question about this policy, <Link href="/contact" className="font-semibold underline">contact us</Link>. See also our <Link href="/privacy" className="font-semibold underline">Privacy policy</Link>.</p>
        </div>
      </div>
    </section>
  )
}
