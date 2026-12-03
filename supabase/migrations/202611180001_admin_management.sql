-- Step 3: Super Admin management RPCs
-- Allows a verified Super Admin to promote a verified user to Admin or
-- disable/re-enable an Admin account without exposing service_role keys.

create or replace function public.promote_to_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin access is required';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'Cannot change your own role';
  end if;

  update public.profiles
  set
    role = 'admin'::public.app_role,
    verification_status = 'verified'::public.verification_status,
    rejection_reason = null
  where id = p_user_id
    and role in ('internship_student', 'graduating_student', 'alumni');

  if not found then
    raise exception 'User not found or already an Admin / Super Admin';
  end if;

  insert into public.notifications (user_id, kind, title, body)
  values (
    p_user_id,
    'role',
    'Admin access granted',
    'A Super Admin has granted your account Admin permissions.'
  );
end;
$$;

revoke all on function public.promote_to_admin(uuid) from public;
grant execute on function public.promote_to_admin(uuid) to authenticated;

create or replace function public.set_admin_status(
  p_user_id uuid,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_status public.verification_status;
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin access is required';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'Cannot disable your own Super Admin account';
  end if;

  next_status := case
    when p_enabled then 'verified'::public.verification_status
    else 'disabled'::public.verification_status
  end;

  update public.profiles
  set verification_status = next_status
  where id = p_user_id
    and role = 'admin';

  if not found then
    raise exception 'Admin account not found';
  end if;
end;
$$;

revoke all on function public.set_admin_status(uuid, boolean) from public;
grant execute on function public.set_admin_status(uuid, boolean) to authenticated;
