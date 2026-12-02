'use client'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {Fragment, useEffect, useRef, useState} from 'react'
import gsap from 'gsap'
import {useGSAP} from '@gsap/react'
import {SignedIn, SignedOut, UserButton} from '@clerk/nextjs'
import {BookOpen, ChevronDown, Info, LayoutGrid, LogIn, Menu, Package, ShoppingCart, Store, X} from 'lucide-react'
import {useCart} from '@/store/cart'
import Logo from '@/components/Logo'

gsap.registerPlugin(useGSAP)
const links = [
  {href: '/guides', label: 'Shop', Icon: Store},
  {href: '/bundles', label: 'Bundles', Icon: Package},
  {href: '/about', label: 'About', Icon: Info},
]

type NavCategory = {title: string; slug: string; count: number}

export default function Header({name, categories = []}: {name: string; categories?: NavCategory[]}) {
  const count = useCart((s) => s.lines.length)
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [mobileCatOpen, setMobileCatOpen] = useState(false)
  const catRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const cartRef = useRef<HTMLAnchorElement>(null)
  const menuRef = useRef<HTMLElement>(null)
  const prevCount = useRef<number | null>(null)
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => setMounted(true), [])
  useEffect(() => { setOpen(false); setCatOpen(false); setMobileCatOpen(false) }, [pathname])
  useEffect(() => {
    if (!catOpen) return
    const onDown = (e: MouseEvent) => { if (!catRef.current?.contains(e.target as Node)) setCatOpen(false) }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCatOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [catOpen])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const n = mounted ? count : 0
  // Cart button pops when something is added.
  useEffect(() => {
    if (!mounted) return
    if (prevCount.current !== null && count > prevCount.current && cartRef.current && !reduced()) {
      gsap.fromTo(cartRef.current, {scale: 1.12}, {scale: 1, duration: 0.5, ease: 'back.out(3)'})
    }
    prevCount.current = count
  }, [count, mounted])
  // Mobile menu slides in with a short stagger.
  useGSAP(() => {
    if (!open || !menuRef.current || reduced()) return
    gsap.fromTo(menuRef.current, {autoAlpha: 0, y: -8}, {autoAlpha: 1, y: 0, duration: 0.25, ease: 'power2.out'})
    gsap.fromTo(menuRef.current.querySelectorAll('li'), {autoAlpha: 0, x: -10}, {autoAlpha: 1, x: 0, duration: 0.3, stagger: 0.05, delay: 0.05, ease: 'power2.out'})
  }, {dependencies: [open]})
  const current = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))
  const link = 'no-underline transition-colors hover:text-accent'

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-4 py-[18px] sm:gap-4 sm:px-8">
        <Link href="/" className="inline-flex min-w-0 shrink items-center gap-2 font-heading text-[18px] font-bold no-underline sm:gap-2.5 sm:text-[22px]"><Logo size={34} /><span className="truncate">{name}</span></Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-7">
          <nav className="hidden items-center gap-7 font-medium lg:flex" aria-label="Main">
            {links.map(({href, label}, i) => (
              <Fragment key={href}>
                <Link
                  href={href}
                  className={`${link}${current(href) ? ' text-accent' : ''}`}
                  aria-current={current(href) ? 'page' : undefined}
                >
                  {label}
                </Link>
                {i === 0 && categories.length > 1 && (
                  <div ref={catRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={catOpen}
                      aria-controls="category-menu"
                      onClick={() => setCatOpen((v) => !v)}
                      className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-medium text-ink transition-colors hover:text-accent"
                    >
                      Categories <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${catOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {catOpen && (
                      <div id="category-menu" className="absolute left-1/2 top-full z-50 mt-5 w-[280px] -translate-x-1/2 rounded-xl border border-line bg-white p-2 shadow-xl">
                        {categories.map((c) => (
                          <Link key={c.slug} href={`/guides?category=${c.slug}`} onClick={() => setCatOpen(false)} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium no-underline hover:bg-card hover:text-ink">
                            <span>{c.title}</span><span className="text-sm font-normal text-mute">{c.count}</span>
                          </Link>
                        ))}
                        <div className="my-1 border-t border-line" />
                        <Link href="/guides" onClick={() => setCatOpen(false)} className="block rounded-lg px-3 py-2.5 text-[15px] font-semibold no-underline hover:bg-card hover:text-ink">All guides</Link>
                      </div>
                    )}
                  </div>
                )}
              </Fragment>
            ))}
            {mounted && (
              <>
                <SignedIn><Link href="/library" className={`${link}${current('/library') ? ' text-accent' : ''}`} aria-current={current('/library') ? 'page' : undefined}>My library</Link></SignedIn>
                <SignedOut><Link href="/sign-in" className={`${link}${current('/sign-in') ? ' text-accent' : ''}`} aria-current={current('/sign-in') ? 'page' : undefined}>Log in</Link></SignedOut>
              </>
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {mounted && <SignedIn><UserButton userProfileMode="navigation" userProfileUrl="/account" /></SignedIn>}
            <Link
              ref={cartRef}
              href="/cart"
              aria-label={`Cart, ${n} ${n === 1 ? 'item' : 'items'}`}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-3 py-2.5 font-semibold text-white no-underline transition hover:text-white hover:brightness-110 sm:px-[18px]"
            >
              <ShoppingCart size={18} aria-hidden="true" />
              <span className="hidden sm:inline">Cart ({n})</span>
              <span aria-hidden="true" className="min-w-5 rounded-full bg-white px-1.5 text-center text-xs font-bold leading-5 text-accent sm:hidden">{n}</span>
            </Link>
            <button
              type="button"
              className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-white text-ink lg:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <nav id="mobile-menu" ref={menuRef} className="absolute inset-x-0 top-full max-h-[calc(100dvh-80px)] overflow-y-auto overscroll-contain border-b border-line bg-white px-5 pb-3 pt-1 shadow-lg lg:hidden" aria-label="Mobile">
          <ul className="m-0 flex list-none flex-col p-0">
            {links.map(({href, label, Icon}, i) => (
              <Fragment key={href}>
                <li className="border-b border-line last:border-0">
                  <Link
                    href={href}
                    className={`flex w-full items-center gap-3 py-3 font-medium no-underline transition-colors hover:text-accent${current(href) ? ' text-accent' : ''}`}
                    aria-current={current(href) ? 'page' : undefined}
                  >
                    <Icon size={18} aria-hidden="true" />{label}
                  </Link>
                </li>
                {i === 0 && categories.length > 1 && (
                  <li className="border-b border-line">
                    <button
                      type="button"
                      aria-expanded={mobileCatOpen}
                      aria-controls="mobile-category-menu"
                      onClick={() => setMobileCatOpen((v) => !v)}
                      className="flex w-full items-center gap-3 border-0 bg-transparent px-0 py-3 text-left font-medium transition-colors hover:text-accent"
                    >
                      <LayoutGrid size={18} aria-hidden="true" />
                      <span>Categories</span>
                      <ChevronDown size={16} aria-hidden="true" className={`ml-auto transition-transform ${mobileCatOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {mobileCatOpen && (
                      <ul id="mobile-category-menu" className="m-0 flex list-none flex-col p-0 pl-[30px]">
                        {categories.map((c) => (
                          <li key={c.slug}>
                            <Link href={`/guides?category=${c.slug}`} className="flex items-center justify-between py-2.5 font-medium no-underline hover:text-accent"><span>{c.title}</span><span className="text-sm font-normal text-mute">{c.count}</span></Link>
                          </li>
                        ))}
                        <li>
                          <Link href="/guides" className="flex items-center py-2.5 font-semibold no-underline hover:text-accent">All guides</Link>
                        </li>
                      </ul>
                    )}
                  </li>
                )}
              </Fragment>
            ))}
            <SignedIn>
              <li className="border-t border-line">
                <Link href="/library" className={`flex w-full items-center gap-3 py-3 font-medium no-underline transition-colors hover:text-accent${current('/library') ? ' text-accent' : ''}`} aria-current={current('/library') ? 'page' : undefined}><BookOpen size={18} aria-hidden="true" />My library</Link>
              </li>
            </SignedIn>
            <SignedOut>
              <li className="border-t border-line">
                <Link href="/sign-in" className="flex w-full items-center gap-3 py-3 font-medium no-underline"><LogIn size={18} aria-hidden="true" />Log in</Link>
              </li>
            </SignedOut>
          </ul>
        </nav>
      )}
    </header>
  )
}
