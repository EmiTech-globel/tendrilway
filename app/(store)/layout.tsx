import type {Metadata} from 'next'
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

export async function generateMetadata(): Promise<Metadata> {
  const s = await q<Settings>(settingsQ)
  const name = s?.name ?? 'Guide store'
  return {
    metadataBase: new URL(siteUrl()),
    title: {default: name, template: `%s | ${name}`},
    description: s?.heroSubtitle ?? s?.tagline,
    openGraph: {siteName: name, type: 'website'},
    twitter: {card: 'summary_large_image'},
  }
}

const footerLinks = [['Terms', '/terms'], ['Refunds', '/refunds'], ['Privacy', '/privacy'], ['Contact', '/contact']]

export default async function SiteLayout({children}: {children: React.ReactNode}) {
  const [s, cats] = await Promise.all([q<Settings>(settingsQ), getCategories()])
  const navCategories = cats.map(({title, slug, count}) => ({title, slug, count}))
  return (
    <ClerkProvider appearance={clerkAppearance} localization={clerkLocalization}>
      <noscript><style>{'[data-intro],[data-reveal]>*{opacity:1!important}'}</style></noscript>
      <div className="store flex min-h-screen flex-col">
        <Header name={s?.name ?? 'Guide store'} categories={navCategories} />
        <main className="flex-1">{children}</main>
        <footer className={`${wrap} flex flex-wrap justify-between gap-4 pb-10 pt-14 text-sm text-mute`}>
          <div className="flex items-center gap-2.5"><Logo size={24} /><span>{s?.footerNote ?? s?.name}</span></div>
          <div className="flex gap-6">
            {footerLinks.map(([label, href]) => <Link key={href} href={href} className="text-mute underline hover:text-accent">{label}</Link>)}
          </div>
        </footer>
        <ScrollToTop />
      </div>
    </ClerkProvider>
  )
}
