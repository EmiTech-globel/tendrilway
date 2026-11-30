'use client'
import {useEffect} from 'react'
import Link from 'next/link'
import {btnPrimary, wrap} from '@/lib/ui'

export default function StoreError({error, reset}: {error: Error & {digest?: string}; reset: () => void}) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className={`${wrap} flex flex-col items-start gap-5 py-20 sm:py-28`}>
      <h1 className="font-heading text-[clamp(32px,5vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">Something went wrong</h1>
      <p className="max-w-[520px] text-[19px] text-body">An unexpected error stopped this page from loading. Please try again. If it keeps happening, tell us and quote the code below.</p>
      {error.digest && <p className="font-mono text-sm text-mute">Code: {error.digest}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => reset()} className={`${btnPrimary} border-0`}>Try again</button>
        <Link href="/contact" className="font-semibold underline">Contact us</Link>
      </div>
    </div>
  )
}
