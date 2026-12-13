# veins

Veins helps rural dog owners ask a trusted neighbour to watch their dogs.

## Run the scaffold

1. Install Node.js 22 LTS or newer.
2. From the project directory, run `npm install` and then `npm run dev`.
3. Open http://localhost:3000/api/health. It should return `{"status":"ok"}`. This checks the Next.js server only; there is no app-to-database connection yet.

## Set up Supabase after reviewing the SQL

1. Create a Supabase development project and open its SQL Editor.
2. Review [the schema migration](supabase/migrations/20261213000000_initial_schema.sql) and [the seed script](supabase/seed.sql).
3. Run the migration once, then run the seed script. The seed can be rerun without duplicating rows.
4. In Table Editor, verify that Pere owns Bruno, Luna, and Kira, and that Marta, Jordi, and Carme appear in the neighbours table.

The development policies are intentionally open because authentication is not part of this demo. Replace them with participant-scoped policies when auth is added.

## Deploying

1. Push the repository to GitHub and import it into Vercel as a Next.js project.
2. In Vercel Project Settings → Environment Variables, add these runtime variables:
   - NEXT_PUBLIC_SUPABASE_URL
   - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
   - RESEND_API_KEY (server-only; never prefix it with NEXT_PUBLIC_)
   - APP_URL set to the deployed URL, for example https://veins-example.vercel.app
3. Add DEMO_EMAIL too if you use the seed template; replace the {{DEMO_EMAIL}} placeholders in supabase/seed.sql before running it in Supabase SQL Editor.
4. Deploy, then verify /api/health, /owner, and /neighbour.

NEXT_PUBLIC_ is intentional only for the Supabase browser URL and publishable key. The Resend key and APP_URL are read only by server code.

See [DECISIONS.md](DECISIONS.md) for what the scaffold uses and what it leaves for later.
