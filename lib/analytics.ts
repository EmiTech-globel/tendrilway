// Google Analytics 4 measurement ID (looks like G-XXXXXXXXXX). Optional: set NEXT_PUBLIC_GA_ID on Vercel to switch analytics on.
// It only ever loads after a visitor accepts analytics in the cookie notice.
export const analyticsId = () => {
  const id = (process.env.NEXT_PUBLIC_GA_ID ?? '').trim()
  return /^G-[A-Z0-9]{6,12}$/.test(id) ? id : undefined
}
