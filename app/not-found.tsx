import NotFoundView from '@/components/NotFoundView'

// Used for addresses that match no page at all. The store layout is not available here, so this stands on its own.
export const metadata = {title: 'Page not found'}
export default function NotFound() {
  return <div className="store min-h-screen"><NotFoundView /></div>
}
