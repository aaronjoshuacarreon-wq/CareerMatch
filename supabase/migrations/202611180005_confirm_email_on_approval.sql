-- Fix: When an Admin or Super Admin approves a student/alumni account,
-- also mark their auth.users email as confirmed so they can log in immediately
-- even if Supabase's free-tier confirmation email was delayed or rate-limited.

create or replace function public.review_verification(
  p_user_id uuid,
  p_approved boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_status public.verification_status;
begin
  if not public.is_admin() then
    raise exception 'Admin or Super Admin access is required';
  end if;
  if not p_approved and nullif(trim(p_reason), '') is null then
    raise exception 'A rejection reason is required';
  end if;

  next_status := case
    when p_approved then 'verified'::public.verification_status
    else 'rejected'::public.verification_status
  end;

  update public.profiles
  set verification_status = next_status,
      rejection_reason = case when p_approved then null else trim(p_reason) end
  where id = p_user_id
    and role in ('internship_student', 'graduating_student', 'alumni')
    and verification_status in ('pending', 'rejected')
    and (
      public.is_super_admin()
      or lower(trim(campus)) = public.current_user_campus()
    );

  if not found then
    raise exception 'No reviewable student or alumni profile was found for your campus';
  end if;

  if p_approved then
    update auth.users
    set email_confirmed_at = coalesce(email_confirmed_at, now())
    where id = p_user_id;
  end if;

  update public.verification_documents
  set reviewed_at = now(),
      reviewer_id = (select auth.uid())
  where user_id = p_user_id;

  insert into public.notifications (user_id, kind, title, body)
  values (
    p_user_id,
    'verification',
    case when p_approved then 'Account verified' else 'Verification update' end,
    case when p_approved then 'Your account has been verified.'
      else 'Your account was not approved: ' || trim(p_reason) end
  );
end;
$$;

-- Backfill: confirm email for any already-verified accounts stuck on unconfirmed email
update auth.users u
set email_confirmed_at = now()
from public.profiles p
where p.id = u.id
  and p.verification_status = 'verified'
  and u.email_confirmed_at is null;
