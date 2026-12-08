import 'server-only'
import {db} from './db'
import {q} from './sanity'
import {formatOrderNo} from './orders'
import {esc, mailReady, sendMail, supportEmail} from './mail'
import {naira, settingsQ, type Settings} from './queries'
import {siteUrl} from './site'
import {renderBody} from './email-body'

const ACCENT = '#6B63C9'
const INK = '#0E1726'
const MUTE = '#5B677A'
const topicLabel: Record<string, string> = {order: 'Order', download: 'Download', refund: 'Refund', other: 'Other'}

export function shell(name: string, preheader: string, inner: string, footerExtra = '') {
  const site = siteUrl()
  return `<!doctype html><html lang="en"><body style="margin:0;padding:0;background:#F4F5FF">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5FF"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px">
<tr><td style="padding:28px 28px 0"><img src="${site}/logo-mark-256.png" width="44" height="44" alt="${esc(name)}" style="display:block;border:0;border-radius:10px"></td></tr>
<tr><td style="padding:16px 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:${INK}">${inner}</td></tr>
</table>
<p style="max-width:560px;margin:16px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:${MUTE}">${esc(name)} &middot; <a href="${site}" style="color:${MUTE}">${site.replace(/^https?:\/\//, '')}</a>${footerExtra ? `<br>${footerExtra}` : ''}</p>
</td></tr></table></body></html>`
}

type OrderRow = {order_no: string | number | null; email: string; amount_kobo: string | number; paid_at: string | Date | null; subtotal_kobo?: string | number | null; discount_code?: string | null; discount_kobo?: string | number | null}

async function deliverReceipt(orderId: string, o: OrderRow, idempotencyKey: string): Promise<boolean> {
  const sql = db()
  const [items, s] = await Promise.all([
    sql`select title from order_items where order_id = ${orderId} order by title`,
    q<Settings>(settingsQ).catch(() => null),
  ])
  const name = s?.name ?? 'TendrilWay'
  const site = siteUrl()
  const no = formatOrderNo(o.order_no)
  const total = naira(Number(o.amount_kobo) / 100)
  const discountKobo = Number(o.discount_kobo ?? 0)
  const subtotal = naira(Number(o.subtotal_kobo ?? Number(o.amount_kobo) + discountKobo) / 100)
  const discountText = discountKobo > 0 ? `Discount${o.discount_code ? ` (${o.discount_code})` : ''}: -${naira(discountKobo / 100)}` : ''
  const date = (o.paid_at ? new Date(o.paid_at) : new Date()).toLocaleDateString('en-GB', {timeZone: 'Africa/Lagos', dateStyle: 'medium'})
  const titles = items.map((i) => String(i.title))
  const library = `${site}/library`
  const rows = titles.map((t) => `<tr><td style="padding:10px 0;border-bottom:1px solid #E3E7EF">${esc(t)}</td></tr>`).join('')
  const html = shell(name, `Your receipt${no ? ` for order ${no}` : ''}`, `
<h1 style="margin:0 0 8px;font-size:24px;line-height:1.2">Thank you for your order</h1>
<p style="margin:0 0 20px;color:${MUTE}">${no ? `Order ${esc(no)} &middot; ` : ''}Paid ${esc(date)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E3E7EF">${rows}
${discountKobo > 0 ? `<tr><td style="padding:12px 0 0;color:${MUTE}">Subtotal: ${esc(subtotal)}</td></tr><tr><td style="padding:4px 0 0;color:${MUTE}">${esc(discountText)}</td></tr>` : ''}
<tr><td style="padding:14px 0 0;font-weight:bold">Total paid: ${esc(total)}</td></tr></table>
<p style="margin:24px 0"><a href="${library}" style="display:inline-block;background:${ACCENT};color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">Open My library</a></p>
<p style="margin:0 0 12px">Your guides stay in My library. Sign in with this email address to download them again whenever you like.</p>
<p style="margin:0;color:${MUTE};font-size:14px">Questions about your order? Just reply to this email. Our <a href="${site}/refunds" style="color:${ACCENT}">refund policy</a> is on the website.</p>`)
  const text = [
    `Thank you for your order${no ? ` (${no})` : ''}.`, '', `Paid ${date}`, '', ...titles.map((t) => `- ${t}`), '', ...(discountKobo > 0 ? [`Subtotal: ${subtotal}`, discountText] : []), `Total paid: ${total}`, '',
    `Open My library: ${library}`, 'Sign in with this email address to download your guides again whenever you like.', '',
    `Questions? Reply to this email. Refund policy: ${site}/refunds`,
  ].join('\n')
  return sendMail({to: o.email, subject: `Your ${name} receipt${no ? ` ${no}` : ''}`, html, text, replyTo: supportEmail(), idempotencyKey})
}

// Sends the receipt once per paid order. The update claims the order atomically, so the webhook and the success page can both call this safely.
// If sending fails, the claim is released so the next call can try again. Never throws.
export async function sendReceipt(orderId: string): Promise<boolean> {
  if (!mailReady()) return false
  const sql = db()
  const release = async () => { try { await sql`update orders set receipt_sent_at = null where id = ${orderId}` } catch (e) { console.error('[receipt] could not release claim', e instanceof Error ? e.message : e) } }
  try {
    const [o] = await sql`update orders set receipt_sent_at = now() where id = ${orderId} and status = 'paid' and receipt_sent_at is null
      returning order_no, email, amount_kobo, paid_at, subtotal_kobo, discount_code, discount_kobo`
    if (!o) return false
    try {
      const ok = await deliverReceipt(orderId, o as OrderRow, `receipt-${orderId}`)
      if (!ok) await release()
      return ok
    } catch (e) {
      console.error('[receipt]', e instanceof Error ? e.message : e)
      await release()
      return false
    }
  } catch (e) {
    console.error('[receipt] claim failed', e instanceof Error ? e.message : e)
    return false
  }
}

// Admin: send the receipt again even if one went out already. A fresh idempotency key stops Resend from treating it as a duplicate.
export async function resendReceipt(orderId: string): Promise<boolean> {
  if (!mailReady()) return false
  try {
    const sql = db()
    const [o] = await sql`select order_no, email, amount_kobo, paid_at, subtotal_kobo, discount_code, discount_kobo from orders where id = ${orderId} and status = 'paid'`
    if (!o) return false
    const ok = await deliverReceipt(orderId, o as OrderRow, `receipt-${orderId}-${Date.now()}`)
    if (ok) await sql`update orders set receipt_sent_at = now() where id = ${orderId}`
    return ok
  } catch (e) {
    console.error('[receipt] resend failed', e instanceof Error ? e.message : e)
    return false
  }
}

// Contact form: tells you a message arrived. Reply-To is the customer, so replying from Gmail answers them directly.
export async function notifyContact(m: {id: string; name: string; email: string; topic: string; orderRef?: string | null; message: string}): Promise<boolean> {
  const to = supportEmail()
  if (!to) return false
  const site = siteUrl()
  const topic = topicLabel[m.topic] ?? 'Other'
  const lines: [string, string][] = [['From', `${m.name} <${m.email}>`], ['Topic', topic], ...(m.orderRef ? [['Order', m.orderRef] as [string, string]] : [])]
  const html = shell('TendrilWay', `New contact message from ${m.name}`, `
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.2">New contact message</h1>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:15px">${lines.map(([k, v]) => `<tr><td style="padding:2px 16px 2px 0;color:${MUTE}">${k}</td><td style="padding:2px 0">${esc(v)}</td></tr>`).join('')}</table>
<div style="margin:0 0 20px;padding:16px;background:#F1F4F9;border-radius:10px;white-space:pre-wrap">${esc(m.message)}</div>
<p style="margin:0;color:${MUTE};font-size:14px">Reply to this email to answer the customer, then mark it as replied in <a href="${site}/admin/messages" style="color:${ACCENT}">Admin &rsaquo; Messages</a>.</p>`)
  const text = [`New contact message`, '', ...lines.map(([k, v]) => `${k}: ${v}`), '', m.message, '', `Admin: ${site}/admin/messages`].join('\n')
  return sendMail({to, subject: `Contact (${topic}): ${m.name.replace(/\s+/g, ' ').trim()}`.slice(0, 150), html, text, replyTo: m.email, idempotencyKey: `contact-${m.id}`})
}

// ---- Newsletter ----

const storeName = async () => (await q<Settings>(settingsQ).catch(() => null))?.name ?? 'TendrilWay'

export async function sendSubscriptionConfirmation(email: string, token: string): Promise<boolean> {
  if (!mailReady()) return false
  const name = await storeName()
  const url = `${siteUrl()}/newsletter/confirm?t=${encodeURIComponent(token)}`
  const html = shell(name, 'Confirm your email address to finish subscribing', `
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2">One more step</h1>
<p style="margin:0 0 20px">Please confirm your email address so we can send you new guides and updates from ${esc(name)}.</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:${ACCENT};color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">Confirm subscription</a></p>
<p style="margin:0;color:${MUTE};font-size:14px">If you did not sign up, ignore this email and you will not be subscribed.</p>`)
  const text = [`Please confirm your email address to get new guides and updates from ${name}.`, '', `Confirm: ${url}`, '', 'If you did not sign up, ignore this email and you will not be subscribed.'].join('\n')
  return sendMail({to: email, subject: `Confirm your subscription to ${name}`, html, text, replyTo: supportEmail()})
}

// One campaign email for one person. Newsletter emails carry that person's own unsubscribe link and the one-click unsubscribe headers
// that Gmail and Yahoo expect. Update emails to owners of a guide say why they were sent and are not marketing.
export function renderCampaign(o: {name: string; subject: string; body: string; unsubscribeUrl?: string; reason?: string}) {
  const {html: bodyHtml, text: bodyText} = renderBody(o.body, ACCENT, INK)
  const address = process.env.MAIL_ADDRESS?.trim()
  const lines = [o.reason, address].filter(Boolean) as string[]
  const footerHtml = [
    ...lines.map((l) => esc(l)),
    o.unsubscribeUrl ? `<a href="${esc(o.unsubscribeUrl)}" style="color:${MUTE}">Unsubscribe</a>` : '',
  ].filter(Boolean).join('<br>')
  const html = shell(o.name, o.subject, `<h1 style="margin:0 0 16px;font-size:24px;line-height:1.2">${esc(o.subject)}</h1>\n${bodyHtml}`, footerHtml)
  const text = [o.subject, '', bodyText, '', '--', ...lines, ...(o.unsubscribeUrl ? [`Unsubscribe: ${o.unsubscribeUrl}`] : [])].join('\n')
  return {html, text}
}
