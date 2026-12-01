import {q} from '@/lib/sanity'
import {categoriesQ, type Cat} from '@/lib/queries'

// Categories that have at least one visible guide. Errors are logged (Vercel > Logs) instead of silently hiding every category.
export async function getCategories(): Promise<Cat[]> {
  try {
    return (await q<Cat[]>(categoriesQ)).filter((c) => c.count > 0)
  } catch (e) {
    console.error('categoriesQ failed', e)
    return []
  }
}
