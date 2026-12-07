import {Suspense} from 'react'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {PortableText} from 'next-sanity'
import {q} from '@/lib/sanity'
import {productQ, productsQ, settingsQ, naira, type ProdFull, type Prod, type Settings} from '@/lib/queries'
import {ratingSummary, ratingsBySlug} from '@/lib/reviews'
import Cover from '@/components/Cover'
import AddToCart from '@/components/AddToCart'
import ProductCard from '@/components/ProductCard'
import HeroIntro from '@/components/HeroIntro'
import Reveal from '@/components/Reveal'
import Reviews from '@/components/Reviews'
import Stars from '@/components/Stars'
import {bodyComponents} from '@/components/prose'
import {wrap} from '@/lib/ui'
import {siteUrl} from '@/lib/site'

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const p = await q<ProdFull | null>(productQ, {slug: (await params).slug})
  if (!p) return {}
  return {
    title: p.title,
    description: p.summary,
    alternates: {canonical: `/guides/${p.slug}`},
    openGraph: {title: p.title, description: p.summary, type: 'website', images: p.coverUrl ? [{url: p.coverUrl, alt: p.title}] : undefined},
    twitter: {card: 'summary_large_image', title: p.title, description: p.summary, images: p.coverUrl ? [p.coverUrl] : undefined},
  }
}

export default async function Guide({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params
  const [p, all, rating, ratings, settings] = await Promise.all([
    q<ProdFull | null>(productQ, {slug}),
    q<Prod[]>(productsQ),
    ratingSummary(slug).catch(() => ({avg: 0, count: 0})),
    ratingsBySlug().catch(() => ({} as Record<string, {avg: number; count: number}>)),
    q<Settings>(settingsQ).catch(() => null),
  ])
  if (!p) notFound()
  const related = all.filter((x) => x.slug !== slug)
  const sameCategory = related.filter((x) => x.category && x.category === p.category)
  const more = [...sameCategory, ...related.filter((x) => !sameCategory.includes(x))].slice(0, 3)
  const facts = [`PDF${p.pages ? `, ${p.pages} pages` : ''}${p.fileSizeMb ? `, ${p.fileSizeMb} MB` : ''}`, 'Instant download', 'Works on any device', 'Free updates']
  // Product and rating markup for search engines. Ratings only appear when real, approved reviews exist.
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', '@id': `${siteUrl()}/guides/${p.slug}#product`, name: p.title, description: p.summary, image: p.coverUrl, sku: p.slug, url: `${siteUrl()}/guides/${p.slug}`,
    ...(p.category ? {category: p.category} : {}),
    ...(settings?.name ? {brand: {'@type': 'Brand', name: settings.name}} : {}),
    ...(p.author ? {author: {'@type': 'Person', name: p.author}} : {}),
    offers: {'@type': 'Offer', price: p.price.toFixed(2), priceCurrency: 'NGN', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', url: `${siteUrl()}/guides/${p.slug}`, seller: {'@id': `${siteUrl()}/#organization`}},
    ...(rating.count > 0 ? {aggregateRating: {'@type': 'AggregateRating', ratingValue: rating.avg.toFixed(1), reviewCount: rating.count}} : {}),
  }
  // Breadcrumb trail for search results. It mirrors the visible breadcrumb on the page.
  const site = siteUrl()
  const crumbs = [
    {name: 'Home', url: site},
    {name: 'Shop', url: `${site}/guides`},
    ...(p.category && p.categorySlug ? [{name: p.category, url: `${site}/guides?category=${encodeURIComponent(p.categorySlug)}`}] : []),
    {name: p.title, url: `${site}/guides/${p.slug}`},
  ]
  const breadcrumbLd = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({'@type': 'ListItem', position: i + 1, name: c.name, item: c.url}))}
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(jsonLd).replace(/</g, '\\u003c')}} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c')}} />
      <nav aria-label="Breadcrumb" className={`${wrap} pb-2 pt-7 text-sm text-mute`}>
        <Link href="/guides" className="text-mute underline">Shop</Link>
        {p.category && <> / <Link href={p.categorySlug ? `/guides?category=${p.categorySlug}` : '/guides'} className="text-mute underline">{p.category}</Link></>} / {p.title}
      </nav>

      <section className={`${wrap} flex flex-wrap gap-x-14 gap-y-10 pb-14 pt-6`}>
        <HeroIntro className="flex min-w-0 flex-[1_1_380px] flex-col items-center gap-4">
          <div data-intro className="flex w-full min-w-0 justify-center">
            <Cover size="lg" title={p.title} color={p.coverColor} image={p.coverUrl} priority className="shadow-[0_40px_80px_rgba(107,99,201,0.26)]" />
          </div>
        </HeroIntro>
        <HeroIntro className="flex min-w-0 flex-[1_1_440px] flex-col gap-5">
          <div data-intro className="text-sm text-mute">{[p.category, p.version ? `Version ${p.version}` : null].filter(Boolean).join(' / ')}</div>
          <h1 data-intro className="font-heading text-[clamp(30px,5vw,44px)] font-bold leading-[1.08] tracking-[-0.02em]">{p.headline || p.title}</h1>
          <a data-intro href="#reviews" className="flex items-center gap-2 text-sm text-body no-underline">
            {rating.count > 0 ? (
              <>
                <Stars value={rating.avg} />
                <span>{rating.avg.toFixed(1)} ({rating.count} {rating.count === 1 ? 'review' : 'reviews'}) / Read reviews</span>
              </>
            ) : (
              <span className="underline">No reviews yet</span>
            )}
          </a>
          {p.summary && <p data-intro className="text-lg text-body">{p.summary}</p>}
          {p.author && <div data-intro className="text-sm text-mute">By {p.author}</div>}
          <div data-intro className="font-heading text-[40px] font-bold">{naira(p.price)}</div>
          <div data-intro className="flex flex-wrap gap-3.5">
            <AddToCart variant="md" line={{type: 'product', slug: p.slug, title: p.title, price: p.price, color: p.coverColor, image: p.coverUrl, meta: `PDF${p.pages ? `, ${p.pages} pages` : ''}`}} />
          </div>
          <div data-intro className="grid grid-cols-2 gap-2.5 border-t border-line pt-3 text-sm text-body">
            {facts.map((f) => <div key={f}>{f}</div>)}
          </div>
        </HeroIntro>
      </section>

      {(!!p.chapters?.length || !!p.faq?.length || !!p.body?.length) && (
        <section className={`${wrap} flex flex-wrap gap-12 pb-14 pt-4`}>
          <div className="flex-[2_1_460px]">
            {!!p.body?.length && (
              <div className="mb-10">
                <h2 className="mb-5 font-heading text-[30px] font-bold">About this guide</h2>
                <PortableText value={p.body} components={bodyComponents} />
              </div>
            )}
            {!!p.chapters?.length && (
              <>
                <h2 className="mb-5 font-heading text-[30px] font-bold">What is inside</h2>
                <Reveal className="rounded-[14px] bg-card px-5 py-2 sm:px-7" y={14}>
                  {p.chapters.map((c) => (
                    <div key={c.title} className="border-b border-line py-[18px] last:border-0">
                      <strong>{c.title}</strong>
                      {c.blurb && <div className="text-[15px] text-mute">{c.blurb}</div>}
                    </div>
                  ))}
                </Reveal>
              </>
            )}
          </div>
          {!!p.faq?.length && (
            <div className="flex-[1_1_300px]">
              <h2 className="mb-5 font-heading text-[30px] font-bold">Questions</h2>
              <Reveal y={14}>
                {p.faq.map((f) => (
                  <div key={f.q} className="border-t border-line py-4 last:border-b">
                    <strong>{f.q}</strong>
                    <div className="text-[15px] text-body">{f.a}</div>
                  </div>
                ))}
              </Reveal>
            </div>
          )}
        </section>
      )}

      <section className={`${wrap} pb-14 pt-4`}>
        <Suspense fallback={null}><Reviews slug={slug} /></Suspense>
      </section>

      {!!more.length && (
        <section className={`${wrap} pb-6 pt-2`}>
          <h2 className="mb-6 font-heading text-[30px] font-bold">You may also like</h2>
          <Reveal className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-6">
            {more.map((x) => <ProductCard key={x._id} p={x} rating={ratings[x.slug]} />)}
          </Reveal>
        </section>
      )}
    </>
  )
}
