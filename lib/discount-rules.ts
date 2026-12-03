// Pure rules for discount codes, shared by the checkout, the cart preview and the admin form. No server-only imports here so it is easy to test.
export const codeRe = /^[A-Z0-9_-]{3,32}$/
export const normalizeCode = (s: string) => s.trim().toUpperCase()

export type DiscountRule = {kind: 'percent' | 'fixed'; value: number | string; product_slugs: string[] | null}
export type PricedLine = {type: 'product' | 'bundle'; slug: string; kobo: number}

// Money is always whole kobo. A code limited to certain guides only discounts those guide lines (bundles are left at full price).
export const lineEligible = (d: {product_slugs: string[] | null}, l: {type: 'product' | 'bundle'; slug: string}) =>
  d.product_slugs ? l.type === 'product' && d.product_slugs.includes(l.slug) : true

export function discountAmount(d: DiscountRule, lines: PricedLine[]): number {
  const eligible = lines.filter((l) => lineEligible(d, l)).reduce((n, l) => n + l.kobo, 0)
  if (eligible <= 0) return 0
  const raw = d.kind === 'percent' ? Math.round((eligible * Number(d.value)) / 100) : Number(d.value)
  return Math.max(0, Math.min(raw, eligible))
}

export const failureMessages: Record<string, string> = {
  discount_invalid: 'That code is not valid.',
  discount_expired: 'That code has expired.',
  discount_not_started: 'That code is not active yet.',
  discount_used_up: 'That code has reached its usage limit.',
  discount_already_used: 'You have already used that code.',
  discount_not_applicable: 'That code does not apply to the guides in your cart.',
}
