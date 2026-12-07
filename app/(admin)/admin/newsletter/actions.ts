'use server'
import {createHash} from 'node:crypto'
import {auth, currentUser} from '@clerk/nextjs/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {db} from '@/lib/db'
import {q} from '@/lib/sanity'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'
import {mailReady, sendBatch, sendMail, supportEmail, type BulkMail} from '@/lib/mail'
import {renderCampaign} from '@/lib/emails'
import {siteUrl} from '@/lib/site'
import {settingsQ, type Settings} from '@/lib/queries'
import {audienceRe} from '@/lib/newsletter-core'
import {deleteCampaign, duplicateCampaign, recordSends, remaining, updateCampaign} from '@/lib/newsletter'

const uuid = /^[0-9a-f-]{36}$/
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const BATCH_SIZE = 100       // Resend's limit per call
const PER_CLICK = 200        // each press of the send button handles this many people, so it always finishes in time
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function adminId() {
  const {userId} = await auth()
  if (!isAdmin(userId)) throw new Error('forbidden')
  return userId as string
}

type Campaign = {id: string; subject: string; body: string; audience: string}
async function loadCampaign(id: string): Promise<Campaign> {
  if (!uuid.test(id)) throw new Error('bad id')
  const [c] = await db()`select id, subject, body, audience from campaigns where id = ${id}`
  if (!c) throw new Error('not found')
  return c as unknown as Campaign
}

async function context(audience: string) {
  const [s, guide] = await Promise.all([
    q<Settings>(settingsQ).catch(() => null),
    audience.startsWith('owners:') ? q<{title?: string} | null>(`*[_type=="product"&&slug.current==$s][0]{title}`, {s: audience.slice(7)}).catch(() => null) : Promise.resolve(null),
  ])
  return {name: s?.name ?? 'TendrilWay', guideTitle: guide?.title ?? audience.slice(7)}
}

// Reads and checks the email form. On a problem it sends the admin back to `back` with an error.
function readCampaign(formData: FormData, back: string) {
  const subject = str(formData, 'subject').replace(/\s+/g, ' ').slice(0, 150)
  const body = str(formData, 'body').slice(0, 20000)
  const audience = str(formData, 'audience')
  if (!subject || !body) redirect(`${back}${back.includes('?') ? '&' : '?'}error=empty`)
  if (!audienceRe.test(audience)) redirect(`${back}${back.includes('?') ? '&' : '?'}error=audience`)
  return {subject, body, audience}
}

export async function createCampaign(formData: FormData) {
  const admin = await adminId()
  const {subject, body, audience} = readCampaign(formData, '/admin/newsletter/new')
  const [row] = await db()`insert into campaigns (subject, body, audience, created_by) values (${subject}, ${body}, ${audience}, ${admin}) returning id`
  await logAdmin(admin, 'create_campaign', subject.slice(0, 80), {audience})
  revalidatePath('/admin/newsletter')
  redirect(`/admin/newsletter/${row.id}`)
}

export async function saveCampaign(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (!uuid.test(id)) throw new Error('bad id')
  const d = readCampaign(formData, `/admin/newsletter/${id}/edit`)
  const ok = await updateCampaign(id, d)
  if (!ok) redirect(`/admin/newsletter/${id}?error=locked`)
  await logAdmin(admin, 'edit_campaign', d.subject.slice(0, 80), {audience: d.audience})
  revalidatePath('/admin/newsletter')
  revalidatePath(`/admin/newsletter/${id}`)
  redirect(`/admin/newsletter/${id}?done=saved`)
}

export async function removeCampaign(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (!uuid.test(id)) throw new Error('bad id')
  const ok = await deleteCampaign(id)
  if (!ok) redirect(`/admin/newsletter/${id}?error=locked`)
  await logAdmin(admin, 'delete_campaign', id)
  revalidatePath('/admin/newsletter')
  redirect('/admin/newsletter?done=deleted')
}

export async function copyCampaign(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (!uuid.test(id)) throw new Error('bad id')
  const newId = await duplicateCampaign(id, admin)
  if (!newId) throw new Error('not found')
  await logAdmin(admin, 'duplicate_campaign', id, {copy: newId})
  revalidatePath('/admin/newsletter')
  redirect(`/admin/newsletter/${newId}/edit?done=copied`)
}

export async function sendTest(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  const c = await loadCampaign(id)
  const to = (await currentUser())?.primaryEmailAddress?.emailAddress
  if (!to || !mailReady()) redirect(`/admin/newsletter/${id}?error=mail`)
  const ctx = await context(c.audience)
  const isOwners = c.audience.startsWith('owners:')
  const {html, text} = renderCampaign({
    name: ctx.name, subject: c.subject, body: c.body,
    ...(isOwners ? {reason: `You are receiving this because you bought ${ctx.guideTitle} from ${ctx.name}.`} : {unsubscribeUrl: `${siteUrl()}/newsletter/unsubscribe`}),
  })
  const ok = await sendMail({to, subject: `[Test] ${c.subject}`, html, text, replyTo: supportEmail()})
  await logAdmin(admin, 'send_test_campaign', id, {ok})
  redirect(`/admin/newsletter/${id}?${ok ? 'done=test' : 'error=mail'}`)
}

// Sends to the next PER_CLICK people who have not had this email yet. Press it again for the next group. Nobody is sent the same email twice.
export async function sendNext(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (str(formData, 'tested') !== 'yes') redirect(`/admin/newsletter/${id}?error=tested`)
  if (!mailReady()) redirect(`/admin/newsletter/${id}?error=mail`)
  const c = await loadCampaign(id)
  const ctx = await context(c.audience)
  const site = siteUrl(), support = supportEmail()
  const isOwners = c.audience.startsWith('owners:')
  const {todo} = await remaining(id, c.audience)
  const group = todo.slice(0, PER_CLICK)
  let sent = 0, failed = 0
  for (let i = 0; i < group.length; i += BATCH_SIZE) {
    const chunk = group.slice(i, i + BATCH_SIZE)
    const msgs: BulkMail[] = chunk.map((r) => {
      const unsub = r.token ? `${site}/newsletter/unsubscribe?t=${encodeURIComponent(r.token)}` : undefined
      const {html, text} = renderCampaign({
        name: ctx.name, subject: c.subject, body: c.body,
        ...(isOwners ? {reason: `You are receiving this because you bought ${ctx.guideTitle} from ${ctx.name}.`} : {unsubscribeUrl: unsub}),
      })
      const headers = unsub
        ? {'List-Unsubscribe': `<${site}/api/newsletter/unsubscribe?t=${encodeURIComponent(r.token as string)}>${support ? `, <mailto:${support}?subject=unsubscribe>` : ''}`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}
        : undefined
      return {to: r.email, subject: c.subject, html, text, replyTo: support, headers}
    })
    // The key is built from who is in the batch, so pressing the button again after a timeout cannot send the same batch twice.
    const key = `campaign-${id}-${createHash('sha1').update(chunk.map((r) => r.email).join(',')).digest('hex').slice(0, 24)}`
    const ok = await sendBatch(msgs, key)
    await recordSends(id, chunk.map((r) => r.email), ok ? 'sent' : 'failed')
    if (ok) sent += chunk.length; else failed += chunk.length
    if (i + BATCH_SIZE < group.length) await sleep(600) // Resend allows about two requests a second
  }
  await logAdmin(admin, 'send_campaign_batch', id, {sent, failed})
  revalidatePath(`/admin/newsletter/${id}`)
  redirect(`/admin/newsletter/${id}?done=sent&n=${sent}&f=${failed}`)
}
