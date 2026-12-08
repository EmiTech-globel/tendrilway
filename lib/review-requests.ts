import 'server-only'
import {db} from './db'
import {q} from './sanity'
import {formatOrderNo} from './orders'
import {esc, mailReady, sendMail, supportEmail} from './mail'
import {shell} from './emails'
import {settingsQ, type Settings} from './queries'
import {siteUrl} from './site'

const WAIT_DAYS = 5      // ask this long after payment, so the buyer has had time to use the guide
const WINDOW_DAYS = 60   // stop asking after this long

type Claimed = {id: string; order_no: string | number | null; email: string; clerk_user_id: string}
type Item = {slug: string; title: string}

async function deliver(o: Claimed, items: Item[]): Promise<boolean> {
  const s = await q<Settings>(settingsQ).catch(() => null)
  const name = s?.name ?? 'TendrilWay'
  const site = siteUrl()
  const no = formatOrderNo(o.order_no)
  const many = items.length > 1
  const rows = items.map((i) => `<tr><td style="padding:10px 0;border-bottom:1px solid #E3E7EF">
<div style="margin-bottom:8px;font-weight:bold">${esc(i.title)}</div>
<a href="${site}/guides/${encodeURIComponent(i.slug)}#reviews" style="display:inline-block;background:#6B63C9;color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 20px;border-radius:10px">Write a review</a></td></tr>`).join('')
  const html = shell(name, `How are you getting on with your ${many ? 'guides' : 'guide'}?`, `
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2">How is your ${many ? 'guides are' : 'guide is'} going?</h1>
<p style="margin:0 0 16px">Thanks again for your order${no ? ` (${esc(no)})` : ''}. If you have had a chance to try ${many ? 'them' : 'it'}, a short review helps other makers choose, and it takes about a minute. Photos of your finished work are very welcome.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E3E7EF">${rows}</table>
<p style="margin:20px 0 0;color:#5B677A;font-size:14px">Sign in with the account you bought with to leave a review. Reviews are checked before they are published. This is a one-time message about your recent order; reply to this email if you would rather not get review requests.</p>`)
  const text = [
    `Thanks again for your order${no ? ` (${no})` : ''}.`, '',
    `If you have had a chance to try ${many ? 'your guides' : 'your guide'}, a short review helps other makers choose. Photos of your finished work are very welcome.`, '',
    ...items.map((i) => `${i.title}: ${site}/guides/${encodeURIComponent(i.slug)}#reviews`), '',
    'Sign in with the account you bought with to leave a review. Reply to this email if you would rather not get review requests.',
  ].join('\n')
  return sendMail({to: o.email, subject: `How are you getting on with your ${name} ${many ? 'guides' : 'guide'}?`, html, text, replyTo: supportEmail(), idempotencyKey: `review-request-${o.id}`})
}

// Finds paid orders that are old enough, claims them atomically, and emails the buyer a link to review each guide they have not reviewed yet.
// Never throws for one bad order: a failed send releases that order's claim so tomorrow's run retries it (until the window closes).
export async function sendReviewRequests(limit = 25) {
  const result = {claimed: 0, sent: 0, skipped: 0, failed: 0}
  if (!mailReady()) return result
  const sql = db()
  const release = async (id: string) => { try { await sql`update orders set review_request_sent_at = null where id = ${id}` } catch (e) { console.error('[review-requests] could not release claim', e instanceof Error ? e.message : e) } }
  const rows = await sql`update orders set review_request_sent_at = now()
    where id in (
      select id from orders
      where status = 'paid' and review_request_sent_at is null
        and paid_at <= now() - make_interval(days => ${WAIT_DAYS})
        and paid_at >= now() - make_interval(days => ${WINDOW_DAYS})
      order by paid_at limit ${limit} for update skip locked)
    returning id, order_no, email, clerk_user_id`
  for (const o of rows as Claimed[]) {
    result.claimed++
    try {
      const items = (await sql`select oi.product_slug as slug, oi.title from order_items oi
        where oi.order_id = ${o.id}
          and not exists (select 1 from reviews r where r.product_slug = oi.product_slug and r.clerk_user_id = ${o.clerk_user_id})
        order by oi.title`) as Item[]
      if (!items.length) { result.skipped++; continue }
      if (await deliver(o, items)) result.sent++
      else { result.failed++; await release(o.id) }
    } catch (e) {
      console.error('[review-requests]', e instanceof Error ? e.message : e)
      result.failed++
      await release(o.id)
    }
  }
  return result
}
