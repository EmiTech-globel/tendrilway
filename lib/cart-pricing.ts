import 'server-only'
import {z} from 'zod'
import {q} from '@/lib/sanity'
import type {PricedLine} from '@/lib/discount-rules'

export const cartItems = z.array(z.object({type: z.enum(['product', 'bundle']), slug: z.string().regex(/^[a-z0-9-]{1,80}$/)})).min(1).max(20)
export type CartItems = z.infer<typeof cartItems>

type Row = {title: string; slug: string; price: number}
type BundleRow = {title: string; slug: string; price: number; items: (Row & {active?: boolean} | null)[] | null}

export type PricedCart =
  | {ok: true; grant: Map<string, string>; lines: PricedLine[]; subtotalKobo: number}
  | {ok: false; error: 'item_unavailable' | 'bad_total'}

// Prices come from Sanity on the server. Anything the browser sends about price is ignored.
// Shared by the checkout and the cart's discount preview so both always agree on the subtotal.
export async function priceCart(items: CartItems): Promise<PricedCart> {
  const pick = (t: string) => [...new Set(items.filter((i) => i.type === t).map((i) => i.slug))]
  const [pSlugs, bSlugs] = [pick('product'), pick('bundle')]
  const [products, bundles] = await Promise.all([
    q<Row[]>(`*[_type=="product"&&active==true&&slug.current in $s]{title,price,"slug":slug.current}`, {s: pSlugs}),
    q<BundleRow[]>(`*[_type=="bundle"&&active==true&&slug.current in $s]{title,price,"slug":slug.current,"items":products[]->{title,price,active,"slug":slug.current}}`, {s: bSlugs}),
  ])
  if (products.length !== pSlugs.length || bundles.length !== bSlugs.length) return {ok: false, error: 'item_unavailable'}

  const grant = new Map<string, string>()
  products.forEach((p) => grant.set(p.slug, p.title))
  // Resolve each bundle's guides first, then drop inactive or deleted ones.
  const liveItems = (b: BundleRow) => (b.items ?? []).filter((p): p is Row & {active?: boolean} => !!p && p.active === true)
  if (bundles.some((b) => liveItems(b).length === 0)) return {ok: false, error: 'item_unavailable'}
  bundles.forEach((b) => liveItems(b).forEach((p) => grant.set(p.slug, p.title)))
  if (!grant.size) return {ok: false, error: 'item_unavailable'}

  const lines: PricedLine[] = [
    ...products.map((p) => ({type: 'product' as const, slug: p.slug, kobo: Math.round(p.price * 100)})),
    ...bundles.map((b) => ({type: 'bundle' as const, slug: b.slug, kobo: Math.round(b.price * 100)})),
  ]
  const subtotalKobo = lines.reduce((n, l) => n + l.kobo, 0)
  if (!subtotalKobo) return {ok: false, error: 'bad_total'}
  return {ok: true, grant, lines, subtotalKobo}
}
