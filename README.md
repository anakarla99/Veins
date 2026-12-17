# Veins

Veins helps people arrange dog care with neighbours they already know.

## Local development

1. Install Node.js 22 or newer, then run `npm install` and `npm run dev`.
2. Copy the environment variable names below into `.env.local`; `.env*` is ignored by Git.
3. Apply the migrations in `supabase/migrations` in timestamp order to a disposable Supabase project.
4. Enable Google and Email/Password in Supabase Auth, configure the callback URL, and open `http://localhost:3000`.

## Environment variables

| Variable | Where it is used | Browser-visible |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase browser and server clients | Yes — this is an endpoint, not a secret |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase browser and server clients | Yes — safe only with RLS enabled |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side notification/contact lookup only | No — never prefix with `NEXT_PUBLIC_` |
| `RESEND_API_KEY` | Server-side email delivery | No |
| `RESEND_FROM_EMAIL` | Optional verified sender address | No |
| `APP_URL` | Links in transactional emails | No |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Browser-side Places suggestions for town/area onboarding | Yes — restrict it to this site and Maps APIs |

Do not put a Supabase service-role key, Resend key, or OAuth client secret in a `NEXT_PUBLIC_` variable.

## Supabase and Google OAuth setup

1. Create a Supabase project and add its URL, publishable key, and service-role key to local/Vercel environments.
2. Run the migrations in order, including the production RLS hardening migration. Do not run the retired seed script in production.
3. In Supabase Auth, enable Google and supply the Google OAuth client ID and client secret.
4. In Google Cloud, add Supabase's OAuth callback URL shown in Supabase Auth provider settings to the Google client’s authorised redirect URIs.
5. In Supabase Auth URL Configuration, set the Site URL to the current app URL and add both `http://localhost:3000/auth/callback` and `https://your-domain/auth/callback` to Redirect URLs.
6. Run `supabase/tests/rls_cross_account.sql` with two unrelated test profiles. It must finish without an RLS failure exception; the transaction rolls back.

## Google Maps area suggestions

1. In Google Cloud, enable **Maps JavaScript API** and **Places API (New)**, create a browser API key, and restrict it to `https://veins-orpin.vercel.app/*` and `http://localhost:3000/*`.
2. Restrict that key to the APIs above and add it to `.env.local` and Vercel as `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
3. The onboarding area field uses Places suggestions around Catalonia and stores the selected label and coordinates. Manual text still works when the key is not configured.

## Deploying to Vercel

Add every variable in the table to Production (and Preview if previews need auth/email), set `APP_URL` to the canonical HTTPS URL, deploy, then update Supabase Site URL and Google/Supabase redirect allow-lists to that URL. Verify sign-in, invite redemption, dog editing, a request, completion, and rating with two test accounts.

Run `npm run build` before deployment.

See [DECISIONS.md](DECISIONS.md) for security and product decisions.

### Email sign-in

Enable new signups and email confirmation in Supabase. Allow the local and production origins with the path `/auth/callback` for Google, signup and password recovery. Open emailed links in the browser that started the flow (PKCE). Supabase handles passwords; no new application keys or database migrations are needed.

For public signups and password resets, configure a verified SMTP sender under Supabase Authentication → Emails → SMTP Settings. The built-in sender is for project team members. The app’s Resend notification key does not configure Supabase Auth mail.
