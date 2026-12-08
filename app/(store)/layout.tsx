import type {Metadata, Viewport} from 'next'
import Link from 'next/link'
import {ClerkProvider} from '@clerk/nextjs'
import Header from '@/components/Header'
import {clerkAppearance, clerkLocalization} from '@/lib/clerk-theme'
import ScrollToTop from '@/components/ScrollToTop'
import {q} from '@/lib/sanity'
import {settingsQ, type Settings} from '@/lib/queries'
import {getCategories} from '@/lib/categories'
import Logo from '@/components/Logo'
import {wrap} from '@/lib/ui'
import {siteUrl} from '@/lib/site'
import CookieConsent, {CookieSettingsButton} from '@/components/CookieConsent'
import {analyticsId} from '@/lib/analytics'
import NewsletterForm from '@/components/NewsletterForm'

export const viewport: Viewport = {themeColor: '#6B63C9'}

export async function generateMetadata(): Promise<Metadata> {
  const s = await q<Settings>(settingsQ)
  const name = s?.name ?? 'Guide store'
  return {
    metadataBase: new URL(siteUrl()),
    title: {default: name, template: `%s | ${name}`},
    description: s?.heroSubtitle ?? s?.tagline,
    openGraph: {siteName: name, type: 'website', images: [{url: '/opengraph-image.png', width: 1200, height: 630, alt: name}]},
    twitter: {card: 'summary_large_image', images: ['/twitter-image.png']},
    // Optional: paste the verification codes from Google Search Console and Bing Webmaster Tools into these environment variables.
    ...(process.env.GOOGLE_SITE_VERIFICATION || process.env.BING_SITE_VERIFICATION ? {verification: {
      ...(process.env.GOOGLE_SITE_VERIFICATION ? {google: process.env.GOOGLE_SITE_VERIFICATION} : {}),
      ...(process.env.BING_SITE_VERIFICATION ? {other: {'msvalidate.01': process.env.BING_SITE_VERIFICATION}} : {}),
    }} : {}),
  }
}

const footerLinks = [['Terms', '/terms'], ['Refunds', '/refunds'], ['Privacy', '/privacy'], ['Cookies', '/cookies'], ['Contact', '/contact']]

export default async function SiteLayout({children}: {children: React.ReactNode}) {
  const [s, cats] = await Promise.all([q<Settings>(settingsQ), getCategories()])
  const navCategories = cats.map(({title, slug, count}) => ({title, slug, count}))
  const social = (s?.socialLinks ?? []).filter((l) => l.platform && /^https:\/\//.test(l.url))
  return (
    <ClerkProvider appearance={clerkAppearance} localization={clerkLocalization}>
      <noscript><style>{'[data-intro],[data-reveal]>*{opacity:1!important}'}</style></noscript>
      <div className="store flex min-h-screen flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-ink focus:shadow-lg">Skip to content</a>
        <Header name={s?.name ?? 'Guide store'} categories={navCategories} />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
        <footer className={`${wrap} pb-10 pt-14 text-sm text-mute`}>
          <div className="mb-10"><NewsletterForm /></div>
          <div className="flex flex-wrap justify-between gap-4">
            <div className="flex items-center gap-2.5"><Logo size={24} /><span>{s?.footerNote ?? s?.name}</span></div>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
              {footerLinks.map(([label, href]) => <Link key={href} href={href} className="text-mute underline hover:text-accent">{label}</Link>)}
            </nav>
          </div>
          {social.length > 0 && (
            <nav aria-label="Social media" className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="font-semibold text-ink">Follow us</span>
              {social.map((l) => <a key={l.url} href={l.url} target="_blank" rel="me noopener noreferrer" className="text-mute underline hover:text-accent">{l.platform}</a>)}
            </nav>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs">
            <span>&copy; {new Date().getFullYear()} {s?.name}</span>
            <CookieSettingsButton />
          </div>
        </footer>
        <ScrollToTop />
        <CookieConsent analyticsId={analyticsId()} />
      </div>
    </ClerkProvider>
  )
}
