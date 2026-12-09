# PDFDocify

PDF guide store. Next.js 15 (App Router), Sanity, Clerk, Paystack, Neon Postgres, Cloudflare R2, Upstash, Zustand, Three.js (React Three Fiber) and GSAP.

## What you edit without touching code
Open `/studio` on your site and sign in with Sanity. Everything below is editable there; publishing updates the live site within seconds.

| Part of the site | Where in Studio |
|---|---|
| Store name, home headline, trust strip, footer, support contact | Site settings |
| Guides: title, price, pages, cover colour, chapters, FAQ, description, show or hide | Guide |
| Bundles: guides inside, price, featured on home page | Bundle |
| About, Terms, Refunds, Privacy, or any new page at `/your-slug` | Page |
| Sign-in methods (Google, email) | Clerk dashboard |

## Setup (about 45 minutes)
1. `npm install` then copy `.env.example` to `.env.local`.
2. **Sanity:** create a project, make the dataset **private**, create a Viewer token (`SANITY_API_READ_TOKEN`) and a Editor token for seeding. Add your site URL under API > CORS origins. Run `SANITY_WRITE_TOKEN=... npm run seed`.
3. **Sanity webhook:** in Manage > API > Webhooks, point to `https://YOUR_SITE/api/revalidate`, trigger on create, update and delete, and set a secret equal to `SANITY_REVALIDATE_SECRET`.
4. **Clerk:** create an application, turn on Google and email, copy the keys. For production, add your domain.
5. **Neon:** create a database and run `db/schema.sql` in its SQL editor. Set `DATABASE_URL`.
6. **R2:** create a **private** bucket and an API token limited to it. Upload each PDF to the path in that guide's "PDF path" field (the seed uses `guides/<slug>.pdf`).
7. **Paystack:** copy the secret key (test first). Set the webhook URL to `https://YOUR_SITE/api/paystack/webhook`.
8. **Upstash:** create a Redis database for rate limiting. Required in production; the app refuses requests without it.
9. `npm run dev`, then deploy to Vercel with the same environment variables.

## Security built in
- Prices are read from Sanity on the server at checkout; the browser's prices are never trusted.
- Paystack webhook is verified with HMAC SHA-512 over the raw body, then the transaction is re-verified with Paystack (amount and currency must match the order). Fulfilment is idempotent.
- PDFs live in a private R2 bucket. Downloads need a signed-in owner and use 60-second signed links. No public file URLs exist.
- Sanity dataset is private and read only on the server with a token; the PDF path never reaches the browser.
- Clerk handles passwords, sessions and Google sign-in; account and library pages are protected in middleware and again in each route.
- Checkout checks the request Origin, validates input with zod, and rate limits checkout and downloads per user.
- Security headers: HSTS, CSP, frame blocking, nosniff, referrer and permissions policies. Secrets are server-only and validated at startup.
- Database access is parameterised SQL only.

## Before going live
- Switch Paystack and Clerk to live keys and test one real payment end to end.
- Tighten the CSP: it allows inline scripts for Next and Clerk; move to nonces once stable, and add your Clerk custom domain.
- Add `/api/*` and `/studio` monitoring (Sentry) and enable Neon backups.
- Have the Terms, Refund and Privacy text reviewed for your situation.
- Receipt and contact emails go through Resend. Run `db/006_receipts.sql`, then set `RESEND_API_KEY`, `EMAIL_FROM` (a sender on your verified domain) and `SUPPORT_EMAIL` on Vercel. They are optional: without them the store works and just skips email.
- Not included yet: discount codes and a polished Three.js scene.


## Database migrations

Run these in the Neon SQL editor, in order, on an existing database. Each one is safe to run twice. `db/schema.sql` holds all of them for a brand new database.

- `002_reviews.sql` to `005_contact.sql`: reviews, admin log, order numbers, contact messages
- `006_receipts.sql`: receipt emails
- `007_discounts.sql`: discount codes
- `008_admin_extras.sql`: per-guide earnings and order notes
- `009_terms.sql`: records when a customer agreed to the Terms at checkout
- `010_newsletter.sql`: newsletter subscribers and campaigns
- `012_ideas.sql`: Idea lab (admin tool for finding new guide ideas)

## Environment variables (Vercel)

Beyond the Clerk, Sanity, Neon, R2 and Paystack keys, these control email, analytics and redirects:

- `NEXT_PUBLIC_SITE_URL`: the real address with no trailing slash, for example `https://tendrilway.com`
- `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_EMAIL`: sending email (receipts, newsletter, contact notifications)
- `MAIL_ADDRESS` (optional): business address shown in newsletter email footers
- `NEXT_PUBLIC_GA_ID` (optional): Google Analytics ID such as `G-XXXXXXXXXX`. Analytics only loads after a visitor accepts it in the cookie notice
- `LEGACY_HOSTS` (optional): hosts that redirect to the real domain. Defaults to `pdfdocify.vercel.app`. Other `*.vercel.app` addresses (previews) are kept out of search with noindex

### Idea lab (Admin > Idea lab)

Install the Anthropic SDK once with `npm install @anthropic-ai/sdk`, then set these in Vercel:

- `ANTHROPIC_API_KEY`: writes the guide titles and outlines
- `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`: real search volume, cost-per-click and keyword difficulty from DataForSEO
- `IDEAS_DAILY_BUDGET_USD` (optional): daily limit on paid keyword data, default 2
- `IDEAS_MODEL` (optional): overrides the Claude model used for the writing step
- `ADMIN_USER_IDS`: the same variable that already controls who can open the admin area
