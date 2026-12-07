import {q} from './sanity'
import {getCategories} from './categories'

export type PublicEntry = {path: string; lastModified?: string; changeFrequency: 'daily' | 'weekly' | 'yearly'; priority: number}

// Every page that should be found in search: used for the sitemap and for IndexNow, so the two always agree.
// Category pages are included because they are indexable landing pages ("/guides?category=..." has its own title and canonical link).
export async function getPublicEntries(): Promise<PublicEntry[]> {
  const [docs, cats] = await Promise.all([
    q<{_type: string; slug: string; _updatedAt: string}[]>(`*[(_type=="product"&&active==true)||_type=="page"]{_type,"slug":slug.current,_updatedAt}`).catch(() => []),
    getCategories().catch(() => []),
  ])
  const entries: PublicEntry[] = [
    {path: '', changeFrequency: 'weekly', priority: 1},
    {path: '/guides', changeFrequency: 'daily', priority: 0.9},
    {path: '/bundles', changeFrequency: 'weekly', priority: 0.7},
    {path: '/contact', changeFrequency: 'yearly', priority: 0.4},
    {path: '/cookies', changeFrequency: 'yearly', priority: 0.3},
    ...cats.map((c) => ({path: `/guides?category=${encodeURIComponent(c.slug)}`, changeFrequency: 'weekly' as const, priority: 0.7})),
    ...docs.filter((d) => d.slug).map((d): PublicEntry => d._type === 'product'
      ? {path: `/guides/${d.slug}`, lastModified: d._updatedAt, changeFrequency: 'weekly', priority: 0.8}
      : {path: `/${d.slug}`, lastModified: d._updatedAt, changeFrequency: 'yearly', priority: 0.3}),
  ]
  const seen = new Set<string>()
  return entries.filter((e) => (seen.has(e.path) ? false : (seen.add(e.path), true)))
}
