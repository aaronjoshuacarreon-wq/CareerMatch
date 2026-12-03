-- Step 6: Rate-limiting table for AI Edge Functions (analyze-resume & career-chat)
-- RLS is enabled with no client policies; only Edge Functions using service_role
-- can read/write this table.

create table if not exists public.ai_rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null check (endpoint in ('analyze-resume', 'career-chat')),
  created_at timestamptz not null default now()
);

create index if not exists ai_rate_limits_user_window_idx
  on public.ai_rate_limits (user_id, created_at desc);

alter table public.ai_rate_limits enable row level security;
revoke all on public.ai_rate_limits from anon, authenticated;
