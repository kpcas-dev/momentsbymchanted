-- docs/supabase-seed.sql
-- Run in Supabase SQL Editor (or from backend using the service-role key).
-- This file seeds public.users profiles for Ken and Marga and provides example RLS policies.

-- 1) Insert or update profiles for Ken (cashier) and Marga (manager).
-- This finds the corresponding auth.users row by email and links it to a role from the roles table.

-- Ken (cashier)
INSERT INTO public.users (id, role_id, full_name, email, is_active)
SELECT au.id, (SELECT id FROM public.roles WHERE name = 'cashier'), 'Ken', au.email, true
FROM auth.users au
WHERE au.email = 'ken@example.com'
ON CONFLICT (id) DO UPDATE SET
  role_id = EXCLUDED.role_id,
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- Marga (manager)
INSERT INTO public.users (id, role_id, full_name, email, is_active)
SELECT au.id, (SELECT id FROM public.roles WHERE name = 'manager'), 'Marga', au.email, true
FROM auth.users au
WHERE au.email = 'marga@example.com'
ON CONFLICT (id) DO UPDATE SET
  role_id = EXCLUDED.role_id,
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- 2) Enable RLS and example policies
-- NOTE: Adapt these to your needs. Policies below are examples that let admins see everything,
-- let users see their own profile, and let cashiers read orders where they are the cashier.

-- Enable RLS for tables that should be protected
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_turnovers ENABLE ROW LEVEL SECURITY;

-- USERS: allow users to SELECT their own profile, and admins to SELECT any
DROP POLICY IF EXISTS users_self_or_admin_select;
CREATE POLICY users_self_or_admin_select ON public.users
  FOR SELECT USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  );

-- USERS: prevent client-side inserts (inserts should be done by the admin API/backend)
DROP POLICY IF EXISTS users_no_client_insert;
CREATE POLICY users_no_client_insert ON public.users
  FOR INSERT USING (false);

-- USERS: allow admins to update profiles
DROP POLICY IF EXISTS users_admin_update;
CREATE POLICY users_admin_update ON public.users
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  );

-- ORDERS: allow admins to read/write; allow the cashier who owns the order to read it
DROP POLICY IF EXISTS orders_admin_or_cashier_select;
CREATE POLICY orders_admin_or_cashier_select ON public.orders
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR cashier_id = auth.uid()
  );

-- ORDERS: prevent direct client INSERT (backend/service should create orders)
DROP POLICY IF EXISTS orders_no_client_insert;
CREATE POLICY orders_no_client_insert ON public.orders
  FOR INSERT USING (false);

-- PAYMENTS: allow admins to see all; allow the user who recorded/received payment to see their own
DROP POLICY IF EXISTS payments_admin_or_receiver_select;
CREATE POLICY payments_admin_or_receiver_select ON public.payments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR received_by_user_id = auth.uid()
  );

-- SHIFTS: only allow cashier to see their open shift and admins to view all
DROP POLICY IF EXISTS shifts_admin_or_owner_select;
CREATE POLICY shifts_admin_or_owner_select ON public.shifts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR cashier_id = auth.uid()
  );

-- Shift turnovers: managers or admins may view/approve; cashier can view their own
DROP POLICY IF EXISTS shift_turnovers_admin_manager_or_owner_select;
CREATE POLICY shift_turnovers_admin_manager_or_owner_select ON public.shift_turnovers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND (r.name = 'admin' OR r.name = 'manager')
    )
    OR cashier_id = auth.uid()
  );

-- Remember: policies are templates — test with real sessions and refine them to match your rules.

-- End of file
-- docs/supabase-seed.sql
-- Run in Supabase SQL Editor (or from backend using the service-role key).
-- This file seeds public.users profiles for Ken and Marga and provides example RLS policies.

-- 1) Insert or update profiles for Ken (cashier) and Marga (manager).
-- This finds the corresponding auth.users row by email and links it to a role from the roles table.

-- Ken (cashier)
INSERT INTO public.users (id, role_id, full_name, email, is_active)
SELECT au.id, (SELECT id FROM public.roles WHERE name = 'cashier'), 'Ken', au.email, true
FROM auth.users au
WHERE au.email = 'ken@example.com'
ON CONFLICT (id) DO UPDATE SET
  role_id = EXCLUDED.role_id,
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- Marga (manager)
INSERT INTO public.users (id, role_id, full_name, email, is_active)
SELECT au.id, (SELECT id FROM public.roles WHERE name = 'manager'), 'Marga', au.email, true
FROM auth.users au
WHERE au.email = 'marga@example.com'
ON CONFLICT (id) DO UPDATE SET
  role_id = EXCLUDED.role_id,
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- 2) Enable RLS and example policies
-- NOTE: Adapt these to your needs. Policies below are examples that let admins see everything,
-- let users see their own profile, and let cashiers read orders where they are the cashier.

-- Enable RLS for tables that should be protected
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_turnovers ENABLE ROW LEVEL SECURITY;

-- USERS: allow users to SELECT their own profile, and admins to SELECT any
CREATE POLICY IF NOT EXISTS users_self_or_admin_select ON public.users
  FOR SELECT USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  );

-- USERS: prevent client-side inserts (inserts should be done by the admin API/backend)
CREATE POLICY IF NOT EXISTS users_no_client_insert ON public.users
  FOR INSERT USING (false);

-- USERS: allow admins to update profiles
CREATE POLICY IF NOT EXISTS users_admin_update ON public.users
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
  );

-- ORDERS: allow admins to read/write; allow the cashier who owns the order to read it
CREATE POLICY IF NOT EXISTS orders_admin_or_cashier_select ON public.orders
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR cashier_id = auth.uid()
  );

-- ORDERS: prevent direct client INSERT (backend/service should create orders)
CREATE POLICY IF NOT EXISTS orders_no_client_insert ON public.orders
  FOR INSERT USING (false);

-- PAYMENTS: allow admins to see all; allow the user who recorded/received payment to see their own
CREATE POLICY IF NOT EXISTS payments_admin_or_receiver_select ON public.payments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR received_by_user_id = auth.uid()
  );

-- SHIFTS: only allow cashier to see their open shift and admins to view all
CREATE POLICY IF NOT EXISTS shifts_admin_or_owner_select ON public.shifts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND r.name = 'admin'
    )
    OR cashier_id = auth.uid()
  );

-- Shift turnovers: managers or admins may view/approve; cashier can view their own
CREATE POLICY IF NOT EXISTS shift_turnovers_admin_manager_or_owner_select ON public.shift_turnovers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u JOIN public.roles r ON u.role_id = r.id
      WHERE u.id = auth.uid() AND (r.name = 'admin' OR r.name = 'manager')
    )
    OR cashier_id = auth.uid()
  );

-- Remember: policies are templates — test with real sessions and refine them to match your rules.

-- End of file
