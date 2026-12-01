import Image from 'next/image'

// The TendrilWay mark (rounded purple tile with the open-book glyph). Decorative: put the store name next to it.
export default function Logo({size = 36, className = ''}: {size?: number; className?: string}) {
  return <Image src="/logo-mark.svg" alt="" width={size} height={size} unoptimized aria-hidden="true" className={`shrink-0 ${className}`} />
}
