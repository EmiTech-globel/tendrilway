// Pure rule for "does what Paystack charged match this order". Kept separate from the webhook code so it can be tested exhaustively.
export type PaystackCharge = {amount: number | string; requested_amount?: number | string | null; currency: string}

// Paystack may add its fee to what the customer pays (amount = price + fee, requested_amount = price) and may round fractions of a naira,
// so one naira (100 kobo) of difference is allowed. Underpayment beyond that, or a different price or currency, is rejected.
export function amountMatches(order: {amount_kobo: number | string; currency: string}, tx: PaystackCharge): boolean {
  const expected = Number(order.amount_kobo)
  const charged = Number(tx.amount)
  const slack = 100
  const priceOk = tx.requested_amount != null
    ? Math.abs(Number(tx.requested_amount) - expected) <= slack
    : charged <= expected + Math.max(30000, Math.round(expected * 0.05)) // no requested_amount: the extra can only be a fee
  return priceOk && charged >= expected - slack && tx.currency === order.currency
}
