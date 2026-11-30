'use server'
import {auth} from '@clerk/nextjs/server'
import {revalidatePath} from 'next/cache'
import {db} from '@/lib/db'
import {isAdmin} from '@/lib/admin'
import {logAdmin} from '@/lib/admin-data'

const uuid = /^[0-9a-f-]{36}$/

async function guard(formData: FormData) {
  const {userId} = await auth()
  if (!isAdmin(userId)) throw new Error('forbidden')
  const id = String(formData.get('id') ?? '')
  if (!uuid.test(id)) throw new Error('bad id')
  return {id, admin: userId as string}
}

export async function setMessageStatus(formData: FormData) {
  const {id, admin} = await guard(formData)
  const status = String(formData.get('status'))
  if (!['new', 'read', 'replied', 'spam'].includes(status)) throw new Error('bad status')
  await db()`update contact_messages set status = ${status} where id = ${id}`
  await logAdmin(admin, `message_${status}`, id)
  revalidatePath('/admin/messages'); revalidatePath('/admin')
}

export async function deleteMessage(formData: FormData) {
  const {id, admin} = await guard(formData)
  await db()`delete from contact_messages where id = ${id}`
  await logAdmin(admin, 'message_deleted', id)
  revalidatePath('/admin/messages')
}
