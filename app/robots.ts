import type {MetadataRoute} from 'next'
import {siteUrl} from '@/lib/site'

// Admin, API, Studio and email-link pages are blocked from crawling. Cart, account, library, checkout and sign-in pages are NOT blocked here:
// they carry a noindex tag, and Google can only obey a noindex tag on a page it is allowed to open.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/studio', '/newsletter/']}],
    sitemap: `${siteUrl()}/sitemap.xml`,
  }
}
