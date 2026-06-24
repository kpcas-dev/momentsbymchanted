# Supabase Setup: Create Staff Accounts & RLS Guidance

This file shows how to perform step 2 (create staff accounts and profiles) and step 4 (enable RLS and add example policies). Run the commands below from the Supabase SQL Editor or from your machine using the service role key where noted.

WARNING: Only use the service-role key for admin actions (creating users, bypassing RLS). Never expose the service-role key in the frontend.

1) Create Auth users (admin API)

Replace `<PROJECT_REF>` with your project host (e.g. your-project.supabase.co) and set environment variable `SERVICE_ROLE_KEY` from your Supabase project's Service Role key.

Create Ken (cashier) and Marga (manager) using the admin API:

```bash
export SERVICE_ROLE_KEY="<YOUR_SERVICE_ROLE_KEY>"
export SUPABASE_HOST="https://<PROJECT_REF>"

# Ken (cashier)
curl -s -X POST "$SUPABASE_HOST/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"ken@example.com","password":"ChangeMe123!","email_confirm":true,"user_metadata":{"full_name":"Ken"}}'

# Marga (manager)
curl -s -X POST "$SUPABASE_HOST/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"marga@example.com","password":"ChangeMe123!","email_confirm":true,"user_metadata":{"full_name":"Marga"}}'
```

The API returns JSON including the created user's `id`. You can either copy the returned `id` values into the profile SQL below, or use the email-based insertion which looks up `auth.users` by email.

2) Insert matching `public.users` profiles

Run the SQL in `docs/supabase-seed.sql` (or paste the relevant blocks into the Supabase SQL Editor). The seed script performs the following:
- Finds the `auth.users` row by email
- Looks up the correct `roles.id` by role name (`cashier` or `manager`)
- Inserts or updates the `public.users` profile so the backend and RLS policies can reference it

3) Enable RLS and add safe policies

Row Level Security should be enabled for tables you want enforced in the DB (for example `users`, `orders`, `payments`, `shifts`, `shift_turnovers`, etc.). `docs/supabase-seed.sql` includes example RLS enabling and sample policies. These are opinionated examples to get you started — please review and adapt them to your ownership model and security needs before going to production.

4) Quick notes

- The backend service (FastAPI) must continue to use the service-role key for privileged operations like seeding, admin actions, or when the backend must act on behalf of users beyond the limits of RLS.
- For client-side access, use the regular anon/public key. Policies should permit only the intended operations for a logged-in user.
- Test policies thoroughly with real user sessions before deploying.

If you want, I can run the exact `curl` commands for Ken and Marga (you will need to paste your service-role key), or run the SQL in your Supabase project's SQL editor for you if you provide access details.
