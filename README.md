# veins

Veins helps rural dog owners ask a trusted neighbour to watch their dogs. This scaffold has no UI or booking endpoints yet.

## Run the scaffold

1. Install Node.js 22 LTS or newer.
2. From the project directory, run `npm install` and then `npm run dev`.
3. Open http://localhost:3000/api/health. It should return `{"status":"ok"}`. This checks the Next.js server only; there is no app-to-database connection yet.

## Set up Supabase after reviewing the SQL

1. Create a Supabase development project and open its SQL Editor.
2. Review [the schema migration](supabase/migrations/20261213000000_initial_schema.sql) and [the seed script](supabase/seed.sql).
3. Run the migration once, then run the seed script. The seed can be rerun without duplicating rows.
4. In Table Editor, verify that Pere owns Bruno, Luna, and Kira, and that Marta, Jordi, and Carme appear in the neighbours table.

All tables have row-level security enabled without client policies. Use the dashboard to inspect the seed data for now. Authentication, participant policies, and application database access are deferred.

See [DECISIONS.md](DECISIONS.md) for what the scaffold uses and what it leaves for later.
