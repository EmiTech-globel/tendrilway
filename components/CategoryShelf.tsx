import Link from 'next/link'
import {ChevronRight} from 'lucide-react'
import ProductCard from './ProductCard'
import Reveal from './Reveal'
import type {Cat, Prod} from '@/lib/queries'

type Ratings = Record<string, {avg: number; count: number}>

// A row of guides for one category with a "View all" link, used on the home page and the grouped /guides view.
export default function CategoryShelf({cat, guides, ratings, limit = 4}: {cat: Pick<Cat, 'title' | 'slug' | 'description'> & {count: number}; guides: Prod[]; ratings: Ratings; limit?: number}) {
  const href = cat.slug ? `/guides?category=${cat.slug}` : '/guides?view=all'
  return (
    <section id={cat.slug ? `cat-${cat.slug}` : undefined} className="scroll-mt-24">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-heading text-[26px] font-bold tracking-[-0.02em] sm:text-[30px]">{cat.title}</h2>
          {cat.description && <p className="mt-1 line-clamp-2 max-w-[620px] text-body">{cat.description}</p>}
        </div>
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap pb-1 font-semibold no-underline">
          View all {cat.count > limit ? cat.count : ''}<ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <Reveal className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-6">
        {guides.slice(0, limit).map((p) => <ProductCard key={p._id} p={p} rating={ratings[p.slug]} />)}
      </Reveal>
    </section>
  )
}
