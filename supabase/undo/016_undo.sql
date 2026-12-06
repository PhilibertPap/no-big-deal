-- undo 016
alter table public.attempts drop column if exists feel;
alter table public.attempts drop column if exists shared;
