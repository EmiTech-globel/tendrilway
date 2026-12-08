import type {Metadata} from 'next'
import Link from 'next/link'
import {q} from '@/lib/sanity'
import {settingsQ, productsQ, bundlesQ, naira, type Settings, type Prod, type Bundle} from '@/lib/queries'
import ProductCard from '@/components/ProductCard'
import {getCategories} from '@/lib/categories'
import CategoryCards from '@/components/CategoryCards'
import {siteUrl} from '@/lib/site'
import Reveal from '@/components/Reveal'
import {ChevronRight} from 'lucide-react'
import {ratingsBySlug} from '@/lib/reviews'
import HeroScene from '@/components/HeroScene'
import HeroIntro from '@/components/HeroIntro'
import {btnPrimary, eyebrow, wrap} from '@/lib/ui'

const homeTitle = 'Practical PDF Guides to Solve Problems & Build Skills | Tendrilway'
const homeDescription = 'Explore practical PDF guides and digital books to solve everyday problems, learn useful skills, make informed decisions, and move forward with confidence.'

export const metadata: Metadata = {
  title: {absolute: homeTitle},
  description: homeDescription,
  alternates: {canonical: '/'},
  openGraph: {
    title: homeTitle,
    description: homeDescription,
    url: '/',
    type: 'website',
    images: [{url: '/opengraph-image.png', width: 1200, height: 630, alt: 'TendrilWay'}],
  },
  twitter: {
    card: 'summary_large_image',
    title: homeTitle,
    description: homeDescription,
    images: ['/twitter-image.png'],
  },
}

// Re-generated at most every 60 seconds, and instantly when the Sanity webhook fires.
export const revalidate = 30

export default async function Home() {
  const [s, products, bundles, cats] = await Promise.all([q<Settings>(settingsQ), q<Prod[]>(productsQ), q<Bundle[]>(bundlesQ), getCategories()])
  const ratings = await ratingsBySlug().catch(() => ({} as Record<string, {avg: number; count: number}>))
  const hero = products.find((p) => p.heroFeatured && p.coverUrl) ?? products.find((p) => p.coverUrl) ?? products[0]
  const feat = bundles.find((b) => b.featured)
  const categories = cats
  const multi = categories.length > 1
  const latest = products.slice(0, 8)
  const site = siteUrl()
  const sameAs = (s?.socialLinks ?? []).map((l) => l.url).filter((u) => /^https:\/\//.test(u))
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {'@type': 'WebSite', '@id': `${site}/#website`, name: s?.name, url: site, publisher: {'@id': `${site}/#organization`}, potentialAction: {'@type': 'SearchAction', target: `${site}/guides?q={search_term_string}`, 'query-input': 'required name=search_term_string'}},
      {'@type': 'Organization', '@id': `${site}/#organization`, name: s?.name, url: site, logo: `${site}/logo-mark-256.png`, ...(sameAs.length ? {sameAs} : {}), ...(s?.supportEmail ? {contactPoint: {'@type': 'ContactPoint', contactType: 'customer support', email: s.supportEmail}} : {})},
    ],
  }
  const worth = feat ? feat.items.reduce((n, p) => n + p.price, 0) : 0
  const save = feat && worth > feat.price ? Math.round((1 - feat.price / worth) * 100) : 0
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')}} />
      <section className={`${wrap} flex flex-wrap items-center gap-12 pb-14 pt-12 sm:pt-18`}>
        <HeroIntro className="flex min-w-0 flex-[1_1_480px] flex-col gap-5">
          <span data-intro className={eyebrow}>{s?.tagline}</span>
          <h1 data-intro className="font-heading text-[clamp(36px,5vw,56px)] font-bold leading-[1.05] tracking-tight">{s?.heroTitle}</h1>
          <p data-intro className="max-w-130 text-[19px] text-body">{s?.heroSubtitle}</p>
          <div data-intro className="flex flex-wrap items-center gap-4">
            <Link href="/guides" className={btnPrimary}>Browse all guides</Link>
            <Link href="/bundles" className="px-2 py-3.75 font-semibold">See bundles</Link>
          </div>
        </HeroIntro>
        <HeroScene title={hero?.title ?? s?.name ?? 'Your guide'} color={hero?.coverColor} image={hero?.coverUrl} />
      </section>

      {!!s?.trust?.length && (
        <div className="bg-accent text-white">
          <Reveal className={`${wrap} flex flex-wrap justify-between gap-x-10 gap-y-3 py-6 text-[15px]`} y={10}>
            {s.trust.map((t) => <div key={t}>{t}</div>)}
          </Reveal>
        </div>
      )}

      {multi && (
        <>
          <section id="categories" className={`${wrap} pb-2 pt-14 sm:pt-18`}>
            <div className="mb-8 flex items-end justify-between gap-4">
              <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] sm:text-[38px]">Browse by category</h2>
              <Link href="/guides" className="inline-flex items-center gap-1 whitespace-nowrap pb-1.5 font-semibold no-underline">
                All guides<ChevronRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <CategoryCards categories={categories} />
          </section>

          <section id="new" className={`${wrap} pb-2 pt-12`}>
            <div className="mb-5 flex items-end justify-between gap-4">
              <h2 className="font-heading text-[26px] font-bold tracking-[-0.02em] sm:text-[30px]">New arrivals</h2>
              <Link href="/guides?sort=new" className="inline-flex items-center gap-1 whitespace-nowrap pb-1 font-semibold no-underline">
                See all new<ChevronRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <Reveal className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-6">
              {[...products].sort((a, b) => (a._createdAt < b._createdAt ? 1 : -1)).slice(0, 4).map((p) => <ProductCard key={p._id} p={p} rating={ratings[p.slug]} />)}
            </Reveal>
          </section>
        </>
      )}

      <section id="guides" className={`${wrap} pb-6 ${multi ? 'pt-12' : 'pt-14 sm:pt-18'}`}>
        <div className={`flex items-end justify-between gap-4 ${multi ? 'mb-5' : 'mb-8'}`}>
          <h2 className={`font-heading font-bold tracking-[-0.02em] ${multi ? 'text-[26px] sm:text-[30px]' : 'text-[32px] sm:text-[38px]'}`}>All guides</h2>
          <Link href="/guides?view=all" className="inline-flex items-center gap-1 whitespace-nowrap pb-1.5 font-semibold no-underline">
            View all<ChevronRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <Reveal className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-6">
          {latest.map((p) => <ProductCard key={p._id} p={p} rating={ratings[p.slug]} />)}
        </Reveal>
        {products.length > latest.length && (
          <div className="mt-8 flex justify-center">
            <Link href="/guides?view=all" className={btnPrimary}>View all {products.length} guides</Link>
          </div>
        )}
      </section>

      {feat && (
        <section className={`${wrap} py-12`}>
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-[20px] bg-accent p-8 text-white sm:p-12">
            <div className="flex-[1_1_380px]">
              <h2 className="mb-2 font-heading text-[28px] font-bold leading-[1.1] sm:text-[34px]">{feat.title}</h2>
              <p className="text-[17px]">{feat.summary}{save > 0 && ` Save ${save}%.`}</p>
            </div>
            <Link href="/bundles" className="inline-flex items-center justify-center rounded-[10px] bg-white px-7 py-3.75 font-semibold text-ink no-underline transition hover:text-ink hover:brightness-95">
              Get the bundle for {naira(feat.price)}
            </Link>
          </div>
        </section>
      )}
    </>
  )
}
