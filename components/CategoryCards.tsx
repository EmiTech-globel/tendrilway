import Link from 'next/link'
import {ChevronRight} from 'lucide-react'
import Cover from './Cover'
import Reveal from './Reveal'
import type {Cat} from '@/lib/queries'

// "Browse by category": one card per niche with a small collage of its covers.
export default function CategoryCards({categories}: {categories: Cat[]}) {
  return (
    <Reveal className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-5">
      {categories.map((c) => (
        <Link
          key={c.slug}
          href={`/guides?category=${c.slug}`}
          className="group flex flex-col gap-4 rounded-[14px] bg-card p-5 no-underline transition duration-200 hover:-translate-y-0.5 hover:text-ink hover:shadow-md"
        >
          <div className="flex min-h-[88px] items-end -space-x-5 pl-1">
            {(c.covers ?? []).slice(0, 3).map((cv, i) => (
              <Cover key={i} size="chip" title={cv.title} color={cv.coverColor} image={cv.coverUrl} className="shadow-md ring-2 ring-card" />
            ))}
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-[20px] font-bold leading-tight">{c.title}</h3>
              <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-accent transition-transform group-hover:translate-x-1" />
            </div>
            <div className="text-sm text-mute">{c.count} {c.count === 1 ? 'guide' : 'guides'}</div>
            {c.description && <p className="mt-2 line-clamp-2 text-sm text-body">{c.description}</p>}
          </div>
        </Link>
      ))}
    </Reveal>
  )
}
