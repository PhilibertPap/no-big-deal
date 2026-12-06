-- undo 015
revoke update (seen) on public.profiles from authenticated;
alter table public.profiles drop column if exists seen;
