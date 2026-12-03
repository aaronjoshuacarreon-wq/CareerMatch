-- CareerMatch Super Admin Seed / Promotion Script
--
-- Security note:
-- Public signups only allow student and alumni roles (enforced by handle_new_user()).
-- To create the first Super Admin safely without exposing a service_role key:
--   1. Sign up on the CareerMatch app (http://127.0.0.1:5173/) with the Super Admin's
--      personal email and password, and confirm the email (or confirm the user in
--      Supabase Dashboard -> Authentication -> Users).
--   2. Replace the email below with that account's email and run this query in
--      Supabase Dashboard -> SQL Editor.

update public.profiles p
set
  role = 'super_admin',
  verification_status = 'verified',
  rejection_reason = null
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('your-super-admin-email@gmail.com');

-- Verify the update:
select p.id, u.email, p.full_name, p.role, p.verification_status
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'super_admin';
