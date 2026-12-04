'use client'
import {useEffect, useState} from 'react'
import Link from 'next/link'
import Script from 'next/script'

const KEY = 'tw-consent'
const OPEN = 'tw-cookie-settings'
type Consent = {analytics: boolean; at: number}

function read(): Consent | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return v && typeof v.analytics === 'boolean' ? v : null
  } catch { return null }
}

// Removes Google Analytics cookies when someone withdraws consent.
function clearAnalyticsCookies() {
  const host = location.hostname
  const parts = host.split('.')
  const domains = [host, `.${host}`, `.${parts.slice(-2).join('.')}`]
  document.cookie.split(';').map((c) => c.trim().split('=')[0]).filter((n) => n === '_ga' || n === '_gid' || n.startsWith('_ga_'))
    .forEach((n) => domains.forEach((d) => { document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${d}` }))
}

function GoogleAnalytics({id}: {id: string}) {
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${id}',{anonymize_ip:true})`}</Script>
    </>
  )
}

// A small card in the corner. It never covers the page, so visitors and search engines can read everything underneath it.
// Optional analytics only load after a visitor accepts them. Without an analytics ID the site sets essential storage only.
export default function CookieConsent({analyticsId}: {analyticsId?: string}) {
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [consent, setConsent] = useState<Consent | null>(null)

  useEffect(() => {
    const c = read()
    setConsent(c); setOpen(!c); setReady(true)
    const show = () => setOpen(true)
    window.addEventListener(OPEN, show)
    return () => window.removeEventListener(OPEN, show)
  }, [])

  function save(analytics: boolean) {
    const withdrawn = consent?.analytics === true && !analytics
    const next = {analytics, at: Date.now()}
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: the choice just lasts for this visit */ }
    setConsent(next); setOpen(false)
    if (withdrawn) { clearAnalyticsCookies(); location.reload() }
  }

  const btn = 'rounded-lg px-4 py-2 text-sm font-semibold transition'
  return (
    <>
      {ready && analyticsId && consent?.analytics && <GoogleAnalytics id={analyticsId} />}
      {ready && open && (
        <div role="region" aria-label="Cookie notice" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 rounded-[14px] border border-line bg-white p-5 text-sm text-body shadow-xl shadow-ink/10 sm:inset-x-auto sm:bottom-5 sm:left-5 sm:max-w-[420px]">
          <p className="m-0 mb-3.5">
            {analyticsId
              ? 'We use essential cookies to keep you signed in and your cart working. With your permission we also use analytics to see which pages help people most.'
              : 'We only use essential cookies and storage, to keep you signed in and your cart working. We do not use advertising or tracking cookies.'}{' '}
            <Link href="/cookies" className="font-semibold underline">Cookie policy</Link>
          </p>
          <div className="flex flex-wrap gap-2.5">
            {analyticsId ? (
              <>
                <button type="button" onClick={() => save(true)} className={`${btn} border-0 bg-accent text-white hover:brightness-110`}>Accept analytics</button>
                <button type="button" onClick={() => save(false)} className={`${btn} border border-field bg-white text-ink hover:bg-card`}>Essential only</button>
              </>
            ) : (
              <button type="button" onClick={() => save(false)} className={`${btn} border-0 bg-accent text-white hover:brightness-110`}>Got it</button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export function CookieSettingsButton() {
  return <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN))} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-mute underline hover:text-accent">Cookie settings</button>
}
