import {wrap} from '@/lib/ui'

// Shown while a signed-in page loads. Only used for private pages, so public pages keep their normal status codes for search engines.
export default function PageSkeleton() {
  return (
    <div className={`${wrap} pb-16 pt-12`} role="status" aria-busy="true">
      <div className="mb-8 h-10 w-56 animate-pulse rounded-lg bg-card" />
      <div className="flex flex-col gap-4">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-[14px] bg-card" />)}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  )
}
