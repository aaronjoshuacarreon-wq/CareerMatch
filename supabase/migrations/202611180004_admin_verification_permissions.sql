-- Step 4 (Permissions + Campus-Scoped Admin Verification):
-- Super Admin: full access to everything across all campuses.
-- Admin: verification of students/alumni in their OWN campus (checking Study Load / TOR)
--        + managing partner companies only.

create or replace function public.current_user_campus()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(trim(p.campus))
  from public.profiles p
  where p.id = (select auth.uid());
$$;

-- 1. Profiles: Super Admin sees all; Admin sees student/alumni in their own campus
drop policy if exists profiles_read on public.profiles;
create policy profiles_read
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.is_super_admin()
  or (
    public.is_admin()
    and role in ('internship_student', 'graduating_student', 'alumni')
    and lower(trim(campus)) = public.current_user_campus()
  )
);

-- 2. Verification documents: Super Admin sees all; Admin sees their own campus only
drop policy if exists verification_read on public.verification_documents;
create policy verification_read
on public.verification_documents for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or (
    public.is_admin()
    and exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and lower(trim(p.campus)) = public.current_user_campus()
    )
  )
);

drop policy if exists verification_admin_manage on public.verification_documents;
create policy verification_admin_manage
on public.verification_documents for all to authenticated
using (
  public.is_super_admin()
  or (
    public.is_admin()
    and exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and lower(trim(p.campus)) = public.current_user_campus()
    )
  )
)
with check (
  public.is_super_admin()
  or (
    public.is_admin()
    and exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and lower(trim(p.campus)) = public.current_user_campus()
    )
  )
);

-- 3. Verification storage bucket: Super Admin sees all; Admin sees their own campus only
drop policy if exists verification_storage_read on storage.objects;
create policy verification_storage_read
on storage.objects for select to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_super_admin()
    or (
      public.is_admin()
      and exists (
        select 1
        from public.profiles p
        where p.id::text = (storage.foldername(name))[1]
          and lower(trim(p.campus)) = public.current_user_campus()
      )
    )
  )
);

-- 4. review_verification RPC: Super Admin can review any campus; Admin only their own campus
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

-- 5. Job Postings, Required Skills, and Applications management: allow both Admin and Super Admin
drop policy if exists jobs_read on public.job_postings;
create policy jobs_read
on public.job_postings for select to authenticated
using ((status = 'published' and public.is_verified_user()) or public.is_admin());

drop policy if exists jobs_admin_manage on public.job_postings;
create policy jobs_admin_manage
on public.job_postings for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists job_skills_read on public.job_required_skills;
create policy job_skills_read
on public.job_required_skills for select to authenticated
using (
  exists (
    select 1
    from public.job_postings j
    where j.id = job_posting_id
      and ((j.status = 'published' and public.is_verified_user()) or public.is_admin())
  )
);

drop policy if exists job_skills_admin_manage on public.job_required_skills;
create policy job_skills_admin_manage
on public.job_required_skills for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists applications_read on public.applications;
create policy applications_read
on public.applications for select to authenticated
using ((user_id = (select auth.uid()) and public.is_verified_user()) or public.is_admin());

drop policy if exists applications_admin_update on public.applications;
create policy applications_admin_update
on public.applications for update to authenticated
using (public.is_admin())
with check (public.is_admin());
