import type {MetadataRoute} from 'next'
import {getPublicEntries} from '@/lib/public-urls'
import {siteUrl} from '@/lib/site'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl()
  return (await getPublicEntries()).map((e) => ({url: `${base}${e.path}`, ...(e.lastModified ? {lastModified: e.lastModified} : {}), changeFrequency: e.changeFrequency, priority: e.priority}))
}
