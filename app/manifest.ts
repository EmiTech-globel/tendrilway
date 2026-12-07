import type {MetadataRoute} from 'next'
import {q} from '@/lib/sanity'
import {settingsQ, type Settings} from '@/lib/queries'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await q<Settings>(settingsQ).catch(() => null)
  const name = s?.name ?? 'TendrilWay'
  return {
    name, short_name: name.slice(0, 12), description: s?.tagline, start_url: '/', display: 'standalone',
    background_color: '#FFFFFF', theme_color: '#6B63C9',
    icons: [{src: '/icon.png', sizes: '512x512', type: 'image/png'}, {src: '/apple-icon.png', sizes: '180x180', type: 'image/png'}],
  }
}
