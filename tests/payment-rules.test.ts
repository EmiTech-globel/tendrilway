import {describe, expect, it} from 'vitest'
import {amountMatches} from '@/lib/payment-rules'

const order = {amount_kobo: '750000', currency: 'NGN'}

describe('amountMatches', () => {
  it('accepts the exact amount', () => {
    expect(amountMatches(order, {amount: 750_000, requested_amount: 750_000, currency: 'NGN'})).toBe(true)
  })
  it('accepts a Paystack fee on top of the price when requested_amount is the price', () => {
    expect(amountMatches(order, {amount: 771_200, requested_amount: 750_000, currency: 'NGN'})).toBe(true)
  })
  it('allows one naira of rounding either way', () => {
    expect(amountMatches(order, {amount: 749_900, requested_amount: 749_900, currency: 'NGN'})).toBe(true)
    expect(amountMatches(order, {amount: 750_100, requested_amount: 750_100, currency: 'NGN'})).toBe(true)
  })
  it('rejects an underpayment', () => {
    expect(amountMatches(order, {amount: 700_000, requested_amount: 700_000, currency: 'NGN'})).toBe(false)
    expect(amountMatches(order, {amount: 749_000, requested_amount: 750_000, currency: 'NGN'})).toBe(false)
  })
  it('rejects a charge whose requested price is not this order (price tampering)', () => {
    expect(amountMatches(order, {amount: 100_000, requested_amount: 100_000, currency: 'NGN'})).toBe(false)
    expect(amountMatches(order, {amount: 900_000, requested_amount: 900_000, currency: 'NGN'})).toBe(false)
  })
  it('rejects the wrong currency', () => {
    expect(amountMatches(order, {amount: 750_000, requested_amount: 750_000, currency: 'USD'})).toBe(false)
  })
  it('without requested_amount, accepts a small fee but not a large surplus', () => {
    expect(amountMatches(order, {amount: 771_200, currency: 'NGN'})).toBe(true)
    expect(amountMatches(order, {amount: 750_000 + 30_000, currency: 'NGN'})).toBe(true)
    expect(amountMatches(order, {amount: 750_000 + 60_000, currency: 'NGN'})).toBe(false)
  })
  it('behaves exactly like the original inline check over many inputs', () => {
    const legacy = (o: {amount_kobo: number | string; currency: string}, tx: {amount: number; requested_amount?: number | null; currency: string}) => {
      const expected = Number(o.amount_kobo)
      const charged = Number(tx.amount)
      const slack = 100
      const priceOk = tx.requested_amount != null
        ? Math.abs(Number(tx.requested_amount) - expected) <= slack
        : charged <= expected + Math.max(30000, Math.round(expected * 0.05))
      return !(!priceOk || charged < expected - slack || tx.currency !== o.currency)
    }
    let s = 99
    const next = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
    for (let i = 0; i < 3000; i++) {
      const expected = Math.floor(next() * 5_000_000)
      const o = {amount_kobo: expected, currency: next() < 0.9 ? 'NGN' : 'USD'}
      const charged = Math.max(0, expected + Math.floor((next() - 0.4) * 200_000))
      const tx = {amount: charged, requested_amount: next() < 0.5 ? null : Math.max(0, expected + Math.floor((next() - 0.5) * 600)), currency: next() < 0.9 ? 'NGN' : 'USD'}
      expect(amountMatches(o, tx)).toBe(legacy(o, tx))
    }
  })
})
