import 'server-only'
import {after} from 'next/server'

// Thin Resend client over fetch, so there is no extra dependency. EMAIL_FROM and RESEND_API_KEY are read at call time and are not part of lib/env.ts:
// a missing or malformed mail variable must never be able to break checkout or the webhook.
export const mailReady = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM
export const supportEmail = () => process.env.SUPPORT_EMAIL?.trim() || undefined

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

type Mail = {to: string; subject: string; html: string; text: string; replyTo?: string; idempotencyKey?: string}

// Never throws. Returns true only when Resend accepted the message.
export async function sendMail(m: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM
  if (!key || !from) { console.warn('[mail] RESEND_API_KEY or EMAIL_FROM is not set, email skipped'); return false }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(m.idempotencyKey ? {'Idempotency-Key': m.idempotencyKey} : {})},
      body: JSON.stringify({from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(m.replyTo ? {reply_to: m.replyTo} : {})}),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) { console.error('[mail] Resend rejected the message', res.status, (await res.text().catch(() => '')).slice(0, 300)); return false }
    return true
  } catch (e) {
    console.error('[mail] send failed', e instanceof Error ? e.message : e)
    return false
  }
}

// Runs a task after the response has gone out, so email never slows down or fails a payment page or webhook.
export function defer(task: () => Promise<unknown>) {
  const run = () => task().catch((e) => console.error('[mail] deferred task failed', e instanceof Error ? e.message : e))
  try { after(run) } catch { void run() } // after() throws outside a request scope
}
