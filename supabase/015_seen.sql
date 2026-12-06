-- 015: tips and intro seen once per account (not once per browser)
alter table public.profiles add column if not exists seen jsonb not null default '{}'::jsonb;
grant update (seen) on public.profiles to authenticated;   -- own profile only, through profiles_update_own
