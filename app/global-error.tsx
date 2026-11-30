'use client'

// Last-resort error page. It replaces the whole page, so it brings its own html and body.
export default function GlobalError({reset}: {error: Error & {digest?: string}; reset: () => void}) {
  return (
    <html lang="en">
      <body style={{fontFamily: 'system-ui, sans-serif', padding: '64px 24px', maxWidth: 640, margin: '0 auto'}}>
        <h1 style={{fontSize: 32, margin: '0 0 12px'}}>Something went wrong</h1>
        <p style={{color: '#3A4658', marginBottom: 24}}>The page could not be shown. Please try again in a moment.</p>
        <button type="button" onClick={() => reset()} style={{background: '#6B63C9', color: '#fff', border: 0, borderRadius: 10, padding: '14px 28px', fontSize: 16, fontWeight: 600, cursor: 'pointer'}}>Try again</button>
      </body>
    </html>
  )
}
