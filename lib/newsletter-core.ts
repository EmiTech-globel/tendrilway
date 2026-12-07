import {randomBytes} from 'node:crypto'

// Database logic for the newsletter. The query function is passed in so the same code runs on Neon in production and on a test database.
export type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, any>[]> // eslint-disable-line @typescript-eslint/no-explicit-any

export const tokenRe = /^[A-Za-z0-9_-]{20,64}$/
export const newToken = () => randomBytes(24).toString('base64url')
export const audienceRe = /^(subscribers|owners:[a-z0-9-]{1,80})$/
const CONFIRM_RESEND_MINUTES = 10

export type Recipient = {email: string; token: string | null}

// Sign-up. Returns what to email, or nothing. Already-confirmed addresses get no email, and repeated attempts are rate limited per address.
export async function subscribeCore(sql: Sql, email: string, source: string | null): Promise<{send: true; email: string; token: string} | {send: false}> {
  const [row] = await sql`select status, token, last_confirm_sent_at from subscribers where lower(email) = ${email}`
  if (!row) {
    const token = newToken()
    const ins = await sql`insert into subscribers (email, token, source, last_confirm_sent_at) values (${email}, ${token}, ${source}, now())
      on conflict ((lower(email))) do nothing returning token`
    return ins.length ? {send: true, email, token} : {send: false}
  }
  if (row.status === 'confirmed') return {send: false}
  if (row.status === 'pending') {
    const [r] = await sql`update subscribers set last_confirm_sent_at = now() where lower(email) = ${email}
      and (last_confirm_sent_at is null or last_confirm_sent_at < now() - make_interval(mins => ${CONFIRM_RESEND_MINUTES})) returning token`
    return r ? {send: true, email, token: String(r.token)} : {send: false}
  }
  // Unsubscribed earlier: signing up again starts over and must be confirmed again.
  const token = newToken()
  await sql`update subscribers set status = 'pending', token = ${token}, confirmed_at = null, unsubscribed_at = null, last_confirm_sent_at = now(), source = coalesce(${source}, source)
    where lower(email) = ${email}`
  return {send: true, email, token}
}

export async function confirmCore(sql: Sql, token: string): Promise<'confirmed' | 'already' | 'invalid'> {
  if (!tokenRe.test(token)) return 'invalid'
  const done = await sql`update subscribers set status = 'confirmed', confirmed_at = now() where token = ${token} and status = 'pending' returning id`
  if (done.length) return 'confirmed'
  const [r] = await sql`select status from subscribers where token = ${token}`
  return r?.status === 'confirmed' ? 'already' : 'invalid'
}

export async function unsubscribeCore(sql: Sql, token: string): Promise<'unsubscribed' | 'already' | 'invalid'> {
  if (!tokenRe.test(token)) return 'invalid'
  const done = await sql`update subscribers set status = 'unsubscribed', unsubscribed_at = now() where token = ${token} and status <> 'unsubscribed' returning id`
  if (done.length) return 'unsubscribed'
  const [r] = await sql`select status from subscribers where token = ${token}`
  return r ? 'already' : 'invalid'
}

// Everyone an email could go to right now. Newsletter emails go to confirmed subscribers only. Update emails go to people who paid for a guide.
export async function audienceCore(sql: Sql, audience: string): Promise<Recipient[]> {
  if (audience === 'subscribers') {
    const rows = await sql`select email, token from subscribers where status = 'confirmed' order by confirmed_at, id`
    return rows.map((r) => ({email: String(r.email).toLowerCase(), token: String(r.token)}))
  }
  const m = audience.match(/^owners:([a-z0-9-]{1,80})$/)
  if (!m) return []
  const rows = await sql`select distinct lower(o.email) as email from orders o join order_items i on i.order_id = o.id where o.status = 'paid' and i.product_slug = ${m[1]} order by 1`
  return rows.map((r) => ({email: String(r.email), token: null}))
}

// Recipients who have not been sent this campaign yet. Failed ones count as not sent, so they are retried.
export async function remainingCore(sql: Sql, campaignId: string, audience: string) {
  const [all, sent] = await Promise.all([
    audienceCore(sql, audience),
    sql`select email from campaign_sends where campaign_id = ${campaignId} and status = 'sent'`,
  ])
  const done = new Set(sent.map((r) => String(r.email).toLowerCase()))
  return {all, todo: all.filter((r) => !done.has(r.email))}
}

export async function recordSendsCore(sql: Sql, campaignId: string, emails: string[], status: 'sent' | 'failed') {
  if (!emails.length) return
  await sql`insert into campaign_sends (campaign_id, email, status) select ${campaignId}, e, ${status} from unnest(${emails}::text[]) as e
    on conflict (campaign_id, email) do update set status = excluded.status, sent_at = now()`
}

// ---- Editing drafts ----
// An email can be changed or deleted only while nothing has been sent, so every recipient always receives the same message.
export type CampaignInput = {subject: string; body: string; audience: string}

export async function updateCampaignCore(sql: Sql, id: string, d: CampaignInput): Promise<boolean> {
  const r = await sql`update campaigns set subject = ${d.subject}, body = ${d.body}, audience = ${d.audience}
    where id = ${id} and not exists (select 1 from campaign_sends s where s.campaign_id = campaigns.id) returning id`
  return r.length > 0
}

export async function deleteCampaignCore(sql: Sql, id: string): Promise<boolean> {
  const r = await sql`delete from campaigns where id = ${id} and not exists (select 1 from campaign_sends s where s.campaign_id = campaigns.id) returning id`
  return r.length > 0
}

// A copy of any email (sent or not) as a new draft, to send an updated version.
export async function duplicateCampaignCore(sql: Sql, id: string, by: string): Promise<string | null> {
  const r = await sql`insert into campaigns (subject, body, audience, created_by) select subject, body, audience, ${by} from campaigns where id = ${id} returning id`
  return r[0] ? String(r[0].id) : null
}
