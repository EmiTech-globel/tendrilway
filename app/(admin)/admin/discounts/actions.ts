'use server'
import {auth} from '@clerk/nextjs/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {db} from '@/lib/db'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'
import {codeRe, normalizeCode} from '@/lib/discount-rules'

const uuid = /^[0-9a-f-]{36}$/
const slugRe = /^[a-z0-9-]{1,80}$/
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function adminId() {
  const {userId} = await auth()
  if (!isAdmin(userId)) throw new Error('forbidden')
  return userId as string
}

// Dates come from <input type="date">. They are read as Lagos time (UTC+1): a code starts at 00:00 on its start date and ends at 23:59:59 on its expiry date.
const lagos = (date: string, time: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T${time}+01:00`) : null)

export async function createDiscount(formData: FormData) {
  const admin = await adminId()
  const code = normalizeCode(str(formData, 'code'))
  if (!codeRe.test(code)) redirect('/admin/discounts?error=code')
  const kind = str(formData, 'kind')
  if (kind !== 'percent' && kind !== 'fixed') redirect('/admin/discounts?error=value')
  const amount = Number(str(formData, 'value'))
  let value = 0
  if (kind === 'percent') {
    if (!Number.isInteger(amount) || amount < 1 || amount > 100) redirect('/admin/discounts?error=percent')
    value = amount
  } else {
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) redirect('/admin/discounts?error=fixed')
    value = Math.round(amount * 100) // naira to kobo
  }
  const startsAt = lagos(str(formData, 'starts'), '00:00:00')
  const expiresAt = lagos(str(formData, 'expires'), '23:59:59')
  if (startsAt && expiresAt && expiresAt <= startsAt) redirect('/admin/discounts?error=dates')
  const maxRaw = str(formData, 'max_uses')
  const maxUses = maxRaw ? Number(maxRaw) : null
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1_000_000)) redirect('/admin/discounts?error=max')
  const slugs = [...new Set(formData.getAll('slugs').map(String).filter((s) => slugRe.test(s)))]
  const note = str(formData, 'note').slice(0, 120) || null
  try {
    await db()`insert into discounts (code, kind, value, product_slugs, starts_at, expires_at, max_uses, one_per_customer, note)
      values (${code}, ${kind}, ${value}, ${slugs.length ? slugs : null}, ${startsAt ? startsAt.toISOString() : null}, ${expiresAt ? expiresAt.toISOString() : null},
        ${maxUses}, ${formData.get('one_per_customer') === 'yes'}, ${note})`
  } catch (e) {
    if ((e as {code?: string}).code === '23505') redirect('/admin/discounts?error=exists')
    throw e
  }
  await logAdmin(admin, 'create_discount', code, {kind, value, guides: slugs.length || 'all', maxUses})
  revalidatePath('/admin/discounts')
  redirect('/admin/discounts?done=created')
}

export async function setDiscountActive(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (!uuid.test(id)) throw new Error('bad id')
  const active = str(formData, 'active') === 'yes'
  const [row] = await db()`update discounts set active = ${active} where id = ${id} returning code`
  if (row) await logAdmin(admin, active ? 'enable_discount' : 'disable_discount', String(row.code))
  revalidatePath('/admin/discounts')
}

// Codes that were used keep their history, so those can only be switched off. Unused codes can be deleted.
export async function deleteDiscount(formData: FormData) {
  const admin = await adminId()
  const id = str(formData, 'id')
  if (!uuid.test(id)) throw new Error('bad id')
  const [row] = await db()`delete from discounts d where d.id = ${id} and not exists (select 1 from orders o where o.discount_id = d.id) returning d.code`
  if (!row) redirect('/admin/discounts?error=used')
  await logAdmin(admin, 'delete_discount', String(row.code))
  revalidatePath('/admin/discounts')
  redirect('/admin/discounts?done=deleted')
}
