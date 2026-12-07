import 'server-only'
import {db} from './db'
import {sendSubscriptionConfirmation} from './emails'
import {audienceCore, confirmCore, deleteCampaignCore, duplicateCampaignCore, recordSendsCore, remainingCore, subscribeCore, unsubscribeCore, updateCampaignCore, type CampaignInput, type Sql} from './newsletter-core'

const sql = () => db() as unknown as Sql

// Sign-up from the website. Never throws and never reveals whether an address is already subscribed.
export async function subscribe(email: string, source: string | null) {
  try {
    const r = await subscribeCore(sql(), email.trim().toLowerCase(), source)
    if (r.send) await sendSubscriptionConfirmation(r.email, r.token)
  } catch (e) {
    console.error('[newsletter] subscribe failed', e instanceof Error ? e.message : e)
  }
}

export const confirmSubscription = (token: string) => confirmCore(sql(), token)
export const unsubscribeToken = (token: string) => unsubscribeCore(sql(), token)
export const audience = (a: string) => audienceCore(sql(), a)
export const remaining = (campaignId: string, a: string) => remainingCore(sql(), campaignId, a)
export const updateCampaign = (id: string, d: CampaignInput) => updateCampaignCore(sql(), id, d)
export const deleteCampaign = (id: string) => deleteCampaignCore(sql(), id)
export const duplicateCampaign = (id: string, by: string) => duplicateCampaignCore(sql(), id, by)
export const recordSends = (campaignId: string, emails: string[], status: 'sent' | 'failed') => recordSendsCore(sql(), campaignId, emails, status)
