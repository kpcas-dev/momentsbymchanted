# Moments by Mchanted

An internal photobooth POS and management system. The workspace is deliberately split into a Vite/React frontend and FastAPI backend so the user interface, financial rules, and Supabase access can evolve independently.

## What is included

- Premium dark-red, black, and muted-gold responsive React dashboard shell
- Protected, role-aware navigation; session persistence; centralized Axios client
- Reusable tables, feedback states, forms, modals, charts, cards, and currency display
- Dashboard with ApexCharts, POS checkout, shift opening, and resource screens for all primary operations
- FastAPI `/api/v1` routing, consistent response envelopes, validation responses, CORS, JWT auth dependencies, RBAC, and a health check
- Clean Architecture flow: routes → services → repository contracts → Supabase repository implementations
- Enforced POS active-shift rule, non-cash payment details, duplicate references, cash-only change, split-payment accounting, shift cash calculation, and self-approval prohibition
- Supabase schema and idempotent seed baseline in [docs/supabase-schema.sql](docs/supabase-schema.sql)

## Local setup

### Backend

```powershell
cd backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The API is at `http://localhost:8000/api/v1`; `http://localhost:8000/health` verifies it is running. Without Supabase configured, development login uses a signed local JWT and the finance repositories maintain in-process sample data, so UI flows can still be exercised.

### Frontend

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). In local fallback mode, use any valid email beginning with `admin`, `manager`, or `cashier` (for example `admin@example.com`) and any password to preview that role. This fallback is disabled in production.

## Supabase setup

1. Create a Supabase project and run [docs/supabase-schema.sql](docs/supabase-schema.sql), then [docs/003-package-inventory-recipes.sql](docs/003-package-inventory-recipes.sql), in its SQL Editor.
2. Create each staff account through **Authentication → Users → Add user**. Set an email and password, and disable auto-confirm only for initial development if you do not have email delivery configured. Then add its matching `public.users` profile through SQL:

```sql
insert into public.users (id, role_id, full_name, email, is_active)
select
  id,
  (select id from public.roles where name = 'admin'),
  'Moments Admin',
  email,
  true
from auth.users
where email = 'your-admin-email@example.com'
on conflict (id) do update
set role_id = excluded.role_id,
    full_name = excluded.full_name,
    is_active = true;
```

Use that exact email/password on the Moments login screen. Replace `admin` with `manager` or `cashier` when creating other staff profiles.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`. Never expose the service-role key to Vite.
4. Enable RLS and add policies appropriate to your ownership model. The backend must remain the sole holder of the service-role key.

## Deployment

### Render backend

Create a Blueprint service from `backend/render.yaml` (or point a Render Web Service at the `backend` root). Add the secret values from `backend/.env.example`, then set `ALLOWED_ORIGINS` to the exact Vercel URL, such as `https://moments-by-mchanted.vercel.app`.

### Vercel frontend

Import the repository with **Root Directory** set to `frontend`. Vercel detects Vite automatically. Add `VITE_API_URL=https://your-render-service.onrender.com/api/v1`. The included `frontend/vercel.json` forwards browser routes to the single-page application.

## API envelope

Every normal JSON response uses this shape:

```json
{ "success": true, "status_code": 200, "message": "Request completed successfully.", "data": {} }
```

List endpoints add a `pagination` object. Errors have `success: false` and an `errors` list. Deletions return `204 No Content`.

## Project map

```text
frontend/  React + Vite + Tailwind application
backend/   FastAPI Clean Architecture service
docs/      Supabase SQL schema and implementation notes
```

## Next production hardening steps

Before going live, wire each generic resource screen to its dedicated use case (particularly booking pricing, package/add-on item creation, promo redemption, bill payment, report aggregation, and audit-log writes), establish Supabase RLS policies, and run integration tests against a staging Supabase project. The central abstractions are in place so that work stays contained rather than spreading into route handlers or React components.
