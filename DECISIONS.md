# Decisions

## Off the shelf

- Why a database: the owner and the neighbour are on different phones, so a request has to live somewhere other than one browser.
- Trade-off: Supabase Postgres off the shelf for hosting, backups and SQL tooling; the schema, constraints and ownership rules are mine, so a request can never contain another owner's dog.

- **Next.js App Router and TypeScript** provide routing and type checking without a custom server. The app now uses the root route for the owner flow and keeps the process health check at `/api/health`.
- **Supabase Postgres** provides a relational database, SQL tooling, and row-level security. Foreign keys and checks enforce invariants even when data is written outside the app.
- **Authentication is required** because people are trusting each other with their animals: each person must be who they say they are and see only their own data. Supabase Auth with Google provides off-the-shelf identity, sessions, and password security. The profile model, connection rules, and data scoping are ours.

## Custom

- **Care requests** connect one owner and one neighbour. A join table lets an owner include several dogs; composite foreign keys prevent a request from including another owner's dog. Times use `timestamptz` so they represent unambiguous instants, and a check requires the end to follow the start.
- **Care updates and feedback** belong to the request. A request can have many check-ins and at most one rating; stars are limited to 1–5 and a thank-you note is optional.
- **Request status** defaults to pending. The database limits the possible values, but does not yet enforce who can change them or which transitions are valid.
- **Completed sits** record a completed_at timestamp when the accepted sitter marks the sit done. This makes the North Star metric measurable: repeat bookings are completed requests where the same requester and sitter book again within 90 days of that timestamp. The owner can then leave one 1–5 rating and optional thank-you note.
- **Invite-only connections** preserve the product claim that neighbours already trust each other; an open directory of strangers would be a different product. A single-use link becomes an accepted mutual connection only after its recipient signs in with Google.
- **Production access control** replaces the old development policies. Anonymous access is revoked; RLS scopes dogs to their owner, requests/check-ins/ratings to request participants, and connections to their members. Profiles expose a full row only to their owner; a restricted display-name view supports legitimate request and connection screens without exposing email.

## Identity and views

- A single profile is keyed by the Supabase Auth user id. The same person can ask for help from `/owner` and give it from `/neighbour`; neither route represents a fixed demo person.
- Supabase's Auth trigger creates a profile on first sign-in. The old seeded owners, neighbours, dogs, requests and related rows are intentionally removed during cut-over because fixed demo UUIDs cannot be honestly linked to Google identities.

## Owner flow

- **Session identity** comes from the verified Supabase session in each server route and the browser client. Row-level policies enforce the same data boundaries at the database layer.
- **Browser Supabase client** uses the project publishable key from `.env.local` and reads the owner, dogs, neighbours, requests, request dogs, and check-ins directly. Creating a request inserts the parent request first, then its `request_dogs` rows, with a best-effort cleanup if the child insert fails.
- **Production RLS policies** are participant-scoped and enforced by Postgres in addition to session checks in route handlers. A rollback-only cross-account SQL test verifies that an unrelated authenticated account cannot read another person's profile, dogs, requests, check-ins, or connections.
- **Neighbour distance and trust copy** are presentation metadata in `app/page.tsx` because the current `neighbours` table stores only ids and names. They can move into database columns when the directory model is designed.
- **Validation** happens inline before the neighbour screen: the date must be after today, end must follow start, and at least one dog must be selected. No browser alerts are used.

## Neighbour flow

- **Two views** keep asking and helping independently reachable at `/owner` and `/neighbour`; both use the signed-in person's session.
- **Dog care details** live in `dogs.care_details` so the neighbour reads the same care instructions as the owner data, rather than relying on a second hardcoded directory.
- **Neighbour actions** update the shared request status and insert short messages into check-ins; database policies allow those writes only for the appropriate signed-in participant.
- **Declined requests** stay visible to Pere with their declined status and offer the existing request flow again so he can choose another neighbour.

## Hosting

- Vercel and Supabase are used off the shelf so there are no servers of our own to run for the class demo. The trade-off is depending on their free-tier limits, availability, and deployment conventions.

## Location

- Google Maps Places suggestions make Barcelona-area onboarding consistent and give the product coordinates for a later distance-based neighbour list. The API key is browser-visible by design, so it must be restricted by website referrer and API; manual area entry remains available if Maps is not configured.

## Notifications

- Why email: a neighbour is not expected to watch the app continuously, so a new request has to reach her attention outside the app.
- Delivery trade-off: Resend is used off the shelf for delivery and provider operations. The app owns the email templates, trigger logic, and notifications audit rows so the feature stays easy to explain and test.
- Why not WhatsApp yet: WhatsApp Business API would add business verification, phone-number/provider setup, template approval, and another operational surface. Email is enough for this class demo, so WhatsApp can be a later channel.
- **WhatsApp invite sharing** uses a wa.me link only, which opens WhatsApp with an invite message and needs no API approval. The WhatsApp Business API remains a later delivery channel because it needs Meta approval.
- Failure behavior: the request or status change is authoritative. A failed email is logged as a failed notification and never blocks the page action.

## What changed after user testing

- Testers saw that an unrelated dog's missing care details blocked the request; the form now validates and asks for details only for dogs selected in this request.
- Testers were asked to identify a neighbour before choosing one; the new-request screen now contains only dates, times and dogs, with neighbour names appearing on the next screen.
- Testers could reach an empty neighbour list with no next step; the flow now explains that nobody is available for those dates and offers a change-dates action.

## Demo limitations

- Until a Resend sending domain is verified, the free plan only delivers to my own account address, so demo email for both Pere and Marta goes to my inbox.
- A row in the notifications table is the evidence that the app attempted the send and records whether it succeeded or failed.

- **Resend** is configured with a local `RESEND_API_KEY` from the free plan. Resend currently lists 3,000 transactional emails per month, a 100-email daily limit, and up to 3 verified domains on Free; until a sending domain is verified, the demo uses the account email for both Pere and Marta in `supabase/seed.sql`.

## Neighbour trust and live requests

- Distance is straight-line, not walking time. We compare the centres of Google-selected areas with the Haversine formula, without a second paid routing call. Manual locations stay valid but get no invented distance.
- Either person can disconnect. Past requests remain readable by their participants, but photos and area coordinates disappear from the shared view and new requests need an active connection. Unused links can be revoked.
- Profile photos are optional. The browser crops and re-encodes a 160px JPEG; Postgres stores only the thumbnail (64 KiB maximum). Simple for this small network, but object storage would scale better.
- Supabase Realtime updates the Sits badge and list while the app is open. A periodic check covers missed events and reconnects. Email still reaches people away from the app.
- Owners cancel pending requests, not accepted sits. A conditional update and database policies protect against simultaneous replies. Cancellation preserves history without granting sitter access to care details.

## Pets and messaging

- Veïns supports multiple species. Existing entries keep their care notes and default to Dog. The original table names and ownership constraints stay intact; /dogs redirects to /pets.
- A saved contact is a private address-book entry, not a member or permission to view care notes. WhatsApp and Telegram links open a draft. The owner chooses whether to send it; plain message drafts have no tracked status.
- Ordinary social chats are not imported. A later opt-in bot or business inbox could pair a sitter to one active sit with a short-lived code, verify webhook origin, deduplicate messages and stop accepting updates at the end of the sit.
- Demo neighbours have no login or inbox. Their sample sits are labelled through their names, and the notification service skips their reserved addresses without claiming delivery.

## WhatsApp guest links

An owner can save a tracked sit without requiring the sitter to register. WhatsApp opens a draft; it does not report delivery. The sitter opens a private link to respond and send updates, not a bot that reads personal chats.

Guest requests reuse the existing pets, history and check-ins. A random bearer token lives outside the Realtime publication. The URL fragment keeps it out of HTTP page requests. Anyone with the link can act as the guest, so only pet names, species, times and status are exposed. The owner can revoke access. The database enforces expiry, pending-only replies and check-ins during the accepted time window. No service key is sent to guests.

## Discovery is not an address book

- Nearby is off by default for each profile. You can browse after choosing an area without listing yourself. The signed-in discovery function compares rounded area centres within 15 km, returns a first name and a distance band, and never returns phones, email, coordinates, photos or raw location labels.
- A connection request shares the sender’s first name and distance range inside Veïns. It is not a sit request. Acceptance permits in-app care requests, not access to private contacts. Declining prevents another introduction from the same person.
- WhatsApp opens a draft for one number the owner saved explicitly. No broadcast or discovery-to-phone lookup. A database trigger rejects guest requests without an owner-matched WhatsApp contact; changing a number detaches old links rather than redirecting them. A recipient can still forward a bearer link, so owners can revoke it.

## Account access

Google and email/password use the same Supabase Auth session, profile trigger and ownership rules. Passwords never go into profile tables. Email confirmation and password recovery use the existing callback, with an allowlist for returning to invitations and other local screens. Authentication email delivery is separate from sit notifications.
