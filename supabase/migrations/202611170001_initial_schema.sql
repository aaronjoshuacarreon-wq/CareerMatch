create type public.app_role as enum (
  'internship_student',
  'graduating_student',
  'alumni',
  'admin',
  'super_admin'
);
create type public.verification_status as enum ('pending', 'verified', 'rejected', 'disabled');
create type public.company_status as enum ('pending', 'active', 'inactive');
create type public.job_status as enum ('draft', 'published', 'closed');
create type public.application_status as enum (
  'submitted',
  'reviewing',
  'interview',
  'rejected',
  'offered',
  'withdrawn'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  verification_status public.verification_status not null default 'pending',
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  campus text not null check (length(trim(campus)) between 1 and 120),
  course text,
  graduation_year integer check (graduation_year between 1950 and 2100),
  preferences jsonb not null default '{}'::jsonb,
  privacy_consent_at timestamptz not null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_type text not null check (document_type in ('study_load', 'transcript_of_records')),
  storage_path text not null unique,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_id uuid references public.profiles (id) on delete set null
);
create index verification_documents_user_idx
  on public.verification_documents (user_id, submitted_at desc);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  logo_url text,
  description text,
  location text,
  campus_areas text[] not null default '{}',
  industry text,
  contact_email text,
  partnership_status public.company_status not null default 'pending',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_status_industry_idx
  on public.companies (partnership_status, industry);
create index companies_campus_areas_idx
  on public.companies using gin (campus_areas);

create table public.job_postings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null,
  role_type text not null check (role_type in ('internship', 'graduate', 'job')),
  location text,
  campus_areas text[] not null default '{}',
  slots integer check (slots is null or slots >= 0),
  deadline date,
  status public.job_status not null default 'draft',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_postings_browse_idx
  on public.job_postings (status, role_type, deadline);
create index job_postings_company_idx on public.job_postings (company_id);
create index job_postings_campus_areas_idx
  on public.job_postings using gin (campus_areas);

create table public.job_required_skills (
  job_posting_id uuid not null references public.job_postings (id) on delete cascade,
  skill text not null check (length(trim(skill)) between 1 and 100),
  primary key (job_posting_id, skill)
);

create table public.user_skills (
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill text not null check (length(trim(skill)) between 1 and 100),
  proficiency text,
  primary key (user_id, skill)
);

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  uploaded_at timestamptz not null default now()
);
create index resumes_user_idx on public.resumes (user_id);

create table public.resume_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  job_posting_id uuid references public.job_postings (id) on delete set null,
  match_percentage numeric(5, 2) check (match_percentage between 0 and 100),
  matching_skills jsonb not null default '[]'::jsonb,
  missing_skills jsonb not null default '[]'::jsonb,
  suggestions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index resume_analyses_user_idx
  on public.resume_analyses (user_id, created_at desc);

create table public.saved_jobs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_posting_id uuid not null references public.job_postings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_posting_id)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_posting_id uuid not null references public.job_postings (id) on delete restrict,
  resume_id uuid references public.resumes (id) on delete set null,
  status public.application_status not null default 'submitted',
  cover_letter text,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_posting_id)
);
create index applications_job_idx on public.applications (job_posting_id, status);
create index applications_user_idx on public.applications (user_id, applied_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null default gen_random_uuid(),
  sender text not null check (sender in ('user', 'assistant')),
  content text not null check (length(content) between 1 and 12000),
  created_at timestamptz not null default now()
);
create index chat_messages_history_idx
  on public.chat_messages (user_id, conversation_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_inbox_idx
  on public.notifications (user_id, created_at desc);

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('admin', 'super_admin')
      and p.verification_status = 'verified'
  );
$$;

create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'super_admin'
      and p.verification_status = 'verified'
  );
$$;

create function public.is_verified_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.verification_status = 'verified'
  );
$$;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();
create trigger companies_set_updated_at
before update on public.companies
for each row execute function public.set_updated_at();
create trigger job_postings_set_updated_at
before update on public.job_postings
for each row execute function public.set_updated_at();
create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_role public.app_role;
begin
  signup_role := case new.raw_user_meta_data ->> 'account_type'
    when 'internship_student' then 'internship_student'::public.app_role
    when 'graduating_student' then 'graduating_student'::public.app_role
    when 'alumni' then 'alumni'::public.app_role
    else null
  end;

  if signup_role is null then
    raise exception 'Choose a valid student or alumni account type';
  end if;
  if coalesce((new.raw_user_meta_data ->> 'privacy_consent')::boolean, false) is not true then
    raise exception 'Privacy consent is required';
  end if;

  insert into public.profiles (
    id,
    role,
    full_name,
    campus,
    course,
    graduation_year,
    privacy_consent_at
  )
  values (
    new.id,
    signup_role,
    trim(new.raw_user_meta_data ->> 'full_name'),
    trim(new.raw_user_meta_data ->> 'campus'),
    nullif(trim(new.raw_user_meta_data ->> 'course'), ''),
    nullif(new.raw_user_meta_data ->> 'graduation_year', '')::integer,
    now()
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create function public.review_verification(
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
  if not public.is_super_admin() then
    raise exception 'Super Admin access is required';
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
    and verification_status in ('pending', 'rejected');

  if not found then
    raise exception 'No reviewable student or alumni profile was found';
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

revoke all on function public.review_verification(uuid, boolean, text) from public;
grant execute on function public.review_verification(uuid, boolean, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.verification_documents enable row level security;
alter table public.companies enable row level security;
alter table public.job_postings enable row level security;
alter table public.job_required_skills enable row level security;
alter table public.user_skills enable row level security;
alter table public.resumes enable row level security;
alter table public.resume_analyses enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.applications enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles, public.verification_documents, public.companies,
  public.job_postings, public.job_required_skills, public.user_skills, public.resumes,
  public.resume_analyses, public.saved_jobs, public.applications, public.chat_messages,
  public.notifications from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, campus, course, graduation_year, preferences)
  on public.profiles to authenticated;
grant select, insert on public.verification_documents to authenticated;
grant select, insert, update, delete on public.companies, public.job_postings,
  public.job_required_skills, public.user_skills, public.resumes, public.saved_jobs
  to authenticated;
grant select on public.resume_analyses to authenticated;
grant select, insert, update on public.applications to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy profiles_read
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.is_super_admin()
  or (public.is_admin() and verification_status = 'verified')
);
create policy profiles_self_update
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy verification_read
on public.verification_documents for select to authenticated
using (user_id = (select auth.uid()) or public.is_super_admin());
create policy verification_submit
on public.verification_documents for insert to authenticated
with check (
  user_id = (select auth.uid())
  and storage_path like ((select auth.uid())::text || '/%')
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('internship_student', 'graduating_student', 'alumni')
      and p.verification_status in ('pending', 'rejected')
      and (
        (p.role = 'alumni' and document_type = 'transcript_of_records')
        or (p.role in ('internship_student', 'graduating_student') and document_type = 'study_load')
      )
  )
);
create policy verification_admin_manage
on public.verification_documents for all to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

create policy companies_read
on public.companies for select to authenticated
using ((partnership_status = 'active' and public.is_verified_user()) or public.is_admin());
create policy companies_admin_manage
on public.companies for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy jobs_read
on public.job_postings for select to authenticated
using ((status = 'published' and public.is_verified_user()) or public.is_admin());
create policy jobs_admin_manage
on public.job_postings for all to authenticated
using (public.is_admin())
with check (public.is_admin());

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
create policy job_skills_admin_manage
on public.job_required_skills for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy user_skills_owner_manage
on public.user_skills for all to authenticated
using (user_id = (select auth.uid()) and public.is_verified_user())
with check (user_id = (select auth.uid()) and public.is_verified_user());

create policy resumes_owner_manage
on public.resumes for all to authenticated
using (user_id = (select auth.uid()) and public.is_verified_user())
with check (user_id = (select auth.uid()) and public.is_verified_user());

create policy analyses_owner_read
on public.resume_analyses for select to authenticated
using (user_id = (select auth.uid()) and public.is_verified_user());

create policy saved_jobs_owner_manage
on public.saved_jobs for all to authenticated
using (user_id = (select auth.uid()) and public.is_verified_user())
with check (user_id = (select auth.uid()) and public.is_verified_user());

create policy applications_read
on public.applications for select to authenticated
using ((user_id = (select auth.uid()) and public.is_verified_user()) or public.is_admin());
create policy applications_submit
on public.applications for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.is_verified_user()
  and exists (
    select 1 from public.job_postings j
    where j.id = job_posting_id and j.status = 'published'
  )
);
create policy applications_admin_update
on public.applications for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy chat_read
on public.chat_messages for select to authenticated
using (user_id = (select auth.uid()) and public.is_verified_user());
create policy chat_user_send
on public.chat_messages for insert to authenticated
with check (
  user_id = (select auth.uid())
  and sender = 'user'
  and public.is_verified_user()
);

create policy notifications_read
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));
create policy notifications_mark_read
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('verification-documents', 'verification-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']),
  ('resumes', 'resumes', false, 10485760, array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy verification_storage_read
on storage.objects for select to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_super_admin()
  )
);
create policy verification_storage_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('internship_student', 'graduating_student', 'alumni')
      and p.verification_status in ('pending', 'rejected')
  )
);
create policy verification_storage_update
on storage.objects for update to authenticated
using (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('internship_student', 'graduating_student', 'alumni')
      and p.verification_status in ('pending', 'rejected')
  )
)
with check (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('internship_student', 'graduating_student', 'alumni')
      and p.verification_status in ('pending', 'rejected')
  )
);
create policy verification_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('internship_student', 'graduating_student', 'alumni')
      and p.verification_status in ('pending', 'rejected')
  )
);

create policy resumes_storage_read
on storage.objects for select to authenticated
using (
  bucket_id = 'resumes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_verified_user()
);
create policy resumes_storage_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'resumes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_verified_user()
);
create policy resumes_storage_update
on storage.objects for update to authenticated
using (
  bucket_id = 'resumes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_verified_user()
)
with check (
  bucket_id = 'resumes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_verified_user()
);
create policy resumes_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'resumes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_verified_user()
);
