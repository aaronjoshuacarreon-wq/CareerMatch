-- Step 3 (Audit Fix): Notify applicants in-app when an Admin updates
-- their application status.

create or replace function public.notify_application_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  job_title text;
  company_name text;
begin
  if new.status is distinct from old.status then
    select j.title, c.name
    into job_title, company_name
    from public.job_postings j
    left join public.companies c on c.id = j.company_id
    where j.id = new.job_posting_id;

    insert into public.notifications (user_id, kind, title, body)
    values (
      new.user_id,
      'application',
      'Application status updated',
      format(
        'Your application for %s%s is now "%s".',
        coalesce(job_title, 'your selected role'),
        case when company_name is not null then ' at ' || company_name else '' end,
        new.status
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists applications_notify_status on public.applications;
create trigger applications_notify_status
after update of status on public.applications
for each row execute function public.notify_application_status_change();
