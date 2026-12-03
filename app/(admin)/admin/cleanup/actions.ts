'use server'
import {auth} from '@clerk/nextjs/server'
import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'
import {abandonedHours, deleteAbandoned, deleteOrdersBefore, parseLagosDateTime} from '@/lib/admin-extras'

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function adminId() {
  const {userId} = await auth()
  if (!isAdmin(userId)) throw new Error('forbidden')
  return userId as string
}

function refresh() {
  for (const p of ['/admin', '/admin/orders', '/admin/earnings', '/admin/customers', '/admin/guides', '/admin/cleanup']) revalidatePath(p)
}

export async function clearAbandoned(formData: FormData) {
  const admin = await adminId()
  const hours = Number(str(formData, 'hours'))
  if (!abandonedHours.includes(hours)) redirect('/admin/cleanup?error=hours')
  const n = await deleteAbandoned(hours)
  await logAdmin(admin, 'clear_abandoned_orders', `older than ${hours}h`, {deleted: n})
  refresh()
  redirect(`/admin/cleanup?done=abandoned&n=${n}`)
}

// Deletes the orders again from the database here instead of trusting the preview, and needs the word DELETE typed.
export async function clearOrdersBefore(formData: FormData) {
  const admin = await adminId()
  const raw = str(formData, 'before')
  const cutoff = parseLagosDateTime(raw)
  if (!cutoff) redirect('/admin/cleanup?error=cutoff')
  if (str(formData, 'confirm') !== 'DELETE') redirect(`/admin/cleanup?before=${encodeURIComponent(raw)}&error=confirm`)
  const {deleted, paid} = await deleteOrdersBefore(cutoff)
  await logAdmin(admin, 'clear_orders_before', cutoff.toISOString(), {deleted, paid})
  refresh()
  redirect(`/admin/cleanup?done=test&n=${deleted}`)
}
