-- Daily per-user rate limit table for Gemini Plant Photo Diagnosis (5 scans/day/user)
create table if not exists public.plant_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default (now() at time zone 'utc')::date,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.plant_ai_usage enable row level security;

drop policy if exists "plant_ai_usage_own_read" on public.plant_ai_usage;
create policy "plant_ai_usage_own_read"
  on public.plant_ai_usage
  for select
  to authenticated
  using (auth.uid() = user_id);
