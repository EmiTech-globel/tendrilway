// Pure money splitting used when an order is created, so each guide knows what it earned. Everything is whole kobo and always adds back up exactly.
export type Part = {lineType: 'product' | 'bundle'; lineSlug: string; itemSlug: string; kobo: number}

// Splits `total` in proportion to `weights` (largest remainder, so the pieces add up to exactly `total`). Equal split if every weight is 0.
export function splitProportional(total: number, weights: number[]): number[] {
  const n = weights.length
  if (n === 0 || total <= 0) return weights.map(() => 0)
  const w = weights.map((x) => BigInt(Math.max(0, Math.round(x))))
  const sum = w.reduce((a, b) => a + b, 0n)
  const T = BigInt(Math.round(total))
  const base = sum === 0n ? weights.map(() => T / BigInt(n)) : w.map((x) => (T * x) / sum)
  const rems = sum === 0n ? weights.map(() => T % BigInt(n)) : w.map((x) => (T * x) % sum)
  let left = T - base.reduce((a, b) => a + b, 0n)
  const order = rems.map((r, i) => [r, i] as const).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] > b[0] ? -1 : 1))
  const out = base.map((x) => x)
  for (const [, i] of order) { if (left <= 0n) break; out[i] += 1n; left -= 1n }
  return out.map(Number)
}

// What each guide earned in one order. A bundle's price is split between its guides by list price. The discount comes off the eligible parts only.
export function allocateItems(parts: Part[], discountKobo: number, eligible: (p: Part) => boolean): Map<string, {gross: number; net: number}> {
  const idx = parts.map((p, i) => [p, i] as const).filter(([p]) => eligible(p)).map(([, i]) => i)
  const shares = splitProportional(discountKobo, idx.map((i) => parts[i].kobo))
  const off = new Map<number, number>(idx.map((i, k) => [i, shares[k]]))
  const out = new Map<string, {gross: number; net: number}>()
  parts.forEach((p, i) => {
    const cur = out.get(p.itemSlug) ?? {gross: 0, net: 0}
    cur.gross += p.kobo
    cur.net += p.kobo - (off.get(i) ?? 0)
    out.set(p.itemSlug, cur)
  })
  return out
}
