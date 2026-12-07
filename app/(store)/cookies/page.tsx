import type {Metadata} from 'next'
import Link from 'next/link'
import {q} from '@/lib/sanity'
import {settingsQ, type Settings} from '@/lib/queries'
import {analyticsId} from '@/lib/analytics'
import LegalLayout from '@/components/LegalLayout'

export const metadata: Metadata = {
  title: 'Cookie policy',
  description: 'The cookies and browser storage TendrilWay uses, what each one is for, and how to change your choice.',
  alternates: {canonical: '/cookies'},
}

export const revalidate = 3600

// Same look as the legal pages written in Sanity (numbered headings, divider lines), but kept in code because it lists what the site really sets.
const H = ({children}: {children: React.ReactNode}) => <h2 className="mb-2 border-t border-line pt-5.5 font-heading text-[21px] font-bold first:border-0">{children}</h2>
const P = ({children}: {children: React.ReactNode}) => <p className="pb-5.5 text-body first:pt-5.5">{children}</p>
const th = 'border-b border-line px-3 py-2 text-left font-semibold'
const td = 'border-b border-line px-3 py-2.5 align-top'

export default async function Cookies() {
  const s = await q<Settings>(settingsQ).catch(() => null)
  const ga = analyticsId()
  const name = s?.name ?? 'This site'
  return (
    <LegalLayout slug="cookies" title="Cookie policy" updated="4 December 2026">
      <H>1. What cookies are</H>
      <P>Cookies are small files a website stores in your browser. Browser storage (local storage) works in a similar way. {name} uses a few of each, listed below, so the shop works and you stay signed in.</P>

      <H>2. What we use</H>
      <div className="overflow-x-auto pb-5.5">
        <table className="w-full min-w-130 border-collapse text-sm">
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
      <P>Essential cookies and storage are needed for the shop to work, so they are always on. {ga ? 'Analytics is optional and stays off unless you accept it.' : 'We do not currently use analytics, advertising or tracking cookies.'}</P>

      <H>3. Payments</H>
      <P>When you pay, you are taken to Paystack&rsquo;s secure payment page. Paystack may set its own cookies there to process and secure your payment. Those are covered by Paystack&rsquo;s own policies, not this one.</P>

      <H>4. Your choices</H>
      <P>You can change your choice at any time with the <strong>Cookie settings</strong> link at the bottom of every page. You can also block or delete cookies in your browser settings, but sign-in and the cart will not work without the essential ones.</P>

      <H>5. Questions</H>
      <P>If you have a question about this policy, <Link href="/contact" className="font-semibold underline">contact us</Link>. See also our <Link href="/privacy" className="font-semibold underline">Privacy policy</Link>.</P>
    </LegalLayout>
  )
}
