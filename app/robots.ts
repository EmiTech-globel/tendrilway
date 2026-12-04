import type {MetadataRoute} from 'next'
import {siteUrl} from '@/lib/site'

// Keep private and transactional pages out of search results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account', '/library', '/cart', '/checkout', '/studio', '/sign-in', '/sign-up', '/newsletter/']}],
    sitemap: `${siteUrl()}/sitemap.xml`,
  }
}
