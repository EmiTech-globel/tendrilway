import type {MetadataRoute} from 'next'
import {q} from '@/lib/sanity'
import {siteUrl} from '@/lib/site'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl()
  const docs = await q<{_type: string; slug: string; _updatedAt: string}[]>(
    `*[(_type=="product"&&active==true)||_type=="page"]{_type,"slug":slug.current,_updatedAt}`,
  ).catch(() => [])
  return [
    {url: base, changeFrequency: 'weekly', priority: 1},
    {url: `${base}/guides`, changeFrequency: 'daily', priority: 0.9},
    {url: `${base}/bundles`, changeFrequency: 'weekly', priority: 0.7},
    {url: `${base}/contact`, changeFrequency: 'yearly', priority: 0.4},
    {url: `${base}/cookies`, changeFrequency: 'yearly', priority: 0.3},
    ...docs.filter((d) => d.slug).map((d) => d._type === 'product'
      ? {url: `${base}/guides/${d.slug}`, lastModified: d._updatedAt, changeFrequency: 'weekly' as const, priority: 0.8}
      : {url: `${base}/${d.slug}`, lastModified: d._updatedAt, changeFrequency: 'yearly' as const, priority: 0.3}),
  ]
}
