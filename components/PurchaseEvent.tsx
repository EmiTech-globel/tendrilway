'use client'
import {useEffect} from 'react'

type Props = {reference: string; value: number; currency: string; items: {id: string; name: string}[]}
type Gtag = (...args: unknown[]) => void

// Reports the purchase to Google Analytics once per order, and only if the visitor accepted analytics in the cookie notice.
export default function PurchaseEvent({reference, value, currency, items}: Props) {
  useEffect(() => {
    const key = `tw-purchase-${reference}`
    try { if (sessionStorage.getItem(key)) return } catch { /* storage blocked: the worst case is a repeat event, which analytics de-duplicates by transaction id */ }
    let tries = 0
    const timer = window.setInterval(() => {
      tries++
      let allowed = false
      try { allowed = JSON.parse(localStorage.getItem('tw-consent') ?? 'null')?.analytics === true } catch { /* no consent recorded */ }
      if (!allowed || tries > 20) return window.clearInterval(timer)
      const gtag = (window as unknown as {gtag?: Gtag}).gtag
      if (typeof gtag !== 'function') return // analytics is still loading, try again shortly
      gtag('event', 'purchase', {transaction_id: reference, value, currency, items: items.map((i) => ({item_id: i.id, item_name: i.name}))})
      try { sessionStorage.setItem(key, '1') } catch { /* see above */ }
      window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [reference, value, currency, items])
  return null
}
