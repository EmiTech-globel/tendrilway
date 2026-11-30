import Link from 'next/link'
import {btnPrimary, wrap} from '@/lib/ui'

export default function NotFoundView() {
  return (
    <div className={`${wrap} flex flex-col items-start gap-5 py-20 sm:py-28`}>
      <div className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Error 404</div>
      <h1 className="font-heading text-[clamp(34px,6vw,56px)] font-bold leading-[1.05] tracking-[-0.025em]">We could not find that page</h1>
      <p className="max-w-[520px] text-[19px] text-body">The link may be old or mistyped. You can head back to the shop and pick up from there.</p>
      <div className="flex flex-wrap gap-4">
        <Link href="/guides" className={btnPrimary}>Browse all guides</Link>
        <Link href="/" className="px-2 py-[15px] font-semibold">Go to the home page</Link>
      </div>
    </div>
  )
}
