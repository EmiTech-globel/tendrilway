import {type NextRequest} from 'next/server'
import {parseBody} from 'next-sanity/webhook'
import {revalidateTag} from 'next/cache'
import {env} from '@/lib/env'
import {getPublicEntries} from '@/lib/public-urls'

const indexNowKey = 'fd5716155f424204b42558a03abe0c29'

// Sanity calls this when content changes, so edits go live without a redeploy.
// After revalidation, notify IndexNow about the site's current public URLs.
export async function POST(req: NextRequest) {
  const {isValidSignature} = await parseBody(req, env().SANITY_REVALIDATE_SECRET)
  if (!isValidSignature) return new Response('invalid signature', {status: 401})

  revalidateTag('sanity')

  const base = env().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
  let indexNowSubmitted = false

  try {
    const urls = (await getPublicEntries()).map((e) => `${base}${e.path}`)
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: {'Content-Type': 'application/json; charset=utf-8'},
      body: JSON.stringify({
        host: new URL(base).host,
        key: indexNowKey,
        keyLocation: `${base}/${indexNowKey}.txt`,
        urlList: [...new Set(urls)].slice(0, 10000),
      }),
    })
    indexNowSubmitted = response.ok
    if (!response.ok) console.error('IndexNow submission failed:', response.status)
  } catch (error) {
    console.error('IndexNow submission error:', error)
  }

  return Response.json({ok: true, indexNowSubmitted})
}
