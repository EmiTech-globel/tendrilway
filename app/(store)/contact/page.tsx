import {Clock, Mail, MessageCircle} from 'lucide-react'
import {q} from '@/lib/sanity'
import {settingsQ, type Settings} from '@/lib/queries'
import ContactForm from '@/components/ContactForm'
import {eyebrow, wrap} from '@/lib/ui'

export const metadata = {
  title: 'Contact',
  description: 'Questions about a guide, your order or a download? Send us a message and we will reply by email.',
  alternates: {canonical: '/contact'},
}
export const revalidate = 60

export default async function Contact() {
  const s = await q<Settings>(settingsQ)
  const whatsapp = s?.whatsapp?.replace(/\D/g, '')
  const row = 'flex items-start gap-3'
  return (
    <>
      <section className={`${wrap} pb-6 pt-10 sm:pt-16`}>
        <div className={`${eyebrow} mb-3`}>Contact</div>
        <h1 className="mb-3 font-heading text-[clamp(34px,5vw,52px)] font-bold leading-[1.05] tracking-[-0.025em]">How can we help?</h1>
        <p className="max-w-[560px] text-[19px] text-body">Questions about an order, a download or a refund? Send us a message and a real person will reply.</p>
      </section>
      <section className={`${wrap} flex flex-wrap items-start gap-8 pb-[72px] pt-6`}>
        <aside className="flex flex-[1_1_280px] flex-col gap-5 rounded-[20px] bg-accent p-7 text-white sm:p-9">
          <h2 className="font-heading text-[24px] font-bold">Other ways to reach us</h2>
          <div className={row}><Clock size={20} aria-hidden="true" className="mt-0.5 shrink-0" /><div>We reply within 24 hours on working days.</div></div>
          {s?.supportEmail && <div className={row}><Mail size={20} aria-hidden="true" className="mt-0.5 shrink-0" /><a href={`mailto:${s.supportEmail}`} className="break-all text-white underline hover:text-white">{s.supportEmail}</a></div>}
          {whatsapp && <div className={row}><MessageCircle size={20} aria-hidden="true" className="mt-0.5 shrink-0" /><a href={`https://wa.me/${whatsapp}`} className="text-white underline hover:text-white">Message us on WhatsApp</a></div>}
          <p className="text-sm text-accent-soft">For a refund, include your order number. You can find it in Account, under Orders.</p>
        </aside>
        <div className="min-w-0 flex-[2_1_420px]"><ContactForm /></div>
      </section>
    </>
  )
}
