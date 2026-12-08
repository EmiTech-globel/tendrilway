import type {Metadata} from 'next'

// Private or transactional page: keep it out of search results. It stays crawlable so Google can read this instruction.
export const metadata: Metadata = {robots: {index: false, follow: false}}

export default function PrivateLayout({children}: {children: React.ReactNode}) {
  return <>{children}</>
}
