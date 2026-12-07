import Link from 'next/link'
import {eyebrow, wrap} from '@/lib/ui'

export const legalNav = [['Terms of service', 'terms'], ['Refund policy', 'refunds'], ['Privacy policy', 'privacy'], ['Cookie policy', 'cookies'], ['Contact support', 'contact']]

// The layout every legal page shares: title, last-updated date, a side menu to the other legal pages, and the text in a card.
export default function LegalLayout({slug, title, updated, children}: {slug: string; title: string; updated: string; children: React.ReactNode}) {
  return (
    <>
      <section className={`${wrap} pb-6 pt-10 sm:pt-14`}>
        <div className={`${eyebrow} mb-3`}>Legal</div>
        <h1 className="mb-2 font-heading text-[clamp(32px,5vw,46px)] font-bold tracking-[-0.025em]">{title}</h1>
        <div className="text-[15px] text-mute">Last updated: {updated}</div>
      </section>
      <section className={`${wrap} flex flex-wrap items-start gap-10 pb-14 pt-4`}>
        <nav aria-label="Legal" className="flex flex-[1_1_220px] flex-col gap-1">
          {legalNav.map(([label, href]) => (
            <Link key={href} href={`/${href}`} aria-current={slug === href ? 'page' : undefined} className={`rounded-lg px-4 py-3 no-underline ${slug === href ? 'bg-card font-semibold' : 'font-medium'}`}>{label}</Link>
          ))}
        </nav>
        <div className="flex-[3_1_520px] rounded-[14px] bg-card px-5 py-3 sm:px-9">{children}</div>
      </section>
    </>
  )
}
