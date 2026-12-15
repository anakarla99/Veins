# Decisions

## Off the shelf

- Why a database: the owner and the neighbour are on different phones, so a request has to live somewhere other than one browser.
- Trade-off: Supabase Postgres off the shelf for hosting, backups and SQL tooling; the schema, constraints and ownership rules are mine, so a request can never contain another owner's dog.

- **Next.js App Router and TypeScript** provide routing and type checking without a custom server. The app now uses the root route for the owner flow and keeps the process health check at `/api/health`.
- **Supabase Postgres** provides a relational database, SQL tooling, and row-level security. Foreign keys and checks enforce invariants even when data is written outside the app.

## Custom

- **Care requests** connect one owner and one neighbour. A join table lets an owner include several dogs; composite foreign keys prevent a request from including another owner's dog. Times use `timestamptz` so they represent unambiguous instants, and a check requires the end to follow the start.
- **Care updates and feedback** belong to the request. A request can have many check-ins and at most one rating; stars are limited to 1–5 and a thank-you note is optional.
- **Request status** defaults to pending. The database limits the possible values, but does not yet enforce who can change them or which transitions are valid.
- **Trust and access** are not inferred from the neighbour directory. Invitation, authentication, and participant access rules are deferred until the workflow is designed. Client access starts closed rather than exposing the records.
- **Development seed data** uses stable identifiers so it can be reapplied without assuming that people's or dogs' names are unique.

## Owner flow

- **Current owner seam** is the single `CURRENT_OWNER_ID` constant in `lib/current-owner.ts`. It currently points to Pere and is the only identity assumption the UI makes; authentication can replace it later.
- **Browser Supabase client** uses the project publishable key from `.env.local` and reads the owner, dogs, neighbours, requests, request dogs, and check-ins directly. Creating a request inserts the parent request first, then its `request_dogs` rows, with a best-effort cleanup if the child insert fails.
- **Development RLS policies** in `20261213010000_owner_flow_policies.sql` temporarily allow public reads and request creation because there is no auth identity yet. They are intentionally broad and must be replaced with participant-scoped policies before production.
- **Pitch trade-off:** open policies in development, real per-user policies would come with auth.
- **Neighbour distance and trust copy** are presentation metadata in `app/page.tsx` because the current `neighbours` table stores only ids and names. They can move into database columns when the directory model is designed.
- **Validation** happens inline before the neighbour screen: the date must be after today, end must follow start, and at least one dog must be selected. No browser alerts are used.

## Neighbour flow

- **Current neighbour seam** is the single `CURRENT_NEIGHBOUR_ID` constant in `lib/current-neighbour.ts`. It currently points to Marta and can be replaced by the authenticated neighbour later.
- **Two demo routes** keep the owner and neighbour experiences independently reachable at `/owner` and `/neighbour`; the root route remains the owner view for the existing demo entry point.
- **Dog care details** live in `dogs.care_details` so the neighbour reads the same care instructions as the owner data, rather than relying on a second hardcoded directory.
- **Neighbour actions** update the shared request status to `accepted` or `declined`, and insert short messages into `checkins`. The open development grants and policies make those writes possible before auth; production policies must scope them to the signed-in neighbour and request participants.
- **Declined requests** stay visible to Pere with their declined status and offer the existing request flow again so he can choose another neighbour.

## Hosting

- Vercel and Supabase are used off the shelf so there are no servers of our own to run for the class demo. The trade-off is depending on their free-tier limits, availability, and deployment conventions.

## Notifications

- Why email: a neighbour is not expected to watch the app continuously, so a new request has to reach her attention outside the app.
- Delivery trade-off: Resend is used off the shelf for delivery and provider operations. The app owns the email templates, trigger logic, and notifications audit rows so the feature stays easy to explain and test.
- Why not WhatsApp yet: WhatsApp Business API would add business verification, phone-number/provider setup, template approval, and another operational surface. Email is enough for this class demo, so WhatsApp can be a later channel.
- Failure behavior: the request or status change is authoritative. A failed email is logged as a failed notification and never blocks the page action.

## What changed after user testing

- Testers saw that an unrelated dog's missing care details blocked the request; the form now validates and asks for details only for dogs selected in this request.
- Testers were asked to identify a neighbour before choosing one; the new-request screen now contains only dates, times and dogs, with neighbour names appearing on the next screen.
- Testers could reach an empty neighbour list with no next step; the flow now explains that nobody is available for those dates and offers a change-dates action.

## Demo limitations

- Until a Resend sending domain is verified, the free plan only delivers to my own account address, so demo email for both Pere and Marta goes to my inbox.
- A row in the notifications table is the evidence that the app attempted the send and records whether it succeeded or failed.

- **Resend** is configured with a local `RESEND_API_KEY` from the free plan. Resend currently lists 3,000 transactional emails per month, a 100-email daily limit, and up to 3 verified domains on Free; until a sending domain is verified, the demo uses the account email for both Pere and Marta in `supabase/seed.sql`.
