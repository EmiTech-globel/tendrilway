'use client'
import {useRouter} from 'next/navigation'

// Phone version of the category pills: one dropdown instead of a row that scrolls sideways.
export default function CategorySelect({value, options}: {value: string; options: {label: string; href: string}[]}) {
  const router = useRouter()
  return (
    <label className="mt-4 flex items-center gap-3 text-sm font-semibold sm:hidden">
      <span>Category</span>
      <select
        value={value}
        onChange={(e) => router.push(e.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-field bg-white px-3 py-3 font-normal text-ink"
      >
        {options.map((o) => <option key={o.href} value={o.href}>{o.label}</option>)}
      </select>
    </label>
  )
}
